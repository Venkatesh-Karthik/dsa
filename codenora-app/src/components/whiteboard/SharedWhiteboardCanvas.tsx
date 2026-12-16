/**
 * SMART ZERO Educational Platform — Shared Whiteboard Canvas Component
 */

import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import {
  Excalidraw,
  restoreElements,
  restoreAppState,
  getCommonBounds,
  exportToBlob,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import { SZ_LAYERS } from "../../platform/constants/layers";
import type {
  ExcalidrawImperativeAPI,
  AppState,
  UIAppState,
} from "@excalidraw/excalidraw/types";
import type {
  OrderedExcalidrawElement,
  NonDeletedExcalidrawElement,
  ExcalidrawElement,
} from "@excalidraw/element/types";
import { CaptureUpdateAction } from "@excalidraw/element";
import { computeCanvasModeConfig } from "./canvasModeConfig";
import { enforceTemplateLocking } from "./educationalLayers";
import type {
  SharedWhiteboardCanvasProps,
  SharedWhiteboardCanvasHandle,
} from "./types";

export const SharedWhiteboardCanvas = forwardRef<
  SharedWhiteboardCanvasHandle,
  SharedWhiteboardCanvasProps
>((props, ref) => {
  const {
    role,
    mode,
    isPaused = false,
    readOnly = false,
    toolWhitelist,
    userToFollow,
    initialElements,
    initialAppState,
    feedbackLayer,
    onSceneChange,
    onSnapshotReady,
    onExcalidrawAPI,
    children,
    className = "",
    theme = "light",
    ownerDocument,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);

  // Compute dynamic role/mode config
  const config = useMemo(
    () =>
      computeCanvasModeConfig({
        role,
        mode,
        isPaused,
        readOnly,
        toolWhitelist,
        userToFollow,
      }),
    [role, mode, isPaused, readOnly, toolWhitelist, userToFollow],
  );

  // Prepare initial data once with element restoration, template protection, and feedback overlay
  const initialData = useMemo(() => {
    let elements: readonly ExcalidrawElement[] = initialElements || [];

    if (feedbackLayer && feedbackLayer.length > 0) {
      const processedFeedback = feedbackLayer.map((el) => ({
        ...el,
        locked: role === "student" ? true : el.locked,
        customData: {
          ...el.customData,
          isTeacherFeedback: true,
          feedbackElement: true,
        },
      }));
      elements = [...elements, ...processedFeedback];
    }

    if (role === "student") {
      elements = enforceTemplateLocking(elements);
    }

    return {
      elements: restoreElements(elements, null),
      appState: restoreAppState(
        {
          theme,
          ...initialAppState,
        },
        null,
      ),
      scrollToContent: true,
    };
  }, [initialElements, initialAppState, feedbackLayer, role, theme]);

  // Keep tracking references for synchronous imperative operations
  const sceneElementsRef = useRef<readonly ExcalidrawElement[]>(
    initialData.elements,
  );
  const appStateRef = useRef<any>(initialData.appState);
  const filesRef = useRef<any>({});

  // Imperative API registration
  const handleExcalidrawAPI = useCallback(
    (api: ExcalidrawImperativeAPI | null) => {
      apiRef.current = api;
      if (api && sceneElementsRef.current.length > 0) {
        api.updateScene({
          elements: restoreElements(sceneElementsRef.current, null),
          appState: appStateRef.current as any,
        });
      }
      onExcalidrawAPI?.(api);
    },
    [onExcalidrawAPI],
  );

  // Expose extended handle to parent refs
  useImperativeHandle(
    ref,
    () => ({
      getAPI: () => apiRef.current,

      updateScene: ({ elements, appState, commitToHistory = true }) => {
        if (elements) {
          sceneElementsRef.current = elements;
        }
        if (appState) {
          appStateRef.current = { ...appStateRef.current, ...appState };
        }
        apiRef.current?.updateScene({
          elements: elements ? restoreElements(elements, null) : undefined,
          appState: (appState as any) || undefined,
          captureUpdate: commitToHistory
            ? CaptureUpdateAction.IMMEDIATELY
            : CaptureUpdateAction.NEVER,
        });
      },

      scrollToContent: (animationDurationMs = 300) => {
        const api = apiRef.current;
        if (!api) return;
        const elements = api.getSceneElements();
        if (!elements.length) return;
        const bounds = getCommonBounds(elements);
        api.setViewport({
          target: bounds,
          fit: "scale-down",
          animation:
            animationDurationMs > 0
              ? { duration: animationDurationMs }
              : undefined,
          offsets: { ui: true },
        });
      },

      getSceneElements: () => {
        return (
          apiRef.current?.getSceneElements() ||
          (sceneElementsRef.current as readonly NonDeletedExcalidrawElement[]) ||
          []
        );
      },

      exportSnapshot: async (options) => {
        const api = apiRef.current;
        const elements = api
          ? api.getSceneElements()
          : (sceneElementsRef.current as readonly NonDeletedExcalidrawElement[]);
        const appState = api ? api.getAppState() : (appStateRef.current as any);
        const files = api ? api.getFiles() : filesRef.current;

        const blob = await exportToBlob({
          elements,
          appState: {
            ...appState,
            exportWithDarkMode: appState.theme === "dark",
            exportBackground: true,
          },
          files,
          mimeType: options?.mimeType ?? "image/png",
          quality: options?.quality ?? 0.92,
          exportPadding: 20,
        });
        if (blob && onSnapshotReady) {
          onSnapshotReady(blob, elements);
        }
        return blob;
      },

      serialize: () => {
        const elements = apiRef.current
          ? apiRef.current.getSceneElements()
          : sceneElementsRef.current;
        const appState = apiRef.current
          ? apiRef.current.getAppState()
          : appStateRef.current;
        const files = apiRef.current
          ? apiRef.current.getFiles()
          : filesRef.current;

        return serializeAsJSON(elements, appState, files, "database");
      },

      setActiveTool: (tool) => {
        apiRef.current?.setActiveTool(tool);
      },

      setViewport: (options) => {
        apiRef.current?.setViewport(options);
      },
    }),
    [onSnapshotReady],
  );

  // Handle scene change callback with student template locking preservation
  const handleChange = useCallback(
    (
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
    ) => {
      sceneElementsRef.current = elements;
      appStateRef.current = appState;
      const processedElements =
        role === "student" ? (enforceTemplateLocking(elements) as any) : elements;
      onSceneChange?.(processedElements, appState as UIAppState);
    },
    [onSceneChange, role],
  );

  // Strict DOM ownership resolution
  const resolvedOwnerDoc =
    ownerDocument ||
    (typeof document !== "undefined"
      ? containerRef.current?.ownerDocument || document
      : undefined);

  return (
    <div
      ref={containerRef}
      className={`shared-whiteboard-canvas-root ${className}`}
      style={{
        position: "relative",
        isolation: "isolate",
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
      data-testid="shared-whiteboard-canvas"
      data-role={role}
      data-mode={mode}
      data-paused={isPaused}
    >
      <Excalidraw
        key="smart-zero-whiteboard-canvas-engine"
        ownerDocument={resolvedOwnerDoc}
        initialData={initialData}
        onExcalidrawAPI={handleExcalidrawAPI}
        onChange={handleChange}
        viewModeEnabled={config.viewModeEnabled}
        interaction={config.interaction}
        activeTool={config.activeTool}
        ui={config.ui}
        UIOptions={config.UIOptions}
        userToFollow={userToFollow as any}
        theme={theme}
        detectScroll={false}
        handleKeyboardGlobally={true}
        autoFocus={!config.viewModeEnabled}
      >
        {children}
      </Excalidraw>

      {/* Non-destructive Freeze Overlay */}
      {config.isFrozen && (
        <div
          className="canvas-freeze-overlay sz-glass-backdrop"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: SZ_LAYERS.NAVIGATION,
            pointerEvents: "auto",
          }}
          data-testid="canvas-freeze-overlay"
        >
          <div
            className="sz-glass-modal"
            style={{
              padding: "18px 26px",
              borderRadius: "18px",
              fontWeight: 600,
              color: "#1e293b",
              textAlign: "center",
              maxWidth: 420,
            }}
          >
            <div
              data-sz-heading="true"
              style={{ fontSize: "18px", fontWeight: 700, marginBottom: "6px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
              <span>Session Paused</span>
            </div>
            <div style={{ fontSize: "14px", color: "#64748b" }}>
              {config.freezeMessage ||
                "The teacher has paused whiteboard activity."}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

SharedWhiteboardCanvas.displayName = "SharedWhiteboardCanvas";
