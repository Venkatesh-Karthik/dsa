/**
 * SMART ZERO — Dynamic Visual Capability Manifest
 *
 * Derived directly from VisualElementRegistry (single source of truth),
 * core Visual DSL compound primitives, and allowlisted transformation operations.
 * Cached by VisualElementRegistry.getVersion() so dynamic element registrations
 * automatically invalidate and refresh the manifest without manual duplication.
 */

import {
  VisualElementRegistry,
  type VisualElementCategory,
  type VisualElementDefinition,
} from "../visual-elements/element-registry";
import { CONTRACT_VERSIONS } from "./versions";
import type { CompositionStrategyKind } from "./teaching-specification";

export interface ManifestPropertySchema {
  name: string;
  type: "string" | "number" | "boolean" | "array" | "object";
  required: boolean;
  description?: string;
}

export interface ManifestElementEntry {
  id: string;
  displayName: string;
  category: VisualElementCategory | "core_dsl";
  renderKind: string;
  dslActionType: string;
  semanticPrimitiveType: string;
  description: string;
  supportedProperties: ManifestPropertySchema[];
  defaultDimensions: { width: number; height: number };
  defaultProps?: Record<string, unknown>;
  connectionCapable: boolean;
  groupable: boolean;
  layoutConstraints: {
    minWidth?: number;
    minHeight?: number;
    maxRows?: number;
    maxCols?: number;
  };
  aiCompatible: boolean;
  keywords: string[];
}

export interface ManifestOperationEntry {
  operationId: string;
  version: string;
  description: string;
  requiredInputs: string[];
  optionalInputs: string[];
  mutatesState: boolean;
}

export interface VisualCapabilityManifest {
  manifestVersion: string;
  registryVersion: number;
  generatedAt: number;
  elements: Record<string, ManifestElementEntry>;
  categories: string[];
  operations: Record<string, ManifestOperationEntry>;
  layoutStrategies: CompositionStrategyKind[];
}

export const CORE_DSL_ELEMENTS: ManifestElementEntry[] = [
  {
    id: "create_array",
    displayName: "Array Sequence",
    category: "core_dsl",
    renderKind: "array",
    dslActionType: "create_array",
    semanticPrimitiveType: "ArrayCell",
    description: "Indexed horizontal sequence of array cells with semantic highlights",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "elements", type: "array", required: true },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 420, height: 64 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 64, minHeight: 48 },
    aiCompatible: true,
    keywords: ["array", "sort", "binary search", "subarray", "merge sort", "quicksort"],
  },
  {
    id: "create_tree",
    displayName: "Hierarchical Tree",
    category: "core_dsl",
    renderKind: "tree",
    dslActionType: "create_tree",
    semanticPrimitiveType: "TreeNode",
    description: "Binary or general tree with nodes, left/right/children links, and balance metadata",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "root", type: "string", required: true },
      { name: "nodes", type: "array", required: true },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 380, height: 260 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 70, minHeight: 70 },
    aiCompatible: true,
    keywords: ["tree", "avl", "bst", "heap", "binary tree", "rotation"],
  },
  {
    id: "create_graph",
    displayName: "Network Graph",
    category: "core_dsl",
    renderKind: "graph",
    dslActionType: "create_graph",
    semanticPrimitiveType: "GraphNode",
    description: "Directed or undirected weighted graph with vertices and edges",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "nodes", type: "array", required: true },
      { name: "edges", type: "array", required: true },
      { name: "directed", type: "boolean", required: false },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 420, height: 340 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 120, minHeight: 120 },
    aiCompatible: true,
    keywords: ["graph", "dijkstra", "bfs", "dfs", "bellman", "shortest path", "network"],
  },
  {
    id: "create_linked_list",
    displayName: "Linked List",
    category: "core_dsl",
    renderKind: "linked_list",
    dslActionType: "create_linked_list",
    semanticPrimitiveType: "LinkedListNode",
    description: "Singly or doubly linked list nodes with directional pointers",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "elements", type: "array", required: true },
      { name: "variant", type: "string", required: false },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 360, height: 64 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 80, minHeight: 40 },
    aiCompatible: true,
    keywords: ["linked list", "doubly", "singly", "pointer", "node"],
  },
  {
    id: "create_stack",
    displayName: "LIFO Stack",
    category: "core_dsl",
    renderKind: "stack",
    dslActionType: "create_stack",
    semanticPrimitiveType: "StackFrame",
    description: "Vertical LIFO stack / call stack frames",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "elements", type: "array", required: true },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 160, height: 220 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 120, minHeight: 60 },
    aiCompatible: true,
    keywords: ["stack", "call stack", "recursion", "lifo", "push", "pop"],
  },
  {
    id: "create_queue",
    displayName: "FIFO Queue",
    category: "core_dsl",
    renderKind: "queue",
    dslActionType: "create_queue",
    semanticPrimitiveType: "QueueItem",
    description: "Horizontal FIFO queue or priority queue strip",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "elements", type: "array", required: true },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 320, height: 64 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 70, minHeight: 40 },
    aiCompatible: true,
    keywords: ["queue", "fifo", "priority queue", "bfs", "ready queue"],
  },
  {
    id: "create_matrix",
    displayName: "Matrix / Resource Table",
    category: "core_dsl",
    renderKind: "table",
    dslActionType: "create_matrix",
    semanticPrimitiveType: "Table",
    description: "2D matrix or structured table with row/column headers and cell highlights",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "rows", type: "array", required: true },
      { name: "colHeaders", type: "array", required: false },
      { name: "rowHeaders", type: "array", required: false },
      { name: "highlights", type: "array", required: false },
      { name: "label", type: "string", required: false },
    ],
    defaultDimensions: { width: 320, height: 180 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 160, minHeight: 70, maxRows: 50, maxCols: 20 },
    aiCompatible: true,
    keywords: ["matrix", "banker", "allocation", "need", "dp", "distance table", "table"],
  },
  {
    id: "create_box",
    displayName: "Semantic Box",
    category: "core_dsl",
    renderKind: "shape",
    dslActionType: "create_box",
    semanticPrimitiveType: "GenericEntity",
    description: "Labeled rectangular entity (actor, process, component, state, endpoint)",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "label", type: "string", required: true },
      { name: "role", type: "string", required: false },
      { name: "style", type: "object", required: false },
      { name: "position", type: "object", required: false },
    ],
    defaultDimensions: { width: 140, height: 70 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 60, minHeight: 36 },
    aiCompatible: true,
    keywords: ["box", "client", "server", "actor", "process", "component", "tcp", "http", "endpoint"],
  },
  {
    id: "create_circle",
    displayName: "Semantic Circle",
    category: "core_dsl",
    renderKind: "shape",
    dslActionType: "create_circle",
    semanticPrimitiveType: "CircleNode",
    description: "Circular entity for state nodes or atomic concepts",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "label", type: "string", required: false },
      { name: "role", type: "string", required: false },
      { name: "style", type: "object", required: false },
    ],
    defaultDimensions: { width: 70, height: 70 },
    connectionCapable: true,
    groupable: true,
    layoutConstraints: { minWidth: 48, minHeight: 48 },
    aiCompatible: true,
    keywords: ["circle", "state", "node", "atom"],
  },
  {
    id: "create_text",
    displayName: "Annotation Text",
    category: "core_dsl",
    renderKind: "annotation",
    dslActionType: "create_text",
    semanticPrimitiveType: "Annotation",
    description: "Concise label, equation, or invariant note",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "text", type: "string", required: true },
      { name: "role", type: "string", required: false },
      { name: "style", type: "object", required: false },
    ],
    defaultDimensions: { width: 180, height: 40 },
    connectionCapable: false,
    groupable: true,
    layoutConstraints: { minWidth: 40, minHeight: 24 },
    aiCompatible: true,
    keywords: ["text", "label", "note", "formula", "invariant"],
  },
  {
    id: "create_arrow",
    displayName: "Directional Connector",
    category: "core_dsl",
    renderKind: "connector",
    dslActionType: "create_arrow",
    semanticPrimitiveType: "Connector",
    description: "Directed, bidirectional, or undirected relationship arrow between two IDs",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "from", type: "string", required: true },
      { name: "to", type: "string", required: true },
      { name: "label", type: "string", required: false },
      { name: "direction", type: "string", required: false },
    ],
    defaultDimensions: { width: 160, height: 40 },
    connectionCapable: false,
    groupable: true,
    layoutConstraints: {},
    aiCompatible: true,
    keywords: ["arrow", "edge", "message", "syn", "ack", "flow", "connect"],
  },
  {
    id: "annotate_pointer",
    displayName: "Pointer Marker",
    category: "core_dsl",
    renderKind: "annotation",
    dslActionType: "annotate_pointer",
    semanticPrimitiveType: "Pointer",
    description: "Labeled pointer marker anchored to a target entity (e.g., LOW, MID, HIGH)",
    supportedProperties: [
      { name: "id", type: "string", required: true },
      { name: "label", type: "string", required: true },
      { name: "target", type: "string", required: true },
      { name: "placement", type: "string", required: true },
      { name: "color", type: "string", required: false },
    ],
    defaultDimensions: { width: 70, height: 32 },
    connectionCapable: false,
    groupable: false,
    layoutConstraints: {},
    aiCompatible: true,
    keywords: ["pointer", "low", "mid", "high", "pivot", "head", "tail"],
  },
];

export const ALLOWLISTED_OPERATIONS: ManifestOperationEntry[] = [
  { operationId: "create_array", version: "1.0.0", description: "Create or update an array visualization", requiredInputs: ["id", "elements"], optionalInputs: ["label", "style"], mutatesState: true },
  { operationId: "create_tree", version: "1.0.0", description: "Create or restructure a hierarchical tree", requiredInputs: ["id", "root", "nodes"], optionalInputs: ["label", "style"], mutatesState: true },
  { operationId: "create_graph", version: "1.0.0", description: "Create or update a graph topology", requiredInputs: ["id", "nodes", "edges"], optionalInputs: ["directed", "label", "style"], mutatesState: true },
  { operationId: "create_linked_list", version: "1.0.0", description: "Create or update a singly/doubly linked list", requiredInputs: ["id", "elements"], optionalInputs: ["variant", "label", "style"], mutatesState: true },
  { operationId: "create_stack", version: "1.0.0", description: "Create or update a stack structure", requiredInputs: ["id", "elements"], optionalInputs: ["label", "style"], mutatesState: true },
  { operationId: "create_queue", version: "1.0.0", description: "Create or update a queue structure", requiredInputs: ["id", "elements"], optionalInputs: ["label", "style"], mutatesState: true },
  { operationId: "create_matrix", version: "1.0.0", description: "Create or update a 2D matrix/table", requiredInputs: ["id", "rows"], optionalInputs: ["rowHeaders", "colHeaders", "highlights", "label"], mutatesState: true },
  { operationId: "create_box", version: "1.0.0", description: "Create a rectangular semantic box", requiredInputs: ["id", "label"], optionalInputs: ["role", "style", "position"], mutatesState: true },
  { operationId: "create_circle", version: "1.0.0", description: "Create a circular semantic node", requiredInputs: ["id"], optionalInputs: ["label", "role", "style", "position"], mutatesState: true },
  { operationId: "create_text", version: "1.0.0", description: "Create a text annotation or label", requiredInputs: ["id", "text"], optionalInputs: ["role", "style", "position"], mutatesState: true },
  { operationId: "create_arrow", version: "1.0.0", description: "Create a relationship connector arrow", requiredInputs: ["from", "to"], optionalInputs: ["id", "label", "direction", "role", "style"], mutatesState: true },
  { operationId: "create_divider", version: "1.0.0", description: "Create a visual section divider", requiredInputs: ["id"], optionalInputs: ["width", "label", "style"], mutatesState: true },
  { operationId: "create_explanation_block", version: "1.0.0", description: "Create a structured explanation block", requiredInputs: ["id", "title", "explanation"], optionalInputs: ["calculations", "insight", "relativeTo"], mutatesState: true },
  { operationId: "create_visual_element", version: "1.0.0", description: "Instantiate any VisualElementRegistry element type", requiredInputs: ["id", "elementType"], optionalInputs: ["label", "title", "properties", "position", "style"], mutatesState: true },
  { operationId: "annotate_pointer", version: "1.0.0", description: "Attach a pointer annotation to an existing entity", requiredInputs: ["id", "label", "target", "placement"], optionalInputs: ["color", "offset"], mutatesState: true },
  { operationId: "highlight", version: "1.0.0", description: "Highlight an existing target entity", requiredInputs: ["target"], optionalInputs: ["color", "emphasis", "message"], mutatesState: true },
  { operationId: "unhighlight", version: "1.0.0", description: "Remove highlight from an entity", requiredInputs: ["target"], optionalInputs: [], mutatesState: true },
  { operationId: "update", version: "1.0.0", description: "Update an entity's value, label, state, or style", requiredInputs: ["target"], optionalInputs: ["label", "value", "state", "style", "properties"], mutatesState: true },
  { operationId: "update_visual_element", version: "1.0.0", description: "Update structured properties on a registry visual element", requiredInputs: ["target"], optionalInputs: ["label", "title", "properties", "rows", "columns", "series"], mutatesState: true },
  { operationId: "connect", version: "1.0.0", description: "Connect two existing entities with a semantic relationship", requiredInputs: ["from", "to"], optionalInputs: ["id", "label", "direction", "role", "style"], mutatesState: true },
  { operationId: "disconnect", version: "1.0.0", description: "Remove an existing connection", requiredInputs: [], optionalInputs: ["target", "from", "to"], mutatesState: true },
  { operationId: "move", version: "1.0.0", description: "Move an entity relative to another entity or container", requiredInputs: ["target", "destination"], optionalInputs: [], mutatesState: true },
  { operationId: "resize", version: "1.0.0", description: "Resize an entity using semantic size tokens", requiredInputs: ["target", "size"], optionalInputs: [], mutatesState: true },
  { operationId: "delete", version: "1.0.0", description: "Delete an existing entity or container", requiredInputs: ["target"], optionalInputs: [], mutatesState: true },
  { operationId: "reorder", version: "1.0.0", description: "Swap or reorder elements", requiredInputs: ["target"], optionalInputs: ["swapWith", "newIndex"], mutatesState: true },
  { operationId: "group", version: "1.0.0", description: "Group target entities under a shared group container", requiredInputs: ["id", "targets"], optionalInputs: ["label", "style"], mutatesState: true },
  { operationId: "ungroup", version: "1.0.0", description: "Ungroup entities", requiredInputs: ["target"], optionalInputs: [], mutatesState: true },
];

function derivePropertiesForRegistryElement(def: VisualElementDefinition): ManifestPropertySchema[] {
  const props: ManifestPropertySchema[] = [
    { name: "id", type: "string", required: true },
    { name: "elementType", type: "string", required: true },
    { name: "label", type: "string", required: false },
    { name: "title", type: "string", required: false },
  ];

  const reqSet = new Set(def.validationRules.requiredProps || []);
  const addOpt = (name: string, type: ManifestPropertySchema["type"], description?: string) => {
    props.push({ name, type, required: reqSet.has(name), description });
  };

  if (def.category === "tables") {
    addOpt("columns", "array", "Column headers");
    addOpt("rows", "array", "2D cell rows");
    addOpt("highlightRowIndex", "number", "Highlighted row index");
  } else if (def.category === "charts") {
    addOpt("categories", "array", "Axis category labels");
    addOpt("series", "array", "Series data [{ id, name, values }]");
  } else if (def.category === "timeline") {
    addOpt("items", "array", "Timeline events [{ id, timeLabel, label, status }]");
  } else if (def.category === "mathematics") {
    addOpt("formula", "string", "Formula expression");
    addOpt("functions", "array", "Function curve definitions");
    addOpt("vectors", "array", "Vector components");
    addOpt("points", "array", "Coordinate points");
  } else if (def.category === "science") {
    addOpt("atoms", "array", "Molecule atoms");
    addOpt("bonds", "array", "Molecule bonds");
    addOpt("forces", "array", "Force vectors");
    addOpt("components", "array", "Circuit components");
    addOpt("wires", "array", "Circuit wires");
  } else if (def.category === "mind_maps" || def.category === "hierarchies") {
    addOpt("nodes", "array", "Hierarchy nodes [{ id, label, parentId }]");
  } else if (def.category === "relationships") {
    addOpt("nodes", "array");
    addOpt("edges", "array");
  } else if (def.category === "swimlanes") {
    addOpt("lanes", "array", "Swimlane names");
  } else if (def.category === "cycles") {
    addOpt("nodes", "array", "Cycle stages [{ id, label }]");
  } else if (def.category === "comparison_decision") {
    addOpt("leftTitle", "string");
    addOpt("rightTitle", "string");
    addOpt("leftItems", "array");
    addOpt("rightItems", "array");
    addOpt("condition", "string");
    addOpt("branches", "array");
  }

  return props;
}

let cachedManifest: VisualCapabilityManifest | null = null;
let cachedRegistryVersion = -1;

/**
 * Returns the cached Capability Manifest, regenerating automatically whenever
 * VisualElementRegistry.getVersion() changes.
 */
export function getCapabilityManifest(): VisualCapabilityManifest {
  const currentRegVersion = VisualElementRegistry.getVersion();
  if (cachedManifest && cachedRegistryVersion === currentRegVersion) {
    return cachedManifest;
  }

  const elements: Record<string, ManifestElementEntry> = {};
  for (const core of CORE_DSL_ELEMENTS) {
    elements[core.id] = core;
  }

  for (const def of VisualElementRegistry.listAll()) {
    elements[def.type] = {
      id: def.type,
      displayName: def.displayName,
      category: def.category,
      renderKind: def.renderKind,
      dslActionType: def.dslActionType,
      semanticPrimitiveType: def.semanticPrimitiveType,
      description: def.description,
      supportedProperties: derivePropertiesForRegistryElement(def),
      defaultDimensions: { ...def.defaultDimensions },
      defaultProps: def.defaultProps ? { ...def.defaultProps } : undefined,
      connectionCapable: def.interactionCapabilities.connectable,
      groupable: def.interactionCapabilities.groupable,
      layoutConstraints: { ...def.validationRules },
      aiCompatible: def.aiCompatible,
      keywords: def.keywords ? [...def.keywords] : [],
    };
  }

  const operations: Record<string, ManifestOperationEntry> = {};
  for (const op of ALLOWLISTED_OPERATIONS) {
    operations[op.operationId] = op;
  }

  const categories = Array.from(
    new Set(Object.values(elements).map((e) => e.category)),
  );

  cachedManifest = {
    manifestVersion: CONTRACT_VERSIONS.CAPABILITY_MANIFEST,
    registryVersion: currentRegVersion,
    generatedAt: Date.now(),
    elements,
    categories,
    operations,
    layoutStrategies: [
      "horizontal_sequence",
      "vertical_sequence",
      "grid",
      "hierarchical_tree",
      "graph",
      "matrix",
      "timeline",
      "flowchart",
      "network_diagram",
      "equation_derivation",
      "interaction_sequence",
      "mixed_composition",
    ],
  };
  cachedRegistryVersion = currentRegVersion;
  return cachedManifest;
}

/**
 * Selects ONLY the relevant subset of capabilities for a given topic/prompt
 * so prompts stay compact and focused.
 */
export function selectRelevantCapabilities(params: {
  prompt: string;
  visualTypes?: string[];
  maxElements?: number;
}): {
  manifestVersion: string;
  registryVersion: number;
  elements: ManifestElementEntry[];
  operations: ManifestOperationEntry[];
  layoutStrategies: CompositionStrategyKind[];
} {
  const manifest = getCapabilityManifest();
  const maxElements = params.maxElements ?? 14;
  const lower = (params.prompt || "").toLowerCase();
  const visualHints = new Set((params.visualTypes || []).map((v) => v.toLowerCase()));

  const scored: Array<{ entry: ManifestElementEntry; score: number }> = [];
  for (const entry of Object.values(manifest.elements)) {
    if (!entry.aiCompatible) continue;
    let score = 0;

    for (const kw of entry.keywords) {
      if (lower.includes(kw.toLowerCase())) {
        score += 10;
      }
    }
    if (lower.includes(entry.displayName.toLowerCase()) || lower.includes(entry.id.toLowerCase())) {
      score += 12;
    }

    if (visualHints.has("table") && (entry.category === "tables" || entry.id === "create_matrix")) score += 6;
    if (visualHints.has("chart") && entry.category === "charts") score += 6;
    if (visualHints.has("timeline") && entry.category === "timeline") score += 6;
    if (visualHints.has("science") && entry.category === "science") score += 6;
    if (visualHints.has("math") && entry.category === "mathematics") score += 6;
    if (visualHints.has("comparison") && entry.category === "comparison_decision") score += 6;
    if (
      visualHints.has("diagram") &&
      (entry.category === "core_dsl" || entry.category === "flowchart")
    ) {
      score += 3;
    }

    // Always keep universal core building blocks lightly weighted
    if (entry.id === "create_box" || entry.id === "create_arrow" || entry.id === "create_text") {
      score += 2;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
  const selectedElements = scored.slice(0, maxElements).map((s) => s.entry);

  const relevantOpIds = new Set<string>([
    "highlight",
    "unhighlight",
    "update",
    "delete",
    "move",
    "connect",
    "disconnect",
  ]);
  for (const el of selectedElements) {
    relevantOpIds.add(el.dslActionType);
    if (el.dslActionType === "create_visual_element") {
      relevantOpIds.add("update_visual_element");
    }
  }

  const operations = Array.from(relevantOpIds)
    .map((id) => manifest.operations[id])
    .filter((op): op is ManifestOperationEntry => Boolean(op));

  return {
    manifestVersion: manifest.manifestVersion,
    registryVersion: manifest.registryVersion,
    elements: selectedElements,
    operations,
    layoutStrategies: manifest.layoutStrategies,
  };
}

/**
 * Semantic-preserving equivalence table for recoverable element aliases.
 * Never maps to an unrelated visual category.
 */
const SAFE_ELEMENT_ALIASES: Record<string, string> = {
  box: "create_box",
  rect: "rectangle",
  table: "table_standard",
  matrix: "create_matrix",
  array: "create_array",
  tree: "create_tree",
  graph: "create_graph",
  linked_list: "create_linked_list",
  stack: "create_stack",
  queue: "create_queue",
  arrow: "create_arrow",
  text: "create_text",
  circle: "create_circle",
  pointer: "annotate_pointer",
  timeline: "timeline_horizontal",
  bar_chart: "chart_bar",
  line_chart: "chart_line",
  pie_chart: "chart_pie",
};

export interface CapabilityCheckResult {
  supported: boolean;
  resolvedId?: string;
  substitutedFrom?: string;
  reason?: string;
}

export function checkElementCapability(elementId: string): CapabilityCheckResult {
  const manifest = getCapabilityManifest();
  if (manifest.elements[elementId]) {
    return { supported: true, resolvedId: elementId };
  }
  const normalized = (elementId || "").trim().toLowerCase();
  const alias = SAFE_ELEMENT_ALIASES[normalized];
  if (alias && manifest.elements[alias]) {
    return {
      supported: true,
      resolvedId: alias,
      substitutedFrom: elementId,
    };
  }
  return {
    supported: false,
    reason: `Unsupported visual element "${elementId}" (registry v${manifest.registryVersion}).`,
  };
}

export function checkOperationCapability(operationId: string): CapabilityCheckResult {
  const manifest = getCapabilityManifest();
  if (manifest.operations[operationId]) {
    return { supported: true, resolvedId: operationId };
  }
  return {
    supported: false,
    reason: `Unsupported operation "${operationId}" (not in allowlisted operation manifest).`,
  };
}

export function formatCompactManifestForPrompt(params: {
  prompt: string;
  visualTypes?: string[];
}): string {
  const slice = selectRelevantCapabilities(params);
  const elLines = slice.elements.map(
    (e) => `- ${e.id} [${e.dslActionType}]: ${e.description}`,
  );
  const opNames = slice.operations.map((o) => o.operationId).join(", ");
  return [
    `CAPABILITY MANIFEST v${slice.manifestVersion} (registry v${slice.registryVersion}):`,
    "ALLOWED VISUAL ELEMENTS:",
    ...elLines,
    `ALLOWED OPERATIONS: ${opNames}`,
    `LAYOUT STRATEGIES: ${slice.layoutStrategies.join(", ")}`,
  ].join("\n");
}
