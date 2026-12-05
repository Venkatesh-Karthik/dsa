/**
 * SMART ZERO Platform — Typed Live Session API Client
 */

import type { ClassroomMode } from "../../../../server/types/ws";
import { resolveApiUrl } from "./urlResolver";

export type SessionStatus = "waiting" | "active" | "paused" | "ended";

export interface SessionInfo {
  id: string;
  code: string;
  joinCode?: string;
  teacherId: string;
  hostTeacherId?: string;
  lessonId?: string;
  title: string;
  status: SessionStatus;
  mode: ClassroomMode;
  isPaused: boolean;
  allowStudentDraw: boolean;
  allowStudentChat: boolean;
  whiteboardSceneId?: string;
  activeActivityId?: string;
  settings: Record<string, any>;
  startedAt: number;
  endedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SessionParticipant {
  id: string;
  sessionId: string;
  userId: string;
  displayName: string;
  role: "teacher" | "student" | "co_host";
  canDraw: boolean;
  isMuted: boolean;
  isLocked: boolean;
  handRaised: boolean;
  connectedAt: string;
  lastSeenAt: string;
}

export interface CreateSessionPayload {
  title: string;
  lessonId?: string;
  initialMode?: ClassroomMode;
  allowStudentDraw?: boolean;
  allowStudentChat?: boolean;
  settings?: Record<string, any>;
}

export interface UpdateParticipantPermissionsPayload {
  studentId: string;
  canDraw?: boolean;
  isMuted?: boolean;
  isLocked?: boolean;
  handRaised?: boolean;
}

export class SessionApiError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code = "API_ERROR", statusCode = 400) {
    super(message);
    this.name = "SessionApiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  let json: any;
  try {
    json = await res.json();
  } catch {
    throw new SessionApiError(`Invalid JSON from server`, "PARSE_ERROR", res.status);
  }

  if (!res.ok || json.success === false) {
    const errorMsg = json?.error?.message || `HTTP ${res.status}: ${res.statusText}`;
    const errorCode = json?.error?.code || "API_ERROR";
    throw new SessionApiError(errorMsg, errorCode, res.status);
  }

  return (json.data !== undefined ? json.data : json) as T;
}

export const sessionApi = {
  async createSession(
    payload: CreateSessionPayload,
    token?: string,
    baseUrl = "",
  ): Promise<SessionInfo> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl("/api/sessions", baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    return handleResponse<SessionInfo>(res);
  },

  async getSession(id: string, token?: string, baseUrl = ""): Promise<SessionInfo> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(id)}`, baseUrl), { headers });
    return handleResponse<SessionInfo>(res);
  },

  async getSessionByCode(joinCode: string, baseUrl = ""): Promise<SessionInfo> {
    const res = await fetch(resolveApiUrl(`/api/sessions/code/${encodeURIComponent(joinCode)}`, baseUrl));
    return handleResponse<SessionInfo>(res);
  },

  async setSessionMode(
    id: string,
    mode: ClassroomMode,
    token?: string,
    baseUrl = "",
  ): Promise<SessionInfo> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(id)}/mode`, baseUrl), {
      method: "PATCH",
      headers,
      body: JSON.stringify({ mode }),
    });
    return handleResponse<SessionInfo>(res);
  },

  async pauseSession(id: string, token?: string, baseUrl = ""): Promise<SessionInfo> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(id)}/pause`, baseUrl), {
      method: "POST",
      headers,
    });
    return handleResponse<SessionInfo>(res);
  },

  async resumeSession(id: string, token?: string, baseUrl = ""): Promise<SessionInfo> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(id)}/resume`, baseUrl), {
      method: "POST",
      headers,
    });
    return handleResponse<SessionInfo>(res);
  },

  async endSession(id: string, token?: string, baseUrl = ""): Promise<SessionInfo> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(id)}/end`, baseUrl), {
      method: "POST",
      headers,
    });
    return handleResponse<SessionInfo>(res);
  },

  async getParticipants(
    id: string,
    token?: string,
    baseUrl = "",
  ): Promise<SessionParticipant[]> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(id)}/participants`, baseUrl), {
      headers,
    });
    return handleResponse<SessionParticipant[]>(res);
  },

  async setStudentPermissions(
    sessionId: string,
    payload: UpdateParticipantPermissionsPayload,
    token?: string,
    baseUrl = "",
  ): Promise<SessionParticipant> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(
      resolveApiUrl(`/api/sessions/${encodeURIComponent(sessionId)}/permissions`, baseUrl),
      {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      },
    );
    return handleResponse<SessionParticipant>(res);
  },

  async joinParticipant(
    sessionId: string,
    displayName: string,
    token?: string,
    baseUrl = "",
  ): Promise<SessionParticipant> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(sessionId)}/join`, baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify({ displayName }),
    });
    return handleResponse<SessionParticipant>(res);
  },

  async joinSession(
    code: string,
    displayName: string,
    baseUrl = "",
  ): Promise<{
    sessionId: string;
    studentId: string;
    token: string;
    user: any;
    session: SessionInfo;
  }> {
    const res = await fetch(resolveApiUrl("/api/auth/guest-join", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionCode: code, name: displayName }),
    });
    const result = await handleResponse<{
      token: string;
      user: any;
      session: SessionInfo;
    }>(res);
    return {
      sessionId: result.session.id,
      studentId: result.user.id,
      token: result.token,
      user: result.user,
      session: result.session,
    };
  },
};
