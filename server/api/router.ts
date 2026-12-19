/**
 * SMART ZERO Platform — Connect / Node Unified REST API Router
 *
 * Provides a lightweight, zero-dependency router that can mount into
 * Vite's Connect middleware pipeline as well as standalone Node http.Server.
 */

import { authService } from "../services/auth";

import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  HttpMethod,
  RequestContext,
  RouteDefinition,
  RouteHandler,
  UserRole,
} from "../types/api";

// Maximum request body size: 10 MB (supports large whiteboard scene exports & asset payloads)
const MAX_BODY_SIZE = 10 * 1024 * 1024;

export class HttpError extends Error {
  public statusCode: number;
  public code: string;

  constructor(message: string, statusCode = 500, code = "INTERNAL_ERROR") {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ApiRouter {
  private routes: RouteDefinition[] = [];

  public register(
    method: HttpMethod,
    pathPattern: string,
    handler: RouteHandler,
    options?: { requireAuth?: boolean; allowedRoles?: UserRole[] },
  ): void {
    const paramNames: string[] = [];
    // Convert path with :param into RegExp, e.g. /api/lessons/:id -> /^\/api\/lessons\/([^/]+)$/
    const regexPath = pathPattern
      .replace(/:([a-zA-Z0-9_]+)/g, (_, paramName) => {
        paramNames.push(paramName);
        return "([^/]+)";
      })
      .replace(/\//g, "\\/");

    const pattern = new RegExp(`^${regexPath}$`);

    this.routes.push({
      method,
      pattern,
      paramNames,
      handler,
      requireAuth: options?.requireAuth ?? false,
      allowedRoles: options?.allowedRoles,
    });
  }

  public get(
    path: string,
    handler: RouteHandler,
    options?: { requireAuth?: boolean; allowedRoles?: UserRole[] },
  ) {
    this.register("GET", path, handler, options);
  }

  public post(
    path: string,
    handler: RouteHandler,
    options?: { requireAuth?: boolean; allowedRoles?: UserRole[] },
  ) {
    this.register("POST", path, handler, options);
  }

  public put(
    path: string,
    handler: RouteHandler,
    options?: { requireAuth?: boolean; allowedRoles?: UserRole[] },
  ) {
    this.register("PUT", path, handler, options);
  }

  public patch(
    path: string,
    handler: RouteHandler,
    options?: { requireAuth?: boolean; allowedRoles?: UserRole[] },
  ) {
    this.register("PATCH", path, handler, options);
  }

  public delete(
    path: string,
    handler: RouteHandler,
    options?: { requireAuth?: boolean; allowedRoles?: UserRole[] },
  ) {
    this.register("DELETE", path, handler, options);
  }

  /**
   * Main request handler. Returns true if request was handled, false if passed through (for next() in Connect).
   */
  public async handle(
    req: IncomingMessage,
    res: ServerResponse,
    next?: () => void,
  ): Promise<boolean> {
    const rawUrl = req.url || "/";
    const [pathPart, queryPart] = rawUrl.split("?");

    // Only process routes starting with /api/ (except /api/ai/, /api/voice/, and /api/mcp-bridge/ which are handled separately)
    if (
      !pathPart.startsWith("/api/") ||
      pathPart.startsWith("/api/ai/") ||
      pathPart.startsWith("/api/voice/") ||
      pathPart.startsWith("/api/mcp-bridge/")
    ) {
      if (next) {
        next();
        return false;
      }
      return false;
    }

    const method = (req.method?.toUpperCase() || "GET") as HttpMethod;

    // Handle CORS preflight
    if (method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization",
      );
      res.statusCode = 204;
      res.end();
      return true;
    }

    // Match route
    let matchedRoute: RouteDefinition | null = null;
    const pathParams: Record<string, string> = {};

    for (const route of this.routes) {
      if (route.method !== method) {
        continue;
      }
      const match = pathPart.match(route.pattern);
      if (match) {
        matchedRoute = route;
        route.paramNames.forEach((name, index) => {
          pathParams[name] = decodeURIComponent(match[index + 1]);
        });
        break;
      }
    }

    if (!matchedRoute) {
      this.sendError(
        res,
        404,
        `Endpoint ${method} ${pathPart} not found`,
        "NOT_FOUND",
      );
      return true;
    }

    // Parse Query Params
    const queryParams: Record<string, string> = {};
    if (queryPart) {
      const searchParams = new URLSearchParams(queryPart);
      searchParams.forEach((val, key) => {
        queryParams[key] = val;
      });
    }

    // Parse JSON Body
    let body: any = {};
    if (["POST", "PUT", "PATCH"].includes(method)) {
      try {
        body = await this.parseJsonBody(req);
      } catch (err: any) {
        if (err.message === "PAYLOAD_TOO_LARGE") {
          this.sendError(
            res,
            413,
            "Request body exceeds maximum size limit (10MB)",
            "PAYLOAD_TOO_LARGE",
          );
          return true;
        }
        this.sendError(
          res,
          400,
          "Invalid JSON payload in request body",
          "INVALID_JSON",
        );
        return true;
      }
    }

    // Extract Bearer Token & Authenticate User
    const authHeader = req.headers.authorization;
    let user: any = null;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      try {
        user = authService.verifyToken(token);
      } catch {
        user = null;
      }
    }

    // Enforce Authentication
    if (matchedRoute.requireAuth && !user) {
      this.sendError(
        res,
        401,
        "Authentication token required or expired",
        "UNAUTHORIZED",
      );
      return true;
    }

    // Enforce Role Permissions
    if (matchedRoute.allowedRoles && matchedRoute.allowedRoles.length > 0) {
      if (!user || !matchedRoute.allowedRoles.includes(user.role)) {
        this.sendError(
          res,
          403,
          `Access forbidden: required role ${matchedRoute.allowedRoles.join(
            " or ",
          )}, but got ${user?.role || "anonymous"}`,
          "FORBIDDEN",
        );
        return true;
      }
    }

    // Execute Route Handler
    const ctx: RequestContext = {
      req,
      res,
      method,
      pathname: pathPart,
      queryParams,
      pathParams,
      body,
      user,
    };

    try {
      const result = await matchedRoute.handler(ctx);
      if (!res.writableEnded) {
        this.sendJson(res, 200, { success: true, data: result });
      }
      return true;
    } catch (error: any) {
      const statusCode = error.statusCode || error.status || 500;
      const message = error.message || "Internal server error";
      const code = error.code || "INTERNAL_ERROR";
      this.sendError(res, statusCode, message, code, error.details);
      return true;
    }
  }

  private parseJsonBody(req: IncomingMessage): Promise<any> {
    return new Promise((resolve, reject) => {
      let raw = "";
      let bytes = 0;

      req.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_BODY_SIZE) {
          reject(new Error("PAYLOAD_TOO_LARGE"));
          req.destroy();
          return;
        }
        raw += chunk.toString("utf-8");
      });

      req.on("end", () => {
        if (!raw || raw.trim().length === 0) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(raw));
        } catch {
          reject(new Error("INVALID_JSON"));
        }
      });

      req.on("error", (err) => reject(err));
    });
  }

  public sendJson(
    res: ServerResponse,
    statusCode: number,
    data: unknown,
  ): void {
    if (res.writableEnded) {
      return;
    }
    const body = JSON.stringify(data);
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Length", Buffer.byteLength(body));
    res.end(body);
  }

  public sendError(
    res: ServerResponse,
    statusCode: number,
    error: string,
    code?: string,
    details?: unknown,
  ): void {
    if (res.writableEnded) {
      return;
    }
    const payload = {
      success: false,
      error,
      code,
      details,
    };
    this.sendJson(res, statusCode, payload);
  }
}

export const platformRouter = new ApiRouter();
