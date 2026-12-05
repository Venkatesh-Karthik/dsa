/**
 * SMART ZERO Platform — Typed Student Submissions & Grading API Client
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import { resolveApiUrl } from "./urlResolver";

export type SubmissionStatus = "draft" | "submitted" | "reviewed" | "graded";

export interface SubmissionData {
  id: string;
  sessionId: string;
  activityId: string | null;
  studentId: string;
  studentName?: string;
  status: SubmissionStatus;
  contentElements: ExcalidrawElement[];
  contentAppState: Record<string, any> | null;
  studentNotes: string | null;
  grade: number | null;
  teacherFeedback: string | null;
  teacherAnnotationElements: ExcalidrawElement[] | null;
  submittedAt: string;
  gradedAt: string | null;
  gradedBy: string | null;
}

export type SubmissionRecord = SubmissionData;

export interface CreateSubmissionPayload {
  sessionId: string;
  activityId?: string | null;
  contentElements?: readonly ExcalidrawElement[];
  contentAppState?: Record<string, any>;
  studentNotes?: string;
  studentId?: string;
  studentName?: string;
  sceneData?: string;
  reflectionText?: string;
}


export interface GradeSubmissionPayload {
  grade?: number;
  teacherFeedback?: string;
  teacherAnnotationElements?: readonly ExcalidrawElement[];
}

export class SubmissionApiError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code = "API_ERROR", statusCode = 400) {
    super(message);
    this.name = "SubmissionApiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  let json: any;
  try {
    json = await res.json();
  } catch {
    throw new SubmissionApiError(`Invalid JSON from server`, "PARSE_ERROR", res.status);
  }

  if (!res.ok || json.success === false) {
    const errorMsg = json?.error?.message || `HTTP ${res.status}: ${res.statusText}`;
    const errorCode = json?.error?.code || "API_ERROR";
    throw new SubmissionApiError(errorMsg, errorCode, res.status);
  }

  return (json.data !== undefined ? json.data : json) as T;
}

export const submissionApi = {
  async createSubmission(
    payload: CreateSubmissionPayload,
    token?: string,
    baseUrl = "",
  ): Promise<SubmissionData> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const contentElements =
      payload.contentElements ||
      (payload.sceneData ? JSON.parse(payload.sceneData) : []);
    const studentNotes = payload.studentNotes || payload.reflectionText;
    const body = {
      ...payload,
      contentElements,
      studentNotes,
    };
    const res = await fetch(resolveApiUrl("/api/submissions", baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    return handleResponse<SubmissionData>(res);
  },


  async getSubmissionsBySession(
    sessionId: string,
    token?: string,
    baseUrl = "",
  ): Promise<SubmissionData[]> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(
      resolveApiUrl(`/api/submissions/session/${encodeURIComponent(sessionId)}`, baseUrl),
      { headers },
    );
    return handleResponse<SubmissionData[]>(res);
  },

  async getSubmissions(
    sessionId: string,
    activityId?: string,
    token?: string,
    baseUrl = "",
  ): Promise<SubmissionData[]> {
    const subs = await this.getSubmissionsBySession(sessionId, token, baseUrl);
    if (activityId) {
      return subs.filter((s) => s.activityId === activityId);
    }
    return subs;
  },

  async getSubmissionsByStudent(
    studentId: string,
    token?: string,
    baseUrl = "",
  ): Promise<SubmissionData[]> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(
      resolveApiUrl(`/api/submissions/student/${encodeURIComponent(studentId)}`, baseUrl),
      { headers },
    );
    return handleResponse<SubmissionData[]>(res);
  },

  async getSubmission(
    id: string,
    token?: string,
    baseUrl = "",
  ): Promise<SubmissionData> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/submissions/${encodeURIComponent(id)}`, baseUrl), {
      headers,
    });
    return handleResponse<SubmissionData>(res);
  },

  async gradeSubmission(
    id: string,
    payload: GradeSubmissionPayload,
    token?: string,
    baseUrl = "",
  ): Promise<SubmissionData> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl(`/api/submissions/${encodeURIComponent(id)}/grade`, baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    return handleResponse<SubmissionData>(res);
  },
};
