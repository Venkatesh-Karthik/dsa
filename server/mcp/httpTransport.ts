/**
 * DSA Notebook — Streamable HTTP MCP Transport (/mcp)
 *
 * Allows external MCP-compatible clients (Claude, Gemini CLI, Cursor, etc.) to
 * connect directly over HTTP/SSE without requiring user API keys.
 */

import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";

import type { DsaBridgeHub } from "./dsaBridgeHub";
import { createDsaMcpServer } from "./dsaMcpServer";

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const SESSION_IDLE_MS = 30 * 60_000;

interface HttpMcpSession {
  server: McpServer;
  transport: StreamableHTTPServerTransport;
  lastActive: number;
}

function setCorsHeaders(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  res.setHeader("Access-Control-Allow-Origin", origin || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Mcp-Session-Id, Accept, Last-Event-ID",
  );
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;

  await new Promise<void>((resolve, reject) => {
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Request body exceeds 4 MB limit."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve());
    req.on("error", reject);
  });

  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) return undefined;
  return JSON.parse(raw);
}

export function createMcpHttpHandler(hub: DsaBridgeHub) {
  const sessions = new Map<string, HttpMcpSession>();

  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - SESSION_IDLE_MS;
    for (const [id, entry] of sessions.entries()) {
      if (entry.lastActive < cutoff) {
        sessions.delete(id);
        hub.setActiveHttpMcpSessions(sessions.size);
        entry.transport.close().catch(() => {});
      }
    }
  }, 60_000);
  if (typeof cleanupTimer.unref === "function") {
    cleanupTimer.unref();
  }

  return async function handleMcpHttp(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<boolean> {
    const rawUrl = req.url || "/";
    const pathPart = rawUrl.split("?")[0];
    if (pathPart !== "/mcp") {
      return false;
    }

    setCorsHeaders(req, res);

    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return true;
    }

    const sessionIdHeader = req.headers["mcp-session-id"];
    const sessionId = Array.isArray(sessionIdHeader)
      ? sessionIdHeader[0]
      : sessionIdHeader;

    try {
      if (req.method === "POST") {
        let parsedBody: unknown;
        try {
          parsedBody = await readJsonBody(req);
        } catch {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              error: { code: -32700, message: "Invalid JSON body" },
              id: null,
            }),
          );
          return true;
        }

        if (sessionId) {
          const existing = sessions.get(sessionId);
          if (!existing) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                jsonrpc: "2.0",
                error: { code: -32001, message: "Session not found" },
                id: null,
              }),
            );
            return true;
          }
          existing.lastActive = Date.now();
          await existing.transport.handleRequest(req, res, parsedBody);
          return true;
        }

        if (isInitializeRequest(parsedBody)) {
          const mcpServer = createDsaMcpServer(hub);
          const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: () => randomUUID(),
            onsessioninitialized: (id) => {
              sessions.set(id, {
                server: mcpServer,
                transport,
                lastActive: Date.now(),
              });
              hub.setActiveHttpMcpSessions(sessions.size);
            },
            onsessionclosed: (id) => {
              sessions.delete(id);
              hub.setActiveHttpMcpSessions(sessions.size);
            },
          });

          transport.onclose = () => {
            if (transport.sessionId && sessions.has(transport.sessionId)) {
              sessions.delete(transport.sessionId);
              hub.setActiveHttpMcpSessions(sessions.size);
            }
          };

          await mcpServer.connect(transport);
          await transport.handleRequest(req, res, parsedBody);
          return true;
        }

        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: "Bad Request: Mcp-Session-Id header or initialize request required",
            },
            id: null,
          }),
        );
        return true;
      }

      if (req.method === "GET" || req.method === "DELETE") {
        if (!sessionId) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              error: {
                code: -32000,
                message: "Bad Request: Mcp-Session-Id header is required",
              },
              id: null,
            }),
          );
          return true;
        }

        const existing = sessions.get(sessionId);
        if (!existing) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              error: { code: -32001, message: "Session not found" },
              id: null,
            }),
          );
          return true;
        }

        existing.lastActive = Date.now();
        await existing.transport.handleRequest(req, res);
        return true;
      }

      res.statusCode = 405;
      res.setHeader("Allow", "GET, POST, DELETE, OPTIONS");
      res.end();
      return true;
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("[DSA-Notebook][MCP-HTTP] Error:", err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : "Internal MCP HTTP error",
            },
            id: null,
          }),
        );
      }
      return true;
    }
  };
}
