-- ============================================================================
-- SMART ZERO SCHEMA MIGRATION 001: INITIAL SCHEMA
-- Engine: SQLite 3 (node:sqlite DatabaseSync)
-- Tables: 10 relational tables + 22 indexes
-- ============================================================================

-- 1. Schema Migrations Log
CREATE TABLE IF NOT EXISTS _schema_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  migration_name TEXT UNIQUE NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Users (Unified Teacher and Student Actors)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('teacher', 'student', 'admin')),
  avatar_url TEXT,
  is_guest INTEGER NOT NULL DEFAULT 0 CHECK(is_guest IN (0, 1)),
  metadata JSON DEFAULT '{}' CHECK(metadata IS NULL OR json_valid(metadata)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_is_guest ON users(is_guest);

-- 3. Authentication Sessions (Token Revocation & Management)
CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_token ON auth_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

-- 4. Lessons (Curriculum Units Created by Teachers)
CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'published', 'archived')),
  metadata JSON DEFAULT '{}' CHECK(metadata IS NULL OR json_valid(metadata)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lessons_creator ON lessons(creator_id);
CREATE INDEX IF NOT EXISTS idx_lessons_status ON lessons(status);

-- 5. Lesson Activities (Interactive Slides & Problem Prompts)
CREATE TABLE IF NOT EXISTS lesson_activities (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  activity_type TEXT NOT NULL CHECK(activity_type IN (
    'whiteboard_prompt', 'quiz', 'coding_challenge', 'free_draw', 'fill_in_the_blank'
  )),
  order_index INTEGER NOT NULL DEFAULT 0,
  instructions TEXT,
  template_elements JSON CHECK(template_elements IS NULL OR json_valid(template_elements)),
  rubric JSON CHECK(rubric IS NULL OR json_valid(rubric)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_activities_lesson ON lesson_activities(lesson_id, order_index);

-- 6. Live Sessions (Real-Time Classroom Instances)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  join_code TEXT UNIQUE NOT NULL,
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  host_teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('waiting', 'active', 'paused', 'ended')),
  mode TEXT NOT NULL DEFAULT 'lecture' CHECK(mode IN ('lecture', 'collaborative', 'independent', 'review')),
  allow_student_draw INTEGER NOT NULL DEFAULT 0 CHECK(allow_student_draw IN (0, 1)),
  allow_student_chat INTEGER NOT NULL DEFAULT 1 CHECK(allow_student_chat IN (0, 1)),
  settings JSON DEFAULT '{}' CHECK(settings IS NULL OR json_valid(settings)),
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_code ON sessions(join_code);
CREATE INDEX IF NOT EXISTS idx_sessions_host ON sessions(host_teacher_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_sessions_lesson ON sessions(lesson_id);

-- 7. Session Participants (Active Students & Co-hosts)
CREATE TABLE IF NOT EXISTS session_participants (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('teacher', 'student', 'co_host')),
  can_draw INTEGER NOT NULL DEFAULT 0 CHECK(can_draw IN (0, 1)),
  is_muted INTEGER NOT NULL DEFAULT 0 CHECK(is_muted IN (0, 1)),
  is_locked INTEGER NOT NULL DEFAULT 0 CHECK(is_locked IN (0, 1)),
  hand_raised INTEGER NOT NULL DEFAULT 0 CHECK(hand_raised IN (0, 1)),
  connected_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_participants_session ON session_participants(session_id);
CREATE INDEX IF NOT EXISTS idx_participants_user ON session_participants(user_id);

-- 8. Whiteboard Snapshots (Authoritative Excalidraw Scenes)
CREATE TABLE IF NOT EXISTS whiteboard_snapshots (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK(target_type IN ('lesson', 'session_shared', 'session_student', 'submission')),
  target_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  elements JSON NOT NULL CHECK(json_valid(elements)),
  app_state JSON NOT NULL CHECK(json_valid(app_state)),
  thumbnail_url TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_snapshots_target ON whiteboard_snapshots(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_creator ON whiteboard_snapshots(created_by);

-- 9. Whiteboard Assets (Embedded Images / Files)
CREATE TABLE IF NOT EXISTS whiteboard_assets (
  id TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_blob BLOB NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_assets_creator ON whiteboard_assets(created_by);

-- 10. Student Submissions (Completed Activities & Whiteboard Work)
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  activity_id TEXT REFERENCES lesson_activities(id) ON DELETE SET NULL,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('draft', 'submitted', 'reviewed', 'graded')),
  content_elements JSON NOT NULL CHECK(json_valid(content_elements)),
  content_app_state JSON CHECK(content_app_state IS NULL OR json_valid(content_app_state)),
  student_notes TEXT,
  grade REAL,
  teacher_feedback TEXT,
  teacher_annotation_elements JSON CHECK(teacher_annotation_elements IS NULL OR json_valid(teacher_annotation_elements)),
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  graded_at TEXT,
  graded_by TEXT REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_submissions_session ON submissions(session_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_activity ON submissions(activity_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);
