/**
 * SMART ZERO Platform — Submission Grading & Visual Feedback Types (Feature F-24)
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { FeedbackType, ISessionWsClient } from "../../components/whiteboard/types";
import type { SubmissionData } from "../../platform/api/submissionApi";

export interface RubricCriterion {
  id?: string;
  key?: string;
  title?: string;
  name?: string;
  description: string;
  maxPoints: number;
}

export interface ActivityRubric {
  totalMaxPoints?: number;
  maxTotalPoints?: number;
  criteria: RubricCriterion[];
  guidanceNotes?: string;
}

export interface SubmissionReviewItem {
  id: string;
  sessionId: string;
  activityId: string | null;
  activityTitle?: string;
  studentId: string;
  studentName: string;
  status: "submitted" | "graded" | "reviewed";
  contentElements: ExcalidrawElement[];
  contentAppState: Record<string, any> | null;
  studentNotes: string | null;
  grade: number | null;
  teacherFeedback: string | null;
  teacherAnnotationElements: ExcalidrawElement[] | null;
  submittedAt: string;
  gradedAt: string | null;
  gradedBy: string | null;
}

export interface SubmissionGradingReviewProps {
  sessionId: string;
  lessonId?: string;
  initialSubmissionId?: string;
  wsClient?: ISessionWsClient | null;
  token?: string;
  onClose?: () => void;
  onGradeComplete?: (submissionId: string, score: number) => void;
  className?: string;
  ownerDocument?: Document;
}

export interface SubmissionListSidebarProps {
  submissions: SubmissionReviewItem[];
  selectedSubmissionId: string | null;
  onSelectSubmission: (id: string) => void;
  activityFilter?: string;
  onActivityFilterChange?: (activityId: string) => void;
  activitiesList?: Array<{ id: string; title: string }>;
  ownerDocument?: Document;
}

export interface TeacherFeedbackToolbarProps {
  activeFeedbackType: FeedbackType;
  onChangeFeedbackType: (type: FeedbackType) => void;
  activeTool: "freedraw" | "arrow" | "text" | "rectangle";
  onChangeTool: (tool: "freedraw" | "arrow" | "text" | "rectangle") => void;
  onInsertStamp: (stampType: "correct" | "recheck" | "star" | "hint") => void;
  layerVisibility: "all" | "student_only" | "feedback_only";
  onChangeLayerVisibility: (v: "all" | "student_only" | "feedback_only") => void;
  onClearFeedback?: () => void;
  ownerDocument?: Document;
}

export interface RubricGradingFormProps {
  rubric: ActivityRubric | null;
  scores: Record<string, number>;
  onScoresChange: (scores: Record<string, number>) => void;
  qualitativeFeedback: string;
  onQualitativeFeedbackChange: (text: string) => void;
  studentNotes?: string | null;
  onSaveGrade: () => void;
  onSaveAndNext?: () => void;
  isSaving?: boolean;
  ownerDocument?: Document;
}
