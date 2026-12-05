/**
 * Unified Visual Element Factory & Canvas Inserter — SMART ZERO Phase II
 *
 * Bridges the VisualElementRegistry with Excalidraw canvas insertion,
 * providing non-overlapping placement, click-to-insert, drag-and-drop
 * placement, and automatic selection for immediate editing.
 */

import { CaptureUpdateAction } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  VisualElementRegistry,
  type VisualElementDefinition,
} from "./element-registry";
import { decomposeConcept } from "../composition/semantic-decomposer";
import {
  createShapePrimitive,
  type AnyShapeKind,
} from "../visual-primitives/shape-library";
import {
  createPresetTable,
  type TableVariant,
} from "../visual-primitives/table-primitive";
import {
  createContainerPrimitive,
  createSwimlanePrimitive,
  type ContainerVariant,
} from "../visual-primitives/container-swimlane";
import {
  createTimelinePrimitive,
  type TimelineVariant,
} from "../visual-primitives/timeline-primitive";
import { createConnectorPrimitive } from "../connector-renderer";
import type { ConnectorVariant } from "../visual-reasoning/connector-router";
import {
  createCoordinatePlane,
  createNumberLine,
  createFunctionGraph,
  createVectorVisualization,
  createGeometricElement,
  createMathAnnotation,
} from "../visual-primitives/math-visualization";
import {
  createChartPrimitive,
  type ChartType,
} from "../visual-primitives/chart-primitive";
import {
  createMoleculePrimitive,
  createPhysicsDiagramPrimitive,
  createCircuitPrimitive,
  createBioStructurePrimitive,
} from "../visual-primitives/science-visualization";
import {
  createMindMapPrimitive,
  createHierarchyPrimitive,
  createRelationshipDiagramPrimitive,
  createComparisonDiagramPrimitive,
  createDecisionDiagramPrimitive,
  createCycleDiagramPrimitive,
} from "../visual-primitives/structured-diagrams";

export interface CreatedVisualElementBundle {
  definition: VisualElementDefinition;
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
}

let insertCounter = 0;

function nextElementId(elementType: string): string {
  insertCounter += 1;
  return `ve_${elementType}_${Date.now().toString(36)}_${insertCounter}`;
}

/**
 * Instantiates any registered Visual Element into native Excalidraw elements.
 */
export function createVisualElementByType(
  elementType: string,
  props: {
    id?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    label?: string;
    title?: string;
    [key: string]: any;
  } = {},
): CreatedVisualElementBundle | null {
  const def = VisualElementRegistry.get(elementType);
  if (!def) return null;

  const id = props.id || nextElementId(elementType);
  const x = Math.round(props.x ?? 120);
  const y = Math.round(props.y ?? 120);

  const stampBundle = (res: {
    primaryElement: ExcalidrawElement;
    allElements: ExcalidrawElement[];
    bounds: { x: number; y: number; width: number; height: number };
  }, structuredProps: Record<string, unknown>): CreatedVisualElementBundle => {
    const cleanProps: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(structuredProps)) {
      if (v !== undefined && typeof v !== "function") {
        cleanProps[k] = v;
      }
    }
    const primaryCustom = {
      ...(res.primaryElement.customData || {}),
      visualElementType: elementType,
      visualProps: cleanProps,
    };
    (res.primaryElement as any).customData = primaryCustom;
    for (const el of res.allElements) {
      if (el !== res.primaryElement) {
        (el as any).customData = {
          ...(el.customData || {}),
          visualElementType: elementType,
        };
      }
    }
    return {
      definition: def,
      primaryElement: res.primaryElement,
      allElements: res.allElements,
      bounds: res.bounds,
    };
  };

  if (def.category === "tables") {
    const variant = (elementType.replace(/^table_/, "") || "standard") as TableVariant;
    const res = createPresetTable(variant, id, x, y, {
      tableName: props.title || props.tableName || def.displayName,
      columns: props.columns,
      rows: props.rows,
      highlightRowIndex: props.highlightRowIndex,
      highlightColIndex: props.highlightColIndex,
      highlightCells: props.highlightCells,
      width: props.width,
      height: props.height,
    });
    return stampBundle(res, {
      title: props.title || props.tableName || res.primaryElement.customData?.tableName || def.displayName,
      tableName: props.tableName || props.title || res.primaryElement.customData?.tableName || def.displayName,
      columns: res.primaryElement.customData?.columns,
      rows: res.primaryElement.customData?.rows,
      highlightRowIndex: props.highlightRowIndex,
      highlightColIndex: props.highlightColIndex,
      highlightCells: props.highlightCells,
    });
  }

  if (def.category === "containers") {
    const variant = (elementType.replace(/^container_/, "") || "basic") as ContainerVariant;
    const res = createContainerPrimitive({
      id,
      x,
      y,
      width: props.width ?? def.defaultDimensions.width,
      height: props.height ?? def.defaultDimensions.height,
      variant,
      title: props.title || props.label || def.displayName,
    });
    return stampBundle(res, {
      title: props.title || props.label || def.displayName,
      width: props.width ?? def.defaultDimensions.width,
      height: props.height ?? def.defaultDimensions.height,
      variant,
    });
  }

  if (def.category === "swimlanes") {
    const orientation =
      elementType === "swimlane_vertical" ? "vertical" : "horizontal";
    const rawLanes =
      (Array.isArray(props.lanes) && props.lanes.length > 0 ? props.lanes : null) ||
      (Array.isArray(props.actors) && props.actors.length > 0 ? props.actors : null) ||
      (Array.isArray(props.participants) && props.participants.length > 0
        ? props.participants
        : null) ||
      (Array.isArray(props.stages) && props.stages.length > 0 ? props.stages : null);
    const defaultLanes =
      elementType === "swimlane_multi"
        ? ["Client", "API Gateway", "Service", "Database"]
        : ["Input Stage", "Processing", "Output Stage"];
    const lanes = (rawLanes || defaultLanes).map((l: any) =>
      typeof l === "string" ? l : String(l?.label || l?.title || l?.name || ""),
    ).filter(Boolean);
    const res = createSwimlanePrimitive({
      id,
      x,
      y,
      title: props.title || props.label || def.displayName,
      orientation,
      lanes: lanes.length > 0 ? lanes : defaultLanes,
    });
    return stampBundle(res, {
      title: props.title || props.label || def.displayName,
      orientation,
      lanes: lanes.length > 0 ? lanes : defaultLanes,
    });
  }

  if (def.category === "connectors") {
    const variant = (elementType.replace(/^(?:conn|connector)_/, "") || "straight") as ConnectorVariant;
    const endX = props.endX ?? x + (props.width ?? def.defaultDimensions.width);
    const endY = props.endY ?? y;
    const res = createConnectorPrimitive({
      id,
      x,
      y,
      endX,
      endY,
      variant,
      label: props.label,
    });
    return stampBundle(res, {
      variant,
      label: props.label,
      endX,
      endY,
    });
  }

  if (def.category === "timeline") {
    const timelineTitle = props.title || props.label || def.displayName;
    const res = createTimelinePrimitive({
      id,
      x,
      y,
      variant: elementType as TimelineVariant,
      title: timelineTitle,
      items: props.items,
      width: props.width,
      height: props.height,
      progress: props.progress,
    });
    return stampBundle(res, {
      title: timelineTitle,
      items: props.items || [
        { id: "t1", timeLabel: "Phase 1", label: "Init", status: "completed" },
        { id: "t2", timeLabel: "Phase 2", label: "Process", status: "active" },
        { id: "t3", timeLabel: "Phase 3", label: "Complete", status: "upcoming" },
      ],
      progress: props.progress ?? 65,
    });
  }

  if (def.renderKind === "math") {
    let res;
    let structuredProps: Record<string, unknown> = {
      title: props.title || props.label || def.displayName,
    };
    if (elementType === "math_number_line" || elementType === "math_number_line_vertical") {
      structuredProps = {
        ...structuredProps,
        min: props.min ?? -5,
        max: props.max ?? 5,
        step: props.step ?? 1,
        format: props.format ?? "integer",
        points: props.points ?? [{ value: 0, label: "0" }, { value: 2, label: "A" }],
        highlightRanges: props.highlightRanges,
      };
      res = createNumberLine({
        id,
        x,
        y,
        orientation: elementType === "math_number_line_vertical" ? "vertical" : "horizontal",
        title: props.title || props.label,
        min: props.min,
        max: props.max,
        step: props.step,
        format: props.format,
        points: props.points,
        highlightRanges: props.highlightRanges,
      });
    } else if (elementType === "math_function_graph") {
      const fns = props.functions || [
        { kind: "quadratic", a: 0.4, b: 0, c: -1, label: "f(x) = 0.4x² - 1" },
      ];
      structuredProps = {
        ...structuredProps,
        xMin: props.xMin ?? -5,
        xMax: props.xMax ?? 5,
        yMin: props.yMin ?? -5,
        yMax: props.yMax ?? 5,
        functions: fns,
      };
      res = createFunctionGraph({
        id,
        x,
        y,
        width: props.width,
        height: props.height,
        title: props.title || props.label,
        functions: props.functions,
        xMin: props.xMin,
        xMax: props.xMax,
        yMin: props.yMin,
        yMax: props.yMax,
      });
    } else if (elementType === "math_vector") {
      const vecs = props.vectors || [
        { id: "v1", dx: 3, dy: 1, label: "u" },
        { id: "v2", dx: 1, dy: 3, label: "v" },
      ];
      structuredProps = {
        ...structuredProps,
        vectors: vecs,
        operation: props.operation ?? "add",
      };
      res = createVectorVisualization({
        id,
        x,
        y,
        title: props.title || props.label,
        vectors: props.vectors,
        operation: props.operation,
      });
    } else if (elementType === "math_formula") {
      const formula = props.formula || props.label || "f(x) = ax² + bx + c";
      structuredProps = {
        ...structuredProps,
        formula,
        highlight: props.highlight,
      };
      res = createMathAnnotation({
        id,
        x,
        y,
        formula,
        label: props.title,
        highlight: props.highlight,
      });
    } else if (
      elementType === "math_angle" ||
      elementType === "math_triangle" ||
      elementType === "math_circle_geometry"
    ) {
      const kindMap: Record<string, any> = {
        math_angle: "angle",
        math_triangle: "triangle",
        math_circle_geometry: "circle_geometry",
      };
      structuredProps = {
        ...structuredProps,
        label: props.label || def.displayName,
        measurement: props.measurement,
        angleDegrees: props.angleDegrees ?? 45,
      };
      res = createGeometricElement({
        id,
        x,
        y,
        kind: kindMap[elementType] || "triangle",
        label: props.label,
        measurement: props.measurement,
        angleDegrees: props.angleDegrees,
      });
    } else {
      structuredProps = {
        ...structuredProps,
        xMin: props.xMin ?? -5,
        xMax: props.xMax ?? 5,
        yMin: props.yMin ?? -5,
        yMax: props.yMax ?? 5,
        points: props.points ?? [],
      };
      res = createCoordinatePlane({
        id,
        x,
        y,
        width: props.width,
        height: props.height,
        title: props.title || props.label,
        xMin: props.xMin,
        xMax: props.xMax,
        yMin: props.yMin,
        yMax: props.yMax,
        points: props.points,
      });
    }
    return stampBundle(res, structuredProps);
  }

  if (def.renderKind === "chart") {
    const chartType = (elementType.replace(/^chart_/, "") || "bar") as ChartType;
    const categories = props.categories || ["Q1", "Q2", "Q3", "Q4"];
    const series = props.series || [
      { id: "s1", name: "Series A", values: [25, 42, 38, 64] },
      ...(chartType === "stacked_bar" ||
      chartType === "grouped_bar" ||
      chartType === "stacked_area" ||
      chartType === "multi_line"
        ? [{ id: "s2", name: "Series B", values: [18, 30, 44, 52] }]
        : []),
    ];
    const title = props.title || props.label || def.displayName;
    const res = createChartPrimitive({
      id,
      x,
      y,
      width: props.width,
      height: props.height,
      chartType,
      title,
      categories,
      series,
      xLabel: props.xLabel,
      yLabel: props.yLabel,
      unit: props.unit,
      selectedSeriesId: props.selectedSeriesId,
      selectedPoint: props.selectedPoint,
    });
    return stampBundle(res, {
      chartType,
      title,
      categories,
      series,
      xLabel: props.xLabel || "",
      yLabel: props.yLabel || "",
      unit: props.unit || "",
      selectedSeriesId: props.selectedSeriesId,
      selectedPoint: props.selectedPoint,
    });
  }

  if (def.renderKind === "science") {
    const title = props.title || props.label || def.displayName;
    if (elementType === "science_molecule") {
      const atoms = props.atoms || [
        { id: "o", symbol: "O", dx: 120, dy: 64 },
        { id: "h1", symbol: "H", dx: 48, dy: 128 },
        { id: "h2", symbol: "H", dx: 192, dy: 128 },
      ];
      const bonds = props.bonds || [
        { from: "o", to: "h1", order: 1 },
        { from: "o", to: "h2", order: 1 },
      ];
      const res = createMoleculePrimitive({ id, x, y, title, atoms, bonds });
      return stampBundle(res, { title, atoms, bonds });
    }
    if (elementType === "science_physics_forces") {
      const bodyLabel = props.bodyLabel || "m";
      const forces = props.forces || [
        { label: "N", dx: 0, dy: -64, kind: "force" },
        { label: "mg", dx: 0, dy: 64, kind: "force" },
        { label: "F", dx: 76, dy: 0, kind: "force" },
        { label: "v", dx: 54, dy: -20, kind: "velocity" },
      ];
      const energyLevels = props.energyLevels || [];
      const res = createPhysicsDiagramPrimitive({
        id,
        x,
        y,
        title,
        bodyLabel,
        forces,
        energyLevels,
      });
      return stampBundle(res, { title, bodyLabel, forces, energyLevels });
    }
    if (elementType === "science_circuit") {
      const components = props.components || [
        { id: "v1", kind: "battery", label: "5V", dx: 40, dy: 90 },
        { id: "r1", kind: "resistor", label: "220Ω", dx: 160, dy: 50 },
        { id: "d1", kind: "led", label: "LED", dx: 280, dy: 90 },
        { id: "g1", kind: "ground", label: "GND", dx: 160, dy: 150 },
      ];
      const wires = props.wires || [
        { from: "v1", to: "r1" },
        { from: "r1", to: "d1" },
        { from: "d1", to: "g1" },
        { from: "g1", to: "v1" },
      ];
      const res = createCircuitPrimitive({ id, x, y, title, components, wires });
      return stampBundle(res, { title, components, wires });
    }
    const lowerTitle = String(title || "").toLowerCase();
    const inferredKind =
      props.kind ||
      (/(chloroplast|photosynth|thylakoid|calvin|stroma)/i.test(lowerTitle)
        ? "chloroplast"
        : /(organelle|mitochondri|ribosome|golgi)/i.test(lowerTitle)
        ? "organelle"
        : /(dna|rna|helix|strand|gene)/i.test(lowerTitle)
        ? "dna"
        : /(membrane|lipid|bilayer|channel)/i.test(lowerTitle)
        ? "membrane"
        : /(enzyme|substrate|cataly)/i.test(lowerTitle)
        ? "enzyme"
        : "cell");
    const rawBioLabels =
      (Array.isArray(props.labels) && props.labels.length > 0 ? props.labels : null) ||
      (Array.isArray(props.parts) && props.parts.length > 0 ? props.parts : null) ||
      (Array.isArray(props.items) && props.items.length > 0 ? props.items : null) ||
      (Array.isArray(props.stages) && props.stages.length > 0 ? props.stages : null);
    const bioDefaultLabels =
      inferredKind === "chloroplast"
        ? ["Thylakoid (Light Reactions)", "ATP + NADPH", "Stroma (Calvin Cycle)", "Glucose + O2"]
        : inferredKind === "dna"
        ? ["Sugar-Phosphate Backbone", "A-T / C-G Base Pairs", "Hydrogen Bonds"]
        : inferredKind === "membrane"
        ? ["Phospholipid Bilayer", "Channel Protein", "Transport Gradient"]
        : inferredKind === "enzyme"
        ? ["Active Site", "Substrate", "Lowered Activation Energy"]
        : ["Plasma Membrane", "Cytoplasm", "Nucleus"];
    const labels = (rawBioLabels || bioDefaultLabels).map((l: any) =>
      typeof l === "string" ? l : String(l?.label || l?.title || l?.name || ""),
    ).filter(Boolean);
    const res = createBioStructurePrimitive({ id, x, y, title, kind: inferredKind, labels });
    return stampBundle(res, { title, kind: inferredKind, labels });
  }

  if (def.renderKind === "mind_map") {
    const rawList =
      (Array.isArray(props.nodes) && props.nodes.length > 0 ? props.nodes : null) ||
      (Array.isArray(props.branches) && props.branches.length > 0
        ? props.branches
        : null) ||
      (Array.isArray(props.items) && props.items.length > 0 ? props.items : null);

    let nodes: Array<{ id: string; label: string; parentId?: string }>;
    if (rawList) {
      const rootTitle = String(props.title || props.label || "").trim();
      nodes = rawList.map((entry: any, idx: number) => {
        if (typeof entry === "string") {
          return {
            id: idx === 0 && !rootTitle ? "root" : `b${idx + 1}`,
            label: entry,
            ...(idx === 0 && !rootTitle ? {} : { parentId: "root" }),
          };
        }
        return {
          id: String(entry.id || (idx === 0 && !entry.parentId ? "root" : `b${idx + 1}`)),
          label: String(entry.label || entry.title || entry.name || `Concept ${idx + 1}`),
          ...(entry.parentId ? { parentId: String(entry.parentId) } : {}),
        };
      });
      if (rootTitle && !nodes.some((n) => !n.parentId || n.id === "root")) {
        nodes = [
          { id: "root", label: rootTitle },
          ...nodes.map((n) => ({ ...n, parentId: n.parentId || "root" })),
        ];
      }
    } else if (props.title || props.label) {
      const rootLabel = String(props.title || props.label).trim();
      const decomposed = decomposeConcept(rootLabel);
      const subConcepts = decomposed.entities
        .filter((e) => e.toLowerCase() !== rootLabel.toLowerCase())
        .slice(0, 4);
      const fallbackAspects =
        subConcepts.length >= 2
          ? subConcepts
          : [`${rootLabel}: Structure`, `${rootLabel}: Mechanism`, `${rootLabel}: Behaviour`];
      nodes = [
        { id: "root", label: rootLabel },
        ...fallbackAspects.map((sub, idx) => ({
          id: `b${idx + 1}`,
          label: sub,
          parentId: "root",
        })),
      ];
    } else {
      nodes = [
        { id: "root", label: "Core Topic" },
        { id: "b1", label: "Key Driver", parentId: "root" },
        { id: "b2", label: "Core Mechanism", parentId: "root" },
        { id: "b3", label: "Outcome", parentId: "root" },
      ];
    }

    const res = createMindMapPrimitive({
      id,
      x,
      y,
      layout: elementType === "mind_map_hierarchical" ? "hierarchical" : "radial",
      nodes,
    });
    return stampBundle(res, { nodes });
  }

  if (def.renderKind === "hierarchy") {
    const rawNodes =
      (Array.isArray(props.nodes) && props.nodes.length > 0 ? props.nodes : null) ||
      (Array.isArray(props.items) && props.items.length > 0 ? props.items : null) ||
      (Array.isArray(props.stages) && props.stages.length > 0 ? props.stages : null);
    const rootTitle = String(props.title || props.label || "").trim();
    let nodes: Array<{ id: string; label: string; parentId?: string }>;
    if (rawNodes) {
      nodes = rawNodes.map((entry: any, idx: number) => {
        if (typeof entry === "string") {
          return {
            id: idx === 0 && !rootTitle ? "h_root" : `h_${idx + 1}`,
            label: entry,
            ...(idx === 0 && !rootTitle ? {} : { parentId: "h_root" }),
          };
        }
        return {
          id: String(entry.id || (idx === 0 && !entry.parentId ? "h_root" : `h_${idx + 1}`)),
          label: String(entry.label || entry.title || entry.name || `Node ${idx + 1}`),
          ...(entry.parentId ? { parentId: String(entry.parentId) } : {}),
        };
      });
      if (rootTitle && !nodes.some((n) => !n.parentId || n.id === "h_root")) {
        nodes = [
          { id: "h_root", label: rootTitle },
          ...nodes.map((n) => ({ ...n, parentId: n.parentId || "h_root" })),
        ];
      }
    } else if (rootTitle) {
      nodes = [{ id: "h_root", label: rootTitle }];
    } else {
      nodes = [
        { id: "h_root", label: "Root System" },
        { id: "h_1", label: "Primary Component", parentId: "h_root" },
        { id: "h_2", label: "Secondary Component", parentId: "h_root" },
      ];
    }
    const res = createHierarchyPrimitive({
      id,
      x,
      y,
      orientation: elementType === "hierarchy_left_right" ? "left_right" : "top_down",
      nodes,
      highlightedPathIds: props.highlightedPathIds,
    });
    return stampBundle(res, { nodes, highlightedPathIds: props.highlightedPathIds });
  }

  if (def.renderKind === "relationship") {
    const rawNodes =
      (Array.isArray(props.nodes) && props.nodes.length > 0 ? props.nodes : null) ||
      (Array.isArray(props.entities) && props.entities.length > 0 ? props.entities : null) ||
      (Array.isArray(props.components) && props.components.length > 0 ? props.components : null) ||
      (Array.isArray(props.items) && props.items.length > 0 ? props.items : null);
    const anchorTitle = String(props.title || props.label || "").trim();
    const nodes = rawNodes
      ? rawNodes.map((entry: any, idx: number) =>
          typeof entry === "string"
            ? { id: `n${idx + 1}`, label: entry }
            : {
                id: String(entry.id || `n${idx + 1}`),
                label: String(entry.label || entry.title || entry.name || `Node ${idx + 1}`),
                highlight: Boolean(entry.highlight),
              },
        )
      : anchorTitle
      ? [{ id: "n1", label: anchorTitle, highlight: true }]
      : [
          { id: "n1", label: "Source" },
          { id: "n2", label: "Processor" },
          { id: "n3", label: "Sink" },
        ];
    const rawEdges =
      (Array.isArray(props.edges) && props.edges.length > 0 ? props.edges : null) ||
      (Array.isArray(props.links) && props.links.length > 0 ? props.links : null) ||
      (Array.isArray(props.connections) && props.connections.length > 0 ? props.connections : null);
    const edges = rawEdges
      ? rawEdges
      : nodes.length >= 2
      ? nodes.slice(0, -1).map((n: any, idx: number) => ({
          from: n.id,
          to: nodes[idx + 1].id,
          label: "connects",
          directed: true,
        }))
      : [];
    const res = createRelationshipDiagramPrimitive({
      id,
      x,
      y,
      layout: props.layout || "network",
      nodes,
      edges,
    });
    return stampBundle(res, { layout: props.layout || "network", nodes, edges });
  }

  if (def.renderKind === "comparison") {
    const compProps = {
      title: props.title || props.label || "Comparison",
      leftTitle: props.leftTitle || props.leftLabel || "Approach 1",
      rightTitle: props.rightTitle || props.rightLabel || "Approach 2",
      leftItems: props.leftItems || props.leftPoints || ["Strengths", "Key Tradeoff"],
      rightItems: props.rightItems || props.rightPoints || ["Strengths", "Key Tradeoff"],
      similarities: props.similarities || [],
    };
    const res = createComparisonDiagramPrimitive({ id, x, y, ...compProps });
    return stampBundle(res, compProps);
  }

  if (def.renderKind === "decision") {
    const rawBranches =
      (Array.isArray(props.branches) && props.branches.length > 0 ? props.branches : null) ||
      (Array.isArray(props.outcomes) && props.outcomes.length > 0 ? props.outcomes : null) ||
      (Array.isArray(props.options) && props.options.length > 0 ? props.options : null);
    const decProps = {
      condition: props.condition || props.question || props.title || props.label || "Condition Met?",
      branches: rawBranches
        ? rawBranches.map((b: any, idx: number) =>
            typeof b === "string"
              ? { label: `Case ${idx + 1}`, outcome: b, highlight: idx === 0 }
              : {
                  label: String(b.label || (idx === 0 ? "True" : "False")),
                  outcome: String(b.outcome || b.target || b.result || "Continue"),
                  highlight: Boolean(b.highlight),
                },
          )
        : [
            { label: "True", outcome: "Accept State", highlight: true },
            { label: "False", outcome: "Alternate Branch" },
          ],
    };
    const res = createDecisionDiagramPrimitive({ id, x, y, ...decProps });
    return stampBundle(res, decProps);
  }

  if (def.renderKind === "cycle") {
    const rawCycle =
      (Array.isArray(props.nodes) && props.nodes.length > 0 ? props.nodes : null) ||
      (Array.isArray(props.stages) && props.stages.length > 0 ? props.stages : null) ||
      (Array.isArray(props.steps) && props.steps.length > 0 ? props.steps : null) ||
      (Array.isArray(props.phases) && props.phases.length > 0 ? props.phases : null) ||
      (Array.isArray(props.items) && props.items.length > 0 ? props.items : null);
    const cycleTitle = props.title || props.label || "Iterative Cycle";
    const nodes = rawCycle
      ? rawCycle.map((entry: any, idx: number) =>
          typeof entry === "string"
            ? { id: `c${idx + 1}`, label: entry }
            : {
                id: String(entry.id || `c${idx + 1}`),
                label: String(entry.label || entry.title || entry.name || `Phase ${idx + 1}`),
                highlight: Boolean(entry.highlight),
              },
        )
      : [
          { id: "c1", label: `${cycleTitle}: Stage 1` },
          { id: "c2", label: "Transformation" },
          { id: "c3", label: "Output / Feedback" },
        ];
    const cycProps = {
      title: cycleTitle,
      nodes,
      activeTransitionIndex: props.activeTransitionIndex,
    };
    const res = createCycleDiagramPrimitive({ id, x, y, ...cycProps });
    return stampBundle(res, cycProps);
  }

  // basic_shapes or flowchart
  const shapeLabel = props.label ?? def.displayName;
  const res = createShapePrimitive({
    id,
    x,
    y,
    width: props.width ?? def.defaultDimensions.width,
    height: props.height ?? def.defaultDimensions.height,
    shapeKind: elementType as AnyShapeKind,
    label: shapeLabel,
    strokeColor: props.strokeColor ?? def.defaultStyle.strokeColor,
    backgroundColor: props.backgroundColor ?? def.defaultStyle.backgroundColor,
    strokeStyle: props.strokeStyle ?? def.defaultStyle.strokeStyle,
  });

  return stampBundle(res, {
    label: shapeLabel,
    width: props.width ?? def.defaultDimensions.width,
    height: props.height ?? def.defaultDimensions.height,
    strokeColor: props.strokeColor ?? def.defaultStyle.strokeColor,
    backgroundColor: props.backgroundColor ?? def.defaultStyle.backgroundColor,
  });
}

/**
 * Finds a clean, non-overlapping placement coordinate on the canvas.
 */
export function findNonOverlappingPosition(
  existingElements: readonly ExcalidrawElement[],
  width: number,
  height: number,
  anchor: { x: number; y: number } = { x: 160, y: 140 },
): { x: number; y: number } {
  const active = existingElements.filter((el) => !el.isDeleted);
  if (active.length === 0) return anchor;

  const overlaps = (candX: number, candY: number) =>
    active.some((el) => {
      const ew = el.width || 40;
      const eh = el.height || 40;
      const margin = 24;
      return (
        candX < el.x + ew + margin &&
        candX + width + margin > el.x &&
        candY < el.y + eh + margin &&
        candY + height + margin > el.y
      );
    });

  if (!overlaps(anchor.x, anchor.y)) return anchor;

  for (let ring = 1; ring <= 8; ring++) {
    const stepX = (width + 48) * ring;
    const stepY = (height + 48) * ring;
    const candidates = [
      { x: anchor.x + stepX, y: anchor.y },
      { x: anchor.x, y: anchor.y + stepY },
      { x: anchor.x + stepX, y: anchor.y + stepY },
      { x: Math.max(40, anchor.x - stepX), y: anchor.y },
    ];
    for (const c of candidates) {
      if (!overlaps(c.x, c.y)) return c;
    }
  }

  let maxBottom = anchor.y;
  for (const el of active) {
    maxBottom = Math.max(maxBottom, el.y + (el.height || 0));
  }
  return { x: anchor.x, y: Math.round(maxBottom + 48) };
}

/**
 * Inserts any registered Visual Element onto the live Excalidraw canvas,
 * preserving existing elements and selecting the new element for immediate editing.
 */
export function insertVisualElementToCanvas(
  excalidrawAPI: any,
  elementType: string,
  options: {
    x?: number;
    y?: number;
    label?: string;
    title?: string;
    props?: Record<string, any>;
  } = {},
): {
  insertedIds: string[];
  primaryId: string;
  elements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
} | null {
  const def = VisualElementRegistry.get(elementType);
  if (!def || !excalidrawAPI) return null;

  const existing: readonly ExcalidrawElement[] =
    typeof excalidrawAPI.getSceneElements === "function"
      ? excalidrawAPI.getSceneElements()
      : [];

  let targetX = options.x;
  let targetY = options.y;

  if (targetX === undefined || targetY === undefined) {
    const appState =
      typeof excalidrawAPI.getAppState === "function"
        ? excalidrawAPI.getAppState()
        : {};
    const scrollX = typeof appState?.scrollX === "number" ? appState.scrollX : 0;
    const scrollY = typeof appState?.scrollY === "number" ? appState.scrollY : 0;
    const zoom = typeof appState?.zoom?.value === "number" ? appState.zoom.value : 1;
    const viewportW = typeof appState?.width === "number" ? appState.width : 960;
    const viewportH = typeof appState?.height === "number" ? appState.height : 640;

    const centerAnchor = {
      x: Math.round(-scrollX + viewportW / (2 * zoom) - def.defaultDimensions.width / 2),
      y: Math.round(-scrollY + viewportH / (2 * zoom) - def.defaultDimensions.height / 2),
    };
    const pos = findNonOverlappingPosition(
      existing,
      def.defaultDimensions.width,
      def.defaultDimensions.height,
      centerAnchor,
    );
    targetX = pos.x;
    targetY = pos.y;
  }

  const created = createVisualElementByType(elementType, {
    ...(options.props || {}),
    x: targetX,
    y: targetY,
    label: options.label,
    title: options.title,
  });
  if (!created) return null;

  const nextElements = [...existing, ...created.allElements];
  if (typeof excalidrawAPI.updateScene === "function") {
    excalidrawAPI.updateScene({
      elements: nextElements,
      appState: {
        selectedElementIds: { [created.primaryElement.id]: true },
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }

  return {
    insertedIds: created.allElements.map((e) => e.id),
    primaryId: created.primaryElement.id,
    elements: created.allElements,
    bounds: created.bounds,
  };
}
