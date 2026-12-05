import type { IncomingMessage, ServerResponse } from "node:http";

export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "OPTIONS";

export type UserRole = "teacher" | "student" | "personal" | "admin";

export interface AuthenticatedUser {
  id: string;
  email?: string;
  name: string;
  role: UserRole;
  isGuest: boolean;
  sessionId?: string; // Present for guest students scoped to a specific room
  createdAt: number;
}

export interface RequestContext {
  req: IncomingMessage;
  res: ServerResponse;
  method: HttpMethod;
  pathname: string;
  queryParams: Record<string, string>;
  pathParams: Record<string, string>;
  body: any;
  user: AuthenticatedUser | null;
}

export type RouteHandler = (ctx: RequestContext) => Promise<any> | any;

export interface RouteDefinition {
  method: HttpMethod;
  pattern: RegExp;
  paramNames: string[];
  handler: RouteHandler;
  requireAuth?: boolean;
  allowedRoles?: UserRole[];
}

export interface ApiResponse<T = unknown> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: string;
  code?: string;
  details?: unknown;
}
