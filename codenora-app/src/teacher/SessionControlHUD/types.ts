/**
 * SMART ZERO Platform — Live Session Control HUD Types (Feature F-22)
 */

import type { ClassroomMode } from "../../../../server/types/ws";
import type {
  ISessionWsClient,
  SharedWhiteboardCanvasHandle,
  PresenterViewportPayload,
} from "../../components/whiteboard/types";
import type {
  SessionInfo,
  SessionParticipant,
  SessionStatus,
} from "../../platform/api/sessionApi";
import type { LessonActivityRecord } from "../../platform/api/lessonApi";

export type { ClassroomMode, SessionInfo, SessionParticipant, SessionStatus };

export interface HUDToast {
  id: string;
  type: "info" | "success" | "warning" | "alert" | "error";
  message: string;
  timestamp: number;
}

export interface SessionControlHUDProps {
  sessionId: string;
  initialSession: SessionInfo;
  lessonActivities?: LessonActivityRecord[];
  activeActivityId?: string | null;
  wsClient?: ISessionWsClient | null;
  whiteboardRef?: React.RefObject<SharedWhiteboardCanvasHandle | null>;
  token?: string;
  onOpenRoster?: () => void;
  onOpenGrading?: () => void;
  onEndSession?: () => void;
  ownerDocument?: Document;
  className?: string;
}

export interface RoomCodeBadgeProps {
  code: string;
  status: SessionStatus;
  sessionId: string;
  joinBaseUrl?: string;
  onOpenQRModal: () => void;
  onCopySuccess?: (copiedText: string) => void;
  ownerDocument?: Document;
}

export interface RoomCodeModalProps {
  isOpen: boolean;
  code: string;
  sessionId: string;
  joinBaseUrl?: string;
  onClose: () => void;
  ownerDocument?: Document;
}

export interface ClassroomModeSwitcherProps {
  currentMode: ClassroomMode;
  onModeChange: (mode: ClassroomMode) => void;
  disabled?: boolean;
}

export interface FreezeSessionToggleProps {
  isPaused: boolean;
  onTogglePause: () => void;
  disabled?: boolean;
}

export interface ViewportBroadcastToggleProps {
  isBroadcasting: boolean;
  onToggleBroadcast: () => void;
  disabled?: boolean;
}

export interface ActivitySwitcherProps {
  activities: LessonActivityRecord[];
  activeActivityId?: string | null;
  onSelectActivity: (activity: LessonActivityRecord) => void;
  disabled?: boolean;
}

export interface ParticipantCounterBadgeProps {
  connectedCount: number;
  handRaisedCount?: number;
  participants: SessionParticipant[];
  onOpenRoster?: () => void;
}

export interface SessionHUDToastsProps {
  toasts: HUDToast[];
  onDismiss: (id: string) => void;
}
