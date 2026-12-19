/**
 * Vite Dev & Preview Server Plugin for AI Teaching Backend and Platform Services
 *
 * Mounts:
 * 1. The /api/ai/teach and voice endpoints
 * 2. The complete SMART ZERO Platform REST API (/api/auth, /api/lessons, /api/sessions, /api/whiteboard, /api/submissions)
 * 3. The real-time WebSocket session hub (/ws) attached to the Vite HTTP server
 *
 * Provides zero-CORS, unified-origin API execution for the entire platform.
 */

import { platformRouter } from "../../../server/api/router";
import { registerAllRoutes } from "../../../server/index";
import { runMigrations } from "../../../server/db/migrator";
import { sessionHub } from "../../../server/ws/sessionHub";
import { dsaBridgeHub } from "../../../server/mcp/dsaBridgeHub";
import { createMcpHttpHandler } from "../../../server/mcp/httpTransport";

import {
  handleTeachingRequest,
  handlePlanRequest,
  handleCapabilitiesRequest,
  handleProviderInfoRequest,
  handleVoiceSynthesisRequest,
  handleVoiceHealthRequest,
  logStartupConfiguration,
} from "./server-handler";

import type { Plugin, Connect } from "vite";
import type { TeachingProvider } from "./teaching-provider";

export interface AITeachingPluginOptions {
  provider?: TeachingProvider;
}

let platformInitialized = false;

function ensurePlatformInitialized() {
  if (platformInitialized) {
    return;
  }
  try {
    runMigrations();
    registerAllRoutes();
    platformInitialized = true;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(
      "[platform-backend] Failed to initialize database or routes:",
      err,
    );
  }
}

export function platformBackendPlugin(): Plugin {
  return {
    name: "smartzero-platform-backend",
    configureServer(server) {
      ensurePlatformInitialized();

      const platformMiddleware: Connect.NextHandleFunction = (
        req,
        res,
        next,
      ) => {
        platformRouter.handle(req, res, next).catch((err) => {
          // eslint-disable-next-line no-console
          console.error("[platform-router] Unexpected error:", err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                success: false,
                error: "Internal server error",
              }),
            );
          }
        });
      };
      server.middlewares.use(platformMiddleware);

      if (server.httpServer) {
        if ("requestTimeout" in server.httpServer) {
          (server.httpServer as any).requestTimeout = 300000;
        }
        if ("keepAliveTimeout" in server.httpServer) {
          (server.httpServer as any).keepAliveTimeout = 300000;
        }
        sessionHub.attach(server.httpServer);
        dsaBridgeHub.attach(server.httpServer);
      }
    },
    configurePreviewServer(server) {
      ensurePlatformInitialized();

      const platformMiddleware: Connect.NextHandleFunction = (
        req,
        res,
        next,
      ) => {
        platformRouter.handle(req, res, next).catch((err) => {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                success: false,
                error: "Internal server error",
              }),
            );
          }
        });
      };
      server.middlewares.use(platformMiddleware);

      if (server.httpServer) {
        if ("requestTimeout" in server.httpServer) {
          (server.httpServer as any).requestTimeout = 300000;
        }
        if ("keepAliveTimeout" in server.httpServer) {
          (server.httpServer as any).keepAliveTimeout = 300000;
        }
        sessionHub.attach(server.httpServer);
        dsaBridgeHub.attach(server.httpServer);
      }
    },
  };
}

export function aiTeachingBackendPlugin(
  options?: AITeachingPluginOptions,
): Plugin {
  if (typeof process !== "undefined") {
    process.on("unhandledRejection", (reason) => {
      // eslint-disable-next-line no-console
      console.error("[COGNORA][UNHANDLED_REJECTION]", reason);
    });
    process.on("uncaughtException", (err) => {
      // eslint-disable-next-line no-console
      console.error("[COGNORA][UNCAUGHT_EXCEPTION]", err);
    });
  }

  ensurePlatformInitialized();
  const handleMcpHttp = createMcpHttpHandler(dsaBridgeHub);

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url ? req.url.split("?")[0] : "";
    if (url === "/mcp") {
      handleMcpHttp(req, res).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[dsa-notebook-mcp] HTTP error:", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Internal MCP error." }));
        }
      });
      return;
    }

    if (url.startsWith("/api/mcp-bridge")) {
      dsaBridgeHub.handleBridgeHttp(req, res).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[dsa-notebook-mcp] Bridge error:", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: false, error: { code: "BRIDGE_ERROR", message: "Internal bridge error." } }));
        }
      });
      return;
    }

    if (url === "/api/ai/teach") {
      handleTeachingRequest(req, res, { provider: options?.provider }).catch(
        (err) => {
          // eslint-disable-next-line no-console
          console.error("[ai-teaching-backend] Unhandled error:", err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Internal server error." }));
          }
        },
      );
      return;
    }

    if (url === "/api/ai/plan") {
      handlePlanRequest(req, res, { provider: options?.provider }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[ai-teaching-backend] Plan endpoint error:", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Internal server error" }));
        }
      });
      return;
    }

    if (url === "/api/ai/capabilities") {
      handleCapabilitiesRequest(req, res);
      return;
    }

    if (url === "/api/ai/provider-info") {
      handleProviderInfoRequest(req, res, { provider: options?.provider });
      return;
    }

    if (url === "/api/voice/synthesize" || url === "/api/ai/voice/synthesize") {
      handleVoiceSynthesisRequest(req, res).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[ai-teaching-backend] Voice synthesis error:", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Internal server error." }));
        }
      });
      return;
    }

    if (url === "/api/voice/health" || url === "/api/ai/voice/health") {
      handleVoiceHealthRequest(req, res).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[ai-teaching-backend] Voice health error:", err);
        if (!res.headersSent) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ status: "unavailable", modelReady: false }));
        }
      });
      return;
    }

    // Pass any other /api/* requests to platformRouter
    if (url.startsWith("/api/")) {
      platformRouter.handle(req, res, next).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[platform-router] Unexpected error:", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({ success: false, error: "Internal server error" }),
          );
        }
      });
      return;
    }

    next();
  };

  return {
    name: "ai-teaching-backend",
    configureServer(server) {
      logStartupConfiguration();
      ensurePlatformInitialized();
      server.middlewares.use(middleware);

      if (server.httpServer) {
        if ("requestTimeout" in server.httpServer) {
          (server.httpServer as any).requestTimeout = 300000;
        }
        if ("keepAliveTimeout" in server.httpServer) {
          (server.httpServer as any).keepAliveTimeout = 300000;
        }
        sessionHub.attach(server.httpServer);
        dsaBridgeHub.attach(server.httpServer);
      }
    },
    configurePreviewServer(server) {
      logStartupConfiguration();
      ensurePlatformInitialized();
      server.middlewares.use(middleware);

      if (server.httpServer) {
        if ("requestTimeout" in server.httpServer) {
          (server.httpServer as any).requestTimeout = 300000;
        }
        if ("keepAliveTimeout" in server.httpServer) {
          (server.httpServer as any).keepAliveTimeout = 300000;
        }
        sessionHub.attach(server.httpServer);
        dsaBridgeHub.attach(server.httpServer);
      }
    },
  };
}
