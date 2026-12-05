import { describe, it, expect, beforeEach, afterEach } from "vitest";

import { AuthService } from "../../server/services/auth";
import {
  SessionService,
  generateRoomCode,
  normalizeRoomCode,
} from "../../server/services/sessions";
import {
  createDatabase,
  type DatabaseService,
} from "../../server/db/connection";
import { runMigrations } from "../../server/db/migrator";

describe("Adversarial Security & Dynamic RBAC Stress Testing", () => {
  let db: DatabaseService;
  let authService: AuthService;
  let sessionService: SessionService;

  beforeEach(() => {
    db = createDatabase(":memory:");
    runMigrations(db);
    authService = new AuthService(db);
    sessionService = new SessionService(db);
  });

  afterEach(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
  });

  describe("1. Cryptographic Primitives & Side-Channel Resistance", () => {
    it("rejects non-hex, malformed, or length-mismatched hashes without timingSafeEqual exception", () => {
      const { hash, salt } = authService.hashPassword("StrongPass123!");

      // Valid password
      expect(authService.verifyPassword("StrongPass123!", hash, salt)).toBe(
        true,
      );

      // Wrong password
      expect(authService.verifyPassword("WrongPass123!", hash, salt)).toBe(
        false,
      );

      // Truncated hash (length mismatch)
      expect(
        authService.verifyPassword("StrongPass123!", hash.slice(0, 32), salt),
      ).toBe(false);

      // Non-hex characters
      expect(
        authService.verifyPassword("StrongPass123!", "z".repeat(128), salt),
      ).toBe(false);

      // Empty stored hash
      expect(authService.verifyPassword("StrongPass123!", "", salt)).toBe(
        false,
      );
    });

    it("resists alg:none JWT signature bypass attacks", () => {
      const teacher = authService.register({
        email: "prof_security@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Security Lead",
        role: "teacher",
      });

      const parts = teacher.token.split(".");
      expect(parts).toHaveLength(3);

      // Craft forged unverified alg: none header
      const forgedHeader = Buffer.from(
        JSON.stringify({ alg: "none", typ: "JWT" }),
      ).toString("base64url");
      const forgedNoneToken = `${forgedHeader}.${parts[1]}.`;

      expect(authService.verifyToken(forgedNoneToken)).toBeNull();
    });

    it("resists token signature bit-flipping attacks", () => {
      const teacher = authService.register({
        email: "prof_tamper@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Tamper Test",
        role: "teacher",
      });

      const parts = teacher.token.split(".");
      // Flip the last character of the signature
      const lastChar = parts[2].slice(-1);
      const replacedChar = lastChar === "a" ? "b" : "a";
      const tamperedSig = parts[2].slice(0, -1) + replacedChar;
      const tamperedToken = `${parts[0]}.${parts[1]}.${tamperedSig}`;

      expect(authService.verifyToken(tamperedToken)).toBeNull();
    });

    it("ensures revoked tokens cannot be replayed even before cryptographic expiration", () => {
      const teacher = authService.register({
        email: "prof_revocation@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Revocation Test",
        role: "teacher",
      });

      // Token is valid initially
      expect(authService.verifyToken(teacher.token)).not.toBeNull();

      // Revoke token
      const revoked = authService.logout(teacher.token);
      expect(revoked).toBe(true);

      // Replay attempt fails
      expect(authService.verifyToken(teacher.token)).toBeNull();
    });
  });

  describe("2. Room Code Space & Ambiguity Elimination", () => {
    it("strictly omits 0, O, 1, I, L across 10,000 generated room codes", () => {
      const ambiguousRegex = /[01OIL]/;
      const canonicalRegex =
        /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/;
      const seen = new Set<string>();

      for (let i = 0; i < 10000; i++) {
        const code = generateRoomCode();
        expect(code).toMatch(canonicalRegex);
        expect(code).not.toMatch(ambiguousRegex);
        seen.add(code);
      }

      // In a 729M keyspace, 10,000 samples should have > 99.9% uniqueness
      expect(seen.size).toBeGreaterThanOrEqual(9990);
    });

    it("normalizes diverse user inputs to canonical format", () => {
      expect(normalizeRoomCode("abc234")).toBe("ABC-234");
      expect(normalizeRoomCode("  a-b-c 2-3-4  ")).toBe("ABC-234");
      expect(normalizeRoomCode("k9m-p4w")).toBe("K9M-P4W");
    });
  });

  describe("3. Dynamic RBAC Matrix & Anti-Bypass Enforcement", () => {
    it("guarantees student CANNOT draw during lecture mode", () => {
      const teacher = authService.register({
        email: "prof_lecture@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Lecturer",
        role: "teacher",
      });

      const session = sessionService.createSession({
        teacherId: teacher.user.id,
        title: "Advanced Cryptography Lecture",
        initialMode: "lecture",
        allowStudentDraw: true, // Even if teacher set allowStudentDraw true, mode is lecture
      });

      const guest = authService.guestStudentJoin({
        name: "Attentive Student",
        sessionCode: session.code,
      });

      const perms = sessionService.resolveParticipantPermissions(
        session,
        guest.participant,
        "student",
      );

      expect(perms.canDraw).toBe(false);
      expect(perms.canViewOthers).toBe(false);
      expect(perms.canModerate).toBe(false);
    });

    it("guarantees student CANNOT draw while session is paused", () => {
      const teacher = authService.register({
        email: "prof_pause@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Pause Master",
        role: "teacher",
      });

      const session = sessionService.createSession({
        teacherId: teacher.user.id,
        title: "Collaborative Workshop",
        initialMode: "collaborative",
        allowStudentDraw: true,
      });

      const guest = authService.guestStudentJoin({
        name: "Eager Student",
        sessionCode: session.code,
      });

      // Pause session
      const pausedSession = sessionService.pauseSession(
        session.id,
        teacher.user.id,
      );

      const perms = sessionService.resolveParticipantPermissions(
        pausedSession,
        guest.participant,
        "student",
      );

      expect(perms.canDraw).toBe(false);
      expect(perms.isLocked).toBe(true);
      expect(perms.canModerate).toBe(false);
    });

    it("guarantees student CANNOT draw when individually locked or muted", () => {
      const teacher = authService.register({
        email: "prof_lock@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Moderator",
        role: "teacher",
      });

      const session = sessionService.createSession({
        teacherId: teacher.user.id,
        title: "Lab Work",
        initialMode: "collaborative",
        allowStudentDraw: true,
      });

      const guest = authService.guestStudentJoin({
        name: "Disruptive Student",
        sessionCode: session.code,
      });

      // Teacher locks the student
      const lockedParticipant = sessionService.updateParticipantPermissions(
        session.id,
        teacher.user.id,
        guest.participant.userId,
        { isLocked: true },
      );

      const perms = sessionService.resolveParticipantPermissions(
        session,
        lockedParticipant,
        "student",
      );

      expect(perms.canDraw).toBe(false);
      expect(perms.isLocked).toBe(true);
    });

    it("prevents students from executing teacher host control actions", () => {
      const teacher = authService.register({
        email: "teacher_owner@smartzero.edu",
        password: "TeacherPassword123!",
        name: "Owner Teacher",
        role: "teacher",
      });

      const student = authService.register({
        email: "student_attacker@smartzero.edu",
        password: "StudentPassword123!",
        name: "Student Attacker",
        role: "student",
      });

      const session = sessionService.createSession({
        teacherId: teacher.user.id,
        title: "Secure Classroom",
      });

      // Student tries to pause session
      expect(() => {
        sessionService.pauseSession(session.id, student.user.id);
      }).toThrow(/Unauthorized/i);

      // Student tries to switch mode
      expect(() => {
        sessionService.setSessionMode(session.id, student.user.id, "review");
      }).toThrow(/Unauthorized/i);

      // Student tries to end session
      expect(() => {
        sessionService.endSession(session.id, student.user.id);
      }).toThrow(/Unauthorized/i);
    });
  });
});
