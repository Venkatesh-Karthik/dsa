/**
 * SMART ZERO Platform — Classroom Session Lifecycle & Access Control Service
 *
 * Implements:
 * - 6-character collision-resistant room codes (XXX-XXX) with unambiguous 30-char alphabet
 * - Normalization of user-entered room codes
 * - Full session lifecycle state machine (create, start, pause, resume, end)
 * - Dynamic access control resolving effective whiteboard permissions by mode
 * - Per-participant draw, lock, and moderation permission management
 */

import crypto from "node:crypto";

import { type DatabaseService, getDatabase } from "../db/connection";

import type { UserRole, UserProfile } from "./auth";

export type ClassroomMode =
  | "lecture"
  | "collaborative"
  | "independent"
  | "review";
export type SessionStatus = "waiting" | "active" | "paused" | "ended";

export interface SessionInfo {
  id: string;
  code: string; // 6-digit room code, e.g. "ABC-123"
  joinCode?: string; // Alias for code
  teacherId: string; // host_teacher_id
  hostTeacherId?: string; // Alias for teacherId
  lessonId?: string; // linked lesson id if applicable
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

export interface SessionPermissions {
  canDraw: boolean;
  canViewOthers: boolean;
  toolWhitelist?: string[];
  isLocked: boolean;
  canModerate: boolean;
}

export interface CreateSessionInput {
  title: string;
  teacherId?: string;
  lessonId?: string;
  initialMode?: ClassroomMode;
  allowStudentDraw?: boolean;
  allowStudentChat?: boolean;
  settings?: Record<string, any>;
}

export interface UpdateParticipantPermissionsInput {
  canDraw?: boolean;
  isMuted?: boolean;
  isLocked?: boolean;
  handRaised?: boolean;
}

// Unambiguous 30-character alphabet (omitting 0, O, 1, I, L)
export const ROOM_CODE_CHARSET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/**
 * Generates a candidate 6-character room code formatted as XXX-XXX.
 */
export function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    const idx = crypto.randomInt(0, ROOM_CODE_CHARSET.length);
    code += ROOM_CODE_CHARSET[idx];
    if (i === 2) {
      code += "-";
    }
  }
  return code;
}

/**
 * Normalizes user-entered room codes: uppercases, strips illegal characters,
 * and formats into canonical XXX-XXX representation.
 */
export function normalizeRoomCode(input: string): string {
  if (!input || typeof input !== "string") {
    return "";
  }
  const cleaned = input
    .toUpperCase()
    .replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
  if (cleaned.length === 6) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  }
  return cleaned;
}

/**
 * Generates a collision-resistant room code not currently used by any active session.
 */
export function generateUniqueRoomCode(
  db: DatabaseService,
  maxAttempts = 10,
): string {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const code = generateRoomCode();
    const existing = db.get<{ id: string }>(
      "SELECT id FROM sessions WHERE join_code = ? AND status != 'ended'",
      [code],
    );
    if (!existing) {
      return code;
    }
  }
  throw new Error("Unable to allocate unique room code after maximum retries");
}

export class SessionService {
  private _db?: DatabaseService;

  constructor(db?: DatabaseService) {
    this._db = db;
  }

  private get db(): DatabaseService {
    return this._db || getDatabase();
  }

  /**
   * Helper to map raw database session row to strongly-typed SessionInfo.
   */
  private mapSessionRow(row: any): SessionInfo {
    const code = row.join_code;
    const teacherId = row.host_teacher_id;
    return {
      id: row.id,
      code,
      joinCode: code,
      teacherId,
      hostTeacherId: teacherId,
      lessonId: row.lesson_id || undefined,
      title: row.title,
      status: row.status,
      mode: row.mode,
      isPaused: row.status === "paused",
      allowStudentDraw: Boolean(row.allow_student_draw),
      allowStudentChat: Boolean(row.allow_student_chat),
      settings:
        typeof row.settings === "string"
          ? JSON.parse(row.settings || "{}")
          : row.settings || {},
      startedAt: new Date(row.started_at).getTime(),
      endedAt: row.ended_at ? new Date(row.ended_at).getTime() : undefined,
      createdAt: new Date(row.created_at).getTime(),
      updatedAt: new Date(row.updated_at).getTime(),
    };
  }

  /**
   * Helper to map raw participant row to SessionParticipant.
   */
  private mapParticipantRow(row: any): SessionParticipant {
    return {
      id: row.id,
      sessionId: row.session_id,
      userId: row.user_id,
      displayName: row.display_name,
      role: row.role,
      canDraw: Boolean(row.can_draw),
      isMuted: Boolean(row.is_muted),
      isLocked: Boolean(row.is_locked),
      handRaised: Boolean(row.hand_raised),
      connectedAt: row.connected_at,
      lastSeenAt: row.last_seen_at,
    };
  }

  // --------------------------------------------------------------------------
  // Session Lifecycle
  // --------------------------------------------------------------------------

  /**
   * Creates a new classroom session and registers the host teacher as participant.
   * Supports either createSession(input) or createSession(teacherId, input).
   */
  public createSession(
    teacherIdOrInput: string | CreateSessionInput,
    inputOverrides?: Partial<CreateSessionInput>,
  ): SessionInfo {
    let input: CreateSessionInput;
    if (typeof teacherIdOrInput === "string") {
      input = {
        title: inputOverrides?.title || "Classroom Session",
        teacherId: teacherIdOrInput,
        lessonId: inputOverrides?.lessonId,
        initialMode: inputOverrides?.initialMode,
        allowStudentDraw: inputOverrides?.allowStudentDraw,
        allowStudentChat: inputOverrides?.allowStudentChat,
        settings: inputOverrides?.settings,
      };
    } else {
      input = teacherIdOrInput;
    }

    const sessionId = crypto.randomUUID();
    const joinCode = generateUniqueRoomCode(this.db);
    const initialMode: ClassroomMode = input.initialMode || "lecture";
    const allowDraw =
      input.allowStudentDraw !== undefined
        ? input.allowStudentDraw
          ? 1
          : 0
        : 0;
    const allowChat =
      input.allowStudentChat !== undefined
        ? input.allowStudentChat
          ? 1
          : 0
        : 1;
    const settingsStr = JSON.stringify(input.settings || {});
    const teacherId = input.teacherId!;

    this.db.run(
      `INSERT INTO sessions (
         id, join_code, lesson_id, host_teacher_id, title, status, mode,
         allow_student_draw, allow_student_chat, settings
       ) VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?)`,
      [
        sessionId,
        joinCode,
        input.lessonId || null,
        teacherId,
        input.title.trim(),
        initialMode,
        allowDraw,
        allowChat,
        settingsStr,
      ],
    );

    // Retrieve host teacher name and register as participant if host exists
    if (teacherId) {
      const hostUser = this.db.get<{ username: string }>(
        "SELECT username FROM users WHERE id = ?",
        [teacherId],
      );
      const hostName = hostUser?.username || "Host Teacher";

      this.db.run(
        `INSERT INTO session_participants (
           id, session_id, user_id, display_name, role, can_draw, is_muted, is_locked, hand_raised
         ) VALUES (?, ?, ?, ?, 'teacher', 1, 0, 0, 0)`,
        [crypto.randomUUID(), sessionId, teacherId, hostName],
      );
    }

    const created = this.getSessionById(sessionId);
    if (!created) {
      throw new Error("Failed to retrieve created session");
    }
    return created;
  }

  public getSessionById(sessionId: string): SessionInfo | null {
    const row = this.db.get("SELECT * FROM sessions WHERE id = ?", [sessionId]);
    return row ? this.mapSessionRow(row) : null;
  }

  public getSession(sessionId: string): SessionInfo | null {
    return this.getSessionById(sessionId);
  }

  public getSessionByCode(rawCode: string): SessionInfo | null {
    const normalized = normalizeRoomCode(rawCode);
    const row = this.db.get("SELECT * FROM sessions WHERE join_code = ?", [
      normalized,
    ]);
    return row ? this.mapSessionRow(row) : null;
  }

  public listSessionsByTeacher(teacherId: string): SessionInfo[] {
    const rows = this.db.query(
      "SELECT * FROM sessions WHERE host_teacher_id = ? ORDER BY created_at DESC",
      [teacherId],
    );
    return rows.map((r) => this.mapSessionRow(r));
  }

  /**
   * Starts a waiting session, marking it active.
   */
  public startSession(sessionId: string, teacherId?: string): SessionInfo {
    if (teacherId) {
      this.verifyTeacherHost(sessionId, teacherId);
    }
    this.db.run(
      `UPDATE sessions
       SET status = 'active', started_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
      [sessionId],
    );
    return this.getSessionById(sessionId)!;
  }

  /**
   * Freezes student interactions ("Pause All" classroom broadcast).
   */
  public pauseSession(sessionId: string, teacherId?: string): SessionInfo {
    if (teacherId) {
      this.verifyTeacherHost(sessionId, teacherId);
    }
    this.db.run(
      "UPDATE sessions SET status = 'paused', updated_at = datetime('now') WHERE id = ?",
      [sessionId],
    );
    return this.getSessionById(sessionId)!;
  }

  /**
   * Resumes a paused session back to active mode.
   */
  public resumeSession(sessionId: string, teacherId?: string): SessionInfo {
    if (teacherId) {
      this.verifyTeacherHost(sessionId, teacherId);
    }
    this.db.run(
      "UPDATE sessions SET status = 'active', updated_at = datetime('now') WHERE id = ?",
      [sessionId],
    );
    return this.getSessionById(sessionId)!;
  }

  /**
   * Finalizes and closes a session. Whiteboard transitions to immutable archive.
   */
  public endSession(sessionId: string, teacherId?: string): SessionInfo {
    if (teacherId) {
      this.verifyTeacherHost(sessionId, teacherId);
    }
    this.db.run(
      `UPDATE sessions
       SET status = 'ended', ended_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
      [sessionId],
    );
    return this.getSessionById(sessionId)!;
  }

  /**
   * Switches the pedagogical mode (lecture, collaborative, independent, review).
   */
  public updateMode(
    sessionId: string,
    teacherId: string,
    mode: ClassroomMode,
  ): SessionInfo {
    this.verifyTeacherHost(sessionId, teacherId);
    this.db.run(
      "UPDATE sessions SET mode = ?, updated_at = datetime('now') WHERE id = ?",
      [mode, sessionId],
    );
    return this.getSessionById(sessionId)!;
  }

  public setSessionMode(
    sessionId: string,
    teacherId: string,
    mode: ClassroomMode,
  ): SessionInfo {
    return this.updateMode(sessionId, teacherId, mode);
  }

  /**
   * Toggles global student drawing capability for the room.
   */
  public setGlobalStudentDraw(
    sessionId: string,
    teacherId: string,
    allow: boolean,
  ): SessionInfo {
    this.verifyTeacherHost(sessionId, teacherId);
    this.db.run(
      "UPDATE sessions SET allow_student_draw = ?, updated_at = datetime('now') WHERE id = ?",
      [allow ? 1 : 0, sessionId],
    );
    return this.getSessionById(sessionId)!;
  }

  // --------------------------------------------------------------------------
  // Participant & Moderation Management
  // --------------------------------------------------------------------------

  /**
   * Registers a permanent logged-in user into session_participants.
   */
  public joinParticipant(
    sessionId: string,
    user: UserProfile,
    displayName?: string,
  ): SessionParticipant {
    const session = this.getSessionById(sessionId);
    if (!session) {
      throw new Error(`Session with ID "${sessionId}" not found`);
    }
    if (session.status === "ended") {
      throw new Error("Cannot join a session that has ended");
    }

    const name = (displayName || user.name).trim();
    const isTeacher = user.role === "teacher" || user.id === session.teacherId;
    const canDraw = isTeacher
      ? 1
      : session.allowStudentDraw && session.mode !== "lecture"
      ? 1
      : 0;
    const participantId = `part_${crypto.randomUUID()}`;

    this.db.run(
      `INSERT INTO session_participants (
         id, session_id, user_id, display_name, role, can_draw, is_muted, is_locked, hand_raised
       ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0)
       ON CONFLICT(session_id, user_id) DO UPDATE SET
         display_name = excluded.display_name,
         last_seen_at = datetime('now')`,
      [
        participantId,
        sessionId,
        user.id,
        name,
        isTeacher ? "teacher" : "student",
        canDraw,
      ],
    );

    return this.getParticipant(sessionId, user.id)!;
  }

  public getParticipants(sessionId: string): SessionParticipant[] {
    const rows = this.db.query(
      "SELECT * FROM session_participants WHERE session_id = ? ORDER BY role DESC, display_name ASC",
      [sessionId],
    );
    return rows.map((r) => this.mapParticipantRow(r));
  }

  public getParticipant(
    sessionId: string,
    userId: string,
  ): SessionParticipant | null {
    const row = this.db.get(
      "SELECT * FROM session_participants WHERE session_id = ? AND user_id = ?",
      [sessionId, userId],
    );
    return row ? this.mapParticipantRow(row) : null;
  }

  /**
   * Teacher moderates participant: toggles drawing, lock state, mute, or hand-raise.
   */
  public updateParticipantPermissions(
    sessionId: string,
    teacherId: string,
    targetUserId: string,
    updates: UpdateParticipantPermissionsInput,
  ): SessionParticipant {
    this.verifyTeacherHost(sessionId, teacherId);

    const existing = this.getParticipant(sessionId, targetUserId);
    if (!existing) {
      throw new Error(
        `Participant "${targetUserId}" not found in session "${sessionId}"`,
      );
    }

    const canDraw =
      updates.canDraw !== undefined
        ? updates.canDraw
          ? 1
          : 0
        : existing.canDraw
        ? 1
        : 0;
    const isMuted =
      updates.isMuted !== undefined
        ? updates.isMuted
          ? 1
          : 0
        : existing.isMuted
        ? 1
        : 0;
    const isLocked =
      updates.isLocked !== undefined
        ? updates.isLocked
          ? 1
          : 0
        : existing.isLocked
        ? 1
        : 0;
    const handRaised =
      updates.handRaised !== undefined
        ? updates.handRaised
          ? 1
          : 0
        : existing.handRaised
        ? 1
        : 0;

    this.db.run(
      `UPDATE session_participants
       SET can_draw = ?, is_muted = ?, is_locked = ?, hand_raised = ?, last_seen_at = datetime('now')
       WHERE session_id = ? AND user_id = ?`,
      [canDraw, isMuted, isLocked, handRaised, sessionId, targetUserId],
    );

    return this.getParticipant(sessionId, targetUserId)!;
  }

  public setStudentPermissions(
    sessionId: string,
    teacherId: string,
    targetUserId: string,
    updates: UpdateParticipantPermissionsInput,
  ): SessionParticipant {
    return this.updateParticipantPermissions(
      sessionId,
      teacherId,
      targetUserId,
      updates,
    );
  }

  /**
   * Updates presence heartbeat for a participant.
   */
  public heartbeat(sessionId: string, userId: string): void {
    this.db.run(
      "UPDATE session_participants SET last_seen_at = datetime('now') WHERE session_id = ? AND user_id = ?",
      [sessionId, userId],
    );
  }

  /**
   * Ejects / kicks a student participant from the session.
   */
  public removeParticipant(
    sessionId: string,
    teacherId: string,
    targetUserId: string,
  ): boolean {
    this.verifyTeacherHost(sessionId, teacherId);
    const res = this.db.run(
      "DELETE FROM session_participants WHERE session_id = ? AND user_id = ?",
      [sessionId, targetUserId],
    );
    return res.changes > 0;
  }

  // --------------------------------------------------------------------------
  // Dynamic Access Control Engine
  // --------------------------------------------------------------------------

  /**
   * Computes authoritative whiteboard permissions based on role, session mode,
   * lifecycle status, and per-student moderation locks.
   */
  public resolveParticipantPermissions(
    session: SessionInfo,
    participant: SessionParticipant | null,
    userRole: UserRole,
  ): SessionPermissions {
    // 1. Teachers and Admins have unconstrained authoring & moderation capabilities
    if (userRole === "teacher" || userRole === "admin") {
      return {
        canDraw: true,
        canViewOthers: true,
        isLocked: false,
        canModerate: true,
      };
    }

    // 2. Terminated Sessions: Canvas is frozen and read-only for all non-teachers
    if (session.status === "ended") {
      return {
        canDraw: false,
        canViewOthers: true,
        isLocked: true,
        canModerate: false,
      };
    }

    // 3. Paused Class: Teacher clicked "Pause All". Freezes all student canvases.
    if (session.isPaused || session.status === "paused") {
      return {
        canDraw: false,
        canViewOthers: true,
        isLocked: true,
        canModerate: false,
      };
    }

    // 4. Missing or Individually Locked Participant
    if (!participant || participant.isLocked) {
      return {
        canDraw: false,
        canViewOthers: true,
        isLocked: true,
        canModerate: false,
      };
    }

    // 5. Evaluate drawing privileges by classroom mode
    const studentCanDrawGlobally =
      session.allowStudentDraw && participant.canDraw;

    switch (session.mode) {
      case "lecture":
        return {
          canDraw: false,
          canViewOthers: false, // Students see teacher view only
          isLocked: false,
          toolWhitelist: [],
          canModerate: false,
        };

      case "collaborative":
        return {
          canDraw: studentCanDrawGlobally,
          canViewOthers: true,
          isLocked: false,
          canModerate: false,
        };

      case "independent":
        return {
          canDraw: participant.canDraw,
          canViewOthers: false, // Isolated from peers
          isLocked: false,
          canModerate: false,
        };

      case "review":
        return {
          canDraw: false,
          canViewOthers: true,
          isLocked: false,
          canModerate: false,
        };

      default:
        return {
          canDraw: false,
          canViewOthers: false,
          isLocked: true,
          canModerate: false,
        };
    }
  }

  /**
   * Enforces that the requesting user is the host teacher of the specified session.
   */
  private verifyTeacherHost(sessionId: string, teacherId: string): void {
    const session = this.getSessionById(sessionId);
    if (!session) {
      throw new Error(`Session with ID "${sessionId}" not found`);
    }
    if (session.teacherId !== teacherId) {
      throw new Error(
        "Unauthorized: Only the host teacher can manage this session",
      );
    }
  }
}

export const sessionService = new SessionService();
