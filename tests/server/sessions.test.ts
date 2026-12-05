import { describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  createDatabase,
  type DatabaseService,
} from "../../server/db/connection";
import { runMigrations } from "../../server/db/migrator";
import {
  SessionService,
  generateRoomCode,
  normalizeRoomCode,
  generateUniqueRoomCode,
} from "../../server/services/sessions";
import { AuthService } from "../../server/services/auth";

describe("SessionService (Lifecycle, Room Codes & Dynamic Access Control)", () => {
  let db: DatabaseService;
  let sessionService: SessionService;
  let authService: AuthService;
  let teacherId: string;

  beforeEach(() => {
    db = createDatabase(":memory:");
    runMigrations(db);
    sessionService = new SessionService(db);
    authService = new AuthService(db);

    const teacher = authService.register({
      email: "prof@s.edu",
      password: "secure_password_123",
      name: "Professor Curie",
      role: "teacher",
    });
    teacherId = teacher.user.id;
  });

  afterEach(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
  });

  describe("1. Room Code Generation & Normalization", () => {
    it("generates 6-character room codes in XXX-XXX format using unambiguous charset", () => {
      for (let i = 0; i < 100; i++) {
        const code = generateRoomCode();
        expect(code).toMatch(
          /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/,
        );
        // Ensure ambiguous chars 0, O, 1, I, L are omitted
        expect(code).not.toMatch(/[01OIL]/);
      }
    });

    it("normalizes user inputs (lowercased, spaces, unhyphenated) to canonical XXX-XXX", () => {
      expect(normalizeRoomCode("abc234")).toBe("ABC-234");
      expect(normalizeRoomCode("abc-234")).toBe("ABC-234");
      expect(normalizeRoomCode("  a b c - 2 3 4  ")).toBe("ABC-234");
    });

    it("allocates unique room code checking active database sessions", () => {
      const code1 = generateUniqueRoomCode(db);
      expect(code1).toBeDefined();

      sessionService.createSession({
        teacherId,
        title: "Session 1",
      });

      const code2 = generateUniqueRoomCode(db);
      expect(code2).toBeDefined();
    });
  });

  describe("2. Session Lifecycle Transitions", () => {
    it("transitions session through waiting -> active -> paused -> active -> ended", () => {
      // 1. Create -> waiting
      const session = sessionService.createSession({
        teacherId,
        title: "Physics Lab",
      });
      expect(session.status).toBe("waiting");

      // 2. Start -> active
      const active = sessionService.startSession(session.id, teacherId);
      expect(active.status).toBe("active");
      expect(active.isPaused).toBe(false);

      // 3. Pause -> paused
      const paused = sessionService.pauseSession(session.id, teacherId);
      expect(paused.status).toBe("paused");
      expect(paused.isPaused).toBe(true);

      // 4. Resume -> active
      const resumed = sessionService.resumeSession(session.id, teacherId);
      expect(resumed.status).toBe("active");
      expect(resumed.isPaused).toBe(false);

      // 5. End -> ended
      const ended = sessionService.endSession(session.id, teacherId);
      expect(ended.status).toBe("ended");
      expect(ended.endedAt).toBeDefined();
    });

    it("rejects non-host teachers from modifying session lifecycle", () => {
      const otherTeacher = authService.register({
        email: "other@s.edu",
        password: "password123",
        name: "Other Teacher",
        role: "teacher",
      });

      const session = sessionService.createSession({
        teacherId,
        title: "Protected Session",
      });

      expect(() => {
        sessionService.startSession(session.id, otherTeacher.user.id);
      }).toThrow(/Unauthorized/i);
    });
  });

  describe("3. Dynamic Access Control & Modes", () => {
    let session: any;
    let studentParticipant: any;

    beforeEach(() => {
      session = sessionService.createSession({
        teacherId,
        title: "Classroom",
        initialMode: "lecture",
        allowStudentDraw: true,
      });
      sessionService.startSession(session.id, teacherId);

      const guestJoin = authService.guestStudentJoin({
        name: "Ada Student",
        sessionCode: session.code,
      });
      studentParticipant = guestJoin.participant;
    });

    it("evaluates teacher permissions as unconstrained across all modes", () => {
      const teacherPerms = sessionService.resolveParticipantPermissions(
        session,
        null,
        "teacher",
      );

      expect(teacherPerms.canDraw).toBe(true);
      expect(teacherPerms.canViewOthers).toBe(true);
      expect(teacherPerms.isLocked).toBe(false);
      expect(teacherPerms.canModerate).toBe(true);
    });

    it("evaluates student permissions under lecture mode (broadcast)", () => {
      session.mode = "lecture";
      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        studentParticipant,
        "student",
      );

      expect(studentPerms.canDraw).toBe(false);
      expect(studentPerms.canViewOthers).toBe(false);
      expect(studentPerms.isLocked).toBe(false);
    });

    it("evaluates student permissions under collaborative mode", () => {
      session.mode = "collaborative";
      studentParticipant.canDraw = true;

      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        studentParticipant,
        "student",
      );

      expect(studentPerms.canDraw).toBe(true);
      expect(studentPerms.canViewOthers).toBe(true);
      expect(studentPerms.isLocked).toBe(false);
    });

    it("evaluates student permissions under independent mode (sandboxed)", () => {
      session.mode = "independent";
      studentParticipant.canDraw = true;

      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        studentParticipant,
        "student",
      );

      expect(studentPerms.canDraw).toBe(true);
      expect(studentPerms.canViewOthers).toBe(false); // Isolated
      expect(studentPerms.isLocked).toBe(false);
    });

    it("evaluates student permissions under review mode (spotlight)", () => {
      session.mode = "review";

      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        studentParticipant,
        "student",
      );

      expect(studentPerms.canDraw).toBe(false);
      expect(studentPerms.canViewOthers).toBe(true);
      expect(studentPerms.isLocked).toBe(false);
    });

    it("freezes student canvas when session is paused", () => {
      session.isPaused = true;
      session.status = "paused";

      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        studentParticipant,
        "student",
      );

      expect(studentPerms.canDraw).toBe(false);
      expect(studentPerms.isLocked).toBe(true);
    });

    it("freezes student canvas when session is ended", () => {
      session.status = "ended";

      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        studentParticipant,
        "student",
      );

      expect(studentPerms.canDraw).toBe(false);
      expect(studentPerms.isLocked).toBe(true);
    });

    it("enforces per-participant teacher moderation overrides", () => {
      session.mode = "collaborative";

      // Teacher individually locks this student
      const updated = sessionService.updateParticipantPermissions(
        session.id,
        teacherId,
        studentParticipant.userId,
        { isLocked: true },
      );
      expect(updated.isLocked).toBe(true);

      const studentPerms = sessionService.resolveParticipantPermissions(
        session,
        updated,
        "student",
      );
      expect(studentPerms.isLocked).toBe(true);
      expect(studentPerms.canDraw).toBe(false);
    });
  });

  describe("4. Participant Roster & Heartbeat", () => {
    it("manages participant roster, heartbeat, and student removal", () => {
      const session = sessionService.createSession({
        teacherId,
        title: "Roster Test",
      });

      const guest = authService.guestStudentJoin({
        name: "Student X",
        sessionCode: session.code,
      });

      const roster = sessionService.getParticipants(session.id);
      expect(roster.length).toBeGreaterThanOrEqual(2); // Host teacher + Student

      // Heartbeat updates lastSeenAt
      sessionService.heartbeat(session.id, guest.user.id);

      // Kick/Remove participant
      const removed = sessionService.removeParticipant(
        session.id,
        teacherId,
        guest.user.id,
      );
      expect(removed).toBe(true);

      const afterRemove = sessionService.getParticipant(
        session.id,
        guest.user.id,
      );
      expect(afterRemove).toBeNull();
    });
  });
});
