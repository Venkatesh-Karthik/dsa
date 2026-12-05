import { describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  createDatabase,
  type DatabaseService,
} from "../../server/db/connection";
import { runMigrations } from "../../server/db/migrator";
import {
  AuthService,
  AuthError,
  UserAlreadyExistsError,
  AuthenticationError,
  SessionNotFoundError,
  SessionEndedError,
} from "../../server/services/auth";
import { SessionService } from "../../server/services/sessions";

describe("AuthService (node:crypto Zero-Dependency Security)", () => {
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

  describe("1. Password Hashing & Cryptography", () => {
    it("hashes password with Scrypt and verifies candidate passwords", () => {
      const { hash, salt } = authService.hashPassword("SuperSecret123!");
      expect(hash).toHaveLength(128); // 64 bytes = 128 hex chars
      expect(salt).toHaveLength(32); // 16 bytes = 32 hex chars

      expect(authService.verifyPassword("SuperSecret123!", hash, salt)).toBe(
        true,
      );
      expect(authService.verifyPassword("WrongPassword!", hash, salt)).toBe(
        false,
      );
    });

    it("signs and verifies HMAC-SHA256 bearer tokens", () => {
      const payload = {
        sub: "user-123",
        role: "teacher" as const,
        name: "Ada Lovelace",
        isGuest: false,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      const token = authService.signToken(payload);
      expect(token.split(".")).toHaveLength(3);

      const verified = authService.verifyTokenSignature(token);
      expect(verified).not.toBeNull();
      expect(verified?.sub).toBe("user-123");
      expect(verified?.role).toBe("teacher");
    });

    it("rejects tampered tokens or expired tokens", () => {
      const payload = {
        sub: "user-456",
        role: "student" as const,
        name: "Bob",
        isGuest: false,
        iat: Math.floor(Date.now() / 1000) - 7200,
        exp: Math.floor(Date.now() / 1000) - 3600, // Expired 1 hour ago
      };

      const expiredToken = authService.signToken(payload);
      expect(authService.verifyTokenSignature(expiredToken)).toBeNull();

      // Tampered token
      const validToken = authService.signToken({
        ...payload,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      const parts = validToken.split(".");
      const tamperedToken = `${parts[0]}.${parts[1]}tampered.${parts[2]}`;
      expect(authService.verifyTokenSignature(tamperedToken)).toBeNull();
    });
  });

  describe("2. User Registration & Validation", () => {
    it("registers new teacher account and returns token and profile", () => {
      const res = authService.register({
        email: "turing@cambridge.edu",
        password: "secure_password_99",
        name: "Alan Turing",
        role: "teacher",
      });

      expect(res.token).toBeDefined();
      expect(res.user.email).toBe("turing@cambridge.edu");
      expect(res.user.role).toBe("teacher");
      expect(res.user.isGuest).toBe(false);
    });

    it("rejects duplicate email with UserAlreadyExistsError", () => {
      authService.register({
        email: "duplicate@smartzero.edu",
        password: "password123",
        name: "First User",
        role: "student",
      });

      expect(() => {
        authService.register({
          email: "duplicate@smartzero.edu",
          password: "another_password",
          name: "Second User",
          role: "student",
        });
      }).toThrow(UserAlreadyExistsError);
    });

    it("rejects weak password or invalid email format", () => {
      expect(() => {
        authService.register({
          email: "invalid-email-no-at",
          password: "password123",
          name: "User",
          role: "student",
        });
      }).toThrow(AuthError);

      expect(() => {
        authService.register({
          email: "user@s.edu",
          password: "123", // Too short (< 8 chars)
          name: "User",
          role: "student",
        });
      }).toThrow(AuthError);
    });
  });

  describe("3. User Login & Stateful Token Verification", () => {
    beforeEach(() => {
      authService.register({
        email: "alice@smartzero.edu",
        password: "correct_password_123",
        name: "Alice",
        role: "student",
      });
    });

    it("logs in with correct credentials", () => {
      const res = authService.login({
        email: "alice@smartzero.edu",
        password: "correct_password_123",
      });

      expect(res.token).toBeDefined();
      expect(res.user.name).toBe("Alice");
    });

    it("rejects invalid password or non-existent email with AuthenticationError", () => {
      expect(() => {
        authService.login({
          email: "alice@smartzero.edu",
          password: "wrong_password",
        });
      }).toThrow(AuthenticationError);

      expect(() => {
        authService.login({
          email: "unknown@smartzero.edu",
          password: "correct_password_123",
        });
      }).toThrow(AuthenticationError);
    });

    it("statefully verifies token against SQLite auth_sessions", () => {
      const loginRes = authService.login({
        email: "alice@smartzero.edu",
        password: "correct_password_123",
      });

      const profile = authService.verifyToken(loginRes.token);
      expect(profile).not.toBeNull();
      expect(profile?.email).toBe("alice@smartzero.edu");
    });

    it("logout revokes token from SQLite auth_sessions", () => {
      const loginRes = authService.login({
        email: "alice@smartzero.edu",
        password: "correct_password_123",
      });

      expect(authService.verifyToken(loginRes.token)).not.toBeNull();

      const loggedOut = authService.logout(loginRes.token);
      expect(loggedOut).toBe(true);

      // Subsequent verification fails
      expect(authService.verifyToken(loginRes.token)).toBeNull();
    });
  });

  describe("4. Guest Student Instant Room Join Flow", () => {
    let sessionCode: string;

    beforeEach(() => {
      // Create teacher & session
      const teacher = authService.register({
        email: "prof@s.edu",
        password: "teacher_password_123",
        name: "Professor",
        role: "teacher",
      });

      const session = sessionService.createSession({
        teacherId: teacher.user.id,
        title: "Calculus I",
      });

      sessionCode = session.code;
    });

    it("joins active session via 6-digit room code with formatted/unformatted variations", () => {
      // Direct formatted code
      const guestRes = authService.guestStudentJoin({
        name: "Bob Guest",
        sessionCode,
      });

      expect(guestRes.token).toBeDefined();
      expect(guestRes.user.name).toBe("Bob Guest");
      expect(guestRes.user.isGuest).toBe(true);
      expect(guestRes.participant.role).toBe("student");

      // Verify guest token
      const profile = authService.verifyToken(guestRes.token);
      expect(profile).not.toBeNull();
      expect(profile?.isGuest).toBe(true);

      // Lowercase and unhyphenated code
      const rawCode = sessionCode.replace("-", "").toLowerCase();
      const guest2 = authService.guestStudentJoin({
        name: "Charlie Guest",
        sessionCode: rawCode,
      });
      expect(guest2.token).toBeDefined();
    });

    it("rejects guest join for non-existent session code", () => {
      expect(() => {
        authService.guestStudentJoin({
          name: "Guest",
          sessionCode: "ZZZ-999",
        });
      }).toThrow(SessionNotFoundError);
    });

    it("rejects guest join for ended session", () => {
      const teacher = authService.login({
        email: "prof@s.edu",
        password: "teacher_password_123",
      });
      const session = sessionService.getSessionByCode(sessionCode)!;
      sessionService.endSession(session.id, teacher.user.id);

      expect(() => {
        authService.guestStudentJoin({
          name: "Late Guest",
          sessionCode,
        });
      }).toThrow(SessionEndedError);
    });
  });
});
