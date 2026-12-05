-- ============================================================================
-- SMART ZERO SCHEMA MIGRATION 002: ADD PERSONAL USER ROLE
-- ============================================================================

CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('teacher', 'student', 'personal', 'admin')),
  avatar_url TEXT,
  is_guest INTEGER NOT NULL DEFAULT 0 CHECK(is_guest IN (0, 1)),
  metadata JSON DEFAULT '{}' CHECK(metadata IS NULL OR json_valid(metadata)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO users_new SELECT * FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_is_guest ON users(is_guest);
