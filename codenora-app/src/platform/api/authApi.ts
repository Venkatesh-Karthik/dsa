/**
 * SMART ZERO Platform — Typed Auth API Client
 */

import { resolveApiUrl } from "./urlResolver";

export interface UserProfile {
  id: string;
  email?: string;
  name: string;
  username?: string;
  role: "teacher" | "student" | "personal" | "admin";
  isGuest: boolean;
  avatarUrl?: string;
  metadata?: Record<string, any>;
  createdAt?: number;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  expiresAt: number;
}

export interface GuestJoinResult extends AuthResponse {
  session: any;
  participant?: any;
}

export interface RegisterPayload {
  email: string;
  username?: string;
  password: string;
  name: string;
  role?: "teacher" | "student" | "personal" | "admin";
  avatarUrl?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface GuestJoinPayload {
  name: string;
  sessionCode: string;
}

export class AuthApiError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code = "AUTH_ERROR", statusCode = 400) {
    super(message);
    this.name = "AuthApiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  let json: any;
  try {
    json = await res.json();
  } catch {
    throw new AuthApiError("Invalid JSON from server", "PARSE_ERROR", res.status);
  }

  if (!res.ok || json.success === false) {
    const errorMsg = json?.error?.message || `HTTP ${res.status}: ${res.statusText}`;
    const errorCode = json?.error?.code || "AUTH_ERROR";
    throw new AuthApiError(errorMsg, errorCode, res.status);
  }

  return (json.data !== undefined ? json.data : json) as T;
}

export const authApi = {
  async register(payload: RegisterPayload, baseUrl = ""): Promise<AuthResponse> {
    const body = {
      role: "student",
      ...payload,
    };
    const res = await fetch(resolveApiUrl("/api/auth/register", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return handleResponse<AuthResponse>(res);
  },

  async login(payload: LoginPayload, baseUrl = ""): Promise<AuthResponse> {
    const res = await fetch(resolveApiUrl("/api/auth/login", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return handleResponse<AuthResponse>(res);
  },

  async guestJoin(payload: GuestJoinPayload, baseUrl = ""): Promise<GuestJoinResult> {
    const res = await fetch(resolveApiUrl("/api/auth/guest-join", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return handleResponse<GuestJoinResult>(res);
  },

  async getMe(token: string, baseUrl = ""): Promise<UserProfile> {
    const res = await fetch(resolveApiUrl("/api/auth/me", baseUrl), {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse<UserProfile>(res);
  },

  async getCurrentUser(token: string, baseUrl = ""): Promise<UserProfile> {
    return this.getMe(token, baseUrl);
  },

  async logout(token?: string, baseUrl = ""): Promise<{ loggedOut: boolean }> {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(resolveApiUrl("/api/auth/logout", baseUrl), {
      method: "POST",
      headers,
    });
    return handleResponse<{ loggedOut: boolean }>(res);
  },
};
