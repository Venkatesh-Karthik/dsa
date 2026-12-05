export type UserRole = "teacher" | "student" | "personal" | "admin";
export type LessonStatus = "draft" | "published" | "archived";
export type ActivityType =
  | "whiteboard_prompt"
  | "quiz"
  | "coding_challenge"
  | "free_draw"
  | "fill_in_the_blank";
export type SessionStatus = "waiting" | "active" | "paused" | "ended";
export type ClassroomMode =
  | "lecture"
  | "collaborative"
  | "independent"
  | "review";
export type ParticipantRole = "teacher" | "student" | "co_host";
export type SnapshotTargetType =
  | "lesson"
  | "session_shared"
  | "session_student"
  | "submission";
export type SubmissionStatus = "draft" | "submitted" | "reviewed" | "graded";

export interface UserRecord {
  id: string;
  email: string;
  username: string;
  password_hash: string;
  salt: string;
  role: UserRole;
  avatar_url: string | null;
  is_guest: number; // 0 or 1
  metadata: string; // JSON string
  created_at: string;
  updated_at: string;
}

export interface AuthSessionRecord {
  id: string;
  user_id: string;
  token_hash: string;
  user_agent: string | null;
  ip_address: string | null;
  expires_at: string;
  created_at: string;
}

export interface LessonRecord {
  id: string;
  creator_id: string;
  title: string;
  subject: string;
  description: string | null;
  status: LessonStatus;
  metadata: string; // JSON string
  created_at: string;
  updated_at: string;
}

export interface LessonActivityRecord {
  id: string;
  lesson_id: string;
  title: string;
  activity_type: ActivityType;
  order_index: number;
  instructions: string | null;
  template_elements: string | null; // JSON array of ExcalidrawElement
  rubric: string | null; // JSON object
  created_at: string;
  updated_at: string;
}

export interface SessionRecord {
  id: string;
  join_code: string;
  lesson_id: string | null;
  host_teacher_id: string;
  title: string;
  status: SessionStatus;
  mode: ClassroomMode;
  allow_student_draw: number; // 0 or 1
  allow_student_chat: number; // 0 or 1
  settings: string; // JSON string
  started_at: string;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionParticipantRecord {
  id: string;
  session_id: string;
  user_id: string;
  display_name: string;
  role: ParticipantRole;
  can_draw: number; // 0 or 1
  is_muted: number; // 0 or 1
  is_locked: number; // 0 or 1
  hand_raised: number; // 0 or 1
  connected_at: string;
  last_seen_at: string;
}

export interface WhiteboardSnapshotRecord {
  id: string;
  target_type: SnapshotTargetType;
  target_id: string;
  version: number;
  elements: string; // JSON array
  app_state: string; // JSON object
  thumbnail_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface WhiteboardAssetRecord {
  id: string;
  mime_type: string;
  data_blob: Uint8Array | Buffer;
  size_bytes: number;
  created_by: string | null;
  created_at: string;
}

export interface SubmissionRecord {
  id: string;
  session_id: string;
  activity_id: string | null;
  student_id: string;
  status: SubmissionStatus;
  content_elements: string; // JSON array
  content_app_state: string | null; // JSON object
  student_notes: string | null;
  grade: number | null;
  teacher_feedback: string | null;
  teacher_annotation_elements: string | null; // JSON array
  submitted_at: string;
  graded_at: string | null;
  graded_by: string | null;
}

export interface SchemaMigrationRecord {
  id: number;
  migration_name: string;
  applied_at: string;
}
