/**
 * SMART ZERO Educational Platform — Pure Canvas Mode & Permissions Configuration
 */

import type { CanvasModeInput, ComputedCanvasConfig } from "./types";

/**
 * Computes pure declarative Excalidraw configuration based on role, classroom mode,
 * and session lifecycle flags (isPaused, readOnly).
 *
 * Guaranteed 100% deterministic with zero React runtime dependencies.
 */
export function computeCanvasModeConfig(
  input: CanvasModeInput,
): ComputedCanvasConfig {
  const { role, mode, isPaused = false, readOnly = false, toolWhitelist } = input;

  // 1. Teacher override: full authoring & moderation capabilities (unless explicitly readOnly)
  if (role === "teacher" && !readOnly) {
    return {
      viewModeEnabled: false,
      interaction: true,
      activeTool: undefined,
      ui: true,
      UIOptions: {
        canvasActions: {
          changeViewBackgroundColor: true,
          clearCanvas: true,
          export: { saveFileToDisk: true },
          loadScene: true,
          saveToActiveFile: true,
          toggleTheme: true,
        },
      },
      isFrozen: false,
    };
  }

  // 2. Teacher explicit read-only (e.g. previewing an archived session)
  if (role === "teacher" && readOnly) {
    return {
      viewModeEnabled: true,
      interaction: {
        enabled: {
          navigation: true,
          links: true,
        },
      },
      activeTool: { type: "selection" },
      ui: { enabled: { zoom: true, scrollBackToContent: true } },
      UIOptions: {
        canvasActions: {
          clearCanvas: false,
          loadScene: false,
          export: { saveFileToDisk: true },
        },
      },
      isFrozen: false,
    };
  }

  // 3. Student: Session Paused / Frozen by Teacher
  if (isPaused) {
    return {
      viewModeEnabled: true,
      interaction: false,
      activeTool: { type: "selection" },
      ui: false,
      UIOptions: {
        canvasActions: {
          clearCanvas: false,
          loadScene: false,
          saveToActiveFile: false,
        },
      },
      isFrozen: true,
      freezeMessage:
        "Session Paused — Teacher has paused the classroom whiteboard.",
    };
  }

  // 4. Student: Explicit read-only (e.g. viewing graded submission or past exercise)
  if (readOnly) {
    return {
      viewModeEnabled: true,
      interaction: {
        enabled: {
          navigation: true,
          links: true,
        },
      },
      activeTool: { type: "selection" },
      ui: { enabled: { zoom: true, scrollBackToContent: true } },
      UIOptions: {
        canvasActions: {
          clearCanvas: false,
          loadScene: false,
          export: { saveFileToDisk: true },
        },
      },
      isFrozen: false,
    };
  }

  // 5. Student: Mode-dependent behavior
  switch (mode) {
    case "lecture":
      return {
        viewModeEnabled: true,
        interaction: {
          enabled: {
            navigation: true,
            links: true,
            tools: { laser: true },
          },
        },
        activeTool: { type: "selection" },
        ui: { enabled: { zoom: true, scrollBackToContent: true } },
        UIOptions: {
          canvasActions: {
            clearCanvas: false,
            loadScene: false,
          },
        },
        isFrozen: false,
      };

    case "collaborative":
    case "independent":
      return {
        viewModeEnabled: false,
        interaction: true,
        activeTool: undefined,
        ui: true,
        UIOptions: {
          canvasActions: {
            clearCanvas: false, // Students cannot wipe the shared board
            loadScene: false,
            export: { saveFileToDisk: true },
          },
        },
        isFrozen: false,
      };

    case "review":
      return {
        viewModeEnabled: true,
        interaction: {
          enabled: {
            navigation: true,
            links: true,
            tools: { laser: true },
          },
        },
        activeTool: { type: "selection" },
        ui: { enabled: { zoom: true, scrollBackToContent: true } },
        UIOptions: {
          canvasActions: {
            clearCanvas: false,
            loadScene: false,
            export: { saveFileToDisk: true },
          },
        },
        isFrozen: false,
      };

    default:
      return {
        viewModeEnabled: true,
        interaction: false,
        activeTool: { type: "selection" },
        ui: false,
        UIOptions: {},
        isFrozen: false,
      };
  }
}
