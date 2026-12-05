import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import { describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  createDatabase,
  type DatabaseService,
} from "../../server/db/connection";
import {
  runMigrations,
  getAppliedMigrations,
  isDatabaseUpToDate,
  Migrator,
} from "../../server/db/migrator";

describe("Database Migrator & Relational Constraints", () => {
  let db: DatabaseService;

  beforeEach(() => {
    db = createDatabase(":memory:");
  });

  afterEach(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
  });

  describe("1. Schema Initialization", () => {
    it("applies 001_initial_schema.sql cleanly and creates 10 tables", () => {
      const res = runMigrations(db);
      expect(res.applied).toContain("001_initial_schema.sql");

      const expectedTables = [
        "_schema_migrations",
        "users",
        "auth_sessions",
        "lessons",
        "lesson_activities",
        "sessions",
        "session_participants",
        "whiteboard_snapshots",
        "whiteboard_assets",
        "submissions",
      ];

      const tables = db.query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      );
      const tableNames = tables.map((t) => t.name);

      for (const expected of expectedTables) {
        expect(tableNames).toContain(expected);
      }
    });

    it("creates all 22 required indexes", () => {
      runMigrations(db);
      const indexes = db.query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'",
      );
      const indexNames = indexes.map((i) => i.name);

      const keyIndexes = [
        "idx_users_email",
        "idx_users_role",
        "idx_users_is_guest",
        "idx_auth_sessions_token",
        "idx_auth_sessions_user",
        "idx_auth_sessions_expires",
        "idx_lessons_creator",
        "idx_lessons_status",
        "idx_activities_lesson",
        "idx_sessions_code",
        "idx_sessions_host",
        "idx_sessions_status",
        "idx_sessions_lesson",
        "idx_participants_session",
        "idx_participants_user",
        "idx_snapshots_target",
        "idx_snapshots_creator",
        "idx_assets_creator",
        "idx_submissions_session",
        "idx_submissions_student",
        "idx_submissions_activity",
        "idx_submissions_status",
      ];

      for (const idx of keyIndexes) {
        expect(indexNames).toContain(idx);
      }
    });
  });

  describe("2. Idempotency & OO Migrator Class", () => {
    it("isDatabaseUpToDate returns false before and true after migration", () => {
      expect(isDatabaseUpToDate(db)).toBe(false);
      runMigrations(db);
      expect(isDatabaseUpToDate(db)).toBe(true);
    });

    it("second migration run returns applied: [] without throwing", () => {
      const first = runMigrations(db);
      expect(first.applied.length).toBeGreaterThan(0);

      const second = runMigrations(db);
      expect(second.applied).toHaveLength(0);
      expect(second.alreadyApplied).toContain("001_initial_schema.sql");
    });

    it("Migrator class wrapper functions identically", () => {
      const migrator = new Migrator(db);
      expect(migrator.isUpToDate()).toBe(false);

      const res = migrator.run();
      expect(res.applied).toContain("001_initial_schema.sql");
      expect(migrator.isUpToDate()).toBe(true);
      expect(migrator.getApplied()).toContain("001_initial_schema.sql");
    });
  });

  describe("3. Transaction Rollback on Faulty Migration", () => {
    it("rolls back partial changes when a migration file throws an error", () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "smartzero-mig-test-"),
      );
      try {
        // Migration 001 creates valid table
        fs.writeFileSync(
          path.join(tempDir, "001_valid.sql"),
          "CREATE TABLE valid_table (id INT PRIMARY KEY);",
        );
        // Migration 002 creates another table then throws syntax error
        fs.writeFileSync(
          path.join(tempDir, "002_broken.sql"),
          "CREATE TABLE broken_table (id INT PRIMARY KEY); INVALID SQL SYNTAX HERE;",
        );

        runMigrations(db, tempDir);
      } catch (err: any) {
        expect(err).toBeDefined();
      }

      // Valid table from 001 exists
      const valid = db.get(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'valid_table'",
      );
      expect(valid).not.toBeNull();

      // Broken table from 002 was rolled back
      const broken = db.get(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'broken_table'",
      );
      expect(broken).toBeNull();

      // 002 was not recorded in _schema_migrations
      const applied = getAppliedMigrations(db);
      expect(applied).toContain("001_valid.sql");
      expect(applied).not.toContain("002_broken.sql");

      // Cleanup
      fs.rmSync(tempDir, { recursive: true, force: true });
    });
  });

  describe("4. Referential Integrity & Cascade Deletion", () => {
    beforeEach(() => {
      runMigrations(db);
    });

    it("throws FOREIGN KEY constraint failed on orphan insert", () => {
      expect(() => {
        db.run(
          `INSERT INTO lessons (id, creator_id, title, subject)
           VALUES ('lesson1', 'nonexistent_user', 'Math 101', 'Math')`,
        );
      }).toThrow(/FOREIGN KEY/i);
    });

    it("cascades deletion of child records when parent user is deleted", () => {
      // Create user
      db.run(
        `INSERT INTO users (id, email, username, password_hash, salt, role)
         VALUES ('user1', 't@s.edu', 'Teacher', 'hash', 'salt', 'teacher')`,
      );

      // Create lesson belonging to user
      db.run(
        `INSERT INTO lessons (id, creator_id, title, subject)
         VALUES ('lesson1', 'user1', 'Algebra', 'Math')`,
      );

      // Create session
      db.run(
        `INSERT INTO sessions (id, join_code, host_teacher_id, title)
         VALUES ('sess1', 'ABC-234', 'user1', 'Live Algebra')`,
      );

      // Verify they exist
      expect(
        db.get("SELECT id FROM lessons WHERE id = 'lesson1'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM sessions WHERE id = 'sess1'"),
      ).not.toBeNull();

      // Delete user
      db.run("DELETE FROM users WHERE id = 'user1'");

      // Verify cascade deletion
      expect(db.get("SELECT id FROM lessons WHERE id = 'lesson1'")).toBeNull();
      expect(db.get("SELECT id FROM sessions WHERE id = 'sess1'")).toBeNull();
    });

    it("enforces json_valid check constraint on JSON columns", () => {
      db.run(
        `INSERT INTO users (id, email, username, password_hash, salt, role)
         VALUES ('user2', 'valid@s.edu', 'User2', 'hash', 'salt', 'student')`,
      );

      expect(() => {
        db.run(
          `INSERT INTO whiteboard_snapshots (
             id, target_type, target_id, version, elements, app_state, created_by
           ) VALUES ('snap1', 'lesson', 'lesson1', 1, 'NOT_VALID_JSON', '{}', 'user2')`,
        );
      }).toThrow(/CHECK constraint failed/i);
    });
  });
});
