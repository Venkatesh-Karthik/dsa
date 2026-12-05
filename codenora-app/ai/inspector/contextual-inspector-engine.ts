/**
 * Contextual Inspector & Teaching Intelligence Engine — SMART ZERO Phase VI
 *
 * Dynamically inspects any selected canvas element (Phase II/III library elements,
 * Excalidraw shapes/connectors, or AI-generated semantic entities) to produce:
 * - Element-specific contextual explanations (with caching)
 * - Real canvas relationship exploration (incoming, outgoing, group/parent)
 * - Element-specific learning insights (tables, charts, math, flowcharts, trees, science, connectors)
 * - Context-aware follow-up questions wired to the existing TeachingRequest pipeline
 * - Safe selection navigation without disrupting playback
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  VisualElementRegistry,
  type VisualElementDefinition,
} from "../visual-elements/element-registry";
import type { TeachingRequest } from "../teaching-contract";

export interface CanvasRelationshipItem {
  id: string;
  label: string;
  direction: "incoming" | "outgoing" | "group" | "parent";
  relation: string;
}

export interface ContextualFollowUpPrompt {
  id: string;
  label: string;
  question: string;
}

export interface ContextualInspectionResult {
  elementId: string;
  displayName: string;
  elementType: string;
  categoryLabel: string;
  role: string;
  purpose: string;
  meaning: string;
  properties: Array<{ label: string; value: string }>;
  learningInsights: string[];
  relationships: CanvasRelationshipItem[];
  followUpPrompts: ContextualFollowUpPrompt[];
  stepContext?: {
    stepIndex: number;
    stepTitle?: string;
    stepExplanation?: string;
  };
  registryDefinition?: VisualElementDefinition;
  fromCache: boolean;
}

// ============================================================================
// CONTEXTUAL EXPLANATION CACHE
// ============================================================================

export class ContextualExplanationCache {
  private cache = new Map<string, ContextualInspectionResult>();
  private maxSize = 100;

  public buildKey(
    element: ExcalidrawElement,
    stepIndex: number,
    neighborCount: number,
  ): string {
    const cd = element.customData || {};
    const text = "text" in element ? String((element as any).text || "") : "";
    return [
      element.id,
      element.type,
      String(cd.shapeKind || cd.tableVariant || cd.chartType || cd.role || ""),
      text.slice(0, 40),
      stepIndex,
      neighborCount,
      Math.round(element.width),
      Math.round(element.height),
    ].join("|");
  }

  public get(key: string): ContextualInspectionResult | undefined {
    return this.cache.get(key);
  }

  public set(key: string, value: ContextualInspectionResult): void {
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }

  public clear(): void {
    this.cache.clear();
  }
}

export const sharedInspectorCache = new ContextualExplanationCache();

// ============================================================================
// REAL CANVAS RELATIONSHIP EXPLORATION
// ============================================================================

function getElementLabel(
  el: ExcalidrawElement,
  allElements: readonly ExcalidrawElement[],
): string {
  if ("text" in el && typeof (el as any).text === "string" && (el as any).text.trim()) {
    return (el as any).text.trim().slice(0, 40);
  }
  const cd = el.customData || {};
  const semId = cd.semanticId as string | undefined;
  if (semId) {
    const labelEl = allElements.find(
      (e) =>
        !e.isDeleted &&
        e.type === "text" &&
        e.customData?.semanticId === semId &&
        (e.customData?.subId === "title" || e.customData?.subId === "label"),
    );
    if (labelEl && "text" in labelEl && (labelEl as any).text) {
      return String((labelEl as any).text).trim().slice(0, 40);
    }
  }
  if (cd.tableName) return String(cd.tableName);
  if (cd.formula) return String(cd.formula);
  if (cd.shapeKind) return String(cd.shapeKind);
  return el.id;
}

export function extractCanvasRelationships(
  target: ExcalidrawElement,
  allElements: readonly ExcalidrawElement[],
): CanvasRelationshipItem[] {
  const active = allElements.filter((e) => !e.isDeleted);
  const byId = new Map(active.map((e) => [e.id, e]));
  const relationships: CanvasRelationshipItem[] = [];
  const seen = new Set<string>();

  const pushRel = (item: CanvasRelationshipItem) => {
    const key = `${item.direction}:${item.id}:${item.relation}`;
    if (!seen.has(key) && item.id !== target.id) {
      seen.add(key);
      relationships.push(item);
    }
  };

  // 1. If target is a connector/arrow, inspect its endpoints
  if (target.type === "arrow") {
    const arrow = target as any;
    const fromId = arrow.startBinding?.elementId as string | undefined;
    const toId = arrow.endBinding?.elementId as string | undefined;
    if (fromId && byId.has(fromId)) {
      pushRel({
        id: fromId,
        label: getElementLabel(byId.get(fromId)!, active),
        direction: "incoming",
        relation: "connects from",
      });
    }
    if (toId && byId.has(toId)) {
      pushRel({
        id: toId,
        label: getElementLabel(byId.get(toId)!, active),
        direction: "outgoing",
        relation: "connects to",
      });
    }
  }

  // 2. Inspect arrows pointing into or out of target
  for (const el of active) {
    if (el.type !== "arrow") continue;
    const arrow = el as any;
    const startId = arrow.startBinding?.elementId as string | undefined;
    const endId = arrow.endBinding?.elementId as string | undefined;
    if (startId === target.id && endId && byId.has(endId)) {
      pushRel({
        id: endId,
        label: getElementLabel(byId.get(endId)!, active),
        direction: "outgoing",
        relation: "leads to",
      });
    }
    if (endId === target.id && startId && byId.has(startId)) {
      pushRel({
        id: startId,
        label: getElementLabel(byId.get(startId)!, active),
        direction: "incoming",
        relation: "receives from",
      });
    }
  }

  // 3. Group / Container sibling & parent relationships
  const targetGroups = target.groupIds || [];
  if (targetGroups.length > 0) {
    for (const el of active) {
      if (el.id === target.id || el.type === "text") continue;
      if (el.groupIds?.some((g) => targetGroups.includes(g))) {
        const isSameCompound =
          el.customData?.semanticId &&
          el.customData?.semanticId === target.customData?.semanticId;
        if (!isSameCompound) {
          pushRel({
            id: el.id,
            label: getElementLabel(el, active),
            direction: el.customData?.role === "container" ? "parent" : "group",
            relation:
              el.customData?.role === "container" ? "contained in" : "grouped with",
          });
        }
      }
    }
  }

  return relationships.slice(0, 8);
}

// ============================================================================
// ELEMENT-SPECIFIC CONTEXTUAL EXPLANATION & LEARNING INSIGHTS
// ============================================================================

function resolveRegistryTypeForElement(el: ExcalidrawElement): string {
  const cd = el.customData || {};
  if (cd.tableVariant) return `table_${cd.tableVariant}`;
  if (cd.chartType) return `chart_${cd.chartType}`;
  if (cd.timelineVariant) return String(cd.timelineVariant);
  if (cd.containerVariant) return `container_${cd.containerVariant}`;
  if (cd.connectorVariant) return `connector_${cd.connectorVariant}`;
  if (cd.shapeKind) return String(cd.shapeKind);
  if (cd.role === "swimlane") return "swimlane_horizontal";
  if (cd.role === "math-coordinate-plane") return "math_coordinate_plane";
  if (cd.role === "math-number-line") return "math_number_line";
  if (cd.role === "math-vector") return "math_vector";
  if (cd.role === "math-formula") return "math_formula";
  if (cd.role === "science-molecule") return "science_molecule";
  if (cd.role === "science-physics") return "science_physics_forces";
  if (cd.role === "science-circuit") return "science_circuit";
  if (cd.role === "science-bio") return "science_bio_cell";
  if (cd.role === "mind-map") return "mind_map_radial";
  if (cd.role === "hierarchy") return "hierarchy_top_down";
  if (cd.role === "relationship-diagram") return "relationship_network";
  if (cd.role === "comparison-diagram") return "comparison_side_by_side";
  if (cd.role === "decision-diagram") return "decision_branch";
  if (cd.role === "cycle-diagram") return "cycle_diagram";
  if (el.type === "arrow") return "connector_straight";
  return el.type;
}

function buildElementSpecificInsights(
  el: ExcalidrawElement,
  regDef: VisualElementDefinition | undefined,
  relationships: CanvasRelationshipItem[],
): { purpose: string; meaning: string; insights: string[] } {
  const cd = el.customData || {};
  const role = String(cd.role || regDef?.category || el.type);
  const insights: string[] = [];

  if (role === "table" || regDef?.category === "tables") {
    const rows = Number(cd.rowCount ?? 0);
    const cols = Number(cd.colCount ?? 0);
    insights.push(`Structured grid with ${rows} row(s) and ${cols} column(s).`);
    insights.push("Cells, headers, and row/column highlights stay synchronized with state.");
    return {
      purpose: "Organize structured data, comparisons, or state transitions.",
      meaning: regDef?.description || "Tabular structure for comparing attributes and values.",
      insights,
    };
  }

  if (role === "chart" || regDef?.category === "charts") {
    const chartType = String(cd.chartType || "chart");
    const seriesCount = Number(cd.seriesCount ?? 1);
    insights.push(`Chart type: ${chartType} (${seriesCount} data series).`);
    insights.push("Axes, legends, and data points map directly to structured series values.");
    return {
      purpose: "Visualize quantitative patterns, distributions, and series trends.",
      meaning: regDef?.description || "Data-driven chart encoding numeric series visually.",
      insights,
    };
  }

  if (role.startsWith("math-") || regDef?.category === "mathematics") {
    if (cd.formula) insights.push(`Formula: ${String(cd.formula)}`);
    if (cd.xMin !== undefined && cd.xMax !== undefined) {
      insights.push(`Coordinate domain: x ∈ [${cd.xMin}, ${cd.xMax}], y ∈ [${cd.yMin}, ${cd.yMax}].`);
    }
    insights.push("Mathematical geometry scales proportionally with axis/coordinate ranges.");
    return {
      purpose: "Represent exact mathematical relationships, curves, vectors, or equations.",
      meaning: regDef?.description || "Quantitative mathematical visualization.",
      insights,
    };
  }

  if (role.startsWith("science-") || regDef?.category === "science") {
    if (cd.atomCount !== undefined) {
      insights.push(`Molecular graph: ${cd.atomCount} atoms, ${cd.bondCount ?? 0} bonds.`);
    }
    if (cd.componentCount !== undefined) {
      insights.push(`Circuit topology with ${cd.componentCount} connected components.`);
    }
    insights.push("Scientific structure preserves domain relationships and labels.");
    return {
      purpose: "Model physical, chemical, electrical, or biological structures.",
      meaning: regDef?.description || "Domain-grounded scientific diagram.",
      insights,
    };
  }

  if (
    role === "flowchart-node" ||
    regDef?.category === "flowchart" ||
    role === "decision-diagram"
  ) {
    const inCount = relationships.filter((r) => r.direction === "incoming").length;
    const outCount = relationships.filter((r) => r.direction === "outgoing").length;
    insights.push(`Flow connections: ${inCount} incoming, ${outCount} outgoing.`);
    insights.push("Represents a discrete stage, condition, or I/O operation in a workflow.");
    return {
      purpose: "Define an execution step, decision branch, or process boundary.",
      meaning: regDef?.description || "Process/flowchart element.",
      insights,
    };
  }

  if (el.type === "arrow" || role === "connector") {
    const from = relationships.find((r) => r.direction === "incoming");
    const to = relationships.find((r) => r.direction === "outgoing");
    insights.push(
      from && to
        ? `Directed link: ${from.label} → ${to.label}.`
        : "Connector representing dependency, flow, or association.",
    );
    return {
      purpose: "Show directionality, dependency, or data flow between elements.",
      meaning: "Relationship connector binding source and target components.",
      insights,
    };
  }

  if (
    role === "hierarchy" ||
    role === "mind-map" ||
    role === "cycle-diagram" ||
    regDef?.category === "hierarchies" ||
    regDef?.category === "mind_maps" ||
    regDef?.category === "cycles"
  ) {
    insights.push("Nodes and links maintain structural hierarchy or cyclic feedback.");
    return {
      purpose: "Organize multi-level concepts, taxonomies, or iterative loops.",
      meaning: regDef?.description || "Structured relational diagram.",
      insights,
    };
  }

  return {
    purpose: regDef?.description || "Visual building block on the SMART ZERO canvas.",
    meaning: `Canvas ${el.type} element${relationships.length > 0 ? ` connected to ${relationships.length} element(s)` : ""}.`,
    insights: [
      `Dimensions: ${Math.round(el.width)} × ${Math.round(el.height)} px.`,
      ...(el.locked ? ["Locked against accidental movement or deletion."] : ["Editable and styleable on canvas."]),
    ],
  };
}

function buildFollowUpPrompts(
  displayName: string,
  role: string,
  relationships: CanvasRelationshipItem[],
): ContextualFollowUpPrompt[] {
  const prompts: ContextualFollowUpPrompt[] = [
    {
      id: "why_important",
      label: "Why is this important?",
      question: `Why is "${displayName}" (${role}) important in this concept?`,
    },
    {
      id: "simpler",
      label: "Explain simply",
      question: `Explain "${displayName}" in simpler terms with a concrete example.`,
    },
  ];
  if (relationships.length > 0) {
    prompts.push({
      id: "how_connects",
      label: "How does it connect?",
      question: `How does "${displayName}" connect to ${relationships
        .slice(0, 2)
        .map((r) => r.label)
        .join(" and ")}?`,
    });
  }
  prompts.push({
    id: "what_if",
    label: "What if it changes?",
    question: `What happens if "${displayName}" changes or is removed?`,
  });
  return prompts;
}

/**
 * Main Phase VI inspection function: inspects any selected canvas element,
 * returning cached contextual intelligence when unchanged.
 */
export function inspectCanvasSelection(
  target: ExcalidrawElement,
  allElements: readonly ExcalidrawElement[],
  options: {
    stepIndex?: number;
    stepTitle?: string;
    stepExplanation?: string;
    cache?: ContextualExplanationCache;
  } = {},
): ContextualInspectionResult {
  const stepIndex = options.stepIndex ?? 0;
  const cache = options.cache ?? sharedInspectorCache;
  const relationships = extractCanvasRelationships(target, allElements);
  const cacheKey = cache.buildKey(target, stepIndex, relationships.length);

  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const regType = resolveRegistryTypeForElement(target);
  const regDef = VisualElementRegistry.get(regType);
  const displayName = getElementLabel(target, allElements);
  const role = String(target.customData?.role || regDef?.category || target.type);
  const { purpose, meaning, insights } = buildElementSpecificInsights(
    target,
    regDef,
    relationships,
  );

  const properties: Array<{ label: string; value: string }> = [
    { label: "Type", value: regDef?.displayName || target.type },
    { label: "Size", value: `${Math.round(target.width)} × ${Math.round(target.height)}` },
  ];
  if (target.locked) {
    properties.push({ label: "Protection", value: "Locked" });
  }
  if (target.groupIds?.length) {
    properties.push({ label: "Groups", value: String(target.groupIds.length) });
  }

  const result: ContextualInspectionResult = {
    elementId: target.id,
    displayName,
    elementType: regType,
    categoryLabel: regDef?.category || target.type,
    role,
    purpose,
    meaning,
    properties,
    learningInsights: insights,
    relationships,
    followUpPrompts: buildFollowUpPrompts(displayName, role, relationships),
    stepContext:
      options.stepTitle || options.stepExplanation
        ? {
            stepIndex,
            stepTitle: options.stepTitle,
            stepExplanation: options.stepExplanation,
          }
        : undefined,
    registryDefinition: regDef,
    fromCache: false,
  };

  cache.set(cacheKey, result);
  return result;
}

/**
 * Navigates canvas selection to a related element without resetting playback
 * or causing abrupt viewport jumps.
 */
export function navigateToRelatedElement(
  excalidrawAPI: any,
  targetElementId: string,
): boolean {
  if (!excalidrawAPI || typeof excalidrawAPI.getSceneElements !== "function") {
    return false;
  }
  const elements: readonly ExcalidrawElement[] = excalidrawAPI.getSceneElements();
  const exists = elements.some((e) => !e.isDeleted && e.id === targetElementId);
  if (!exists) return false;

  if (typeof excalidrawAPI.updateScene === "function") {
    excalidrawAPI.updateScene({
      appState: {
        selectedElementIds: { [targetElementId]: true },
      },
    });
  }
  return true;
}

/**
 * Builds a structured TeachingRequest for contextual follow-up questions
 * grounded in the selected element's actual properties and relationships.
 */
export function buildContextualFollowUpRequest(
  inspection: ContextualInspectionResult,
  question: string,
  allElements: readonly ExcalidrawElement[],
): TeachingRequest {
  return {
    prompt: `${question}\n\n[Selected Element Context]\n- Name: ${inspection.displayName}\n- Type: ${inspection.elementType}\n- Role: ${inspection.role}\n- Purpose: ${inspection.purpose}\n- Relationships: ${
      inspection.relationships.map((r) => `${r.relation} ${r.label}`).join(", ") || "none"
    }`,
    context: {
      selectedElements: [
        {
          dslId: inspection.elementId,
          type: inspection.elementType,
          label: inspection.displayName,
        },
      ],
      existingElementsCount: allElements.filter((e) => !e.isDeleted).length,
      currentStep: inspection.stepContext?.stepTitle,
    },
  };
}
