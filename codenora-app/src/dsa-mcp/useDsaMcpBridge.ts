/**
 * DSA Notebook — Live Browser-to-MCP WebSocket Bridge Hook
 *
 * Connects the mounted Excalidraw whiteboard to `/ws/mcp` so external MCP agents
 * mutate the live canvas immediately, and manual user edits (drags, value edits,
 * annotations, selection) flow back to the canonical DsaStateEngine.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  DsaStateEngine,
  type ComparisonOperandRef,
  type ComparisonOperator,
  type DsaHighlightStyle,
  type DsaNotebookState,
  type DsaPrimitiveValue,
  type PointerBindingMode,
  type PointerPlacement,
} from "../../../server/dsa/dsaStateModel";
import {
  LearningSessionEngine,
  type InteractionStyle,
  type LearningSessionState,
} from "../../../server/dsa/learningSessionModel";
import type { ServerToBrowserMessage } from "../../../server/mcp/dsaBridgeHub";
import {
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  type DsaLayoutOverrides,
} from "./dsaCanvasRenderer";

export interface UseDsaMcpBridgeOptions {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  notebookId?: string;
  notebookTitle?: string;
  pageId?: string;
  ownerWindow?: Window | null;
  enabled?: boolean;
}

export interface DsaActionResult {
  ok: boolean;
  error?: string;
}

export type LearningNavigationAction =
  | "previous"
  | "next"
  | "goto"
  | "replay"
  | "pause"
  | "resume"
  | "reset_step"
  | "reset_lesson";

export interface DsaMcpBridgeStatus {
  bridgeConnected: boolean;
  activeMcpClients: number;
  sessionId: string;
  dsaState: DsaNotebookState | null;
  learningSession: LearningSessionState | null;
  interactionMode: InteractionStyle;
  replayFlashVersion: number;
  lastToolEvent: { tool: string; timestamp: number } | null;
  recentToolEvents: Array<{ tool: string; timestamp: number }>;
  saveStatus: "saved" | "syncing";
  canUndo: boolean;
  canRedo: boolean;
  httpEndpointUrl: string;
  setInteractionMode: (mode: InteractionStyle) => void;
  executeDsaAction: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  undoDsa: () => boolean;
  redoDsa: () => boolean;
  clearSelection: () => void;
  navigateLearning: (
    action: LearningNavigationAction,
    stepIndex?: number,
  ) => void;
  convertClientToScenePoint: (
    clientX: number,
    clientY: number,
  ) => { x: number; y: number } | null;
}

function runLocalDsaTool(
  engine: DsaStateEngine,
  toolName: string,
  args: Record<string, unknown>,
): void {
  switch (toolName) {
    case "create_array":
      engine.createArray({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: (args.values as DsaPrimitiveValue[]) ?? [10, 20, 30],
        overwrite: args.overwrite as boolean | undefined,
      });
      break;
    case "update_array_element":
      engine.updateArrayElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
        value: args.value as DsaPrimitiveValue,
      });
      break;
    case "insert_element":
      engine.insertElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
        value: args.value as DsaPrimitiveValue,
      });
      break;
    case "remove_element":
      engine.removeElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
      });
      break;
    case "swap_elements":
      engine.swapElements({
        arrayId: args.arrayId as string,
        indexA: args.indexA as number,
        indexB: args.indexB as number,
      });
      break;
    case "create_pointer":
      engine.createPointer({
        id: args.id as string | undefined,
        name: args.name as string,
        arrayId: args.arrayId as string,
        index: args.index as number,
        bindingMode: args.bindingMode as PointerBindingMode | undefined,
        placement: args.placement as PointerPlacement | undefined,
        color: args.color as string | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
      break;
    case "move_pointer":
      engine.movePointer({
        pointerId: args.pointerId as string,
        index: args.index as number,
        arrayId: args.arrayId as string | undefined,
        placement: args.placement as PointerPlacement | undefined,
      });
      break;
    case "remove_pointer":
      engine.removePointer({
        pointerId: args.pointerId as string,
      });
      break;
    case "create_variable":
      engine.createVariable({
        name: args.name as string,
        value: args.value as DsaPrimitiveValue,
        label: args.label as string | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
      break;
    case "set_variable":
      engine.setVariable({
        name: args.name as string,
        value: args.value as DsaPrimitiveValue,
        highlight: args.highlight as DsaHighlightStyle | undefined,
        createIfMissing: args.createIfMissing as boolean | undefined,
      });
      break;
    case "compare_elements":
      engine.compareElements({
        left: args.left as ComparisonOperandRef,
        right: args.right as ComparisonOperandRef,
        operator: args.operator as ComparisonOperator | undefined,
        label: args.label as string | undefined,
        highlightOperands: args.highlightOperands as boolean | undefined,
        append: args.append as boolean | undefined,
      });
      break;
    case "highlight_elements":
      engine.highlightElements({
        arrayId: args.arrayId as string,
        indices: args.indices as number[],
        style: args.style as DsaHighlightStyle | undefined,
        label: args.label as string | undefined,
        replace: args.replace as boolean | undefined,
      });
      break;
    case "clear_highlights":
      engine.clearHighlights({
        arrayId: args.arrayId as string | undefined,
        clearComparisons: args.clearComparisons as boolean | undefined,
      });
      break;
    case "rename_array":
      engine.renameArray({
        arrayId: args.arrayId as string,
        label: args.label as string,
      });
      break;
    case "duplicate_array":
      engine.duplicateArray({
        arrayId: args.arrayId as string,
        newId: args.newId as string | undefined,
        label: args.label as string | undefined,
      });
      break;
    case "remove_array":
      engine.removeArray({
        arrayId: args.arrayId as string,
      });
      break;
    case "update_pointer":
      engine.updatePointer({
        pointerId: args.pointerId as string,
        name: args.name as string | undefined,
        arrayId: args.arrayId as string | undefined,
        index: args.index as number | undefined,
        bindingMode: args.bindingMode as PointerBindingMode | undefined,
      });
      break;
    case "rename_variable":
      engine.renameVariable({
        oldName: args.oldName as string,
        newName: args.newName as string,
      });
      break;
    case "remove_variable":
      engine.removeVariable({
        name: args.name as string,
      });
      break;
  }
}

function getOrCreateSessionId(win?: Window | null): string {
  const storageKey = "dsa_notebook_mcp_session_id";
  try {
    const existing = win?.sessionStorage?.getItem(storageKey);
    if (existing) return existing;
    const created = `dsa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    win?.sessionStorage?.setItem(storageKey, created);
    return created;
  } catch {
    return `dsa_${Date.now().toString(36)}`;
  }
}

export function useDsaMcpBridge(
  options: UseDsaMcpBridgeOptions,
): DsaMcpBridgeStatus {
  const {
    excalidrawAPI,
    notebookId = "default",
    notebookTitle = "DSA Notebook",
    pageId = "page-1",
    ownerWindow,
    enabled = true,
  } = options;

  const [sessionId] = useState<string>(() => getOrCreateSessionId(ownerWindow));
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [activeMcpClients, setActiveMcpClients] = useState(0);
  const [dsaState, setDsaState] = useState<DsaNotebookState | null>(null);
  const [learningSession, setLearningSession] =
    useState<LearningSessionState | null>(null);
  const [interactionMode, setInteractionModeState] =
    useState<InteractionStyle>("teach");
  const [replayFlashVersion, setReplayFlashVersion] = useState(0);
  const [lastToolEvent, setLastToolEvent] = useState<{
    tool: string;
    timestamp: number;
  } | null>(null);
  const [recentToolEvents, setRecentToolEvents] = useState<
    Array<{ tool: string; timestamp: number }>
  >([]);
  const [saveStatus, setSaveStatus] = useState<"saved" | "syncing">("saved");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const localDsaEngineRef = useRef<DsaStateEngine>(
    new DsaStateEngine(notebookId, pageId),
  );
  const localLearningEngineRef = useRef<LearningSessionEngine>(
    new LearningSessionEngine(),
  );
  const undoStackRef = useRef<DsaNotebookState[]>([]);
  const redoStackRef = useRef<DsaNotebookState[]>([]);
  const dsaStateRef = useRef<DsaNotebookState | null>(null);
  const layoutOverridesRef = useRef<DsaLayoutOverrides>({});
  const isApplyingRemoteRef = useRef(false);
  const prevElementsRef = useRef<readonly ExcalidrawElement[]>([]);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const recordToolActivity = useCallback(
    (event: { tool: string; timestamp: number }) => {
      setLastToolEvent(event);
      setRecentToolEvents((prev) => [event, ...prev].slice(0, 15));
    },
    [],
  );

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, []);

  const applyRemoteState = useCallback(
    (
      nextState: DsaNotebookState,
      nextSession?: LearningSessionState | null,
      options?: { isReplay?: boolean },
    ) => {
      localDsaEngineRef.current.loadSnapshot(nextState);
      dsaStateRef.current = nextState;
      setDsaState(nextState);

      if (nextSession !== undefined) {
        localLearningEngineRef.current.loadState(nextSession);
        setLearningSession(nextSession);
        if (nextSession) {
          setInteractionModeState(nextSession.mode);
        }
      }
      if (options?.isReplay) {
        setReplayFlashVersion((v) => v + 1);
      }

      if (!excalidrawAPI) return;
      const currentElements = excalidrawAPI.getSceneElementsIncludingDeleted();
      const nextElements = reconcileDsaCanvas(
        nextState,
        currentElements,
        layoutOverridesRef.current,
      );

      isApplyingRemoteRef.current = true;
      try {
        excalidrawAPI.updateScene({
          elements: nextElements as any,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        prevElementsRef.current = nextElements;
      } finally {
        queueMicrotask(() => {
          isApplyingRemoteRef.current = false;
        });
      }
    },
    [excalidrawAPI],
  );

  // Establish WebSocket connection to /ws/mcp
  useEffect(() => {
    if (!enabled || !ownerWindow) return;
    const WebSocketCtor = (ownerWindow as any).WebSocket as
      | typeof WebSocket
      | undefined;
    if (!WebSocketCtor || !ownerWindow.location?.host) {
      return;
    }

    const protocol =
      ownerWindow.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${ownerWindow.location.host}/ws/mcp?sessionId=${encodeURIComponent(
      sessionId,
    )}&notebookId=${encodeURIComponent(notebookId)}&notebookTitle=${encodeURIComponent(
      notebookTitle,
    )}&pageId=${encodeURIComponent(pageId)}`;

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      try {
        const ws = new WebSocketCtor(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (disposed) {
            ws.close();
            return;
          }
          setBridgeConnected(true);
        };

        ws.onmessage = (event) => {
          if (disposed) return;
          try {
            const msg = JSON.parse(String(event.data)) as ServerToBrowserMessage;
            if (msg.type === "dsa_state_snapshot") {
              setActiveMcpClients(msg.activeMcpClients);
              if (msg.lastToolCall) {
                recordToolActivity(msg.lastToolCall);
              }
              applyRemoteState(msg.state, msg.learningSession ?? null);
            } else if (msg.type === "dsa_state_update") {
              recordToolActivity({ tool: msg.toolName, timestamp: msg.timestamp });
              applyRemoteState(msg.state, msg.learningSession ?? null, {
                isReplay: Boolean(msg.replay),
              });
            } else if (msg.type === "mcp_client_status") {
              setActiveMcpClients(msg.activeMcpClients);
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (disposed) return;
          setBridgeConnected(false);
          wsRef.current = null;
          reconnectTimer = setTimeout(connect, 2000);
        };

        ws.onerror = () => {
          // Handled by onclose reconnect
        };
      } catch {
        setBridgeConnected(false);
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setBridgeConnected(false);
    };
  }, [enabled, ownerWindow, sessionId, applyRemoteState, notebookId, notebookTitle, pageId]);

  // Notify bridge when user switches notebook or page
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(
        JSON.stringify({
          type: "notebook_switch",
          notebookId,
          notebookTitle,
          pageId,
        }),
      );
    }
  }, [notebookId, notebookTitle, pageId]);

  // Listen to manual user changes on the Excalidraw canvas
  useEffect(() => {
    if (!excalidrawAPI || !enabled) return;

    prevElementsRef.current = excalidrawAPI.getSceneElementsIncludingDeleted();
    if (dsaStateRef.current) {
      applyRemoteState(dsaStateRef.current);
    }

    const unsubscribe = excalidrawAPI.onChange((elements, appState) => {
      if (isApplyingRemoteRef.current) {
        prevElementsRef.current = elements;
        return;
      }

      // Defer reconciliation and sync while the user is actively dragging or typing inline
      const isActivelyInteracting = Boolean(
        (appState as any)?.selectedElementsAreBeingDragged ||
          (appState as any)?.draggingElement ||
          (appState as any)?.editingTextElement ||
          (appState as any)?.resizingElement,
      );
      if (isActivelyInteracting) {
        return;
      }

      const detection = detectManualCanvasEdits({
        prevElements: prevElementsRef.current,
        currentElements: elements,
        selectedElementIds: appState?.selectedElementIds as
          | Record<string, boolean>
          | undefined,
        currentState: dsaStateRef.current,
        layoutOverrides: layoutOverridesRef.current,
      });

      if (detection.needsLocalReconcile && dsaStateRef.current) {
        const reanchored = reconcileDsaCanvas(
          dsaStateRef.current,
          elements,
          layoutOverridesRef.current,
        );
        isApplyingRemoteRef.current = true;
        try {
          excalidrawAPI.updateScene({
            elements: reanchored as any,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          prevElementsRef.current = reanchored;
        } finally {
          queueMicrotask(() => {
            isApplyingRemoteRef.current = false;
          });
        }
      } else {
        prevElementsRef.current = elements;
      }

      if (detection.hasSemanticUpdates) {
        // Reflect edits locally immediately so Practice/Collaborate palette & step badge stay live
        const { state: syncedLocalState } =
          localDsaEngineRef.current.applyUserCanvasSync(detection.syncPayload);
        localLearningEngineRef.current.syncUserModification(syncedLocalState);
        dsaStateRef.current = syncedLocalState;
        setDsaState(syncedLocalState);
        setLearningSession(localLearningEngineRef.current.getState());

        if (syncTimerRef.current) {
          clearTimeout(syncTimerRef.current);
        }
        setSaveStatus("syncing");
        syncTimerRef.current = setTimeout(() => {
          const ws = wsRef.current;
          if (ws && ws.readyState === 1) {
            ws.send(
              JSON.stringify({
                type: "user_canvas_sync",
                payload: detection.syncPayload,
              }),
            );
          }
          setSaveStatus("saved");
        }, 160);
      }
    });

    return () => {
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
      }
      unsubscribe();
    };
  }, [excalidrawAPI, enabled, applyRemoteState]);

  const convertClientToScenePoint = useCallback(
    (clientX: number, clientY: number) => {
      if (!excalidrawAPI) return null;
      const appState = excalidrawAPI.getAppState?.() as
        | {
            offsetLeft?: number;
            offsetTop?: number;
            scrollX?: number;
            scrollY?: number;
            zoom?: { value?: number };
          }
        | undefined;
      const zoom = appState?.zoom?.value || 1;
      const offsetLeft = appState?.offsetLeft ?? 0;
      const offsetTop = appState?.offsetTop ?? 0;
      const scrollX = appState?.scrollX ?? 0;
      const scrollY = appState?.scrollY ?? 0;
      return {
        x: Math.round((clientX - offsetLeft) / zoom - scrollX),
        y: Math.round((clientY - offsetTop) / zoom - scrollY),
      };
    },
    [excalidrawAPI],
  );

  const setInteractionMode = useCallback((mode: InteractionStyle) => {
    setInteractionModeState(mode);
    const updatedSession = localLearningEngineRef.current.setMode(mode);
    setLearningSession(updatedSession);
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(
        JSON.stringify({
          type: "learning_nav",
          action: "set_mode",
          mode,
        }),
      );
    }
  }, []);

  const clearSelection = useCallback(() => {
    if (!excalidrawAPI) return;
    try {
      excalidrawAPI.updateScene({
        appState: { selectedElementIds: {} } as any,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    } catch {
      // Ignore in mocked/headless tests
    }
  }, [excalidrawAPI]);

  const executeDsaAction = useCallback(
    (
      toolName: string,
      args: Record<string, unknown>,
      dropClientPoint?: { clientX: number; clientY: number },
    ): DsaActionResult => {
      const normalizedArgs = { ...args };
      const preSnapshot = localDsaEngineRef.current.getSnapshot();

      if (toolName === "duplicate_array" && typeof normalizedArgs.arrayId === "string") {
        const sourceId = normalizedArgs.arrayId;
        const origPos = layoutOverridesRef.current[sourceId];
        const copyId =
          typeof normalizedArgs.newId === "string" &&
          normalizedArgs.newId.trim().length > 0
            ? normalizedArgs.newId.trim()
            : `${sourceId}_copy_${Object.keys(preSnapshot.structures).length + 1}`;
        normalizedArgs.newId = copyId;
        if (origPos) {
          layoutOverridesRef.current[copyId] = {
            originX: origPos.originX,
            originY: origPos.originY + 180,
          };
        }
      }

      if (dropClientPoint) {
        const scenePt = convertClientToScenePoint(
          dropClientPoint.clientX,
          dropClientPoint.clientY,
        );
        if (scenePt) {
          if (toolName === "create_array") {
            const existingCount = Object.keys(preSnapshot.structures).length;
            const resolvedId =
              typeof normalizedArgs.id === "string" &&
              normalizedArgs.id.trim().length > 0
                ? normalizedArgs.id.trim()
                : `arr-${existingCount + 1}`;
            normalizedArgs.id = resolvedId;
            layoutOverridesRef.current[resolvedId] = {
              originX: Math.max(40, scenePt.x - 120),
              originY: Math.max(80, scenePt.y - 36),
            };
          } else if (toolName === "create_variable") {
            layoutOverridesRef.current.__variables__ = {
              originX: Math.max(40, scenePt.x - 80),
              originY: Math.max(80, scenePt.y - 24),
            };
          }
        }
      }

      try {
        runLocalDsaTool(localDsaEngineRef.current, toolName, normalizedArgs);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }

      undoStackRef.current = [...undoStackRef.current.slice(-49), preSnapshot];
      redoStackRef.current = [];
      syncHistoryFlags();

      const nextState = localDsaEngineRef.current.getSnapshot();
      localLearningEngineRef.current.syncUserModification(nextState);
      const nextSession = localLearningEngineRef.current.getState();
      recordToolActivity({ tool: toolName, timestamp: Date.now() });
      applyRemoteState(nextState, nextSession);

      if (
        toolName === "remove_array" ||
        toolName === "remove_pointer" ||
        toolName === "remove_variable"
      ) {
        clearSelection();
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: "dsa_user_action",
            toolName,
            args: normalizedArgs,
          }),
        );
      }

      return { ok: true };
    },
    [
      applyRemoteState,
      clearSelection,
      convertClientToScenePoint,
      recordToolActivity,
      syncHistoryFlags,
    ],
  );

  const undoDsa = useCallback((): boolean => {
    const prevSnap = undoStackRef.current.pop();
    if (!prevSnap) {
      syncHistoryFlags();
      return false;
    }
    const currentSnap = localDsaEngineRef.current.getSnapshot();
    redoStackRef.current.push(currentSnap);
    syncHistoryFlags();

    localDsaEngineRef.current.loadSnapshot(prevSnap);
    localLearningEngineRef.current.syncUserModification(prevSnap);
    recordToolActivity({ tool: "undo_dsa", timestamp: Date.now() });
    applyRemoteState(prevSnap, localLearningEngineRef.current.getState());

    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "dsa_restore_state", state: prevSnap }));
    }
    return true;
  }, [applyRemoteState, recordToolActivity, syncHistoryFlags]);

  const redoDsa = useCallback((): boolean => {
    const nextSnap = redoStackRef.current.pop();
    if (!nextSnap) {
      syncHistoryFlags();
      return false;
    }
    const currentSnap = localDsaEngineRef.current.getSnapshot();
    undoStackRef.current.push(currentSnap);
    syncHistoryFlags();

    localDsaEngineRef.current.loadSnapshot(nextSnap);
    localLearningEngineRef.current.syncUserModification(nextSnap);
    recordToolActivity({ tool: "redo_dsa", timestamp: Date.now() });
    applyRemoteState(nextSnap, localLearningEngineRef.current.getState());

    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "dsa_restore_state", state: nextSnap }));
    }
    return true;
  }, [applyRemoteState, recordToolActivity, syncHistoryFlags]);

  const navigateLearning = useCallback(
    (action: LearningNavigationAction, stepIndex?: number) => {
      const learning = localLearningEngineRef.current;
      const engine = localDsaEngineRef.current;
      let isReplay = false;
      try {
        switch (action) {
          case "previous":
            learning.previousStep(engine);
            break;
          case "next":
            learning.nextStep(engine);
            break;
          case "goto":
            if (typeof stepIndex === "number") {
              learning.goToStep(stepIndex, engine);
            }
            break;
          case "replay":
            learning.replayCurrentStep(engine);
            isReplay = true;
            break;
          case "pause":
            learning.setPaused(true);
            break;
          case "resume":
            learning.setPaused(false);
            break;
          case "reset_step":
            learning.resetStep(engine, stepIndex);
            break;
          case "reset_lesson":
            learning.resetLesson(engine);
            break;
        }
        applyRemoteState(engine.getSnapshot(), learning.getState(), {
          isReplay,
        });
      } catch {
        // Defer to remote hub if local snapshot isn't loaded
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: "learning_nav",
            action,
            stepIndex,
          }),
        );
      }
    },
    [applyRemoteState],
  );

  const origin = ownerWindow?.location?.origin || "http://localhost:3000";

  return {
    bridgeConnected,
    activeMcpClients,
    sessionId,
    dsaState,
    learningSession,
    interactionMode,
    replayFlashVersion,
    lastToolEvent,
    recentToolEvents,
    saveStatus,
    canUndo,
    canRedo,
    httpEndpointUrl: `${origin}/mcp`,
    setInteractionMode,
    executeDsaAction,
    undoDsa,
    redoDsa,
    clearSelection,
    navigateLearning,
    convertClientToScenePoint,
  };
}
