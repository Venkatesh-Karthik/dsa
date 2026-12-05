/**
 * SMART ZERO Platform — Throttled Teacher Viewport Broadcast Hook (Feature F-22)
 *
 * Samples the teacher's active camera (scrollX, scrollY, zoom, sceneBounds)
 * and broadcasts to student devices throttled to strict 50ms intervals.
 */

import { useEffect, useRef, useCallback } from "react";
import { getVisibleSceneBounds } from "@excalidraw/excalidraw";
import type {
  SharedWhiteboardCanvasHandle,
  ISessionWsClient,
} from "../../components/whiteboard/types";

export interface UseThrottledViewportSyncOptions {
  enabled: boolean;
  whiteboardRef?: React.RefObject<SharedWhiteboardCanvasHandle | null>;
  wsClient?: ISessionWsClient | null;
  throttleIntervalMs?: number; // Defaults to 50ms
  ownerDocument?: Document;
}

export function useThrottledViewportSync({
  enabled,
  whiteboardRef,
  wsClient,
  throttleIntervalMs = 50,
  ownerDocument,
}: UseThrottledViewportSyncOptions) {
  const lastBroadcastTimeRef = useRef<number>(0);
  const pendingTimerRef = useRef<any>(null);
  const lastStateRef = useRef<{
    scrollX: number;
    scrollY: number;
    zoom: number;
    sceneBounds: [number, number, number, number];
  } | null>(null);

  const doc = ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  const checkAndBroadcast = useCallback(() => {
    if (!enabled || !wsClient || !whiteboardRef?.current) return;
    const api = whiteboardRef.current.getAPI();
    if (!api) return;

    const appState = api.getAppState();
    if (!appState) return;

    const scrollX = appState.scrollX;
    const scrollY = appState.scrollY;
    const zoom = typeof appState.zoom === "object" ? appState.zoom.value : Number(appState.zoom) || 1;
    const sceneBounds = getVisibleSceneBounds(appState) as [number, number, number, number];

    // Delta threshold evaluation
    const last = lastStateRef.current;
    if (
      last &&
      Math.abs(last.scrollX - scrollX) < 1 &&
      Math.abs(last.scrollY - scrollY) < 1 &&
      Math.abs(last.zoom - zoom) < 0.005 &&
      last.sceneBounds[0] === sceneBounds[0] &&
      last.sceneBounds[1] === sceneBounds[1] &&
      last.sceneBounds[2] === sceneBounds[2] &&
      last.sceneBounds[3] === sceneBounds[3]
    ) {
      return; // No meaningful change
    }

    const now = Date.now();
    const elapsed = now - lastBroadcastTimeRef.current;

    const performBroadcast = () => {
      lastBroadcastTimeRef.current = Date.now();
      lastStateRef.current = { scrollX, scrollY, zoom, sceneBounds };
      wsClient.broadcastViewport({
        scrollX,
        scrollY,
        zoom,
        sceneBounds,
        timestamp: lastBroadcastTimeRef.current,
      });
      pendingTimerRef.current = null;
    };

    if (elapsed >= throttleIntervalMs) {
      if (pendingTimerRef.current) {
        (win || window).clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
      performBroadcast();
    } else if (!pendingTimerRef.current) {
      pendingTimerRef.current = (win || window).setTimeout(
        performBroadcast,
        throttleIntervalMs - elapsed,
      );
    }
  }, [enabled, wsClient, whiteboardRef, throttleIntervalMs, win]);

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current) {
        (win || window).clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
    };
  }, [win]);

  return { triggerSync: checkAndBroadcast };
}
