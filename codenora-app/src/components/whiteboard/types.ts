/**
 * SMART ZERO Educational Platform — Shared Whiteboard Canvas Types
 */

import type { ReactNode } from "react";
import type {
  ExcalidrawImperativeAPI,
  ExcalidrawProps,
  AppState,
  UIAppState,
  UIOptions,
  UIConfig,
  InteractionConfig,
  ToolType,
} from "@excalidraw/excalidraw/types";
import type {
  ExcalidrawElement,
  OrderedExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type { ClassroomMode, ParticipantPermissions } from "../../../../server/types/ws";

export type { ClassroomMode, ParticipantPermissions };

export type UserRole = "teacher" | "student";

export type ScaffoldLevel = "baseline" | "guided" | "hint" | "solution";

export type PedagogicalRole =
  | "prompt_statement"
  | "question_container"
  | "diagram_base"
  | "starter_code"
  | "token_bank"
  | "target_slot"
  | "student_response"
  | "teacher_feedback"
  | "scratchpad";

export type FeedbackType = "correction" | "praise" | "guidance" | "comment";

export interface EducationalMetadata {
  /** Unique ID of the lesson activity from lesson_activities table */
  activityId: string;
  /** Sub-prompt or step identifier within the activity */
  promptId?: string;
  /** Scaffolding tier */
  scaffoldLevel?: ScaffoldLevel;
  /** Criterion key for automated/manual rubric scoring */
  rubricKey?: string;
  /** Pedagogical role of this element */
  pedagogicalRole: PedagogicalRole;
  /** Role of author creating this element */
  authorRole: "teacher" | "student" | "system";
  /** User ID of creator */
  authorId?: string;
  /** Max rubric points attributable to this element/step */
  maxPoints?: number;
  /** Points awarded by teacher during grading */
  pointsAwarded?: number;
  /** Is this part of the baseline template? */
  isTemplate?: boolean;
  /** If true, student client cannot unlock, move, or delete */
  templateLocked?: boolean;
  /** If true, this is non-destructive teacher visual feedback */
  feedbackElement?: boolean;
  /** Subtype of feedback */
  feedbackType?: FeedbackType;
  /** Optional pointer to an associated student element */
  linkedElementId?: string;
  /** Expected answer value or matching token target */
  expectedValue?: string | number | boolean;
  /** Creation or tagging timestamp (ms) */
  taggedAt?: number;
  /** Additional activity-specific parameters */
  extra?: Record<string, unknown>;
}

export interface ActivityMetrics {
  totalElements: number;
  templateElementsCount: number;
  studentElementsCount: number;
  feedbackElementsCount: number;
  totalMaxPoints: number;
  totalPointsAwarded: number;
  answeredPrompts: string[];
  rubricKeys: string[];
}

export interface LayerSplitResult {
  templateElements: ExcalidrawElement[];
  studentElements: ExcalidrawElement[];
  feedbackElements: ExcalidrawElement[];
}

export interface UserToFollow {
  socketId?: string;
  username?: string;
}

export interface PresenterViewportPayload {
  scrollX: number;
  scrollY: number;
  zoom: number;
  /** [minX, minY, maxX, maxY] in scene coordinates */
  sceneBounds: [number, number, number, number];
  timestamp: number;
}

export interface CanvasModeInput {
  role: UserRole;
  mode: ClassroomMode;
  isPaused?: boolean;
  readOnly?: boolean;
  toolWhitelist?: string[];
  userToFollow?: UserToFollow;
}

export interface ComputedCanvasConfig {
  viewModeEnabled: boolean;
  interaction: boolean | InteractionConfig;
  activeTool?: ExcalidrawProps["activeTool"];
  ui: boolean | UIConfig;
  UIOptions: Partial<UIOptions>;
  isFrozen: boolean;
  freezeMessage?: string;
}

export interface SharedWhiteboardCanvasProps {
  /** User role determining authoring & moderation capabilities */
  role: UserRole;

  /** Active pedagogical classroom mode */
  mode: ClassroomMode;

  /** Global teacher pause flag (freezes all student canvases) */
  isPaused?: boolean;

  /** Explicit read-only mode override */
  readOnly?: boolean;

  /** Optional tool whitelist (e.g. ['freedraw', 'selection']) */
  toolWhitelist?: string[];

  /** Remote presenter whose viewport this canvas should follow */
  userToFollow?: UserToFollow;

  /** Initial scene elements */
  initialElements?: readonly ExcalidrawElement[];

  /** Initial editor app state */
  initialAppState?: Record<string, any>;

  /** Teacher feedback annotation layer (rendered on top) */
  feedbackLayer?: readonly ExcalidrawElement[];

  /** Scene change listener */
  onSceneChange?: (
    elements: readonly OrderedExcalidrawElement[],
    appState: UIAppState,
  ) => void;

  /** Snapshot export callback */
  onSnapshotReady?: (blob: Blob, elements: readonly ExcalidrawElement[]) => void;

  /** Callback fired as soon as the imperative API is available */
  onExcalidrawAPI?: (api: ExcalidrawImperativeAPI | null) => void;

  /** UI overlay children (mounted above canvas) */
  children?: ReactNode;

  /** Optional custom class name */
  className?: string;

  /** Optional custom theme */
  theme?: "light" | "dark";

  /** Optional owner document for strict DOM ownership compliance */
  ownerDocument?: Document;
}

export interface SharedWhiteboardCanvasHandle {
  /** Underlying Excalidraw imperative API instance */
  getAPI(): ExcalidrawImperativeAPI | null;

  /** Programmatic scene update with automatic version/ordering safety */
  updateScene(params: {
    elements?: readonly ExcalidrawElement[];
    appState?: Partial<AppState>;
    commitToHistory?: boolean;
  }): void;

  /** Smoothly centers and zooms the viewport to fit current non-deleted content */
  scrollToContent(animationDurationMs?: number): void;

  /** Retrieves all active, non-deleted scene elements */
  getSceneElements(): readonly NonDeletedExcalidrawElement[];

  /** Generates a PNG or WebP blob snapshot for submissions and thumbnails */
  exportSnapshot(options?: {
    mimeType?: "image/png" | "image/webp";
    quality?: number;
    scale?: number;
  }): Promise<Blob | null>;

  /** Serializes current scene elements and durable appState to JSON string */
  serialize(): string;

  /** Programmatically sets active drawing tool */
  setActiveTool(tool: Parameters<ExcalidrawImperativeAPI["setActiveTool"]>[0]): void;

  /** Navigates viewport to target element or bounding box */
  setViewport(options: Parameters<ExcalidrawImperativeAPI["setViewport"]>[0]): void;
}

export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export interface SessionWsClientConfig {
  wsUrl: string;
  token: string;
  sessionId: string;
  role: UserRole;
  userId: string;
  userName: string;
  excalidrawAPI?: ExcalidrawImperativeAPI;
  onStatusChange?: (status: ConnectionStatus) => void;
  onModeChange?: (mode: ClassroomMode) => void;
  onPauseChange?: (isPaused: boolean) => void;
  onPermissionsChange?: (permissions: ParticipantPermissions) => void;
  onStudentSubmitted?: (payload: {
    submissionId: string;
    activityId: string;
    studentId: string;
    studentName: string;
  }) => void;
  onStudentSceneUpdate?: (payload: {
    studentId: string;
    elements: any[];
  }) => void;
  onError?: (error: Error) => void;
}

export interface ISessionWsClient {
  readonly status: ConnectionStatus;
  connect(): void;
  disconnect(): void;
  bindExcalidrawAPI(api: ExcalidrawImperativeAPI): void;

  sendSceneUpdate(elements: readonly any[], appState?: Record<string, any>): void;
  broadcastViewport(payload: PresenterViewportPayload): void;
  sendPointerUpdate(x: number, y: number, laserPointer?: boolean): void;
  changeMode(newMode: ClassroomMode): void;
  pauseSession(isPaused: boolean): void;
  startActivity(
    activityId: string,
    title: string,
    templateElements?: any[],
  ): void;
  updateParticipantPerm(
    targetUserId: string,
    perms: { canDraw?: boolean; isLocked?: boolean },
  ): void;
  notifySubmission(submissionId: string, activityId: string): void;
}

export interface TemplatePromptBoxOptions {
  id?: string;
  activityId: string;
  promptId: string;
  title: string;
  instructionText: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  maxPoints?: number;
  rubricKey?: string;
}

export interface TemplateCodeBlockOptions {
  id?: string;
  activityId: string;
  promptId: string;
  code: string;
  language?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface TemplateCoordinatePlaneOptions {
  activityId: string;
  promptId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  gridStep?: number;
}

export interface TemplateAnswerSlotOptions {
  id?: string;
  activityId: string;
  promptId: string;
  slotLabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rubricKey?: string;
  maxPoints?: number;
}

export interface CreateFeedbackElementOptions {
  type: "freedraw" | "arrow" | "text" | "rectangle" | "ellipse";
  feedbackType: FeedbackType;
  activityId: string;
  teacherId: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  rubricKey?: string;
  pointsAwarded?: number;
  linkedElementId?: string;
  points?: any[];
}
