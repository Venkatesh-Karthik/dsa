/**
 * DSA Notebook — STDIO MCP Server Entrypoint
 *
 * Connects external local MCP clients (Claude Desktop, Claude Code, Gemini CLI,
 * Cursor, etc.) over STDIO. By default, forwards tool calls to the live running
 * DSA Notebook web server (/api/mcp-bridge/execute) so every MCP action updates
 * the open browser whiteboard immediately.
 *
 * Pass `--standalone` to run in-memory without a browser bridge (mainly for tests).
 * IMPORTANT: Never write to stdout directly; STDIO transport uses stdout for JSON-RPC.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { DsaStateError } from "../dsa/dsaStateModel";
import { DsaBridgeHub } from "./dsaBridgeHub";
import { createDsaMcpServer, type DsaToolExecutor } from "./dsaMcpServer";

function createHttpBridgeExecutor(baseUrl: string): DsaToolExecutor {
  const normalizedBase = baseUrl.replace(/\/+$/, "");

  return {
    async executeTool(
      toolName: string,
      args: Record<string, unknown>,
    ): Promise<Record<string, unknown>> {
      let response: Response;
      try {
        response = await fetch(`${normalizedBase}/api/mcp-bridge/execute`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tool: toolName, args }),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new DsaStateError(
          "BRIDGE_UNREACHABLE",
          `Cannot reach DSA Notebook live server at ${normalizedBase}. Start DSA Notebook first with 'yarn start' (or set DSA_NOTEBOOK_URL). Underlying error: ${msg}`,
          { baseUrl: normalizedBase },
        );
      }

      let data: any;
      try {
        data = await response.json();
      } catch {
        throw new DsaStateError(
          "BRIDGE_INVALID_RESPONSE",
          `Received non-JSON response (HTTP ${response.status}) from DSA Notebook bridge at ${normalizedBase}.`,
          { status: response.status },
        );
      }

      if (!data?.ok) {
        const errInfo = data?.error || {};
        throw new DsaStateError(
          errInfo.code || "BRIDGE_ERROR",
          errInfo.message || `Bridge execution failed with HTTP ${response.status}.`,
          errInfo.details,
        );
      }

      return data.result as Record<string, unknown>;
    },
  };
}

async function resolveBridgeBaseUrl(): Promise<string> {
  if (process.env.DSA_NOTEBOOK_URL) {
    return process.env.DSA_NOTEBOOK_URL.replace(/\/+$/, "");
  }
  const candidates = ["http://localhost:3001", "http://localhost:3000"];
  for (const candidate of candidates) {
    try {
      const res = await fetch(`${candidate}/api/mcp-bridge/health`, {
        signal: AbortSignal.timeout(700),
      });
      if (res.ok) {
        return candidate;
      }
    } catch {
      // Try next port
    }
  }
  return candidates[0];
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const standalone = args.includes("--standalone");
  const baseUrl = standalone
    ? "standalone"
    : await resolveBridgeBaseUrl();

  const executor: DsaToolExecutor = standalone
    ? new DsaBridgeHub()
    : createHttpBridgeExecutor(baseUrl);

  const server = createDsaMcpServer(executor);
  const transport = new StdioServerTransport();

  await server.connect(transport);
  // eslint-disable-next-line no-console
  console.error(
    `[DSA Notebook MCP] STDIO server ready (${standalone ? "standalone mode" : `bridged to ${baseUrl}`})`,
  );
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("[DSA Notebook MCP] Fatal STDIO startup error:", err);
  process.exit(1);
});
