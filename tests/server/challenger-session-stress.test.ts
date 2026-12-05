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
  ROOM_CODE_CHARSET,
} from "../../server/services/sessions";
import { AuthService } from "../../server/services/auth";

describe("Empirical Challenger M1-1: Room Code Collision Resistance & Session Stress", () => {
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
      email: "prof_stress@s.edu",
      password: "secure_password_123",
      name: "Professor Stress",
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

  // ==========================================================================
  // 1. Room Code Generation Rigor & Collision Analysis (10,000+ Codes)
  // ==========================================================================
  describe("1. Statistical Collision Resistance over 10,000 Rapid Generations", () => {
    it("generates 10,000 room codes with strict format compliance and zero ambiguous characters", () => {
      const NUM_CODES = 10000;
      const codes = new Set<string>();
      const charCounts: Record<string, number> = {};

      // Initialize character count map
      for (const char of ROOM_CODE_CHARSET) {
        charCounts[char] = 0;
      }

      for (let i = 0; i < NUM_CODES; i++) {
        const code = generateRoomCode();

        // 1. Regex validation: XXX-XXX
        expect(code).toMatch(
          /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/,
        );

        // 2. Strict rejection of visually ambiguous characters: 0, O, 1, I, L
        expect(code).not.toMatch(/[01OILoil]/);

        // Track uniqueness
        codes.add(code);

        // Track character frequencies (skip the hyphen at index 3)
        const unhyphenated = code.replace("-", "");
        for (const char of unhyphenated) {
          charCounts[char] = (charCounts[char] || 0) + 1;
        }
      }

      // 3. Collision rate check:
      // With 30^6 = 729,000,000 combinations, expected collisions for 10,000 items is ~0.068.
      // Therefore, in 10,000 codes, collisions should be virtually 0 (at most 1-2 by statistical variance).
      const collisions = NUM_CODES - codes.size;
      expect(collisions).toBeLessThanOrEqual(2);

      // 4. Uniformity check: every character in the 30-char alphabet must appear
      const totalChars = NUM_CODES * 6; // 60,000 characters generated
      const expectedAvgPerChar = totalChars / ROOM_CODE_CHARSET.length; // 2,000

      for (const char of ROOM_CODE_CHARSET) {
        expect(charCounts[char]).toBeGreaterThan(0);
        // Each character should appear within reasonable statistical tolerance (e.g., ±25% of expected 2,000)
        expect(charCounts[char]).toBeGreaterThan(expectedAvgPerChar * 0.75);
        expect(charCounts[char]).toBeLessThan(expectedAvgPerChar * 1.25);
      }
    });

    it("evaluates collision resistance with 1,000 pre-seeded active sessions", () => {
      // Pre-seed 1,000 active sessions in the database
      const SEED_COUNT = 1000;
      const seededCodes = new Set<string>();

      db.transaction(() => {
        for (let i = 0; i < SEED_COUNT; i++) {
          const code = generateRoomCode();
          seededCodes.add(code);
          db.run(
            `INSERT INTO sessions (id, join_code, host_teacher_id, title, status)
             VALUES (?, ?, ?, ?, 'active')`,
            [`seed_${i}`, code, teacherId, `Session ${i}`],
          );
        }
      });

      // Verify all 1,000 rows were inserted
      const countRes = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM sessions",
      );
      expect(countRes?.count).toBe(SEED_COUNT);

      // Generate 200 new sessions via sessionService.createSession
      const newSessions: string[] = [];
      for (let i = 0; i < 200; i++) {
        const s = sessionService.createSession({
          teacherId,
          title: `Rapid Session ${i}`,
        });
        expect(seededCodes.has(s.code)).toBe(false);
        newSessions.push(s.code);
      }

      // Verify all 200 new session codes are unique among themselves
      const uniqueNew = new Set(newSessions);
      expect(uniqueNew.size).toBe(200);
    });
  });

  // ==========================================================================
  // 2. Room Code Normalization Adversarial Inputs
  // ==========================================================================
  describe("2. Normalization Resilience against Malformed and Hostile Inputs", () => {
    it("normalizes diverse input formats into canonical XXX-XXX", () => {
      // Lowercase
      expect(normalizeRoomCode("234abc")).toBe("234-ABC");
      // Pre-hyphenated lowercase
      expect(normalizeRoomCode("234-abc")).toBe("234-ABC");
      // Spacing variations
      expect(normalizeRoomCode("  2 3 4   a b c  ")).toBe("234-ABC");
      // Embedded punctuation/symbols
      expect(normalizeRoomCode("2#3$4%A^B&C*")).toBe("234-ABC");
      // Tabs and newlines
      expect(normalizeRoomCode("\t234\n-\rABC ")).toBe("234-ABC");
    });

    it("safely handles boundary, empty, and non-canonical strings without throwing", () => {
      expect(normalizeRoomCode("")).toBe("");
      expect(normalizeRoomCode(null as any)).toBe("");
      expect(normalizeRoomCode(undefined as any)).toBe("");
      expect(normalizeRoomCode(123456 as any)).toBe("");

      // Too short
      expect(normalizeRoomCode("AB")).toBe("AB");
      // Too long
      expect(normalizeRoomCode("ABCDEFGH")).toBe("ABCDEFGH");
      // Only illegal characters (e.g. 0, 1, O, I, L)
      expect(normalizeRoomCode("01OIL")).toBe("");
    });
  });

  // ==========================================================================
  // 3. Concurrency: High-Rate Simultaneous Session Creations
  // ==========================================================================
  describe("3. Concurrent Session Creation & Race Conditions", () => {
    it("handles 50 concurrent session creations without join_code collisions or race conditions", async () => {
      const CONCURRENT_SESSIONS = 50;

      const creationPromises = Array.from(
        { length: CONCURRENT_SESSIONS },
        async (_, i) => {
          // Yield briefly to increase concurrency interleaving
          await new Promise((resolve) => setImmediate(resolve));
          return sessionService.createSession({
            teacherId,
            title: `Concurrent Session ${i}`,
          });
        },
      );

      const results = await Promise.all(creationPromises);
      expect(results).toHaveLength(CONCURRENT_SESSIONS);

      // Verify every session has a unique id and unique room code
      const ids = new Set(results.map((r) => r.id));
      const codes = new Set(results.map((r) => r.code));
      expect(ids.size).toBe(CONCURRENT_SESSIONS);
      expect(codes.size).toBe(CONCURRENT_SESSIONS);

      // Verify all 50 sessions exist in database
      const dbCount = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM sessions WHERE host_teacher_id = ?",
        [teacherId],
      );
      expect(dbCount?.count).toBe(CONCURRENT_SESSIONS);
    });
  });

  // ==========================================================================
  // 4. Adversarial Failure Mode: Ended Session Room Code Collision
  // ==========================================================================
  describe("4. Room Code Uniqueness Contract: Active vs. Ended Sessions", () => {
    it("exposes that generateUniqueRoomCode checks status != 'ended', but the SQLite schema enforces global UNIQUE(join_code)", () => {
      // In sessions.ts line 131:
      // generateUniqueRoomCode queries:
      // "SELECT id FROM sessions WHERE join_code = ? AND status != 'ended'"
      // BUT in 001_initial_schema.sql line 85:
      // "join_code TEXT UNIQUE NOT NULL"
      // If a code was assigned to an ended session, generateUniqueRoomCode would treat it as available,
      // but inserting it fails with SQLite UNIQUE constraint!

      // 1. Create a session and end it
      const endedSession = sessionService.createSession({
        teacherId,
        title: "Old Archived Session",
      });
      sessionService.endSession(endedSession.id, teacherId);

      const endedCheck = db.get<{ status: string; join_code: string }>(
        "SELECT status, join_code FROM sessions WHERE id = ?",
        [endedSession.id],
      );
      expect(endedCheck?.status).toBe("ended");
      const reusableCandidateCode = endedCheck?.join_code;

      // 2. Direct query simulation: check what generateUniqueRoomCode logic sees
      const querySeenByGenerator = db.get<{ id: string }>(
        "SELECT id FROM sessions WHERE join_code = ? AND status != 'ended'",
        [reusableCandidateCode],
      );
      // Because status is 'ended', the generator thinks this code is FREE to reuse!
      expect(querySeenByGenerator).toBeNull();

      // 3. Attempting to insert a new session with that code will FAIL on the table UNIQUE constraint
      expect(() => {
        db.run(
          `INSERT INTO sessions (id, join_code, host_teacher_id, title, status)
           VALUES ('conflict_sess', ?, ?, 'Reused Code Session', 'waiting')`,
          [reusableCandidateCode, teacherId],
        );
      }).toThrow(/UNIQUE constraint failed: sessions\.join_code/i);
    });

    it("verifies generateUniqueRoomCode throws on retry exhaustion when space is artificially saturated", () => {
      // Force exhaustion by passing a mock DB that always returns a collision
      const mockCollidingDb: DatabaseService = {
        ...db,
        get: () => ({ id: "always_colliding" } as any),
      };

      expect(() => {
        generateUniqueRoomCode(mockCollidingDb, 10);
      }).toThrow("Unable to allocate unique room code after maximum retries");
    });
  });
});
