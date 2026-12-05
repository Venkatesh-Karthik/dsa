import fs from "node:fs";
import path from "node:path";

import {
  type DatabaseService,
  getDatabase,
  createDatabase,
} from "./connection";

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
  total: number;
}

/**
 * Initializes the _schema_migrations tracker table if it does not exist.
 */
export function initMigrationsTable(db: DatabaseService): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      migration_name TEXT UNIQUE NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

/**
 * Returns a list of migration file names that have already been recorded in _schema_migrations.
 */
export function getAppliedMigrations(db: DatabaseService): string[] {
  initMigrationsTable(db);
  const rows = db.query<{ migration_name: string }>(
    `SELECT migration_name FROM _schema_migrations ORDER BY id ASC`,
  );
  return rows.map((r) => r.migration_name);
}

/**
 * Runs all pending migrations in alphabetical order.
 * Each migration is wrapped in an isolated atomic transaction.
 * If a migration fails, the transaction is rolled back and an error is thrown.
 */
export function runMigrations(
  dbOrPath?: DatabaseService | string,
  migrationsDir?: string,
): MigrationResult {
  let dbInstance: DatabaseService;
  if (!dbOrPath) {
    dbInstance = getDatabase();
  } else if (typeof dbOrPath === "string") {
    dbInstance = createDatabase(dbOrPath);
  } else {
    dbInstance = dbOrPath;
  }

  const dir = migrationsDir || path.resolve(__dirname, "migrations");

  if (!fs.existsSync(dir)) {
    throw new Error(`Migrations directory not found: ${dir}`);
  }

  initMigrationsTable(dbInstance);
  const alreadyApplied = getAppliedMigrations(dbInstance);
  const appliedSet = new Set(alreadyApplied);

  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  const newlyApplied: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      continue;
    }

    const filePath = path.join(dir, file);
    const sql = fs.readFileSync(filePath, "utf-8");

    // Execute migration inside an atomic transaction
    dbInstance.transaction(() => {
      dbInstance.exec(sql);
      dbInstance.run(
        `INSERT INTO _schema_migrations (migration_name) VALUES (?)`,
        [file],
      );
    });

    newlyApplied.push(file);
  }

  return {
    applied: newlyApplied,
    alreadyApplied,
    total: files.length,
  };
}

/**
 * Checks whether all migrations in the directory have been applied.
 */
export function isDatabaseUpToDate(
  db?: DatabaseService,
  migrationsDir?: string,
): boolean {
  const dbInstance = db || getDatabase();
  const dir = migrationsDir || path.resolve(__dirname, "migrations");
  if (!fs.existsSync(dir)) {
    return false;
  }

  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".sql"));

  const applied = getAppliedMigrations(dbInstance);
  const appliedSet = new Set(applied);

  return files.every((f) => appliedSet.has(f));
}

/**
 * Object-oriented Migrator helper class
 */
export class Migrator {
  private _db?: DatabaseService;
  private migrationsDir?: string;

  constructor(db?: DatabaseService, migrationsDir?: string) {
    this._db = db;
    this.migrationsDir = migrationsDir;
  }

  private get db(): DatabaseService {
    return this._db || getDatabase();
  }

  public run(): MigrationResult {
    return runMigrations(this.db, this.migrationsDir);
  }

  public getApplied(): string[] {
    return getAppliedMigrations(this.db);
  }

  public isUpToDate(): boolean {
    return isDatabaseUpToDate(this.db, this.migrationsDir);
  }
}
