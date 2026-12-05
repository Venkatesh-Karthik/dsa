/// <reference path="./ws-ambient.d.ts" />
import type { WebSocket } from "ws";
import type { AuthenticatedUser } from "./api";

export type ClassroomMode =
  | "lecture"
  | "collaborative"
  | "independent"
  | "review";

export type WsMessageType =
  | "JOIN_SESSION"
  | "LEAVE_SESSION"
  | "SCENE_INIT"
  | "SCENE_UPDATE"
  | "MODE_CHANGE"
  | "MODE_CHANGED"
  | "PAUSE_SESSION"
  | "RESUME_SESSION"
  | "POINTER_UPDATE"
  | "ACTIVITY_START"
  | "ACTIVITY_STARTED"
  | "PERM_UPDATE"
  | "PERM_CHANGED"
  | "SUBMISSION_NOTIFY"
  | "STUDENT_SUBMITTED"
  | "PEER_JOINED"
  | "PEER_LEFT"
  | "ERROR"
  | "PING"
  | "PONG";

export interface WsMessage<T = any> {
  type: WsMessageType;
  payload: T;
  sessionId?: string;
  senderId?: string;
  senderName?: string;
  timestamp?: number;
}

export interface ParticipantPermissions {
  canDraw: boolean;
  isLocked: boolean;
  isMuted: boolean;
}

export interface SessionClient {
  id: string; // Unique connection ID (UUID)
  ws: WebSocket;
  user: AuthenticatedUser;
  sessionId: string;
  permissions: ParticipantPermissions;
  lastHeartbeat: number;
}

export interface AuthoritativeScene {
  elements: Map<string, any>; // Element ID -> ExcalidrawElement
  appState: Record<string, any>;
  version: number;
}

export interface SessionRoom {
  sessionId: string;
  hostTeacherId: string;
  mode: ClassroomMode;
  isPaused: boolean;
  activeActivityId: string | null;
  clients: Map<string, SessionClient>; // connectionId -> SessionClient
  scene: AuthoritativeScene;
  dirty: boolean;
  persistTimer: NodeJS.Timeout | null;
}
