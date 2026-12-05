/// <reference path="../types/ws-ambient.d.ts" />
/**
 * SMART ZERO Platform — Authoritative Real-Time WebSocket Session Hub
 *
 * Built on ws, manages classroom rooms, element-level version reconciliation,
 * dynamic mode enforcement, and debounced snapshot persistence to SQLite.
 */

import { randomUUID } from "node:crypto";

import { WebSocketServer, WebSocket } from "ws";

import { authService } from "../services/auth";

import { sessionService } from "../services/sessions";

import { whiteboardService } from "../services/whiteboard";

import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import type {
  SessionRoom,
  SessionClient,
  WsMessage,
  ClassroomMode,
  ParticipantPermissions,
} from "../types/ws";
import type { AuthenticatedUser } from "../types/api";

export class SessionHub {
  private wss: WebSocketServer;
  private rooms: Map<string, SessionRoom> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.wss = new WebSocketServer({ noServer: true });
    this.initHeartbeat();
  }

  /**
   * Attach to an existing Node http.Server (works for both Vite dev server and standalone)
   */
  public attach(server: any): void {
    server.on(
      "upgrade",
      (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const url = new URL(
          req.url || "",
          `http://${req.headers.host || "localhost"}`,
        );
        if (url.pathname === "/ws") {
          this.handleUpgrade(req, socket, head, url);
        }
      },
    );
  }

  /**
   * Handle HTTP Upgrade handshake and authenticate user
   */
  private handleUpgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
    url: URL,
  ): void {
    const token = url.searchParams.get("token");
    const sessionId = url.searchParams.get("sessionId");

    if (!token || !sessionId) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    let user: AuthenticatedUser | null = null;
    try {
      user = authService.verifyToken(token);
    } catch {
      user = null;
    }

    if (!user) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    // Verify session exists
    const session = sessionService.getSession(sessionId);
    if (!session) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws: any) => {
      this.handleConnection(ws, user!, sessionId, session);
    });
  }

  /**
   * Initialize a newly upgraded WebSocket client
   */
  private handleConnection(
    ws: WebSocket,
    user: AuthenticatedUser,
    sessionId: string,
    session: any,
  ): void {
    const connectionId = randomUUID();
    let room = this.rooms.get(sessionId);

    // Initialize room if not already open
    if (!room) {
      room = this.initRoom(sessionId, session);
      this.rooms.set(sessionId, room);
    }

    // Resolve initial participant permissions
    const permissions: ParticipantPermissions = {
      canDraw:
        user.role === "teacher" ||
        session.allowStudentDraw === true ||
        session.allowStudentDraw === 1,
      isLocked: room.isPaused,
      isMuted: false,
    };

    const client: SessionClient = {
      id: connectionId,
      ws,
      user,
      sessionId,
      permissions,
      lastHeartbeat: Date.now(),
    };

    room.clients.set(connectionId, client);

    // 1. Send authoritative scene & room state to joining client
    this.send(ws, {
      type: "SCENE_INIT",
      payload: {
        sessionId,
        elements: Array.from(room.scene.elements.values()),
        appState: room.scene.appState,
        mode: room.mode,
        isPaused: room.isPaused,
        activeActivityId: room.activeActivityId,
        permissions: client.permissions,
      },
    });

    // 2. Broadcast presence to peers in room
    this.broadcastToRoom(room, connectionId, {
      type: "PEER_JOINED",
      payload: {
        userId: user.id,
        username: user.name,
        role: user.role,
        isGuest: user.isGuest,
      },
    });

    // 3. Setup client message listener
    ws.on("message", (data: Buffer | string) => {
      try {
        const raw = data.toString("utf-8");
        const msg: WsMessage = JSON.parse(raw);
        this.handleMessage(client, room!, msg);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[SessionHub] Invalid message format:", err);
      }
    });

    // 4. Setup disconnect handler
    ws.on("close", () => {
      this.handleDisconnect(client, room!);
    });

    ws.on("error", () => {
      this.handleDisconnect(client, room!);
    });
  }

  /**
   * Route incoming client messages to protocol handlers
   */
  private handleMessage(
    client: SessionClient,
    room: SessionRoom,
    msg: WsMessage,
  ): void {
    client.lastHeartbeat = Date.now();

    switch (msg.type) {
      case "SCENE_UPDATE":
        this.handleSceneUpdate(client, room, msg.payload);
        break;

      case "MODE_CHANGE":
        this.handleModeChange(client, room, msg.payload.mode);
        break;

      case "PAUSE_SESSION":
        this.handlePauseSession(client, room, true);
        break;

      case "RESUME_SESSION":
        this.handlePauseSession(client, room, false);
        break;

      case "POINTER_UPDATE":
        this.handlePointerUpdate(client, room, msg.payload);
        break;

      case "ACTIVITY_START":
        this.handleActivityStart(client, room, msg.payload);
        break;

      case "PERM_UPDATE":
        this.handlePermUpdate(client, room, msg.payload);
        break;

      case "SUBMISSION_NOTIFY":
        this.handleSubmissionNotify(client, room, msg.payload);
        break;

      case "PONG":
        client.lastHeartbeat = Date.now();
        break;

      default:
        break;
    }
  }

  /**
   * Reconcile scene elements and broadcast updates
   */
  private handleSceneUpdate(
    client: SessionClient,
    room: SessionRoom,
    payload: { elements: any[]; appState?: any },
  ): void {
    // Permission checks
    if (room.isPaused && client.user.role !== "teacher") {
      return; // Reject changes while session is paused
    }
    if (room.mode === "lecture" && client.user.role !== "teacher") {
      return; // In lecture mode, only teacher may update the shared canvas
    }
    if (!client.permissions.canDraw || client.permissions.isLocked) {
      return;
    }

    const incomingElements = payload.elements || [];
    const modifiedElements: any[] = [];

    for (const incoming of incomingElements) {
      const existing = room.scene.elements.get(incoming.id);

      // Protect teacher-locked elements from student edits
      if (existing?.locked && client.user.role !== "teacher") {
        continue;
      }

      // Reconcile versions: accept if strictly newer or non-existent
      if (
        !existing ||
        (incoming.version && incoming.version > (existing.version || 0)) ||
        !existing.version
      ) {
        // Tag attribution
        const stamped = {
          ...incoming,
          customData: {
            ...(incoming.customData || {}),
            lastAuthorId: client.user.id,
            lastAuthorRole: client.user.role,
          },
        };
        room.scene.elements.set(incoming.id, stamped);
        modifiedElements.push(stamped);
      }
    }

    if (payload.appState && client.user.role === "teacher") {
      room.scene.appState = { ...room.scene.appState, ...payload.appState };
    }

    const hasElements = modifiedElements.length > 0;
    const hasAppState = Boolean(payload.appState && client.user.role === "teacher");

    if (hasElements || hasAppState) {
      if (hasElements) {
        room.dirty = true;
        this.schedulePersist(room);
      }

      // Broadcast update
      if (room.mode === "independent" && client.user.role === "student") {
        // In independent mode, relay student's work only to teacher(s) for live monitoring
        this.broadcastToTeachers(room, client.id, {
          type: "SCENE_UPDATE",
          payload: {
            studentId: client.user.id,
            elements: modifiedElements,
          },
        });
      } else {
        // In collaborative, lecture, or review mode, broadcast to all peers
        this.broadcastToRoom(room, client.id, {
          type: "SCENE_UPDATE",
          payload: {
            elements: modifiedElements,
            appState: payload.appState,
          },
        });
      }
    }
  }

  /**
   * Switch classroom mode (Teacher only)
   */
  private handleModeChange(
    client: SessionClient,
    room: SessionRoom,
    newMode: ClassroomMode,
  ): void {
    if (client.user.role !== "teacher") {
      return;
    }
    if (
      !["lecture", "collaborative", "independent", "review"].includes(newMode)
    ) {
      return;
    }

    room.mode = newMode;
    sessionService.setSessionMode(room.sessionId, client.user.id, newMode);

    this.broadcastToRoom(room, null, {
      type: "MODE_CHANGED",
      payload: { mode: newMode, teacherName: client.user.name },
    });
  }

  /**
   * Freeze/unfreeze students (Teacher only)
   */
  private handlePauseSession(
    client: SessionClient,
    room: SessionRoom,
    isPaused: boolean,
  ): void {
    if (client.user.role !== "teacher") {
      return;
    }
    room.isPaused = isPaused;

    for (const participant of room.clients.values()) {
      if (participant.user.role === "student") {
        participant.permissions.isLocked = isPaused;
      }
    }

    this.broadcastToRoom(room, null, {
      type: isPaused ? "PAUSE_SESSION" : "RESUME_SESSION",
      payload: { isPaused },
    });
  }

  /**
   * Volatile real-time cursor & laser pointer broadcast (not persisted)
   */
  private handlePointerUpdate(
    client: SessionClient,
    room: SessionRoom,
    payload: { x: number; y: number; laserPointer?: boolean },
  ): void {
    this.broadcastToRoom(room, client.id, {
      type: "POINTER_UPDATE",
      payload: {
        userId: client.user.id,
        userName: client.user.name,
        role: client.user.role,
        x: payload.x,
        y: payload.y,
        laserPointer: payload.laserPointer,
      },
    });
  }

  /**
   * Teacher pushes an activity template to student canvases
   */
  private handleActivityStart(
    client: SessionClient,
    room: SessionRoom,
    payload: { activityId: string; title: string; templateElements?: any[] },
  ): void {
    if (client.user.role !== "teacher") {
      return;
    }
    room.activeActivityId = payload.activityId;

    if (payload.templateElements && payload.templateElements.length > 0) {
      for (const el of payload.templateElements) {
        room.scene.elements.set(el.id, { ...el, locked: true });
      }
      room.dirty = true;
      this.schedulePersist(room);
    }

    this.broadcastToRoom(room, null, {
      type: "ACTIVITY_STARTED",
      payload,
    });
  }

  /**
   * Teacher modifies student draw or lock permissions
   */
  private handlePermUpdate(
    client: SessionClient,
    room: SessionRoom,
    payload: { targetUserId: string; canDraw?: boolean; isLocked?: boolean },
  ): void {
    if (client.user.role !== "teacher") {
      return;
    }

    for (const target of room.clients.values()) {
      if (target.user.id === payload.targetUserId) {
        if (payload.canDraw !== undefined) {
          target.permissions.canDraw = payload.canDraw;
        }
        if (payload.isLocked !== undefined) {
          target.permissions.isLocked = payload.isLocked;
        }

        this.send(target.ws, {
          type: "PERM_CHANGED",
          payload: target.permissions,
        });
      }
    }
  }

  /**
   * Student alerts teacher that work has been submitted
   */
  private handleSubmissionNotify(
    client: SessionClient,
    room: SessionRoom,
    payload: { submissionId: string; activityId: string },
  ): void {
    this.broadcastToTeachers(room, client.id, {
      type: "STUDENT_SUBMITTED",
      payload: {
        submissionId: payload.submissionId,
        activityId: payload.activityId,
        studentId: client.user.id,
        studentName: client.user.name,
      },
    });
  }

  /**
   * Clean up client on disconnect
   */
  private handleDisconnect(client: SessionClient, room: SessionRoom): void {
    room.clients.delete(client.id);

    this.broadcastToRoom(room, null, {
      type: "PEER_LEFT",
      payload: { userId: client.user.id, username: client.user.name },
    });

    if (room.clients.size === 0) {
      this.flushPersist(room);
      this.rooms.delete(room.sessionId);
    }
  }

  /**
   * Debounced persistence to SQLite whiteboard_snapshots
   */
  private schedulePersist(room: SessionRoom): void {
    if (room.persistTimer) {
      return;
    }
    room.persistTimer = setTimeout(() => {
      this.flushPersist(room);
      room.persistTimer = null;
    }, 1000);
  }

  private flushPersist(room: SessionRoom): void {
    if (!room.dirty) {
      return;
    }
    const elementsArray = Array.from(room.scene.elements.values());
    whiteboardService.saveSnapshot(
      "session_shared",
      room.sessionId,
      room.hostTeacherId,
      elementsArray,
      room.scene.appState,
    );
    room.dirty = false;
  }

  /**
   * Room factory: loads latest snapshot from SQLite if available
   */
  private initRoom(sessionId: string, session: any): SessionRoom {
    const snapshot = whiteboardService.getSnapshot("session_shared", sessionId);
    const elementMap = new Map<string, any>();

    if (snapshot && Array.isArray(snapshot.elements)) {
      for (const el of snapshot.elements) {
        elementMap.set(el.id, el);
      }
    }

    return {
      sessionId,
      hostTeacherId:
        session.teacherId || session.hostTeacherId || session.host_teacher_id,
      mode: session.mode || "lecture",
      isPaused: session.isPaused || session.status === "paused",
      activeActivityId: null,
      clients: new Map(),
      scene: {
        elements: elementMap,
        appState: snapshot?.appState || {},
        version: snapshot?.version || 1,
      },
      dirty: false,
      persistTimer: null,
    };
  }

  private send(ws: WebSocket, msg: WsMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcastToRoom(
    room: SessionRoom,
    excludeConnectionId: string | null,
    msg: WsMessage,
  ): void {
    const json = JSON.stringify(msg);
    for (const [connId, client] of room.clients.entries()) {
      if (
        connId !== excludeConnectionId &&
        client.ws.readyState === WebSocket.OPEN
      ) {
        client.ws.send(json);
      }
    }
  }

  private broadcastToTeachers(
    room: SessionRoom,
    excludeConnectionId: string | null,
    msg: WsMessage,
  ): void {
    const json = JSON.stringify(msg);
    for (const [connId, client] of room.clients.entries()) {
      if (
        connId !== excludeConnectionId &&
        client.user.role === "teacher" &&
        client.ws.readyState === WebSocket.OPEN
      ) {
        client.ws.send(json);
      }
    }
  }

  private initHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();
      for (const room of this.rooms.values()) {
        for (const client of room.clients.values()) {
          if (now - client.lastHeartbeat > 45000) {
            // Heartbeat timeout (45s without activity/pong)
            client.ws.terminate();
            this.handleDisconnect(client, room);
          } else if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({ type: "PING" }));
          }
        }
      }
    }, 20000);
  }

  public close(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    for (const room of this.rooms.values()) {
      this.flushPersist(room);
    }
    this.wss.close();
  }
}

export const sessionHub = new SessionHub();
