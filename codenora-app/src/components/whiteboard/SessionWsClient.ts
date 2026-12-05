/**
 * SMART ZERO Educational Platform — Session WebSocket Client Adapter
 */

import {
  reconcileElements,
  zoomToFitBounds,
} from "@excalidraw/excalidraw";
import { CaptureUpdateAction } from "@excalidraw/element";
import type {
  ExcalidrawImperativeAPI,
  Collaborator,
  SocketId,
} from "@excalidraw/excalidraw/types";
import type {
  ClassroomMode,
  ParticipantPermissions,
  WsMessage,
} from "../../../../server/types/ws";
import type {
  ConnectionStatus,
  SessionWsClientConfig,
  ISessionWsClient,
  PresenterViewportPayload,
} from "./types";

export class SessionWsClient implements ISessionWsClient {
  private ws: any | null = null;
  private config: SessionWsClientConfig;
  private _status: ConnectionStatus = "disconnected";
  private reconnectAttempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isExplicitlyClosed = false;
  private excalidrawAPI: ExcalidrawImperativeAPI | null = null;
  private collaborators: Map<SocketId, Collaborator> = new Map();
  private isFollowingPresenter = false;
  private currentMode: ClassroomMode = "lecture";

  constructor(config: SessionWsClientConfig) {
    this.config = config;
    if (config.excalidrawAPI) {
      this.excalidrawAPI = config.excalidrawAPI;
    }
  }

  public get status(): ConnectionStatus {
    return this._status;
  }

  public bindExcalidrawAPI(api: ExcalidrawImperativeAPI): void {
    this.excalidrawAPI = api;
  }

  public followPresenter(isFollowing: boolean): void {
    this.isFollowingPresenter = isFollowing;
  }

  public getIsFollowingPresenter(): boolean {
    return this.isFollowingPresenter;
  }

  public connect(): void {
    this.isExplicitlyClosed = false;
    this.updateStatus(this.reconnectAttempt === 0 ? "connecting" : "reconnecting");

    const fullUrl = `${this.config.wsUrl}?token=${encodeURIComponent(
      this.config.token,
    )}&sessionId=${encodeURIComponent(this.config.sessionId)}`;

    const WS =
      typeof WebSocket !== "undefined"
        ? WebSocket
        : (globalThis as any).WebSocket;

    if (!WS) {
      this.config.onError?.(new Error("WebSocket constructor is not available"));
      return;
    }

    this.ws = new WS(fullUrl);

    this.ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.updateStatus("connected");
    };

    this.ws.onmessage = (event: any) => {
      try {
        const raw =
          typeof event.data === "string" ? event.data : event.data.toString();
        const msg: WsMessage = JSON.parse(raw);
        this.handleMessage(msg);
      } catch (err) {
        console.error("[SessionWsClient] Failed to parse message:", err);
      }
    };

    this.ws.onclose = () => {
      this.ws = null;
      if (!this.isExplicitlyClosed) {
        this.scheduleReconnect();
      } else {
        this.updateStatus("disconnected");
      }
    };

    this.ws.onerror = (error: any) => {
      this.config.onError?.(
        error instanceof Error ? error : new Error("WebSocket encountered error"),
      );
    };
  }

  public disconnect(): void {
    this.isExplicitlyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.updateStatus("disconnected");
  }

  private updateStatus(newStatus: ConnectionStatus): void {
    this._status = newStatus;
    this.config.onStatusChange?.(newStatus);
  }

  private scheduleReconnect(): void {
    this.updateStatus("reconnecting");
    const delay =
      Math.min(1000 * Math.pow(2, this.reconnectAttempt), 10000) +
      Math.random() * 500;
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private handleMessage(msg: WsMessage): void {
    switch (msg.type) {
      case "SCENE_INIT":
        this.handleSceneInit(msg.payload);
        break;

      case "SCENE_UPDATE":
        this.handleSceneUpdate(msg.payload);
        break;

      case "MODE_CHANGED":
        this.currentMode = msg.payload.mode;
        this.config.onModeChange?.(msg.payload.mode);
        break;

      case "PAUSE_SESSION":
        this.config.onPauseChange?.(true);
        break;

      case "RESUME_SESSION":
        this.config.onPauseChange?.(false);
        break;

      case "POINTER_UPDATE":
        this.handlePointerUpdate(msg.payload);
        break;

      case "PERM_CHANGED":
        this.config.onPermissionsChange?.(msg.payload);
        break;

      case "STUDENT_SUBMITTED":
        this.config.onStudentSubmitted?.(msg.payload);
        break;

      case "PEER_LEFT":
        this.collaborators.delete(msg.payload.userId as SocketId);
        if (this.excalidrawAPI) {
          this.excalidrawAPI.updateScene({
            collaborators: new Map(this.collaborators),
          });
        }
        break;

      case "PING":
        this.send({ type: "PONG", payload: {} });
        break;
    }
  }

  private handleSceneInit(payload: any): void {
    if (payload.mode) {
      this.currentMode = payload.mode;
      this.config.onModeChange?.(payload.mode);
    }
    if (payload.isPaused !== undefined) {
      this.config.onPauseChange?.(payload.isPaused);
    }
    if (payload.permissions) {
      this.config.onPermissionsChange?.(payload.permissions);
    }

    if (this.excalidrawAPI && Array.isArray(payload.elements)) {
      this.excalidrawAPI.updateScene({
        elements: payload.elements,
        appState: payload.appState || {},
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
  }

  private handleSceneUpdate(payload: any): void {
    // 1. Independent mode student relay for teacher live monitor grid
    if (payload.studentId && this.config.role === "teacher") {
      this.config.onStudentSceneUpdate?.({
        studentId: payload.studentId,
        elements: payload.elements,
      });
      return;
    }

    // 2. Element reconciliation via Excalidraw deterministic engine
    if (
      this.excalidrawAPI &&
      Array.isArray(payload.elements) &&
      payload.elements.length > 0
    ) {
      const localElements =
        this.excalidrawAPI.getSceneElementsIncludingDeleted();
      const localAppState = this.excalidrawAPI.getAppState();
      const reconciled = reconcileElements(
        localElements,
        payload.elements,
        localAppState,
      );

      this.excalidrawAPI.updateScene({
        elements: reconciled,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }

    // 3. Presenter viewport alignment
    if (this.config.role === "student" && payload.appState) {
      const bounds =
        payload.appState.sceneBounds ||
        (payload.appState.bounds as [number, number, number, number]);

      if (
        bounds &&
        (this.currentMode === "lecture" || this.isFollowingPresenter)
      ) {
        this.alignViewport(bounds);
      }
    }
  }

  private alignViewport(sceneBounds: [number, number, number, number]): void {
    if (!this.excalidrawAPI) return;

    if (typeof this.excalidrawAPI.setViewport === "function") {
      this.excalidrawAPI.setViewport({
        target: sceneBounds,
        fit: "contain",
        animation: { duration: 150 },
      });
    } else {
      const fitResult = zoomToFitBounds({
        appState: this.excalidrawAPI.getAppState(),
        bounds: sceneBounds,
        fit: "contain",
      });
      this.excalidrawAPI.updateScene({
        appState: {
          scrollX: fitResult.appState.scrollX,
          scrollY: fitResult.appState.scrollY,
          zoom: fitResult.appState.zoom,
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
  }

  private handlePointerUpdate(payload: any): void {
    if (!this.excalidrawAPI || payload.userId === this.config.userId) return;

    const collaborator: Collaborator = {
      id: payload.userId,
      socketId: payload.userId as SocketId,
      username: payload.userName || payload.username,
      pointer: {
        x: payload.x,
        y: payload.y,
        tool: payload.laserPointer ? "laser" : "pointer",
        renderCursor: true,
      },
      color:
        payload.role === "teacher"
          ? { background: "#4f46e5", stroke: "#ffffff" }
          : { background: "#059669", stroke: "#ffffff" },
    };

    this.collaborators.set(payload.userId as SocketId, collaborator);
    this.excalidrawAPI.updateScene({
      collaborators: new Map(this.collaborators),
    });
  }

  public sendSceneUpdate(
    elements: readonly any[],
    appState?: Record<string, any>,
  ): void {
    this.send({
      type: "SCENE_UPDATE",
      payload: { elements: [...elements], appState },
    });
  }

  public broadcastViewport(payload: PresenterViewportPayload): void {
    this.send({
      type: "SCENE_UPDATE",
      payload: {
        elements: [],
        appState: {
          scrollX: payload.scrollX,
          scrollY: payload.scrollY,
          zoom: { value: payload.zoom },
          sceneBounds: payload.sceneBounds,
        },
      },
    });
  }

  public sendPointerUpdate(x: number, y: number, laserPointer = false): void {
    this.send({
      type: "POINTER_UPDATE",
      payload: { x, y, laserPointer },
    });
  }

  public changeMode(newMode: ClassroomMode): void {
    this.send({ type: "MODE_CHANGE", payload: { mode: newMode } });
  }

  public pauseSession(isPaused: boolean): void {
    this.send({
      type: isPaused ? "PAUSE_SESSION" : "RESUME_SESSION",
      payload: {},
    });
  }

  public startActivity(
    activityId: string,
    title: string,
    templateElements?: any[],
  ): void {
    this.send({
      type: "ACTIVITY_START",
      payload: { activityId, title, templateElements },
    });
  }

  public updateParticipantPerm(
    targetUserId: string,
    perms: { canDraw?: boolean; isLocked?: boolean },
  ): void {
    this.send({ type: "PERM_UPDATE", payload: { targetUserId, ...perms } });
  }

  public notifySubmission(submissionId: string, activityId: string): void {
    this.send({
      type: "SUBMISSION_NOTIFY",
      payload: { submissionId, activityId },
    });
  }

  private send(msg: WsMessage): void {
    if (this.ws && this.ws.readyState === 1 /* OPEN */) {
      this.ws.send(JSON.stringify(msg));
    }
  }
}
