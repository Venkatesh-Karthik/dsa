/**
 * AI-Native Visual Composition Engine — SMART ZERO Phase IV
 *
 * Orchestrates:
 * User Question -> Semantic Decomposition -> Deterministic Grounding Check
 * -> Capability-Based Element Selection -> Dynamic Composition Planning
 * -> Validation & Controlled Recovery -> Teaching Timeline Synchronization.
 */

import type {
  VisualAction,
  VisualLesson,
  Transformation,
} from "../visual-dsl";
import {
  validateVisualAction,
  validateActionReferences,
} from "../backend/dsl-validator";
import { VisualElementRegistry } from "../visual-elements/element-registry";
import {
  isGenericPlaceholderText,
  isInternalIdentifierText,
} from "../visual-reasoning/text-sanitizer";
import { createSceneGraphFromActions } from "../scene-state";
import type { SceneGraph } from "../scene-graph";
import {
  compileVisualLesson,
  type CompiledTimeline,
} from "../transformation-timeline";
import {
  decomposeConcept,
  type SemanticDecomposition,
} from "./semantic-decomposer";
import {
  selectVisualElementsForDecomposition,
  type ElementSelectionResult,
} from "./element-selector";

export interface CompositionPlanComponent {
  id: string;
  elementType: string;
  role: "primary" | "supporting" | "annotation";
  label: string;
  revealAt: "initial" | number; // "initial" or transformation index
  relativeTo?: string;
  placement?: "right_of" | "below" | "above" | "left_of";
}

export interface CompositionPlan {
  coreConcept: string;
  intent: SemanticDecomposition["intent"];
  complexity: SemanticDecomposition["complexity"];
  mainVisual: CompositionPlanComponent;
  supportingVisuals: CompositionPlanComponent[];
  relationships: Array<{ from: string; to: string; label?: string }>;
  layoutPreferences: {
    direction: "LR" | "TB" | "RADIAL";
    density: "compact" | "balanced" | "spacious";
  };
  teachingSequence: Array<{
    stepId: string;
    title: string;
    focusIds: string[];
    explanation: string;
  }>;
}

export interface CompositionValidationReport {
  valid: boolean;
  errors: string[];
  repaired: boolean;
  usedFallback: boolean;
}

export interface CompositionResult {
  decomposition: SemanticDecomposition;
  selection: ElementSelectionResult;
  plan: CompositionPlan;
  lesson: VisualLesson;
  sceneGraph: SceneGraph;
  timeline: CompiledTimeline;
  validation: CompositionValidationReport;
  groundedDeterministically: boolean;
}

export interface CompositionRequest {
  question: string;
  depth?: "brief" | "standard" | "deep";
  /** Optional deterministic lesson generator for algorithmic queries */
  deterministicSolver?: (question: string) => VisualLesson | null;
}

function buildDynamicPropertiesForElement(
  elementType: string,
  decomposition: SemanticDecomposition,
): Record<string, unknown> {
  const entities = decomposition.entities;
  const concept = decomposition.coreConcept;

  if (elementType.startsWith("mind_map_")) {
    const nodes = [
      { id: "root", label: concept },
      ...entities.map((e, i) => ({
        id: `b${i + 1}`,
        label: e,
        parentId: "root",
      })),
    ];
    return { nodes };
  }

  if (elementType.startsWith("hierarchy_")) {
    const nodes = [
      { id: "h_root", label: concept },
      ...entities.map((e, i) => ({
        id: `h_${i + 1}`,
        label: e,
        parentId: "h_root",
      })),
    ];
    return { nodes };
  }

  if (elementType === "relationship_network") {
    const nodes = entities.map((e, i) => ({ id: `n${i + 1}`, label: e }));
    const edges = nodes.slice(0, -1).map((n, i) => ({
      from: n.id,
      to: nodes[i + 1].id,
      label: decomposition.relationships[i]?.label || "connects",
      directed: true,
    }));
    return { nodes, edges };
  }

  if (elementType === "cycle_diagram") {
    const stageLabels =
      entities.length >= 2
        ? entities
        : ["Input", "Process", "Feedback", "Update"];
    return {
      nodes: stageLabels.map((lbl, i) => ({ id: `c${i + 1}`, label: lbl })),
    };
  }

  if (elementType === "comparison_side_by_side") {
    const leftConcept = entities[0] || `${concept} Aspect A`;
    const rightConcept = entities[1] || `${concept} Aspect B`;
    return {
      title: concept,
      leftTitle: leftConcept,
      rightTitle: rightConcept,
      leftItems: [
        `Mechanism: ${leftConcept}`,
        ...decomposition.teachingObjectives.slice(0, 1),
      ],
      rightItems: [
        `Mechanism: ${rightConcept}`,
        ...(decomposition.relationships[0]
          ? [`Relation: ${decomposition.relationships[0].label}`]
          : ["Distinguishing behavior"]),
      ],
      similarities: [`Shared focus: ${concept}`],
    };
  }

  if (elementType === "science_bio_cell") {
    return {
      title: concept,
      kind: /\b(photosynthesis|chloroplast|plant)\b/i.test(concept) ? "chloroplast" : "cell",
      labels:
        entities.length >= 2
          ? entities
          : [`${concept}: Inputs`, `${concept}: Organelle Reaction`, `${concept}: Outputs`],
    };
  }

  if (elementType === "science_molecule") {
    return {
      title: concept,
      atoms: entities.slice(0, 4).map((e, i) => ({
        id: `atom_${i + 1}`,
        symbol: e.slice(0, 8),
        dx: 60 + i * 74,
        dy: i % 2 === 0 ? 78 : 132,
      })),
      bonds: entities.slice(1, 4).map((_, i) => ({
        from: `atom_${i + 1}`,
        to: `atom_${i + 2}`,
        order: 1 as const,
      })),
    };
  }

  if (elementType.startsWith("timeline_")) {
    return {
      title: concept,
      items: entities.map((e, i) => ({
        id: `stage_${i + 1}`,
        timeLabel: `Stage ${i + 1}`,
        label: e,
        status: i === 0 ? "completed" : i === 1 ? "active" : "upcoming",
      })),
    };
  }

  if (elementType.startsWith("swimlane_")) {
    return {
      title: concept,
      lanes: entities.slice(0, 4),
    };
  }

  if (elementType === "decision_branch") {
    return {
      condition: `${concept}?`,
      branches: [
        { label: "Condition Met", outcome: entities[0] || "Primary Path", highlight: true },
        { label: "Otherwise", outcome: entities[1] || "Alternative Path" },
      ],
    };
  }

  if (elementType.startsWith("table_")) {
    return {
      columns: ["Component", "Role", "Key Property"],
      rows: entities.map((e, i) => [
        e,
        i === 0 ? "Primary" : "Supporting",
        decomposition.intent,
      ]),
    };
  }

  if (elementType.startsWith("chart_")) {
    return {
      categories: entities.length >= 2 ? entities : ["Stage 1", "Stage 2", "Stage 3"],
      series: [
        {
          id: "s1",
          name: concept,
          values: (entities.length >= 2 ? entities : [1, 2, 3]).map(
            (_, i) => (i + 1) * 20,
          ),
        },
      ],
    };
  }

  return {};
}

function buildCompositionPlanAndLesson(
  decomposition: SemanticDecomposition,
  selection: ElementSelectionResult,
): { plan: CompositionPlan; lesson: VisualLesson } {
  const primaryId = "comp_primary";
  const primaryDef = selection.primary.definition;
  const primaryComp: CompositionPlanComponent = {
    id: primaryId,
    elementType: primaryDef.type,
    role: "primary",
    label: decomposition.coreConcept,
    revealAt: "initial",
  };

  const supportingVisuals: CompositionPlanComponent[] = selection.supporting.map(
    (s, idx) => ({
      id: `comp_support_${idx + 1}`,
      elementType: s.definition.type,
      role: "supporting",
      label: `${decomposition.coreConcept} (${s.definition.displayName})`,
      revealAt: idx,
      relativeTo: primaryId,
      placement: idx === 0 ? "right_of" : "below",
    }),
  );

  const initialScene: VisualAction[] = [
    {
      type: "create_visual_element",
      id: primaryId,
      elementType: primaryDef.type,
      label: decomposition.coreConcept,
      title: decomposition.coreConcept,
      properties: buildDynamicPropertiesForElement(primaryDef.type, decomposition),
    },
  ];

  const transformations: Transformation[] = [];
  const teachingSequence: CompositionPlan["teachingSequence"] = [];

  // Transformation 1: Highlight primary & introduce first supporting visual if present
  const t1Ops: VisualAction[] = [
    {
      type: "highlight",
      target: primaryId,
      color: "primary",
      message: `Focus on ${decomposition.coreConcept}`,
    },
  ];
  if (supportingVisuals[0]) {
    const sup = supportingVisuals[0];
    t1Ops.push({
      type: "create_visual_element",
      id: sup.id,
      elementType: sup.elementType,
      label: sup.label,
      title: sup.label,
      properties: buildDynamicPropertiesForElement(sup.elementType, decomposition),
      position: {
        relativeTo: primaryId,
        placement: sup.placement || "right_of",
      },
    });
    t1Ops.push({
      type: "create_arrow",
      id: `rel_${primaryId}_${sup.id}`,
      from: primaryId,
      to: sup.id,
      label: "details",
    });
  }
  transformations.push({
    id: "t1",
    title: `Analyze ${decomposition.coreConcept}`,
    explanation: decomposition.teachingObjectives[0],
    operations: t1Ops,
  });
  teachingSequence.push({
    stepId: "t1",
    title: `Analyze ${decomposition.coreConcept}`,
    focusIds: [primaryId, ...(supportingVisuals[0] ? [supportingVisuals[0].id] : [])],
    explanation: decomposition.teachingObjectives[0],
  });

  // Transformation 2: Introduce remaining supporting visual or emphasize outcome
  const t2Ops: VisualAction[] = [];
  if (supportingVisuals[1]) {
    const sup2 = supportingVisuals[1];
    t2Ops.push({
      type: "create_visual_element",
      id: sup2.id,
      elementType: sup2.elementType,
      label: sup2.label,
      title: sup2.label,
      properties: buildDynamicPropertiesForElement(sup2.elementType, decomposition),
      position: {
        relativeTo: primaryId,
        placement: "below",
      },
    });
  }
  t2Ops.push({
    type: "highlight",
    target: supportingVisuals[0]?.id || primaryId,
    color: "success",
    message: `Key takeaway for ${decomposition.coreConcept}`,
  });

  const t2Expl =
    decomposition.teachingObjectives[decomposition.teachingObjectives.length - 1] ||
    `Verify ${decomposition.coreConcept}`;
  transformations.push({
    id: "t2",
    title: "Synthesize Key Takeaways",
    explanation: t2Expl,
    operations: t2Ops,
  });
  teachingSequence.push({
    stepId: "t2",
    title: "Synthesize Key Takeaways",
    focusIds: [supportingVisuals[0]?.id || primaryId],
    explanation: t2Expl,
  });

  const plan: CompositionPlan = {
    coreConcept: decomposition.coreConcept,
    intent: decomposition.intent,
    complexity: decomposition.complexity,
    mainVisual: primaryComp,
    supportingVisuals,
    relationships: supportingVisuals.map((s) => ({
      from: primaryId,
      to: s.id,
      label: "supports",
    })),
    layoutPreferences: {
      direction:
        decomposition.intent === "cycle" || decomposition.intent === "conceptual"
          ? "RADIAL"
          : decomposition.intent === "hierarchy"
          ? "TB"
          : "LR",
      density:
        decomposition.complexity === "simple"
          ? "compact"
          : decomposition.complexity === "moderate"
          ? "balanced"
          : "spacious",
    },
    teachingSequence,
  };

  const lesson: VisualLesson = {
    id: `comp-${Date.now().toString(36)}`,
    title: decomposition.coreConcept,
    topic: decomposition.coreConcept,
    initialScene,
    transformations,
  };

  return { plan, lesson };
}

function collectActionPlaceholderErrors(
  act: VisualAction | Record<string, any>,
  prefix: string,
): string[] {
  const errors: string[] = [];
  const labelCandidate =
    "label" in act && typeof (act as any).label === "string"
      ? (act as any).label
      : "title" in act && typeof (act as any).title === "string"
        ? (act as any).title
        : undefined;
  if (labelCandidate && (isGenericPlaceholderText(labelCandidate) || isInternalIdentifierText(labelCandidate))) {
    errors.push(`${prefix} contains invalid generic/internal label "${labelCandidate}".`);
  }
  if (act.type === "create_visual_element" && act.properties && typeof act.properties === "object") {
    const props = act.properties as Record<string, any>;
    const nodes = Array.isArray(props.nodes) ? props.nodes : [];
    for (const n of nodes) {
      if (n && typeof n.label === "string" && isGenericPlaceholderText(n.label)) {
        errors.push(`${prefix} contains generic placeholder node label "${n.label}".`);
      }
    }
  }
  return errors;
}

export function validateLessonComposition(lesson: VisualLesson): string[] {
  const errors: string[] = [];
  if (!Array.isArray(lesson.initialScene) || lesson.initialScene.length === 0) {
    errors.push("Composition initialScene must contain at least one visual action.");
    return errors;
  }

  const knownIds = new Set<string>();
  lesson.initialScene.forEach((act, idx) => {
    const errs = validateVisualAction(act, idx, knownIds);
    errors.push(...errs);
    errors.push(...collectActionPlaceholderErrors(act, `initialScene[${idx}]`));
    if ("id" in act && typeof act.id === "string") {
      knownIds.add(act.id);
    }
    if (act.type === "create_visual_element") {
      const propCheck = VisualElementRegistry.validateProps(
        act.elementType,
        (act.properties as any) || {},
      );
      if (!propCheck.valid) errors.push(...propCheck.errors);
    }
  });

  const initRefCheck = validateActionReferences(lesson.initialScene, []);
  if (!initRefCheck.valid) errors.push(...initRefCheck.errors);

  lesson.transformations.forEach((tr, tIdx) => {
    const trRefCheck = validateActionReferences(tr.operations, Array.from(knownIds));
    if (!trRefCheck.valid) errors.push(...trRefCheck.errors);
    tr.operations.forEach((op, idx) => {
      errors.push(...validateVisualAction(op, idx, knownIds));
      errors.push(...collectActionPlaceholderErrors(op, `transformations[${tIdx}].operations[${idx}]`));
      if ("id" in op && typeof op.id === "string") {
        knownIds.add(op.id);
      }
    });
  });

  return errors;
}

/**
 * Validates a VisualLesson composition and runs controlled single-pass repair
 * or safe fallback if invalid.
 */
export function validateAndRecoverComposition(
  lesson: VisualLesson,
  coreConcept: string,
): { lesson: VisualLesson; report: CompositionValidationReport } {
  const initialErrors = validateLessonComposition(lesson);
  if (initialErrors.length === 0) {
    return {
      lesson,
      report: { valid: true, errors: [], repaired: false, usedFallback: false },
    };
  }

  // Controlled 1-pass repair: drop invalid create_visual_element / dangling actions
  const known = new Set<string>();
  const repairedInitial = lesson.initialScene.filter((act) => {
    if (act.type === "create_visual_element" && !VisualElementRegistry.has(act.elementType)) {
      return false;
    }
    if ("id" in act && typeof act.id === "string") known.add(act.id);
    return true;
  });

  if (repairedInitial.length > 0) {
    const repairedTransforms = lesson.transformations.map((tr) => ({
      ...tr,
      operations: tr.operations.filter((op) => {
        if (op.type === "create_visual_element" && !VisualElementRegistry.has(op.elementType)) {
          return false;
        }
        if ("target" in op && typeof op.target === "string" && !known.has(op.target)) {
          return false;
        }
        if (op.type === "create_arrow" && (!known.has(op.from) || !known.has(op.to))) {
          return false;
        }
        if ("id" in op && typeof op.id === "string") known.add(op.id);
        return true;
      }),
    }));
    const repairedLesson: VisualLesson = {
      ...lesson,
      initialScene: repairedInitial,
      transformations: repairedTransforms,
    };
    const recheck = validateLessonComposition(repairedLesson);
    if (recheck.length === 0) {
      return {
        lesson: repairedLesson,
        report: {
          valid: true,
          errors: initialErrors,
          repaired: true,
          usedFallback: false,
        },
      };
    }
  }

  // Safe minimal fallback
  const fallbackLesson: VisualLesson = {
    id: lesson.id || `fallback-${Date.now().toString(36)}`,
    title: coreConcept,
    topic: coreConcept,
    initialScene: [
      {
        type: "create_box",
        id: "fallback_core",
        label: coreConcept,
        style: { color: "primary" },
      },
    ],
    transformations: [
      {
        id: "t1",
        title: `Focus: ${coreConcept}`,
        explanation: `Key concept overview for ${coreConcept}.`,
        operations: [
          {
            type: "highlight",
            target: "fallback_core",
            color: "success",
          },
        ],
      },
    ],
  };

  return {
    lesson: fallbackLesson,
    report: {
      valid: true,
      errors: initialErrors,
      repaired: true,
      usedFallback: true,
    },
  };
}

/**
 * Main Phase IV entry point: transforms an arbitrary user question into a
 * validated, layout-integrated, teaching-synchronized VisualLesson.
 */
export function composeConceptVisualization(
  request: CompositionRequest,
): CompositionResult {
  const decomposition = decomposeConcept(request.question, {
    depth: request.depth,
  });
  const selection = selectVisualElementsForDecomposition(decomposition);

  let groundedDeterministically = false;
  let plan: CompositionPlan;
  let rawLesson: VisualLesson;

  const detLesson =
    decomposition.requiresDeterminism && request.deterministicSolver
      ? request.deterministicSolver(request.question)
      : null;

  if (detLesson) {
    groundedDeterministically = true;
    rawLesson = detLesson;
    plan = {
      coreConcept: decomposition.coreConcept,
      intent: decomposition.intent,
      complexity: decomposition.complexity,
      mainVisual: {
        id: "deterministic_primary",
        elementType: selection.primary.definition.type,
        role: "primary",
        label: detLesson.topic || detLesson.title,
        revealAt: "initial",
      },
      supportingVisuals: [],
      relationships: [],
      layoutPreferences: { direction: "LR", density: "balanced" },
      teachingSequence: detLesson.transformations.map((t) => ({
        stepId: t.id,
        title: t.title,
        focusIds: [],
        explanation: t.explanation,
      })),
    };
  } else {
    const built = buildCompositionPlanAndLesson(decomposition, selection);
    plan = built.plan;
    rawLesson = built.lesson;
  }

  const { lesson, report } = validateAndRecoverComposition(
    rawLesson,
    decomposition.coreConcept,
  );
  const sceneGraph = createSceneGraphFromActions(lesson.initialScene);
  const timeline = compileVisualLesson(lesson);

  return {
    decomposition,
    selection,
    plan,
    lesson,
    sceneGraph,
    timeline,
    validation: report,
    groundedDeterministically,
  };
}
