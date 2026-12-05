import { CONTRACT_VERSIONS } from "../architecture/versions";
import type { GenerationSessionState } from "./types";

export const PROGRESSIVE_GEN_SESSION_STORAGE_KEY =
  "smart_zero_progressive_gen_session_v1";

export const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function serializeGenerationSession(
  session: GenerationSessionState,
): string {
  return JSON.stringify({
    ...session,
    schemaVersion: CONTRACT_VERSIONS.PROGRESSIVE_SESSION,
  });
}

export function validateRestoredGenerationSession(
  raw: unknown,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_SESSION_TTL_MS,
): { valid: boolean; session: GenerationSessionState | null; reason?: string; migrated?: boolean } {
  if (!raw || typeof raw !== "object") {
    return { valid: false, session: null, reason: "Payload is not an object" };
  }

  const candidate = raw as Partial<GenerationSessionState>;
  if (candidate.schemaVersion !== 1 && candidate.schemaVersion !== 2) {
    return {
      valid: false,
      session: null,
      reason: `Unsupported schemaVersion: ${String(candidate.schemaVersion)}`,
    };
  }

  if (
    typeof candidate.sessionId !== "string" ||
    !candidate.sessionId ||
    typeof candidate.originalPrompt !== "string" ||
    !candidate.workload ||
    !Array.isArray(candidate.units) ||
    !Array.isArray(candidate.completedUnitIds) ||
    !candidate.stagedLesson ||
    !Array.isArray(candidate.stagedLesson.mergedInitialScene) ||
    !Array.isArray(candidate.stagedLesson.mergedTransformations)
  ) {
    return {
      valid: false,
      session: null,
      reason: "Missing required progressive generation session fields",
    };
  }

  if (
    typeof candidate.updatedAt === "number" &&
    nowMs - candidate.updatedAt > ttlMs
  ) {
    return {
      valid: false,
      session: null,
      reason: "Generation session expired",
    };
  }

  return {
    valid: true,
    session: candidate as GenerationSessionState,
  };
}

export function saveGenerationSession(
  win: Window | null | undefined,
  session: GenerationSessionState,
): boolean {
  if (!win?.localStorage) return false;
  try {
    win.localStorage.setItem(
      PROGRESSIVE_GEN_SESSION_STORAGE_KEY,
      serializeGenerationSession({
        ...session,
        updatedAt: Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function loadGenerationSession(
  win: Window | null | undefined,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_SESSION_TTL_MS,
): { valid: boolean; session: GenerationSessionState | null; reason?: string } | null {
  if (!win?.localStorage) return null;
  try {
    const raw = win.localStorage.getItem(PROGRESSIVE_GEN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const res = validateRestoredGenerationSession(parsed, nowMs, ttlMs);
    if (!res.valid) {
      clearGenerationSession(win);
    }
    return res;
  } catch {
    clearGenerationSession(win);
    return { valid: false, session: null, reason: "Corrupted JSON payload" };
  }
}

export function clearGenerationSession(win: Window | null | undefined): void {
  if (!win?.localStorage) return;
  try {
    win.localStorage.removeItem(PROGRESSIVE_GEN_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isSessionResumable(
  session: GenerationSessionState | null | undefined,
): boolean {
  if (!session) return false;
  if (session.status === "COMPLETED") return false;
  if (session.units.length === 0) return false;
  return session.completedUnitIds.length < session.units.length;
}
