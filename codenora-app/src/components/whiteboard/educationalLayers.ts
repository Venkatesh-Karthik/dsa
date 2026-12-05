/**
 * SMART ZERO Educational Platform — Educational Layers & Metadata Module
 */

import {
  newElement,
  newTextElement,
  newLinearElement,
  newArrowElement,
  newFreeDrawElement,
  newElementWith,
} from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  EducationalMetadata,
  PedagogicalRole,
  ScaffoldLevel,
  ActivityMetrics,
  LayerSplitResult,
  TemplatePromptBoxOptions,
  TemplateCodeBlockOptions,
  TemplateCoordinatePlaneOptions,
  TemplateAnswerSlotOptions,
  CreateFeedbackElementOptions,
} from "./types";

const VALID_ROLES = new Set(["teacher", "student", "system"]);
const VALID_PEDAGOGICAL_ROLES = new Set([
  "prompt_statement",
  "question_container",
  "diagram_base",
  "starter_code",
  "token_bank",
  "target_slot",
  "student_response",
  "teacher_feedback",
  "scratchpad",
]);
const VALID_SCAFFOLD_LEVELS = new Set([
  "baseline",
  "guided",
  "hint",
  "solution",
]);

// ============================================================================
// 1. Educational Metadata Validation & Inspection
// ============================================================================

export function validateEducationalMetadata(
  data: unknown,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!data || typeof data !== "object") {
    return { valid: false, errors: ["Metadata must be a non-null object"] };
  }

  const meta = data as Record<string, any>;

  if (typeof meta.activityId !== "string" || !meta.activityId.trim()) {
    errors.push("activityId must be a non-empty string");
  }

  if (!VALID_ROLES.has(meta.authorRole)) {
    errors.push(
      `authorRole must be one of: teacher, student, system (got ${meta.authorRole})`,
    );
  }

  if (!VALID_PEDAGOGICAL_ROLES.has(meta.pedagogicalRole)) {
    errors.push(
      `pedagogicalRole must be one of: ${Array.from(VALID_PEDAGOGICAL_ROLES).join(", ")}`,
    );
  }

  if (
    meta.scaffoldLevel !== undefined &&
    !VALID_SCAFFOLD_LEVELS.has(meta.scaffoldLevel)
  ) {
    errors.push(
      `scaffoldLevel must be one of: baseline, guided, hint, solution`,
    );
  }

  if (
    meta.maxPoints !== undefined &&
    (typeof meta.maxPoints !== "number" || meta.maxPoints < 0)
  ) {
    errors.push("maxPoints must be a non-negative number");
  }

  if (
    meta.pointsAwarded !== undefined &&
    (typeof meta.pointsAwarded !== "number" || meta.pointsAwarded < 0)
  ) {
    errors.push("pointsAwarded must be a non-negative number");
  }

  return { valid: errors.length === 0, errors };
}

export function isEducationalElement(element: ExcalidrawElement): boolean {
  if (!element.customData) return false;
  return typeof element.customData.activityId === "string";
}

export function getEducationalMetadata(
  element: ExcalidrawElement,
): EducationalMetadata | null {
  if (!element.customData || typeof element.customData.activityId !== "string") {
    return null;
  }
  return element.customData as EducationalMetadata;
}

export function tagElementWithMetadata<T extends ExcalidrawElement>(
  element: T,
  metadata: Partial<EducationalMetadata> & {
    activityId: string;
    pedagogicalRole: PedagogicalRole;
    authorRole: "teacher" | "student" | "system";
  },
): T {
  const current = (element.customData || {}) as Partial<EducationalMetadata>;
  const merged: EducationalMetadata = {
    ...current,
    ...metadata,
    taggedAt: metadata.taggedAt || Date.now(),
  };

  const validation = validateEducationalMetadata(merged);
  if (!validation.valid) {
    throw new Error(
      `Invalid educational metadata: ${validation.errors.join("; ")}`,
    );
  }

  return newElementWith(element, {
    customData: merged,
  } as any);
}

export function filterElementsByActivity(
  elements: readonly ExcalidrawElement[],
  activityId: string,
): ExcalidrawElement[] {
  return elements.filter((el) => el.customData?.activityId === activityId);
}

export function filterElementsByRole(
  elements: readonly ExcalidrawElement[],
  role: PedagogicalRole,
): ExcalidrawElement[] {
  return elements.filter((el) => el.customData?.pedagogicalRole === role);
}

export function filterElementsByScaffold(
  elements: readonly ExcalidrawElement[],
  level: ScaffoldLevel,
): ExcalidrawElement[] {
  return elements.filter((el) => el.customData?.scaffoldLevel === level);
}

export function extractStudentResponses(
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  return elements.filter((el) => {
    if (el.customData?.feedbackElement) return false;
    if (el.customData?.isTemplate || el.locked) return false;
    return (
      el.customData?.authorRole === "student" ||
      el.customData?.pedagogicalRole === "student_response" ||
      !el.customData
    );
  });
}

export function calculateActivityMetrics(
  elements: readonly ExcalidrawElement[],
): ActivityMetrics {
  let templateCount = 0;
  let studentCount = 0;
  let feedbackCount = 0;
  let totalMax = 0;
  let totalAwarded = 0;
  const answeredPromptSet = new Set<string>();
  const rubricKeySet = new Set<string>();

  for (const el of elements) {
    if (el.isDeleted) continue;
    const meta = getEducationalMetadata(el);

    if (meta?.isTemplate || el.locked) {
      templateCount++;
    } else if (meta?.feedbackElement) {
      feedbackCount++;
    } else {
      studentCount++;
    }

    if (meta?.maxPoints) {
      totalMax += meta.maxPoints;
    }
    if (meta?.pointsAwarded) {
      totalAwarded += meta.pointsAwarded;
    }
    if (meta?.promptId) {
      answeredPromptSet.add(meta.promptId);
    }
    if (meta?.rubricKey) {
      rubricKeySet.add(meta.rubricKey);
    }
  }

  return {
    totalElements: elements.length,
    templateElementsCount: templateCount,
    studentElementsCount: studentCount,
    feedbackElementsCount: feedbackCount,
    totalMaxPoints: totalMax,
    totalPointsAwarded: totalAwarded,
    answeredPrompts: Array.from(answeredPromptSet),
    rubricKeys: Array.from(rubricKeySet),
  };
}

// ============================================================================
// 2. Instructional Template Layer & Locking
// ============================================================================

export function createTemplatePromptBox(
  options: TemplatePromptBoxOptions,
): ExcalidrawElement[] {
  const width = options.width || 420;
  const height = options.height || 140;

  const container = newElement({
    type: "rectangle",
    x: options.x,
    y: options.y,
    width,
    height,
    strokeColor: "#3b82f6",
    backgroundColor: "#eff6ff",
    fillStyle: "solid",
    strokeWidth: 2,
    roundness: { type: 3 },
    locked: true,
  });

  const taggedContainer = tagElementWithMetadata(container, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "question_container",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
    maxPoints: options.maxPoints,
    rubricKey: options.rubricKey,
  });

  const text = newTextElement({
    text: `${options.title}\n\n${options.instructionText}`,
    x: options.x + 16,
    y: options.y + 16,
    width: width - 32,
    height: height - 32,
    fontSize: 16,
    fontFamily: 1,
    textAlign: "left",
    verticalAlign: "top",
    strokeColor: "#1e3a8a",
    locked: true,
  });

  const taggedText = tagElementWithMetadata(text, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "prompt_statement",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
  });

  return [taggedContainer, taggedText];
}

export function createTemplateCodeBlock(
  options: TemplateCodeBlockOptions,
): ExcalidrawElement[] {
  const width = options.width || 480;
  const height = options.height || 200;

  const bg = newElement({
    type: "rectangle",
    x: options.x,
    y: options.y,
    width,
    height,
    strokeColor: "#334155",
    backgroundColor: "#0f172a",
    fillStyle: "solid",
    strokeWidth: 1,
    roundness: { type: 3 },
    locked: true,
  });

  const taggedBg = tagElementWithMetadata(bg, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "starter_code",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
  });

  const text = newTextElement({
    text: options.code,
    x: options.x + 16,
    y: options.y + 16,
    width: width - 32,
    height: height - 32,
    fontSize: 14,
    fontFamily: 3, // Monospace
    strokeColor: "#38bdf8",
    locked: true,
  });

  const taggedText = tagElementWithMetadata(text, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "starter_code",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
  });

  return [taggedBg, taggedText];
}

export function createTemplateCoordinatePlane(
  options: TemplateCoordinatePlaneOptions,
): ExcalidrawElement[] {
  const midX = options.x + options.width / 2;
  const midY = options.y + options.height / 2;

  // X Axis
  const axisX = newLinearElement({
    type: "line",
    x: options.x,
    y: midY,
    width: options.width,
    height: 0,
    points: [
      [0, 0] as any,
      [options.width, 0] as any,
    ],
    strokeColor: "#64748b",
    strokeWidth: 2,
    locked: true,
  });

  // Y Axis
  const axisY = newLinearElement({
    type: "line",
    x: midX,
    y: options.y,
    width: 0,
    height: options.height,
    points: [
      [0, 0] as any,
      [0, options.height] as any,
    ],
    strokeColor: "#64748b",
    strokeWidth: 2,
    locked: true,
  });

  const taggedX = tagElementWithMetadata(axisX, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "diagram_base",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
  });

  const taggedY = tagElementWithMetadata(axisY, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "diagram_base",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
  });

  return [taggedX, taggedY];
}

export function createTemplateAnswerSlot(
  options: TemplateAnswerSlotOptions,
): ExcalidrawElement[] {
  const slot = newElement({
    type: "rectangle",
    x: options.x,
    y: options.y,
    width: options.width,
    height: options.height,
    strokeColor: "#94a3b8",
    strokeStyle: "dashed",
    backgroundColor: "#f8fafc",
    fillStyle: "solid",
    strokeWidth: 2,
    roundness: { type: 3 },
    locked: true,
  });

  const taggedSlot = tagElementWithMetadata(slot, {
    activityId: options.activityId,
    promptId: options.promptId,
    pedagogicalRole: "target_slot",
    authorRole: "teacher",
    isTemplate: true,
    templateLocked: true,
    maxPoints: options.maxPoints,
    rubricKey: options.rubricKey,
  });

  const elements: ExcalidrawElement[] = [taggedSlot];

  if (options.slotLabel) {
    const label = newTextElement({
      text: options.slotLabel,
      x: options.x + 8,
      y: options.y + 8,
      fontSize: 12,
      strokeColor: "#64748b",
      locked: true,
    });
    elements.push(
      tagElementWithMetadata(label, {
        activityId: options.activityId,
        promptId: options.promptId,
        pedagogicalRole: "prompt_statement",
        authorRole: "teacher",
        isTemplate: true,
        templateLocked: true,
      }),
    );
  }

  return elements;
}

export function enforceTemplateLocking(
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  let modified = false;
  const result = elements.map((element) => {
    const isTemplate =
      element.customData?.isTemplate === true ||
      element.customData?.templateLocked === true;

    if (isTemplate) {
      if (!element.locked || element.isDeleted) {
        modified = true;
        return newElementWith(element, {
          locked: true,
          isDeleted: false,
        });
      }
    }
    return element;
  });

  return modified ? result : (elements as ExcalidrawElement[]);
}

export function layerTemplateElementsAtBase(
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  const templateElements: ExcalidrawElement[] = [];
  const otherElements: ExcalidrawElement[] = [];

  for (const el of elements) {
    if (el.customData?.isTemplate || el.customData?.templateLocked) {
      templateElements.push(el);
    } else {
      otherElements.push(el);
    }
  }

  return [...templateElements, ...otherElements];
}

// ============================================================================
// 3. Teacher Feedback Annotation Layer
// ============================================================================

export const FEEDBACK_PRESETS = {
  CORRECTION: {
    strokeColor: "#dc2626", // Crimson Red-600
    backgroundColor: "#fee2e2", // Red-100
    strokeWidth: 2,
    roughness: 1,
    label: "Correction",
  },
  PRAISE: {
    strokeColor: "#16a34a", // Emerald Green-600
    backgroundColor: "#dcfce7", // Green-100
    strokeWidth: 2,
    roughness: 1,
    label: "Praise",
  },
  GUIDANCE: {
    strokeColor: "#7c3aed", // Violet-600
    backgroundColor: "#ede9fe", // Violet-100
    strokeWidth: 2,
    roughness: 1,
    label: "Guidance",
  },
  COMMENT: {
    strokeColor: "#d97706", // Amber-600
    backgroundColor: "#fef3c7", // Amber-100
    strokeWidth: 2,
    roughness: 0,
    label: "Comment",
  },
} as const;

export function createFeedbackElement(
  options: CreateFeedbackElementOptions,
): ExcalidrawElement {
  const presetKey = options.feedbackType.toUpperCase() as keyof typeof FEEDBACK_PRESETS;
  const preset = FEEDBACK_PRESETS[presetKey] || FEEDBACK_PRESETS.COMMENT;

  let el: ExcalidrawElement;

  if (options.type === "text") {
    el = newTextElement({
      text: options.text || "",
      x: options.x,
      y: options.y,
      fontSize: 16,
      strokeColor: preset.strokeColor,
      locked: false,
    });
  } else if (options.type === "arrow") {
    el = newArrowElement({
      type: "arrow",
      x: options.x,
      y: options.y,
      width: options.width || 80,
      height: options.height || 40,
      points: options.points || [
        [0, 0] as any,
        [options.width || 80, options.height || 40] as any,
      ],
      strokeColor: preset.strokeColor,
      backgroundColor: preset.backgroundColor,
      strokeWidth: preset.strokeWidth,
      roughness: preset.roughness,
      locked: false,
    });
  } else if (options.type === "freedraw") {
    el = newFreeDrawElement({
      type: "freedraw",
      x: options.x,
      y: options.y,
      width: options.width || 80,
      height: options.height || 40,
      points: options.points || [[0, 0] as any],
      simulatePressure: true,
      strokeColor: preset.strokeColor,
      backgroundColor: preset.backgroundColor,
      strokeWidth: preset.strokeWidth,
      roughness: preset.roughness,
      locked: false,
    });
  } else {
    el = newElement({
      type: options.type,
      x: options.x,
      y: options.y,
      width: options.width || 80,
      height: options.height || 40,
      strokeColor: preset.strokeColor,
      backgroundColor: preset.backgroundColor,
      strokeWidth: preset.strokeWidth,
      roughness: preset.roughness,
      locked: false,
    });
  }

  return tagElementWithMetadata(el, {
    activityId: options.activityId,
    authorRole: "teacher",
    authorId: options.teacherId,
    pedagogicalRole: "teacher_feedback",
    feedbackElement: true,
    feedbackType: options.feedbackType,
    rubricKey: options.rubricKey,
    pointsAwarded: options.pointsAwarded,
    linkedElementId: options.linkedElementId,
  });
}

export function isFeedbackElement(element: ExcalidrawElement): boolean {
  return element.customData?.feedbackElement === true;
}

export function splitSceneLayers(
  elements: readonly ExcalidrawElement[],
): LayerSplitResult {
  const templateElements: ExcalidrawElement[] = [];
  const studentElements: ExcalidrawElement[] = [];
  const feedbackElements: ExcalidrawElement[] = [];

  for (const el of elements) {
    if (el.customData?.feedbackElement) {
      feedbackElements.push(el);
    } else if (el.customData?.isTemplate || el.customData?.templateLocked) {
      templateElements.push(el);
    } else {
      studentElements.push(el);
    }
  }

  return { templateElements, studentElements, feedbackElements };
}

export function composeGradedScene(
  baseElements: readonly ExcalidrawElement[],
  feedbackElements: readonly ExcalidrawElement[],
  options?: { lockFeedback?: boolean },
): ExcalidrawElement[] {
  const preparedFeedback = options?.lockFeedback
    ? lockFeedbackForStudent(feedbackElements)
    : [...feedbackElements];

  return [...baseElements, ...preparedFeedback];
}

export function lockFeedbackForStudent(
  feedbackElements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  return feedbackElements.map((el) => {
    if (!el.locked) {
      return newElementWith(el, { locked: true });
    }
    return el;
  });
}

export function toggleFeedbackVisibility(
  elements: readonly ExcalidrawElement[],
  isVisible: boolean,
): ExcalidrawElement[] {
  if (isVisible) return elements as ExcalidrawElement[];
  return elements.filter((el) => !el.customData?.feedbackElement);
}
