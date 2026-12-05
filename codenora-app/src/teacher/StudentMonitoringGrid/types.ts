/**
 * SMART ZERO Platform — Student Monitoring Grid Types (Feature F-23)
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ClassroomMode } from "../../../../server/types/ws";
import type { ISessionWsClient } from "../../components/whiteboard/types";

export type StudentParticipationStatus =
  | "drawing"
  | "idle"
  | "submitted"
  | "hand_raised"
  | "offline";

export interface MonitoredStudent {
  userId: string;
  displayName: string;
  isGuest: boolean;
  avatarUrl?: string;
  isOnline: boolean;
  participationStatus: StudentParticipationStatus;
  canDraw: boolean;
  isLocked: boolean;
  isMuted: boolean;
  handRaised: boolean;
  lastActiveTimestamp: number;
  elementCount: number;
  elements: readonly ExcalidrawElement[];
  submissionId?: string;
  submissionStatus?: "submitted" | "graded";
  score?: number;
}

export interface StudentMonitoringGridProps {
  sessionId: string;
  sessionCode?: string;
  currentMode?: ClassroomMode;
  activeActivityId?: string;
  activeActivityTitle?: string;
  wsClient?: ISessionWsClient | null;
  token?: string;
  onSpotlightStudent?: (student: MonitoredStudent) => void;
  onInspectStudent?: (student: MonitoredStudent) => void;
  onOpenGrading?: (submissionId: string) => void;
  className?: string;
  ownerDocument?: Document;
}

export interface StudentRosterPanelProps {
  students: MonitoredStudent[];
  onToggleDraw: (studentId: string, currentCanDraw: boolean) => void;
  onToggleLock: (studentId: string, currentIsLocked: boolean) => void;
  onLowerHand: (studentId: string) => void;
  onSelectStudent: (student: MonitoredStudent) => void;
  onEjectStudent?: (studentId: string) => void;
  ownerDocument?: Document;
}

export interface StudentThumbnailCardProps {
  student: MonitoredStudent;
  isSpotlighted?: boolean;
  onSpotlight: (student: MonitoredStudent) => void;
  onInspect: (student: MonitoredStudent) => void;
  onOpenGrading?: (submissionId: string) => void;
  ownerDocument?: Document;
}

export interface StudentThumbnailRendererProps {
  elements: readonly ExcalidrawElement[];
  width?: number;
  height?: number;
  ownerDocument?: Document;
  className?: string;
}

export interface StudentDetailModalProps {
  isOpen: boolean;
  student: MonitoredStudent | null;
  onClose: () => void;
  onSpotlight?: (student: MonitoredStudent) => void;
  onToggleDraw?: (studentId: string, canDraw: boolean) => void;
  onToggleLock?: (studentId: string, isLocked: boolean) => void;
  ownerDocument?: Document;
}

export interface StudentSpotlightModalProps {
  isOpen: boolean;
  candidate: MonitoredStudent | null;
  onConfirm: (student: MonitoredStudent) => void;
  onCancel: () => void;
  ownerDocument?: Document;
}
