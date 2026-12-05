import { describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  createDatabase,
  type DatabaseService,
} from "../../server/db/connection";

describe("DatabaseService (node:sqlite Engine)", () => {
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

  describe("1. Connection & Pragmas", () => {
    it("configures foreign keys and busy timeout pragmas", () => {
      const fk = db.get<{ foreign_keys: number }>("PRAGMA foreign_keys;");
      expect(fk?.foreign_keys).toBe(1);

      const timeout = db.get<{ timeout: number }>("PRAGMA busy_timeout;");
      expect(timeout?.timeout).toBe(5000);
    });

    it("reports memory location and exposes raw instance", () => {
      expect(db.location).toBe(":memory:");
      expect(db.raw).toBeDefined();
    });
  });

  describe("2. Parameter Normalization", () => {
    beforeEach(() => {
      db.exec(`
        CREATE TABLE test_types (
          id TEXT PRIMARY KEY,
          bool_val INTEGER,
          date_val TEXT,
          null_val TEXT,
          num_val REAL,
          blob_val BLOB
        );
      `);
    });

    it("normalizes boolean true/false to 1/0 without node:sqlite parameter errors", () => {
      db.run("INSERT INTO test_types (id, bool_val) VALUES (?, ?)", [
        "row1",
        true,
      ]);
      db.run("INSERT INTO test_types (id, bool_val) VALUES (?, ?)", [
        "row2",
        false,
      ]);

      const r1 = db.get<{ bool_val: number }>(
        "SELECT bool_val FROM test_types WHERE id = 'row1'",
      );
      const r2 = db.get<{ bool_val: number }>(
        "SELECT bool_val FROM test_types WHERE id = 'row2'",
      );

      expect(r1?.bool_val).toBe(1);
      expect(r2?.bool_val).toBe(0);
    });

    it("normalizes undefined to null", () => {
      db.run("INSERT INTO test_types (id, null_val) VALUES (?, ?)", [
        "row3",
        undefined,
      ]);

      const r3 = db.get<{ null_val: string | null }>(
        "SELECT null_val FROM test_types WHERE id = 'row3'",
      );
      expect(r3?.null_val).toBeNull();
    });

    it("normalizes Date instances to ISO strings", () => {
      const now = new Date("2026-11-10T12:00:00.000Z");
      db.run("INSERT INTO test_types (id, date_val) VALUES (?, ?)", [
        "row4",
        now,
      ]);

      const r4 = db.get<{ date_val: string }>(
        "SELECT date_val FROM test_types WHERE id = 'row4'",
      );
      expect(r4?.date_val).toBe("2026-11-10T12:00:00.000Z");
    });

    it("stores and retrieves binary BLOBs and numbers", () => {
      const bytes = new Uint8Array([1, 2, 3, 4, 5]);
      db.run(
        "INSERT INTO test_types (id, num_val, blob_val) VALUES (?, ?, ?)",
        ["row5", 42.5, bytes],
      );

      const r5 = db.get<{ num_val: number; blob_val: Uint8Array }>(
        "SELECT num_val, blob_val FROM test_types WHERE id = 'row5'",
      );
      expect(r5?.num_val).toBe(42.5);
      expect(r5?.blob_val).toBeDefined();
    });
  });

  describe("3. Query Operations (run, get, query)", () => {
    beforeEach(() => {
      db.exec(`
        CREATE TABLE items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          quantity INTEGER NOT NULL
        );
      `);
    });

    it("run() returns changes and lastInsertRowid", () => {
      const res1 = db.run("INSERT INTO items (name, quantity) VALUES (?, ?)", [
        "Apple",
        10,
      ]);
      expect(res1.changes).toBe(1);
      expect(Number(res1.lastInsertRowid)).toBe(1);

      const res2 = db.run("INSERT INTO items (name, quantity) VALUES (?, ?)", [
        "Banana",
        20,
      ]);
      expect(res2.changes).toBe(1);
      expect(Number(res2.lastInsertRowid)).toBe(2);
    });

    it("get() returns matching row or null", () => {
      db.run("INSERT INTO items (name, quantity) VALUES (?, ?)", [
        "Cherry",
        15,
      ]);

      const found = db.get<{ name: string; quantity: number }>(
        "SELECT name, quantity FROM items WHERE name = ?",
        ["Cherry"],
      );
      expect(found).not.toBeNull();
      expect(found?.name).toBe("Cherry");
      expect(found?.quantity).toBe(15);

      const missing = db.get("SELECT * FROM items WHERE name = ?", [
        "Nonexistent",
      ]);
      expect(missing).toBeNull();
    });

    it("query() returns array of matching rows or empty array", () => {
      db.run("INSERT INTO items (name, quantity) VALUES (?, ?)", ["ItemA", 5]);
      db.run("INSERT INTO items (name, quantity) VALUES (?, ?)", ["ItemB", 10]);
      db.run("INSERT INTO items (name, quantity) VALUES (?, ?)", ["ItemC", 15]);

      const all = db.query<{ name: string }>(
        "SELECT name FROM items ORDER BY id ASC",
      );
      expect(all).toHaveLength(3);
      expect(all.map((i) => i.name)).toEqual(["ItemA", "ItemB", "ItemC"]);

      const none = db.query("SELECT * FROM items WHERE quantity > 100");
      expect(none).toEqual([]);
    });
  });

  describe("4. Transactions & Nested Savepoints", () => {
    beforeEach(() => {
      db.exec(`
        CREATE TABLE accounts (
          id TEXT PRIMARY KEY,
          balance INTEGER NOT NULL
        );
      `);
      db.run("INSERT INTO accounts VALUES ('A', 100)");
      db.run("INSERT INTO accounts VALUES ('B', 50)");
    });

    it("commits transaction when successful", () => {
      db.transaction(() => {
        db.run("UPDATE accounts SET balance = balance - 20 WHERE id = 'A'");
        db.run("UPDATE accounts SET balance = balance + 20 WHERE id = 'B'");
      });

      const accA = db.get<{ balance: number }>(
        "SELECT balance FROM accounts WHERE id = 'A'",
      );
      const accB = db.get<{ balance: number }>(
        "SELECT balance FROM accounts WHERE id = 'B'",
      );

      expect(accA?.balance).toBe(80);
      expect(accB?.balance).toBe(70);
    });

    it("rolls back transaction when an error occurs", () => {
      expect(() => {
        db.transaction(() => {
          db.run("UPDATE accounts SET balance = balance - 20 WHERE id = 'A'");
          throw new Error("Simulated transfer failure");
        });
      }).toThrow("Simulated transfer failure");

      const accA = db.get<{ balance: number }>(
        "SELECT balance FROM accounts WHERE id = 'A'",
      );
      expect(accA?.balance).toBe(100);
    });

    it("handles nested savepoint rollbacks without rolling back outer transaction", () => {
      db.transaction(() => {
        // Outer modification
        db.run("UPDATE accounts SET balance = balance + 50 WHERE id = 'A'"); // A = 150

        // Nested sub-transaction fails
        try {
          db.transaction(() => {
            db.run(
              "UPDATE accounts SET balance = balance + 1000 WHERE id = 'B'",
            );
            throw new Error("Inner transaction failure");
          });
        } catch {
          // Catch and continue outer transaction
        }

        // Another outer modification
        db.run("UPDATE accounts SET balance = balance + 10 WHERE id = 'B'"); // B = 60
      });

      const accA = db.get<{ balance: number }>(
        "SELECT balance FROM accounts WHERE id = 'A'",
      );
      const accB = db.get<{ balance: number }>(
        "SELECT balance FROM accounts WHERE id = 'B'",
      );

      expect(accA?.balance).toBe(150);
      expect(accB?.balance).toBe(60);
    });
  });
});
