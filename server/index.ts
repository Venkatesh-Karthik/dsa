/**
 * SMART ZERO Platform — Standalone Server Entry Point
 *
 * Runs standalone HTTP and WebSocket servers for headless testing and production.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";

import { platformRouter } from "./api/router";
import { registerAuthRoutes } from "./api/routes/authRoutes";
import { registerLessonRoutes } from "./api/routes/lessonRoutes";
import { registerSessionRoutes } from "./api/routes/sessionRoutes";
import { registerWhiteboardRoutes } from "./api/routes/whiteboardRoutes";
import { registerSubmissionRoutes } from "./api/routes/submissionRoutes";
import { sessionHub } from "./ws/sessionHub";
import { dsaBridgeHub, type DsaBridgeHub } from "./mcp/dsaBridgeHub";
import { createMcpHttpHandler } from "./mcp/httpTransport";
import { handleAiHttpRoute } from "../codenora-app/ai/backend/server-handler";
import { runMigrations } from "./db/migrator";
import { getDatabase, resetDefaultDatabase } from "./db/connection";

export interface ServerOptions {
  port?: number;
  staticDir?: string;
  dbPath?: string;
  dsaHub?: DsaBridgeHub;
}

let routesRegistered = false;

export function registerAllRoutes(): void {
  if (routesRegistered) {
    return;
  }
  registerAuthRoutes(platformRouter);
  registerLessonRoutes(platformRouter);
  registerSessionRoutes(platformRouter);
  registerWhiteboardRoutes(platformRouter);
  registerSubmissionRoutes(platformRouter);
  routesRegistered = true;
}

export function createStandaloneServer(options?: ServerOptions) {
  if (options?.dbPath) {
    process.env.DATABASE_PATH = options.dbPath;
    resetDefaultDatabase();
  }
  const dbInstance = getDatabase();

  // 1. Run migrations on active singleton database
  runMigrations(dbInstance);

  // 2. Register API routes
  registerAllRoutes();

  const staticDir =
    options?.staticDir || path.resolve(__dirname, "../codenora-app/build");
  const activeDsaHub = options?.dsaHub || dsaBridgeHub;
  const handleMcpHttp = createMcpHttpHandler(activeDsaHub);

  // 3. Create HTTP Server
  const server = http.createServer(async (req, res) => {
    // -1. Handle Streamable HTTP MCP (/mcp) and STDIO-to-Browser Bridge (/api/mcp-bridge/*)
    const handledMcp = await handleMcpHttp(req, res);
    if (handledMcp) {
      return;
    }
    const handledBridge = await activeDsaHub.handleBridgeHttp(req, res);
    if (handledBridge) {
      return;
    }

    // 0. Handle AI teaching, blueprint planning, capability manifest & voice routes
    const handledAi = await handleAiHttpRoute(req, res);
    if (handledAi) {
      return;
    }

    // A. Attempt API route handling
    const handled = await platformRouter.handle(req, res);
    if (handled) {
      return;
    }

    // B. Static file serving in production
    if (fs.existsSync(staticDir)) {
      let reqPath = req.url?.split("?")[0] || "/";
      if (reqPath === "/") {
        reqPath = "/index.html";
      }
      let filePath = path.join(staticDir, reqPath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(staticDir, "index.html"); // SPA client routing fallback
      }

      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
          ".html": "text/html",
          ".js": "application/javascript",
          ".css": "text/css",
          ".json": "application/json",
          ".png": "image/png",
          ".svg": "image/svg+xml",
          ".woff2": "font/woff2",
        };
        res.statusCode = 200;
        res.setHeader(
          "Content-Type",
          mimeTypes[ext] || "application/octet-stream",
        );
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    // C. 404 Fallback
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ success: false, error: "Not found" }));
  });

  // 4. Attach WebSocket Servers (/ws classroom hub + /ws/mcp DSA Notebook live bridge)
  sessionHub.attach(server);
  activeDsaHub.attach(server);

  return {
    server,
    sessionHub,
    dsaHub: activeDsaHub,
    listen: (
      port = options?.port || 3000,
    ): Promise<{ port: number; close: () => Promise<void> }> => {
      return new Promise((resolve) => {
        server.listen(port, () => {
          const addr = server.address();
          const actualPort =
            typeof addr === "object" && addr ? addr.port : port;
          resolve({
            port: actualPort,
            close: () =>
              new Promise<void>((resClose) => {
                sessionHub.close();
                if (options?.dsaHub) {
                  activeDsaHub.close();
                }
                server.close(() => resClose());
              }),
          });
        });
      });
    },
  };
}

// Direct CLI boot
if (
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("server/index.ts") ||
    process.argv[1].endsWith("server\\index.ts"))
) {
  const PORT = Number(process.env.PORT || 3000);
  const standalone = createStandaloneServer();
  standalone.listen(PORT).then(({ port }) => {
    // eslint-disable-next-line no-console
    console.log(
      `[SMART ZERO] Server & WebSocket Hub running at http://localhost:${port}`,
    );
  });
}
