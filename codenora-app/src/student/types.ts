/**
 * SMART ZERO Platform — Student Space Type Definitions
 */

import type { ClassroomMode } from "../components/whiteboard/types";
import type { LessonActivityRecord } from "../platform/api/lessonApi";
import type { SubmissionData } from "../platform/api/submissionApi";

export type ActivityRecord = LessonActivityRecord;
export type SubmissionRecord = SubmissionData;

export type StudentView = "dashboard" | "join" | "workspace" | "submitted" | "feedback";

export interface StudentProfile {
  id: string;
  name: string;
  isGuest: boolean;
  token?: string;
}

export interface StudentSessionState {
  sessionId: string;
  roomCode: string;
  title: string;
  classroomMode: ClassroomMode;
  isFrozen: boolean;
  isPaused?: boolean;
  activeActivityId?: string;
  activeActivity?: LessonActivityRecord | null;
  teacherId?: string;
  teacherName?: string;
  teacherViewport?: {
    scrollX: number;
    scrollY: number;
    zoom: number;
  };
}

export interface StudentSpaceProps {
  initialRoomCode?: string;
  initialStudentName?: string;
  studentToken?: string;
  apiBaseUrl?: string;
  wsBaseUrl?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
  onExit?: () => void;
  className?: string;
  initialView?: StudentView;
}

