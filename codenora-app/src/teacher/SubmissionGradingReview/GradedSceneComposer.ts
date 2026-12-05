/**
 * SMART ZERO Platform — Graded Scene Composer Utility (Feature F-24)
 *
 * Layers base activity templates, locked student responses, and teacher markup.
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import { layerTemplateElementsAtBase } from "../../components/whiteboard/educationalLayers";

export function buildGradingCanvasScene(
  templateElements: readonly ExcalidrawElement[],
  studentElements: readonly ExcalidrawElement[],
  feedbackElements: readonly ExcalidrawElement[],
  layerVisibility: "all" | "student_only" | "feedback_only" = "all",
): ExcalidrawElement[] {
  // 1. Base template elements: enforced at base, locked
  const baseLockedTemplates = templateElements.map((el) => ({
    ...el,
    locked: true,
    customData: {
      ...el.customData,
      isTemplate: true,
      templateLocked: true,
      authorRole: "teacher" as const,
    },
  }));

  // 2. Student response elements: locked while grading to prevent dragging/displacing student work
  const studentResponses = studentElements.map((el) => ({
    ...el,
    locked: true,
    customData: {
      ...el.customData,
      pedagogicalRole: "student_response" as const,
      authorRole: "student" as const,
    },
  }));

  // 3. Teacher feedback layer: unlocked for active teacher drawing/editing
  const activeFeedback = feedbackElements.map((el) => ({
    ...el,
    locked: false,
    customData: {
      ...el.customData,
      feedbackElement: true,
      pedagogicalRole: "teacher_feedback" as const,
      authorRole: "teacher" as const,
    },
  }));

  if (layerVisibility === "student_only") {
    return layerTemplateElementsAtBase([...baseLockedTemplates, ...studentResponses]);
  }

  if (layerVisibility === "feedback_only") {
    return layerTemplateElementsAtBase([...baseLockedTemplates, ...activeFeedback]);
  }

  return layerTemplateElementsAtBase([
    ...baseLockedTemplates,
    ...studentResponses,
    ...activeFeedback,
  ]);
}
