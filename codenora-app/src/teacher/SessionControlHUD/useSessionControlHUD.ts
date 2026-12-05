/**
 * SMART ZERO Platform — Session Control HUD State & Coordination Hook (Feature F-22)
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type { ClassroomMode } from "../../../../server/types/ws";
import type {
  ISessionWsClient,
  SharedWhiteboardCanvasHandle,
} from "../../components/whiteboard/types";
import { sessionApi } from "../../platform/api/sessionApi";
import type {
  SessionInfo,
  SessionParticipant,
  SessionStatus,
} from "../../platform/api/sessionApi";
import type { LessonActivityRecord } from "../../platform/api/lessonApi";
import type { HUDToast } from "./types";
import { useThrottledViewportSync } from "./useThrottledViewportSync";

export interface UseSessionControlHUDOptions {
  sessionId: string;
  initialSession: SessionInfo;
  lessonActivities?: LessonActivityRecord[];
  activeActivityId?: string | null;
  wsClient?: ISessionWsClient | null;
  whiteboardRef?: React.RefObject<SharedWhiteboardCanvasHandle | null>;
  token?: string;
  onEndSession?: () => void;
  ownerDocument?: Document;
}

export function useSessionControlHUD({
  sessionId,
  initialSession,
  lessonActivities = [],
  activeActivityId,
  wsClient,
  whiteboardRef,
  token,
  onEndSession,
  ownerDocument,
}: UseSessionControlHUDOptions) {
  const [session, setSession] = useState<SessionInfo>(initialSession);
  const [classroomMode, setClassroomMode] = useState<ClassroomMode>(initialSession.mode || "lecture");
  const [isPaused, setIsPaused] = useState<boolean>(initialSession.isPaused || false);
  const [isBroadcastingViewport, setIsBroadcastingViewport] = useState<boolean>(false);
  const [currentActivityId, setCurrentActivityId] = useState<string | null>(
    activeActivityId || initialSession.activeActivityId || lessonActivities[0]?.id || null,
  );
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [isQRModalOpen, setIsQRModalOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<HUDToast[]>([]);

  const doc = ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  // Throttled Viewport Broadcast
  const { triggerSync } = useThrottledViewportSync({
    enabled: isBroadcastingViewport,
    whiteboardRef,
    wsClient,
    throttleIntervalMs: 50,
    ownerDocument: doc,
  });

  // Toast Dispatcher
  const addToast = useCallback(
    (message: string, type: HUDToast["type"] = "info", duration = 3000) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const newToast: HUDToast = { id, message, type, timestamp: Date.now() };
      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        (win || window).setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
    },
    [win],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate participants from REST
  const refreshParticipants = useCallback(async () => {
    try {
      const list = await sessionApi.getParticipants(sessionId, token);
      setParticipants(Array.isArray(list) ? list : []);
    } catch {
      // Ignore background participant fetch failure in testing/offline
    }
  }, [sessionId, token]);

  useEffect(() => {
    refreshParticipants();
    const interval = (win || window).setInterval(refreshParticipants, 15000);
    return () => (win || window).clearInterval(interval);
  }, [refreshParticipants, win]);

  // Mode change handler (Optimistic WS + durable REST)
  const changeMode = useCallback(
    async (newMode: ClassroomMode) => {
      setClassroomMode(newMode);
      setSession((prev) => ({ ...prev, mode: newMode }));

      try {
        wsClient?.changeMode(newMode);
      } catch (err) {
        console.warn("WS mode change failed", err);
      }

      try {
        await sessionApi.setSessionMode(sessionId, newMode, token);
        const modeLabel = newMode.charAt(0).toUpperCase() + newMode.slice(1);
        addToast(`Classroom switched to ${modeLabel} Mode`, "success");
      } catch (err: any) {
        addToast(err.message || "Failed to persist mode change", "error");
      }
    },
    [sessionId, token, wsClient, addToast],
  );

  // Freeze / Pause All Toggle
  const togglePause = useCallback(async () => {
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    setSession((prev) => ({ ...prev, isPaused: nextPaused }));

    try {
      wsClient?.pauseSession(nextPaused);
    } catch (err) {
      console.warn("WS pause toggle failed", err);
    }

    try {
      if (nextPaused) {
        await sessionApi.pauseSession(sessionId, token);
        addToast("Classroom paused — all student input frozen", "warning");
      } else {
        await sessionApi.resumeSession(sessionId, token);
        addToast("Classroom resumed — student interactions active", "success");
      }
    } catch (err: any) {
      addToast(err.message || "Failed to toggle pause", "error");
    }
  }, [isPaused, sessionId, token, wsClient, addToast]);

  // Viewport broadcast toggle
  const toggleViewportBroadcast = useCallback(() => {
    const nextState = !isBroadcastingViewport;
    setIsBroadcastingViewport(nextState);
    if (nextState) {
      triggerSync();
      addToast("Broadcasting viewport to all students", "info");
    } else {
      addToast("Stopped viewport broadcasting", "info");
    }
  }, [isBroadcastingViewport, triggerSync, addToast]);

  // Activity Switcher
  const selectActivity = useCallback(
    (activity: LessonActivityRecord) => {
      setCurrentActivityId(activity.id);
      setSession((prev) => ({ ...prev, activeActivityId: activity.id }));

      let parsedElements: any[] = [];
      if (activity.template_elements) {
        try {
          parsedElements =
            typeof activity.template_elements === "string"
              ? JSON.parse(activity.template_elements)
              : activity.template_elements;
        } catch {
          parsedElements = [];
        }
      }

      try {
        wsClient?.startActivity(activity.id, activity.title, parsedElements);
      } catch (err) {
        console.warn("WS startActivity failed", err);
      }

      if (whiteboardRef?.current && parsedElements.length > 0) {
        whiteboardRef.current.updateScene({ elements: parsedElements });
      }

      addToast(`Switched to Activity: ${activity.title}`, "info");
    },
    [wsClient, whiteboardRef, addToast],
  );

  // End Session
  const endSession = useCallback(async () => {
    try {
      await sessionApi.endSession(sessionId, token);
      setSession((prev) => ({ ...prev, status: "ended" }));
      addToast("Session ended", "info");
      onEndSession?.();
    } catch (err: any) {
      addToast(err.message || "Failed to end session", "error");
    }
  }, [sessionId, token, onEndSession, addToast]);

  const safeParticipants = Array.isArray(participants) ? participants : [];
  const handRaisedCount = safeParticipants.filter((p) => Boolean(p && p.handRaised)).length;
  const connectedCount = safeParticipants.length;

  return {
    session,
    classroomMode,
    isPaused,
    isBroadcastingViewport,
    currentActivityId,
    participants: safeParticipants,
    connectedCount,
    handRaisedCount,
    isQRModalOpen,
    setIsQRModalOpen,
    toasts,
    changeMode,
    togglePause,
    toggleViewportBroadcast,
    selectActivity,
    endSession,
    dismissToast,
    addToast,
  };
}
