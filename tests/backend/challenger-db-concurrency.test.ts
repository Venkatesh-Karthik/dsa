import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  createDatabase,
  type DatabaseService,
} from "../../server/db/connection";
import { runMigrations } from "../../server/db/migrator";

describe("Empirical Challenger M1-1: DatabaseService Concurrency, Savepoints & FK Cascades", () => {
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

  // ==========================================================================
  // 1. High Concurrency Rapid Queries and Inserts
  // ==========================================================================
  describe("1. Concurrency & Throughput Stress", () => {
    it("executes 1,000 rapid concurrent queries, inserts, and updates without data loss or corruption", async () => {
      db.exec(`
        CREATE TABLE stress_counter (
          id INTEGER PRIMARY KEY,
          worker_id INTEGER NOT NULL,
          counter_value INTEGER NOT NULL,
          payload TEXT NOT NULL,
          created_at TEXT DEFAULT (datetime('now'))
        );
        CREATE INDEX idx_stress_worker ON stress_counter(worker_id);
      `);

      const TOTAL_OPS = 1000;
      const NUM_WORKERS = 10;
      const OPS_PER_WORKER = TOTAL_OPS / NUM_WORKERS;

      // Launch 10 asynchronous concurrent tasks executing rapid write/read/update cycles
      const workerPromises = Array.from(
        { length: NUM_WORKERS },
        async (_, workerIndex) => {
          for (let i = 0; i < OPS_PER_WORKER; i++) {
            const rowId = workerIndex * OPS_PER_WORKER + i + 1;
            // 1. Insert
            db.run(
              "INSERT INTO stress_counter (id, worker_id, counter_value, payload) VALUES (?, ?, ?, ?)",
              [rowId, workerIndex, i, `payload_${workerIndex}_${i}`],
            );

            // 2. Immediate read verification
            const row = db.get<{ counter_value: number; payload: string }>(
              "SELECT counter_value, payload FROM stress_counter WHERE id = ?",
              [rowId],
            );
            expect(row).not.toBeNull();
            expect(row?.counter_value).toBe(i);

            // 3. Update every 5th item
            if (i % 5 === 0) {
              db.run(
                "UPDATE stress_counter SET counter_value = counter_value + 1000 WHERE id = ?",
                [rowId],
              );
            }

            // Yield to event loop to interleave execution across workers
            if (i % 20 === 0) {
              await new Promise((resolve) => setImmediate(resolve));
            }
          }
        },
      );

      await Promise.all(workerPromises);

      // Verify total count matches exactly 1000
      const countRes = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM stress_counter",
      );
      expect(countRes?.count).toBe(TOTAL_OPS);

      // Verify index integrity with a multi-row query
      const worker0Rows = db.query<{ id: number }>(
        "SELECT id FROM stress_counter WHERE worker_id = 0 ORDER BY id ASC",
      );
      expect(worker0Rows).toHaveLength(OPS_PER_WORKER);
    });

    it("handles multiple concurrent connections to a file-backed SQLite database in WAL mode", async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "smartzero-wal-stress-"),
      );
      const dbPath = path.join(tempDir, "wal_stress.db");

      try {
        // Initialize schema with main connection
        const mainDb = createDatabase(dbPath, {
          walMode: true,
          busyTimeoutMs: 5000,
        });
        mainDb.exec(`
          CREATE TABLE shared_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            writer_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            ts TEXT DEFAULT (datetime('now'))
          );
        `);
        mainDb.close();

        const NUM_CLIENTS = 4;
        const WRITES_PER_CLIENT = 50;

        // Create separate DatabaseService connections pointing to the same file
        const clients = Array.from({ length: NUM_CLIENTS }, () =>
          createDatabase(dbPath, { walMode: true, busyTimeoutMs: 10000 }),
        );

        // Execute concurrent writes across distinct connections
        await Promise.all(
          clients.map(async (client, clientIndex) => {
            for (let i = 0; i < WRITES_PER_CLIENT; i++) {
              client.run(
                "INSERT INTO shared_log (writer_id, message) VALUES (?, ?)",
                [clientIndex, `msg_${clientIndex}_${i}`],
              );
              if (i % 10 === 0) {
                await new Promise((resolve) => setImmediate(resolve));
              }
            }
          }),
        );

        // Verify with a reader connection
        const reader = createDatabase(dbPath, {
          walMode: true,
          busyTimeoutMs: 5000,
        });
        const total = reader.get<{ count: number }>(
          "SELECT COUNT(*) as count FROM shared_log",
        );
        expect(total?.count).toBe(NUM_CLIENTS * WRITES_PER_CLIENT);

        // Close all connections cleanly
        for (const client of clients) {
          client.close();
        }
        reader.close();
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });

    it("preserves data types and handles rapid edge-case parameters under high load", () => {
      db.exec(`
        CREATE TABLE param_stress (
          id TEXT PRIMARY KEY,
          null_val TEXT,
          bool_f INTEGER,
          bool_t INTEGER,
          num_zero REAL,
          num_neg REAL,
          empty_str TEXT,
          iso_date TEXT
        );
      `);

      for (let i = 0; i < 300; i++) {
        const id = `row_${i}`;
        const d = new Date(1700000000000 + i * 1000);
        db.run(
          `INSERT INTO param_stress (id, null_val, bool_f, bool_t, num_zero, num_neg, empty_str, iso_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, undefined, false, true, 0, -42.125, "", d],
        );
      }

      const rows = db.query<{
        id: string;
        null_val: any;
        bool_f: number;
        bool_t: number;
        num_zero: number;
        num_neg: number;
        empty_str: string;
        iso_date: string;
      }>("SELECT * FROM param_stress");

      expect(rows).toHaveLength(300);
      for (const row of rows) {
        expect(row.null_val).toBeNull();
        expect(row.bool_f).toBe(0);
        expect(row.bool_t).toBe(1);
        expect(row.num_zero).toBe(0);
        expect(row.num_neg).toBe(-42.125);
        expect(row.empty_str).toBe("");
        expect(typeof row.iso_date).toBe("string");
      }
    });
  });

  // ==========================================================================
  // 2. Nested Savepoint Transaction Rollbacks & Zero Lock Leakage
  // ==========================================================================
  describe("2. Nested Savepoints & Zero Lock Leakage", () => {
    beforeEach(() => {
      db.exec(`
        CREATE TABLE ledger (
          id TEXT PRIMARY KEY,
          account TEXT NOT NULL,
          amount INTEGER NOT NULL
        );
      `);
      db.run(
        "INSERT INTO ledger (id, account, amount) VALUES ('base_1', 'treasury', 1000)",
      );
    });

    it("handles deeply nested savepoints (depth 5) where intermediate levels fail and roll back cleanly", () => {
      // Structure:
      // Level 1: modifies treasury +100
      //   Level 2: modifies treasury +200
      //     Level 3: modifies treasury +300
      //       Level 4: modifies treasury +400 (INTENTIONALLY FAILS)
      //     Level 3 catches Level 4 failure, modifies treasury +50
      //   Level 2 completes
      // Level 1 commits

      db.transaction(() => {
        db.run("UPDATE ledger SET amount = amount + 100 WHERE id = 'base_1'"); // 1100

        db.transaction(() => {
          db.run("UPDATE ledger SET amount = amount + 200 WHERE id = 'base_1'"); // 1300

          db.transaction(() => {
            db.run(
              "UPDATE ledger SET amount = amount + 300 WHERE id = 'base_1'",
            ); // 1600

            // Level 4 intentionally fails
            expect(() => {
              db.transaction(() => {
                db.run(
                  "UPDATE ledger SET amount = amount + 400 WHERE id = 'base_1'",
                ); // 2000
                throw new Error("Level 4 intentional fault");
              });
            }).toThrow("Level 4 intentional fault");

            // Level 3 should have reverted Level 4 changes (+400), so amount is back to 1600
            const afterL4Fail = db.get<{ amount: number }>(
              "SELECT amount FROM ledger WHERE id = 'base_1'",
            );
            expect(afterL4Fail?.amount).toBe(1600);

            // Add +50 in Level 3
            db.run(
              "UPDATE ledger SET amount = amount + 50 WHERE id = 'base_1'",
            ); // 1650
          });
        });
      });

      const finalRes = db.get<{ amount: number }>(
        "SELECT amount FROM ledger WHERE id = 'base_1'",
      );
      // Expected: 1000 + 100 (L1) + 200 (L2) + 300 (L3) + 50 (L3 repair) = 1650
      expect(finalRes?.amount).toBe(1650);
    });

    it("rolls back ALL changes when the outermost transaction encounters an error after nested commits", () => {
      expect(() => {
        db.transaction(() => {
          db.run(
            "INSERT INTO ledger (id, account, amount) VALUES ('l1_1', 'user_a', 50)",
          );

          // Nested successful transaction
          db.transaction(() => {
            db.run(
              "INSERT INTO ledger (id, account, amount) VALUES ('l2_1', 'user_b', 75)",
            );

            db.transaction(() => {
              db.run(
                "INSERT INTO ledger (id, account, amount) VALUES ('l3_1', 'user_c', 100)",
              );
            });
          });

          // All 3 nested inserts exist inside uncommitted transaction
          const midCount = db.get<{ count: number }>(
            "SELECT COUNT(*) as count FROM ledger",
          );
          expect(midCount?.count).toBe(4);

          // Fatal exception at Level 1
          throw new Error("Outermost abort");
        });
      }).toThrow("Outermost abort");

      // Verify that NONE of the nested rows survived
      const finalCount = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM ledger",
      );
      expect(finalCount?.count).toBe(1); // Only base_1 remains

      const rows = db.query<{ id: string }>("SELECT id FROM ledger");
      expect(rows.map((r) => r.id)).toEqual(["base_1"]);
    });

    it("verifies zero lock leakage across 100 consecutive intentional exception cycles", () => {
      const runFailingTx = (targetDb: DatabaseService, cycle: number) => {
        targetDb.transaction(() => {
          targetDb.run(
            "INSERT INTO ledger (id, account, amount) VALUES (?, ?, ?)",
            [`failed_${cycle}`, `acc_${cycle}`, cycle],
          );

          if (cycle % 4 === 0) {
            throw new Error(`Standard error cycle ${cycle}`);
          } else if (cycle % 4 === 1) {
            // String exception
            // eslint-disable-next-line no-throw-literal
            throw `String error cycle ${cycle}`;
          } else if (cycle % 4 === 2) {
            // SQLite constraint violation (duplicate PK)
            targetDb.run(
              "INSERT INTO ledger (id, account, amount) VALUES ('base_1', 'dup', 999)",
            );
          } else {
            // Custom object exception
            // eslint-disable-next-line no-throw-literal
            throw { cycle, type: "custom_fault" };
          }
        });
      };

      const triggerFailingTx = (cycle: number) => () => runFailingTx(db, cycle);

      // Run 100 cycles of transactions throwing different types of exceptions
      for (let i = 0; i < 100; i++) {
        expect(triggerFailingTx(i)).toThrow();

        // After each exception, verify immediately that:
        // 1. No changes were committed
        const orphan = db.get("SELECT id FROM ledger WHERE id = ?", [
          `failed_${i}`,
        ]);
        expect(orphan).toBeNull();

        // 2. The database is NOT locked and can read freely
        const base = db.get<{ amount: number }>(
          "SELECT amount FROM ledger WHERE id = 'base_1'",
        );
        expect(base?.amount).toBe(1000);
      }

      // After 100 failures, verify database autocommit and transaction state is fully operational
      const successResult = db.transaction(() => {
        db.run(
          "INSERT INTO ledger (id, account, amount) VALUES ('clean_recovery', 'rec', 500)",
        );
        return "SUCCESSFUL_TRANSACTION";
      });

      expect(successResult).toBe("SUCCESSFUL_TRANSACTION");

      const recRow = db.get<{ amount: number }>(
        "SELECT amount FROM ledger WHERE id = 'clean_recovery'",
      );
      expect(recRow?.amount).toBe(500);

      // Verify no open SQLite transaction exists by running native BEGIN / COMMIT directly
      expect(() => {
        db.exec("BEGIN; COMMIT;");
      }).not.toThrow();
    });
  });

  // ==========================================================================
  // 3. Foreign Key Constraints & Cascade Deletion Tree
  // ==========================================================================
  describe("3. Referential Integrity & Cascade Deletion Tree", () => {
    beforeEach(() => {
      runMigrations(db);
    });

    it("enforces foreign key rejection on invalid references at every level of the hierarchy", () => {
      // 1. lessons -> invalid creator_id
      expect(() => {
        db.run(
          "INSERT INTO lessons (id, creator_id, title, subject) VALUES ('l_err', 'missing_user', 'T', 'S')",
        );
      }).toThrow(/FOREIGN KEY constraint failed/i);

      // 2. lesson_activities -> invalid lesson_id
      expect(() => {
        db.run(
          `INSERT INTO lesson_activities (id, lesson_id, title, activity_type)
           VALUES ('a_err', 'missing_lesson', 'Act', 'whiteboard_prompt')`,
        );
      }).toThrow(/FOREIGN KEY constraint failed/i);

      // 3. sessions -> invalid host_teacher_id
      expect(() => {
        db.run(
          "INSERT INTO sessions (id, join_code, host_teacher_id, title) VALUES ('s_err', 'ABC-999', 'missing_teacher', 'Sess')",
        );
      }).toThrow(/FOREIGN KEY constraint failed/i);

      // 4. sessions -> invalid lesson_id
      // First create a valid teacher
      db.run(
        `INSERT INTO users (id, email, username, password_hash, salt, role)
         VALUES ('t_valid', 't@s.edu', 'Teacher', 'h', 's', 'teacher')`,
      );
      expect(() => {
        db.run(
          `INSERT INTO sessions (id, join_code, host_teacher_id, lesson_id, title)
           VALUES ('s_err2', 'DEF-999', 't_valid', 'missing_lesson', 'Sess')`,
        );
      }).toThrow(/FOREIGN KEY constraint failed/i);

      // 5. session_participants -> invalid session_id
      expect(() => {
        db.run(
          `INSERT INTO session_participants (id, session_id, user_id, display_name, role)
           VALUES ('sp_err', 'missing_sess', 't_valid', 'Host', 'teacher')`,
        );
      }).toThrow(/FOREIGN KEY constraint failed/i);

      // 6. session_participants -> invalid user_id
      // Create valid session first
      db.run(
        `INSERT INTO sessions (id, join_code, host_teacher_id, title)
         VALUES ('s_valid', 'GHI-999', 't_valid', 'Valid Sess')`,
      );
      expect(() => {
        db.run(
          `INSERT INTO session_participants (id, session_id, user_id, display_name, role)
           VALUES ('sp_err2', 's_valid', 'missing_user', 'Ghost', 'student')`,
        );
      }).toThrow(/FOREIGN KEY constraint failed/i);
    });

    it("executes deep cascade deletion: users -> lessons -> sessions -> session_participants -> submissions", () => {
      // --- Setup Hierarchy ---
      // Teacher A
      db.run(`
        INSERT INTO users (id, email, username, password_hash, salt, role)
        VALUES ('teacher_a', 'teacher_a@s.edu', 'Teacher A', 'hash', 'salt', 'teacher');
      `);

      // Teacher B (Independent control)
      db.run(`
        INSERT INTO users (id, email, username, password_hash, salt, role)
        VALUES ('teacher_b', 'teacher_b@s.edu', 'Teacher B', 'hash', 'salt', 'teacher');
      `);

      // Student 1 & 2
      db.run(`
        INSERT INTO users (id, email, username, password_hash, salt, role)
        VALUES
          ('student_1', 's1@s.edu', 'Student One', 'hash', 'salt', 'student'),
          ('student_2', 's2@s.edu', 'Student Two', 'hash', 'salt', 'student');
      `);

      // Lessons for Teacher A & Teacher B
      db.run(`
        INSERT INTO lessons (id, creator_id, title, subject)
        VALUES
          ('lesson_a1', 'teacher_a', 'Algebra A1', 'Math'),
          ('lesson_b1', 'teacher_b', 'Biology B1', 'Science');
      `);

      // Lesson activities for Lesson A1
      db.run(`
        INSERT INTO lesson_activities (id, lesson_id, title, activity_type)
        VALUES
          ('act_a1_1', 'lesson_a1', 'Quadratic Activity', 'whiteboard_prompt'),
          ('act_a1_2', 'lesson_a1', 'Linear Activity', 'free_draw');
      `);

      // Sessions for Teacher A & Teacher B
      db.run(`
        INSERT INTO sessions (id, join_code, lesson_id, host_teacher_id, title)
        VALUES
          ('sess_a1', 'AAA-111', 'lesson_a1', 'teacher_a', 'Live Math A1'),
          ('sess_b1', 'BBB-222', 'lesson_b1', 'teacher_b', 'Live Bio B1');
      `);

      // Participants for Session A1 (Teacher A, Student 1, Student 2)
      db.run(`
        INSERT INTO session_participants (id, session_id, user_id, display_name, role, can_draw)
        VALUES
          ('part_a_host', 'sess_a1', 'teacher_a', 'Teacher A', 'teacher', 1),
          ('part_a_s1', 'sess_a1', 'student_1', 'Student One', 'student', 1),
          ('part_a_s2', 'sess_a1', 'student_2', 'Student Two', 'student', 0);
      `);

      // Submissions for Session A1 by Student 1
      db.run(`
        INSERT INTO submissions (id, session_id, activity_id, student_id, content_elements)
        VALUES
          ('sub_a1', 'sess_a1', 'act_a1_1', 'student_1', '[]');
      `);

      // Whiteboard snapshots for Session A1
      db.run(`
        INSERT INTO whiteboard_snapshots (id, target_type, target_id, version, elements, app_state, created_by)
        VALUES
          ('snap_a1', 'session_shared', 'sess_a1', 1, '[]', '{}', 'teacher_a');
      `);

      // Verify baseline population
      expect(
        db.get("SELECT id FROM lessons WHERE id = 'lesson_a1'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM lesson_activities WHERE id = 'act_a1_1'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM sessions WHERE id = 'sess_a1'"),
      ).not.toBeNull();
      expect(
        db.query(
          "SELECT id FROM session_participants WHERE session_id = 'sess_a1'",
        ),
      ).toHaveLength(3);
      expect(
        db.get("SELECT id FROM submissions WHERE id = 'sub_a1'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM whiteboard_snapshots WHERE id = 'snap_a1'"),
      ).not.toBeNull();

      // --- TRIGGER: Delete Teacher A ---
      db.run("DELETE FROM users WHERE id = 'teacher_a'");

      // Verify Teacher A cascaded deletions:
      // 1. Lessons created by Teacher A deleted
      expect(
        db.get("SELECT id FROM lessons WHERE id = 'lesson_a1'"),
      ).toBeNull();

      // 2. Activities of deleted lessons deleted
      expect(
        db.get("SELECT id FROM lesson_activities WHERE id = 'act_a1_1'"),
      ).toBeNull();
      expect(
        db.get("SELECT id FROM lesson_activities WHERE id = 'act_a1_2'"),
      ).toBeNull();

      // 3. Sessions hosted by Teacher A deleted
      expect(db.get("SELECT id FROM sessions WHERE id = 'sess_a1'")).toBeNull();

      // 4. Session participants of deleted sessions deleted
      expect(
        db.query(
          "SELECT id FROM session_participants WHERE session_id = 'sess_a1'",
        ),
      ).toHaveLength(0);

      // 5. Submissions for deleted session deleted
      expect(
        db.get("SELECT id FROM submissions WHERE id = 'sub_a1'"),
      ).toBeNull();

      // 6. Snapshots created by Teacher A deleted
      expect(
        db.get("SELECT id FROM whiteboard_snapshots WHERE id = 'snap_a1'"),
      ).toBeNull();

      // Verify Student accounts NOT deleted
      expect(
        db.get("SELECT id FROM users WHERE id = 'student_1'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM users WHERE id = 'student_2'"),
      ).not.toBeNull();

      // Verify Teacher B and their resources completely untouched
      expect(
        db.get("SELECT id FROM users WHERE id = 'teacher_b'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM lessons WHERE id = 'lesson_b1'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM sessions WHERE id = 'sess_b1'"),
      ).not.toBeNull();
    });

    it("preserves live session when curriculum lesson is deleted (lesson_id SET NULL)", () => {
      db.run(`
        INSERT INTO users (id, email, username, password_hash, salt, role)
        VALUES ('teacher_c', 'tc@s.edu', 'Teacher C', 'hash', 'salt', 'teacher');
      `);

      db.run(`
        INSERT INTO lessons (id, creator_id, title, subject)
        VALUES ('lesson_c', 'teacher_c', 'Curriculum Draft', 'Art');
      `);

      db.run(`
        INSERT INTO sessions (id, join_code, lesson_id, host_teacher_id, title)
        VALUES ('sess_c', 'CCC-333', 'lesson_c', 'teacher_c', 'Live Art Session');
      `);

      // Verify session is linked to lesson
      const initialSess = db.get<{ lesson_id: string }>(
        "SELECT lesson_id FROM sessions WHERE id = 'sess_c'",
      );
      expect(initialSess?.lesson_id).toBe("lesson_c");

      // Delete the lesson
      db.run("DELETE FROM lessons WHERE id = 'lesson_c'");

      // Verify lesson is deleted
      expect(db.get("SELECT id FROM lessons WHERE id = 'lesson_c'")).toBeNull();

      // Verify session survives and lesson_id is now NULL (ON DELETE SET NULL)
      const survivingSess = db.get<{
        id: string;
        lesson_id: string | null;
        title: string;
      }>("SELECT id, lesson_id, title FROM sessions WHERE id = 'sess_c'");
      expect(survivingSess).not.toBeNull();
      expect(survivingSess?.lesson_id).toBeNull();
      expect(survivingSess?.title).toBe("Live Art Session");
    });

    it("cascades student deletion removing only their participant and submission records", () => {
      db.run(`
        INSERT INTO users (id, email, username, password_hash, salt, role)
        VALUES
          ('teacher_d', 'td@s.edu', 'Teacher D', 'hash', 'salt', 'teacher'),
          ('student_del', 'sdel@s.edu', 'Student Del', 'hash', 'salt', 'student');
      `);

      db.run(`
        INSERT INTO sessions (id, join_code, host_teacher_id, title)
        VALUES ('sess_d', 'DDD-444', 'teacher_d', 'Session D');
      `);

      db.run(`
        INSERT INTO session_participants (id, session_id, user_id, display_name, role)
        VALUES ('part_del', 'sess_d', 'student_del', 'Student Del', 'student');
      `);

      db.run(`
        INSERT INTO submissions (id, session_id, student_id, content_elements)
        VALUES ('sub_del', 'sess_d', 'student_del', '[]');
      `);

      // Delete student
      db.run("DELETE FROM users WHERE id = 'student_del'");

      // Verify student's participant and submission are removed
      expect(
        db.get("SELECT id FROM session_participants WHERE id = 'part_del'"),
      ).toBeNull();
      expect(
        db.get("SELECT id FROM submissions WHERE id = 'sub_del'"),
      ).toBeNull();

      // Verify session and teacher remain untouched
      expect(
        db.get("SELECT id FROM sessions WHERE id = 'sess_d'"),
      ).not.toBeNull();
      expect(
        db.get("SELECT id FROM users WHERE id = 'teacher_d'"),
      ).not.toBeNull();
    });
  });
});
