/**
 * SMART ZERO Platform — Template Canvas Authoring (Feature F-21)
 *
 * Interactive starter whiteboard template authoring for teachers.
 */

import React, { useRef, useState, useCallback, useMemo } from "react";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { SharedWhiteboardCanvas } from "../../components/whiteboard/SharedWhiteboardCanvas";
import type { SharedWhiteboardCanvasHandle } from "../../components/whiteboard/types";
import {
  createTemplatePromptBox,
  createTemplateCodeBlock,
  createTemplateCoordinatePlane,
  createTemplateAnswerSlot,
  tagElementWithMetadata,
} from "../../components/whiteboard/educationalLayers";
import type { TemplateCanvasAuthoringProps } from "./types";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroPortal } from "../../platform/ui/SmartZeroPortal";
import {
  IconCanvas,
  IconDocument,
  IconCode,
  IconRuler,
  IconTarget,
  IconLock,
  IconEye,
} from "../../components/icons/PlatformIcons";

export const TemplateCanvasAuthoring: React.FC<TemplateCanvasAuthoringProps> = ({
  activityId,
  initialElements = [],
  onElementsChange,
  ownerDocument,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<SharedWhiteboardCanvasHandle | null>(null);

  const doc = containerRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  const [currentElements, setCurrentElements] = useState<readonly ExcalidrawElement[]>(initialElements);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  // Synchronize local elements and parent callback
  const handleSceneChange = useCallback(
    (elements: readonly any[]) => {
      const nonDeleted = elements.filter((el) => !el.isDeleted) as ExcalidrawElement[];
      setCurrentElements(nonDeleted);
      onElementsChange(nonDeleted);
    },
    [onElementsChange],
  );

  // Educational Tool: Prompt Box
  const handleInsertPromptBox = () => {
    const promptElements = createTemplatePromptBox({
      activityId,
      promptId: `prompt_${Date.now()}`,
      title: "Exercise Prompt",
      instructionText: "Read the instructions carefully and sketch your solution below.",
      x: 100,
      y: 80,
      width: 460,
      height: 140,
      maxPoints: 10,
      rubricKey: "crit_accuracy",
    });

    const merged = [...currentElements, ...promptElements];
    setCurrentElements(merged);
    canvasRef.current?.updateScene({ elements: merged });
    onElementsChange(merged);
  };

  // Educational Tool: Code Block
  const handleInsertCodeBlock = () => {
    const starterCode = [
      "// Write your solution here",
      "function solveProblem(input) {",
      "  // TODO: implement logic",
      "  return input;",
      "}",
    ].join("\n");

    const codeElements = createTemplateCodeBlock({
      activityId,
      promptId: `code_${Date.now()}`,
      code: starterCode,
      language: "javascript",
      x: 100,
      y: 240,
      width: 500,
      height: 180,
    });

    const merged = [...currentElements, ...codeElements];
    setCurrentElements(merged);
    canvasRef.current?.updateScene({ elements: merged });
    onElementsChange(merged);
  };

  // Educational Tool: Coordinate Plane
  const handleInsertCoordinatePlane = () => {
    const gridElements = createTemplateCoordinatePlane({
      activityId,
      promptId: `grid_${Date.now()}`,
      x: 120,
      y: 100,
      width: 480,
      height: 380,
      gridStep: 40,
    });

    const merged = [...currentElements, ...gridElements];
    setCurrentElements(merged);
    canvasRef.current?.updateScene({ elements: merged });
    onElementsChange(merged);
  };

  // Educational Tool: Answer Slot
  const handleInsertAnswerSlot = () => {
    const slotElements = createTemplateAnswerSlot({
      activityId,
      promptId: `slot_${Date.now()}`,
      slotLabel: "Drop Final Answer Here",
      x: 320,
      y: 280,
      width: 220,
      height: 100,
      rubricKey: "crit_final_answer",
      maxPoints: 5,
    });

    const merged = [...currentElements, ...slotElements];
    setCurrentElements(merged);
    canvasRef.current?.updateScene({ elements: merged });
    onElementsChange(merged);
  };

  // Educational Tool: Lock All Current Elements as Template Background
  const handleLockAllAsTemplate = () => {
    const lockedElements = currentElements.map((el) => {
      return tagElementWithMetadata(
        { ...el, locked: true },
        {
          activityId,
          pedagogicalRole: "diagram_base",
          authorRole: "teacher",
          isTemplate: true,
          templateLocked: true,
        },
      );
    });

    setCurrentElements(lockedElements);
    canvasRef.current?.updateScene({ elements: lockedElements });
    onElementsChange(lockedElements);
  };

  return (
    <div
      ref={containerRef}
      className={`template-canvas-authoring ${className}`}
      data-testid="template-canvas-authoring"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        position: "relative",
        background: "#f8fafc",
      }}
    >
      {/* Authoring Tool Palette Header */}
      <div
        className="template-toolbar sz-glass-primary"
        data-testid="template-toolbar"
        style={{
          ...glassSurfaceStyle("primary"),
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "10px 16px",
          borderRadius: 0,
          borderLeft: "none",
          borderRight: "none",
          borderTop: "none",
          flexWrap: "wrap",
          zIndex: SZ_LAYERS.SUB_NAVIGATION,
        }}
      >
        <span
          style={{
            fontWeight: 600,
            fontSize: "13px",
            color: "#475569",
            marginRight: "4px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <IconCanvas size={15} color="#475569" />
          <span>Starter Template Tools:</span>
        </span>

        <button
          type="button"
          data-testid="btn-insert-prompt"
          onClick={handleInsertPromptBox}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #bfdbfe",
            background: "#eff6ff",
            color: "#1d4ed8",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          <IconDocument size={14} color="#1d4ed8" />
          <span>Prompt Box</span>
        </button>

        <button
          type="button"
          data-testid="btn-insert-code"
          onClick={handleInsertCodeBlock}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #cbd5e1",
            background: "#0f172a",
            color: "#38bdf8",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          <IconCode size={14} color="#38bdf8" />
          <span>Starter Code</span>
        </button>

        <button
          type="button"
          data-testid="btn-insert-grid"
          onClick={handleInsertCoordinatePlane}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #e2e8f0",
            background: "#f8fafc",
            color: "#334155",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          <IconRuler size={14} color="#334155" />
          <span>Coordinate Plane</span>
        </button>

        <button
          type="button"
          data-testid="btn-insert-slot"
          onClick={handleInsertAnswerSlot}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px dashed #94a3b8",
            background: "#ffffff",
            color: "#475569",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          <IconTarget size={14} color="#475569" />
          <span>Target Slot</span>
        </button>

        <div style={{ width: "1px", height: "24px", background: "#e2e8f0", margin: "0 4px" }} />

        <button
          type="button"
          data-testid="btn-lock-template"
          onClick={handleLockAllAsTemplate}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #fde68a",
            background: "#fef3c7",
            color: "#92400e",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          <IconLock size={14} color="#92400e" />
          <span>Lock All as Template</span>
        </button>

        <button
          type="button"
          data-testid="btn-student-preview"
          onClick={() => setIsPreviewModalOpen(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #bbf7d0",
            background: "#f0fdf4",
            color: "#15803d",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
            marginLeft: "auto",
          }}
        >
          <IconEye size={14} color="#15803d" />
          <span>Student Preview</span>
        </button>
      </div>

      {/* Main Authoring Whiteboard Canvas */}
      <div
        className="canvas-viewport"
        style={{
          flex: 1,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <SharedWhiteboardCanvas
          ref={canvasRef}
          role="teacher"
          mode="lecture"
          isPaused={false}
          initialElements={initialElements}
          onSceneChange={handleSceneChange}
          ownerDocument={doc}
        />
      </div>

      {/* Student View Simulation Modal */}
      {isPreviewModalOpen && (
        <SmartZeroPortal ownerDocument={doc}>
          <div
            data-testid="student-preview-modal"
            className="sz-glass-backdrop"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "var(--sz-glass-bg-backdrop, rgba(15, 23, 42, 0.45))",
              backdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
              WebkitBackdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: SZ_LAYERS.MODAL_BACKDROP,
              padding: "24px",
              pointerEvents: "auto",
            }}
          >
            <div
              className="sz-glass-modal"
              style={{
                ...glassSurfaceStyle("modal"),
                borderRadius: SZ_GLASS.radiusLg,
                width: "90vw",
                height: "85vh",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                zIndex: SZ_LAYERS.MODAL_DIALOG,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "14px 20px",
                  background: "var(--sz-glass-bg-primary)",
                  borderBottom: "1px solid var(--sz-glass-border-ambient)",
                }}
              >
                <div>
                  <span style={{ fontWeight: 700, fontSize: "16px", color: SZ_GLASS.textPrimary, display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <IconEye size={18} color="currentColor" />
                    <span>Student Preview Simulation</span>
                  </span>
                  <span style={{ fontSize: "12px", color: SZ_GLASS.textMuted, marginLeft: "12px" }}>
                    Template elements are locked (locked: true) — students can draw freely over background
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="btn-close-preview"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="sz-glass-button"
                  style={{
                    padding: "6px 14px",
                    borderRadius: "8px",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  Close Preview
                </button>
              </div>
              <div style={{ flex: 1, position: "relative" }}>
                <SharedWhiteboardCanvas
                  role="student"
                  mode="independent"
                  isPaused={false}
                  initialElements={currentElements}
                  ownerDocument={doc}
                />
              </div>
            </div>
          </div>
        </SmartZeroPortal>
      )}
    </div>
  );
};
