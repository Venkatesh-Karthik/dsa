import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export interface DatabaseService {
  /** Execute a SELECT query returning all matching rows */
  query<T = any>(sql: string, params?: any[]): T[];
  /** Execute a SELECT query returning the first matching row or null */
  get<T = any>(sql: string, params?: any[]): T | null;
  /** Execute an INSERT, UPDATE, or DELETE statement */
  run(
    sql: string,
    params?: any[],
  ): { changes: number; lastInsertRowid: number | bigint };
  /** Execute raw SQL batch statements (e.g. DDL scripts or multi-line commands) */
  exec(sql: string): void;
  /** Execute a callback inside an atomic transaction (supports nested calls via SAVEPOINT) */
  transaction<T>(fn: () => T): T;
  /** Close the database connection */
  close(): void;
  /** Access the raw node:sqlite DatabaseSync instance */
  readonly raw: DatabaseSync;
  /** The location path of the database (:memory: or file path) */
  readonly location: string;
}

export interface DatabaseOptions {
  enableForeignKeyConstraints?: boolean;
  busyTimeoutMs?: number;
  walMode?: boolean;
}

/**
 * Normalizes parameters for node:sqlite.
 * node:sqlite accepts only: null | number | bigint | string | Uint8Array.
 * Converts:
 * - undefined -> null
 * - boolean -> 1 | 0
 * - Date -> ISO string
 */
export function normalizeParam(value: any): any {
  if (value === undefined) {
    return null;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}

export function normalizeParams(params?: any[]): any[] {
  if (!params || !Array.isArray(params)) {
    return [];
  }
  return params.map(normalizeParam);
}

/**
 * Creates and configures a DatabaseService instance wrapping node:sqlite.
 * Supports both file-backed paths and ':memory:'.
 */
export function createDatabase(
  location?: string,
  options: DatabaseOptions = {},
): DatabaseService {
  const dbLocation =
    location ||
    process.env.DATABASE_PATH ||
    path.resolve(process.cwd(), "server/data/smart_zero.db");
  const busyTimeout = options.busyTimeoutMs ?? 5000;
  const enableFK = options.enableForeignKeyConstraints ?? true;
  const walMode = options.walMode ?? true;

  // Auto-create directory for file-backed databases
  if (dbLocation !== ":memory:") {
    const dir = path.dirname(dbLocation);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const rawDb = new DatabaseSync(dbLocation, {
    enableForeignKeyConstraints: enableFK,
  });

  // Configure SQLite Engine Pragmas - set busy_timeout first so concurrent opens wait
  rawDb.exec(`PRAGMA busy_timeout = ${busyTimeout};`);
  if (enableFK) {
    rawDb.exec("PRAGMA foreign_keys = ON;");
  }
  if (walMode && dbLocation !== ":memory:") {
    rawDb.exec("PRAGMA journal_mode = WAL;");
  }
  rawDb.exec("PRAGMA synchronous = NORMAL;");
  rawDb.exec("PRAGMA temp_store = MEMORY;");

  let transactionDepth = 0;

  const service: DatabaseService = {
    get raw() {
      return rawDb;
    },

    get location() {
      return dbLocation;
    },

    query<T = any>(sql: string, params: any[] = []): T[] {
      const boundParams = normalizeParams(params);
      const stmt = rawDb.prepare(sql);
      return stmt.all(...boundParams) as T[];
    },

    get<T = any>(sql: string, params: any[] = []): T | null {
      const boundParams = normalizeParams(params);
      const stmt = rawDb.prepare(sql);
      const result = stmt.get(...boundParams);
      return (result ?? null) as T | null;
    },

    run(
      sql: string,
      params: any[] = [],
    ): { changes: number; lastInsertRowid: number | bigint } {
      const boundParams = normalizeParams(params);
      const stmt = rawDb.prepare(sql);
      const result = stmt.run(...boundParams);
      return {
        changes:
          typeof result.changes === "bigint"
            ? Number(result.changes)
            : result.changes,
        lastInsertRowid: result.lastInsertRowid,
      };
    },

    exec(sql: string): void {
      rawDb.exec(sql);
    },

    transaction<T>(fn: () => T): T {
      const savepointName = `sp_${transactionDepth++}`;
      rawDb.exec(`SAVEPOINT ${savepointName}`);
      try {
        const result = fn();
        rawDb.exec(`RELEASE SAVEPOINT ${savepointName}`);
        return result;
      } catch (error) {
        rawDb.exec(`ROLLBACK TO SAVEPOINT ${savepointName}`);
        rawDb.exec(`RELEASE SAVEPOINT ${savepointName}`);
        throw error;
      } finally {
        transactionDepth--;
      }
    },

    close(): void {
      rawDb.close();
    },
  };

  return service;
}

// Default singleton instance for application runtime
let defaultDbInstance: DatabaseService | null = null;

export function getDatabase(): DatabaseService {
  if (!defaultDbInstance) {
    defaultDbInstance = createDatabase();
  }
  return defaultDbInstance;
}

export function resetDefaultDatabase(): void {
  if (defaultDbInstance) {
    try {
      defaultDbInstance.close();
    } catch {
      // ignore
    }
    defaultDbInstance = null;
  }
}

export const db: DatabaseService = new Proxy({} as DatabaseService, {
  get(_target, prop) {
    const instance = getDatabase();
    const value = (instance as any)[prop];
    if (typeof value === "function") {
      return value.bind(instance);
    }
    return value;
  },
});
