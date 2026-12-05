/**
 * SMART ZERO Centralized Visual Element Registry — Phase II
 *
 * Defines every structured visual element available for both manual whiteboard
 * composition (Library UI, toolbar, drag-and-drop) and AI visualization generation.
 *
 * Extensible: new element types can be registered dynamically via
 * `VisualElementRegistry.register(...)` without modifying UI or renderer switches.
 */

export type VisualElementCategory =
  | "basic_shapes"
  | "flowchart"
  | "tables"
  | "containers"
  | "swimlanes"
  | "connectors"
  | "timeline"
  | "mathematics"
  | "charts"
  | "science"
  | "mind_maps"
  | "hierarchies"
  | "relationships"
  | "comparison_decision"
  | "cycles";

export type ElementRenderKind =
  | "shape"
  | "flowchart"
  | "table"
  | "container"
  | "swimlane"
  | "connector"
  | "timeline"
  | "math"
  | "chart"
  | "science"
  | "mind_map"
  | "hierarchy"
  | "relationship"
  | "comparison"
  | "decision"
  | "cycle";

export interface InteractionCapabilities {
  selectable: boolean;
  movable: boolean;
  resizable: boolean;
  editableText: boolean;
  duplicable: boolean;
  deletable: boolean;
  groupable: boolean;
  alignable: boolean;
  connectable: boolean;
  styleable: boolean;
}

export interface ElementValidationRule {
  requiredProps?: string[];
  minWidth?: number;
  minHeight?: number;
  maxRows?: number;
  maxCols?: number;
}

export interface VisualElementDefinition {
  type: string;
  displayName: string;
  category: VisualElementCategory;
  description: string;
  renderKind: ElementRenderKind;
  defaultDimensions: { width: number; height: number };
  defaultStyle: {
    strokeColor: string;
    backgroundColor: string;
    strokeWidth?: number;
    strokeStyle?: "solid" | "dashed" | "dotted";
    fillStyle?: "solid" | "hachure" | "cross-hatch";
  };
  defaultLabel?: string;
  defaultProps?: Record<string, unknown>;
  connectionAnchors: Array<"top" | "right" | "bottom" | "left">;
  interactionCapabilities: InteractionCapabilities;
  validationRules: ElementValidationRule;
  aiCompatible: boolean;
  layoutCompatible: boolean;
  dslActionType: string;
  semanticPrimitiveType: string;
  keywords?: string[];
}

const STANDARD_INTERACTION: InteractionCapabilities = {
  selectable: true,
  movable: true,
  resizable: true,
  editableText: true,
  duplicable: true,
  deletable: true,
  groupable: true,
  alignable: true,
  connectable: true,
  styleable: true,
};

const CONNECTOR_INTERACTION: InteractionCapabilities = {
  selectable: true,
  movable: true,
  resizable: true,
  editableText: true,
  duplicable: true,
  deletable: true,
  groupable: true,
  alignable: false,
  connectable: false,
  styleable: true,
};

const DEFAULT_SHAPE_STYLE = {
  strokeColor: "#334155",
  backgroundColor: "#ffffff",
  strokeWidth: 1.5,
  strokeStyle: "solid" as const,
  fillStyle: "solid" as const,
};

const DEFAULT_FLOWCHART_STYLE = {
  strokeColor: "#1e40af",
  backgroundColor: "#eff6ff",
  strokeWidth: 1.5,
  strokeStyle: "solid" as const,
  fillStyle: "solid" as const,
};

const DEFAULT_TABLE_STYLE = {
  strokeColor: "#cbd5e1",
  backgroundColor: "#ffffff",
  strokeWidth: 1.5,
  strokeStyle: "solid" as const,
  fillStyle: "solid" as const,
};

const DEFAULT_CONTAINER_STYLE = {
  strokeColor: "#64748b",
  backgroundColor: "#f8fafc",
  strokeWidth: 1.5,
  strokeStyle: "dashed" as const,
  fillStyle: "solid" as const,
};

const ALL_ANCHORS: Array<"top" | "right" | "bottom" | "left"> = [
  "top",
  "right",
  "bottom",
  "left",
];

function makeShapeDef(
  type: string,
  displayName: string,
  description: string,
  width = 140,
  height = 80,
  defaultLabel = "",
  keywords: string[] = [],
): VisualElementDefinition {
  return {
    type,
    displayName,
    category: "basic_shapes",
    description,
    renderKind: "shape",
    defaultDimensions: { width, height },
    defaultStyle: { ...DEFAULT_SHAPE_STYLE },
    defaultLabel,
    defaultProps: { shapeType: type },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 36, minHeight: 28 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_shape",
    semanticPrimitiveType: "Shape",
    keywords,
  };
}

function makeFlowchartDef(
  type: string,
  displayName: string,
  description: string,
  width = 150,
  height = 76,
  defaultLabel = displayName,
  keywords: string[] = [],
): VisualElementDefinition {
  return {
    type,
    displayName,
    category: "flowchart",
    description,
    renderKind: "flowchart",
    defaultDimensions: { width, height },
    defaultStyle: { ...DEFAULT_FLOWCHART_STYLE },
    defaultLabel,
    defaultProps: { nodeType: type },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 44, minHeight: 36 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_flowchart_node",
    semanticPrimitiveType: "FlowchartNode",
    keywords,
  };
}

function makeTableDef(
  type: string,
  variant: string,
  displayName: string,
  description: string,
  keywords: string[] = [],
): VisualElementDefinition {
  return {
    type,
    displayName,
    category: "tables",
    description,
    renderKind: "table",
    defaultDimensions: { width: 320, height: 156 },
    defaultStyle: { ...DEFAULT_TABLE_STYLE },
    defaultLabel: displayName,
    defaultProps: { tableVariant: variant },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 160, minHeight: 70, maxRows: 50, maxCols: 20 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_matrix",
    semanticPrimitiveType: "Table",
    keywords,
  };
}

function makeContainerDef(
  type: string,
  variant: string,
  displayName: string,
  description: string,
  width = 360,
  height = 240,
  keywords: string[] = [],
): VisualElementDefinition {
  return {
    type,
    displayName,
    category: "containers",
    description,
    renderKind: "container",
    defaultDimensions: { width, height },
    defaultStyle: { ...DEFAULT_CONTAINER_STYLE },
    defaultLabel: displayName,
    defaultProps: { variant, padding: 24 },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 140, minHeight: 100 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_container",
    semanticPrimitiveType: "Container",
    keywords,
  };
}

function makeConnectorDef(
  type: string,
  variant: string,
  displayName: string,
  description: string,
  strokeStyle: "solid" | "dashed" | "dotted" = "solid",
  keywords: string[] = [],
): VisualElementDefinition {
  return {
    type,
    displayName,
    category: "connectors",
    description,
    renderKind: "connector",
    defaultDimensions: { width: 160, height: 40 },
    defaultStyle: {
      strokeColor: "#475569",
      backgroundColor: "transparent",
      strokeWidth: 2,
      strokeStyle,
    },
    defaultProps: { connectorVariant: variant },
    connectionAnchors: [],
    interactionCapabilities: { ...CONNECTOR_INTERACTION },
    validationRules: {},
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_arrow",
    semanticPrimitiveType: "Connector",
    keywords,
  };
}

const BUILTIN_ELEMENTS: VisualElementDefinition[] = [
  // =========================================================================
  // 1. Basic Shapes (Phase 4)
  // =========================================================================
  makeShapeDef("rectangle", "Rectangle", "Standard rectangular block", 140, 80, "Box", ["box", "rect"]),
  makeShapeDef("diamond", "Diamond", "Symmetric diamond shape", 130, 90, "Decision", ["decision"]),
  makeShapeDef("rhombus", "Rhombus", "Slanted rhombus polygon", 140, 80, "Rhombus", ["slanted"]),
  makeShapeDef("hexagon", "Hexagon", "Six-sided polygon for preparation or steps", 140, 84, "Hexagon", ["hex", "polygon"]),
  makeShapeDef("pentagon", "Pentagon", "Five-sided polygon", 130, 90, "Pentagon", ["polygon"]),
  makeShapeDef("trapezoid", "Trapezoid", "Trapezoidal block for manual/transform operations", 150, 76, "Trapezoid"),
  makeShapeDef("parallelogram", "Parallelogram", "Slanted I/O parallelogram", 156, 76, "Input / Output", ["io"]),
  makeShapeDef("octagon", "Octagon", "Eight-sided stop or boundary polygon", 120, 100, "Octagon"),
  makeShapeDef("capsule", "Capsule", "Pill-shaped rounded terminator", 150, 60, "Start / End", ["pill", "stadium"]),
  makeShapeDef("cloud", "Cloud", "Cloud region or external network boundary", 180, 106, "Cloud", ["network", "internet"]),
  makeShapeDef("star", "Star", "Five-point highlight star", 110, 110, "Star", ["highlight", "badge"]),
  makeShapeDef("cross", "Cross", "Plus / cross symbol", 96, 96, "", ["plus", "math"]),
  makeShapeDef("callout", "Callout", "Pointed annotation callout box", 180, 84, "Note", ["note", "annotation"]),
  makeShapeDef("speech_bubble", "Speech Bubble", "Dialogue bubble with tail", 180, 92, "Comment", ["chat", "dialog"]),
  makeShapeDef("thought_bubble", "Thought Bubble", "Cloud-like thought callout", 180, 96, "Idea", ["idea"]),
  makeShapeDef("document", "Document", "Wavy-bottom document block", 150, 88, "Document", ["file", "doc"]),
  makeShapeDef("multi_document", "Multiple Documents", "Stacked documents block", 160, 96, "Documents", ["files", "docs"]),
  makeShapeDef("database_cylinder", "Database Cylinder", "Cylindrical data store symbol", 128, 96, "Database", ["db", "storage", "sql"]),
  makeShapeDef("manual_input", "Manual Input", "Sloped-top manual input shape", 150, 78, "Input"),
  makeShapeDef("display", "Display", "Curved display / screen output shape", 156, 80, "Display", ["screen", "monitor"]),
  makeShapeDef("preparation", "Preparation", "Hexagonal preparation / initialization step", 156, 76, "Prepare"),
  makeShapeDef("delay", "Delay", "D-shaped wait / delay block", 148, 76, "Delay", ["wait", "timer"]),
  makeShapeDef("bracket_left", "Left Bracket", "Left grouping brace", 32, 140, ""),
  makeShapeDef("bracket_right", "Right Bracket", "Right grouping brace", 32, 140, ""),

  // =========================================================================
  // 2. Flowchart Elements (Phase 5)
  // =========================================================================
  makeFlowchartDef("fc_start", "Start", "Flowchart entry terminator", 140, 56, "Start", ["begin", "entry"]),
  makeFlowchartDef("fc_end", "End", "Flowchart exit terminator", 140, 56, "End", ["stop", "return"]),
  makeFlowchartDef("fc_process", "Process", "Flowchart processing step", 160, 72, "Process", ["step", "action"]),
  makeFlowchartDef("fc_decision", "Decision", "Conditional branch diamond", 146, 96, "Condition?", ["if", "branch"]),
  makeFlowchartDef("fc_input", "Input", "Data input parallelogram", 156, 72, "Input", ["read"]),
  makeFlowchartDef("fc_output", "Output", "Data output parallelogram", 156, 72, "Output", ["print", "write"]),
  makeFlowchartDef("fc_io", "Input / Output", "Combined I/O parallelogram", 164, 72, "I/O"),
  makeFlowchartDef("fc_document", "Document", "Generated report or document", 150, 86, "Document"),
  makeFlowchartDef("fc_multi_document", "Multiple Documents", "Batch of documents", 160, 94, "Documents"),
  makeFlowchartDef("fc_database", "Database", "Persistent storage / database", 132, 94, "Database", ["db", "store"]),
  makeFlowchartDef("fc_manual_operation", "Manual Operation", "Human or manual intervention step", 154, 76, "Manual Op"),
  makeFlowchartDef("fc_preparation", "Preparation", "Setup / loop initialization step", 156, 74, "Initialize"),
  makeFlowchartDef("fc_delay", "Delay", "Timed wait / latency block", 148, 74, "Wait"),
  makeFlowchartDef("fc_predefined_process", "Predefined Process", "External function / library call", 166, 74, "Sub-Process", ["function"]),
  makeFlowchartDef("fc_subroutine", "Subroutine", "Reusable subroutine invocation", 166, 74, "Subroutine", ["call"]),
  makeFlowchartDef("fc_merge", "Merge", "Inverted triangle branch merge", 96, 74, "Merge", ["join"]),
  makeFlowchartDef("fc_connector", "Connector", "On-page circular connector", 56, 56, "A", ["junction"]),
  makeFlowchartDef("fc_off_page_connector", "Off-Page Connector", "Pentagon off-page jump marker", 78, 84, "P2", ["jump"]),
  makeFlowchartDef("fc_annotation", "Annotation", "Open bracket comment annotation", 170, 72, "Note", ["comment"]),

  // =========================================================================
  // 3. Advanced Tables (Phase 3)
  // =========================================================================
  makeTableDef("table_standard", "standard", "Data Table", "Standard structured multi-column data table", ["grid", "rows"]),
  makeTableDef("table_comparison", "comparison", "Comparison Table", "Side-by-side feature or algorithm comparison table", ["compare", "pros"]),
  makeTableDef("table_matrix", "matrix", "Matrix Table", "2D numeric or adjacency matrix table", ["2d", "dp", "adjacency"]),
  makeTableDef("table_decision", "decision", "Decision Table", "Condition-to-action rule decision matrix", ["rules", "conditions"]),
  makeTableDef("table_truth", "truth", "Truth Table", "Boolean logic input/output truth table", ["boolean", "logic", "gates"]),
  makeTableDef("table_frequency", "frequency", "Frequency Table", "Value frequency & distribution table", ["histogram", "count"]),
  makeTableDef("table_trace", "trace", "Trace Table", "Step-by-step variable & state execution trace", ["debug", "variables"]),
  makeTableDef("table_state_transition", "state_transition", "State Transition Table", "FSM state, input, next-state, and output table", ["fsm", "automata"]),
  makeTableDef("table_io", "io", "Input/Output Table", "Function mapping inputs to expected outputs", ["io", "mapping"]),
  makeTableDef("table_summary", "summary", "Summary Table", "Key metrics & complexity summary table", ["metrics", "overview"]),
  makeTableDef("table_ranking", "ranking", "Ranking Table", "Ordered priority or leaderboard table", ["rank", "order"]),
  makeTableDef("table_timeline", "timeline", "Timeline Table", "Chronological schedule & milestone table", ["schedule", "phases"]),

  // =========================================================================
  // 4. Containers & Grouping (Phase 6)
  // =========================================================================
  makeContainerDef("container_basic", "basic", "Container", "Basic labeled grouping container", 340, 220, ["group", "box"]),
  makeContainerDef("container_section", "section", "Section Container", "Section frame organizing a diagram region", 420, 260, ["section", "area"]),
  makeContainerDef("container_system_boundary", "system_boundary", "System Boundary", "Dashed architectural system boundary", 440, 280, ["boundary", "scope"]),
  makeContainerDef("container_logical_group", "logical_group", "Logical Group", "Subtle dashed cluster for related nodes", 340, 220, ["cluster"]),
  makeContainerDef("container_layer", "layer", "Layer Container", "Horizontal architectural layer band", 520, 160, ["tier", "layer"]),
  makeContainerDef("container_nested", "nested", "Nested Container", "Outer container pre-configured for nested modules", 460, 300, ["nested", "module"]),

  // =========================================================================
  // 5. Swimlanes (Phase 7)
  // =========================================================================
  {
    type: "swimlane_horizontal",
    displayName: "Horizontal Swimlanes",
    category: "swimlanes",
    description: "Multi-lane horizontal workflow & responsibility diagram",
    renderKind: "swimlane",
    defaultDimensions: { width: 640, height: 320 },
    defaultStyle: { ...DEFAULT_CONTAINER_STYLE, strokeStyle: "solid" },
    defaultLabel: "Workflow Swimlanes",
    defaultProps: { orientation: "horizontal" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 280, minHeight: 160 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_swimlane",
    semanticPrimitiveType: "Swimlane",
    keywords: ["lanes", "workflow", "process"],
  },
  {
    type: "swimlane_vertical",
    displayName: "Vertical Swimlanes",
    category: "swimlanes",
    description: "Multi-column vertical actor/service swimlane diagram",
    renderKind: "swimlane",
    defaultDimensions: { width: 600, height: 360 },
    defaultStyle: { ...DEFAULT_CONTAINER_STYLE, strokeStyle: "solid" },
    defaultLabel: "Actor Swimlanes",
    defaultProps: { orientation: "vertical" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 240, minHeight: 200 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_swimlane",
    semanticPrimitiveType: "Swimlane",
    keywords: ["columns", "actors", "services"],
  },

  // =========================================================================
  // 6. Connectors (Phase 8)
  // =========================================================================
  makeConnectorDef("conn_straight", "straight", "Straight Connector", "Direct straight arrow connector", "solid", ["arrow", "line"]),
  makeConnectorDef("conn_elbow", "elbow", "Elbow Connector", "90-degree bent elbow arrow", "solid", ["bent"]),
  makeConnectorDef("conn_orthogonal", "orthogonal", "Orthogonal Connector", "Obstacle-avoiding orthogonal routed arrow", "solid", ["routed"]),
  makeConnectorDef("conn_curved", "curved", "Curved Connector", "Smooth curved connector", "solid", ["smooth"]),
  makeConnectorDef("conn_bezier", "bezier", "Bezier Connector", "S-curve Bezier connector", "solid", ["spline"]),
  makeConnectorDef("conn_arc", "arc", "Arc Connector", "Sweeping arc feedback connector", "solid", ["feedback", "loop"]),
  makeConnectorDef("conn_bidirectional", "bidirectional", "Bidirectional Connector", "Two-way arrow between nodes", "solid", ["two-way", "sync"]),
  makeConnectorDef("conn_dashed", "dashed", "Dashed Connector", "Dashed dependency or async connector", "dashed", ["async", "dependency"]),
  makeConnectorDef("conn_dotted", "dotted", "Dotted Connector", "Dotted reference or weak link", "dotted", ["reference"]),
  makeConnectorDef("conn_branching", "branching", "Branching Connector", "Forking split connector to multiple targets", "solid", ["fork", "split"]),

  // =========================================================================
  // 7. Timeline & Sequence Elements (Phase 9)
  // =========================================================================
  {
    type: "timeline_horizontal",
    displayName: "Horizontal Timeline",
    category: "timeline",
    description: "Chronological horizontal timeline with milestones and phases",
    renderKind: "timeline",
    defaultDimensions: { width: 640, height: 180 },
    defaultStyle: { ...DEFAULT_SHAPE_STYLE },
    defaultLabel: "Project Timeline",
    defaultProps: { orientation: "horizontal" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 240, minHeight: 110 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["schedule", "roadmap", "sequence"],
  },
  {
    type: "timeline_vertical",
    displayName: "Vertical Timeline",
    category: "timeline",
    description: "Top-to-bottom sequential event timeline",
    renderKind: "timeline",
    defaultDimensions: { width: 340, height: 380 },
    defaultStyle: { ...DEFAULT_SHAPE_STYLE },
    defaultLabel: "Event Sequence",
    defaultProps: { orientation: "vertical" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 180, minHeight: 200 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["history", "steps", "vertical"],
  },
  {
    type: "timeline_milestone",
    displayName: "Milestone Marker",
    category: "timeline",
    description: "Diamond milestone marker with time & phase label",
    renderKind: "timeline",
    defaultDimensions: { width: 120, height: 90 },
    defaultStyle: { ...DEFAULT_FLOWCHART_STYLE },
    defaultLabel: "Milestone",
    defaultProps: { itemKind: "milestone" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 64, minHeight: 56 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["checkpoint", "release"],
  },
  {
    type: "timeline_event",
    displayName: "Event Marker",
    category: "timeline",
    description: "Circular event point with timestamp label",
    renderKind: "timeline",
    defaultDimensions: { width: 130, height: 84 },
    defaultStyle: { ...DEFAULT_FLOWCHART_STYLE },
    defaultLabel: "Event",
    defaultProps: { itemKind: "event" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 64, minHeight: 56 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["point", "timestamp"],
  },
  {
    type: "timeline_sequence_block",
    displayName: "Sequence Block",
    category: "timeline",
    description: "Ordered phase/sequence execution block",
    renderKind: "timeline",
    defaultDimensions: { width: 160, height: 76 },
    defaultStyle: { ...DEFAULT_SHAPE_STYLE },
    defaultLabel: "Phase 1",
    defaultProps: { itemKind: "sequence_block" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 80, minHeight: 48 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["phase", "step"],
  },
  {
    type: "timeline_duration_block",
    displayName: "Duration Block",
    category: "timeline",
    description: "Spanning duration bar with time range",
    renderKind: "timeline",
    defaultDimensions: { width: 220, height: 64 },
    defaultStyle: { ...DEFAULT_FLOWCHART_STYLE },
    defaultLabel: "Duration (0ms - 40ms)",
    defaultProps: { itemKind: "duration_block" },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 100, minHeight: 44 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["gantt", "span", "bar"],
  },
  {
    type: "timeline_progress",
    displayName: "Progress Indicator",
    category: "timeline",
    description: "Progress bar block showing completion percentage",
    renderKind: "timeline",
    defaultDimensions: { width: 220, height: 56 },
    defaultStyle: { ...DEFAULT_FLOWCHART_STYLE },
    defaultLabel: "Progress: 65%",
    defaultProps: { itemKind: "progress", progress: 0.65 },
    connectionAnchors: ALL_ANCHORS,
    interactionCapabilities: { ...STANDARD_INTERACTION },
    validationRules: { minWidth: 100, minHeight: 40 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_timeline",
    semanticPrimitiveType: "Timeline",
    keywords: ["percent", "meter", "bar"],
  },
];

const registryMap = new Map<string, VisualElementDefinition>();
let registryVersion = 1;
for (const def of BUILTIN_ELEMENTS) {
  registryMap.set(def.type, def);
}

export class VisualElementRegistry {
  public static getVersion(): number {
    return registryVersion;
  }

  public static register(def: VisualElementDefinition): void {
    if (!def.type || !def.displayName || !def.category) {
      throw new Error("VisualElementDefinition requires type, displayName, and category.");
    }
    registryMap.set(def.type, def);
    registryVersion += 1;
  }

  public static get(type: string): VisualElementDefinition | undefined {
    return registryMap.get(type);
  }

  public static has(type: string): boolean {
    return registryMap.has(type);
  }

  public static listAll(): VisualElementDefinition[] {
    return Array.from(registryMap.values());
  }

  public static listByCategory(
    category: VisualElementCategory,
  ): VisualElementDefinition[] {
    return Array.from(registryMap.values()).filter(
      (d) => d.category === category,
    );
  }

  public static getCategories(): Array<{
    id: VisualElementCategory;
    label: string;
  }> {
    return [
      { id: "basic_shapes", label: "Basic Shapes" },
      { id: "flowchart", label: "Flowchart" },
      { id: "tables", label: "Tables" },
      { id: "containers", label: "Containers" },
      { id: "swimlanes", label: "Swimlanes" },
      { id: "connectors", label: "Connectors" },
      { id: "timeline", label: "Timeline" },
      { id: "mathematics", label: "Mathematics" },
      { id: "charts", label: "Charts & Data" },
      { id: "science", label: "Science" },
      { id: "mind_maps", label: "Mind Maps" },
      { id: "hierarchies", label: "Hierarchies" },
      { id: "relationships", label: "Relationships" },
      { id: "comparison_decision", label: "Comparison & Decision" },
      { id: "cycles", label: "Cycles" },
    ];
  }

  public static validateProps(
    type: string,
    props: { width?: number; height?: number; [key: string]: unknown },
  ): { valid: boolean; errors: string[] } {
    const def = registryMap.get(type);
    if (!def) {
      return { valid: false, errors: [`Unknown element type '${type}'.`] };
    }
    const errors: string[] = [];
    const rules = def.validationRules;
    if (
      rules.minWidth !== undefined &&
      typeof props.width === "number" &&
      props.width < rules.minWidth
    ) {
      errors.push(
        `Element '${type}' width (${props.width}) is below minimum (${rules.minWidth}).`,
      );
    }
    if (
      rules.minHeight !== undefined &&
      typeof props.height === "number" &&
      props.height < rules.minHeight
    ) {
      errors.push(
        `Element '${type}' height (${props.height}) is below minimum (${rules.minHeight}).`,
      );
    }
    if (rules.requiredProps) {
      for (const req of rules.requiredProps) {
        if (props[req] === undefined || props[req] === null) {
          errors.push(`Element '${type}' missing required prop '${req}'.`);
        }
      }
    }
    return { valid: errors.length === 0, errors };
  }

  public static resolveForConcept(query: string): VisualElementDefinition | undefined {
    const q = query.trim().toLowerCase();
    if (!q) return undefined;
    if (registryMap.has(q)) return registryMap.get(q);
    for (const def of registryMap.values()) {
      if (
        def.displayName.toLowerCase() === q ||
        def.keywords?.some((kw) => q.includes(kw))
      ) {
        return def;
      }
    }
    return undefined;
  }
}

// ============================================================================
// PHASE III — SPECIALIZED VISUALIZATION ELEMENTS REGISTRATION
// ============================================================================

const PHASE3_SPECIALIZED_DEFINITIONS: Array<{
  type: string;
  displayName: string;
  category: VisualElementCategory;
  renderKind: ElementRenderKind;
  description: string;
  width: number;
  height: number;
  strokeColor: string;
  backgroundColor: string;
  keywords: string[];
}> = [
  // Mathematics
  { type: "math_coordinate_plane", displayName: "Coordinate Plane", category: "mathematics", renderKind: "math", description: "Cartesian XY plane with axes, gridlines, and ticks", width: 360, height: 300, strokeColor: "#334155", backgroundColor: "#ffffff", keywords: ["coordinate plane", "cartesian", "axes", "xy"] },
  { type: "math_number_line", displayName: "Number Line", category: "mathematics", renderKind: "math", description: "Horizontal number line with ticks, points, and intervals", width: 420, height: 108, strokeColor: "#334155", backgroundColor: "#ffffff", keywords: ["number line", "interval", "fraction"] },
  { type: "math_number_line_vertical", displayName: "Vertical Number Line", category: "mathematics", renderKind: "math", description: "Vertical number line for elevation or temperature", width: 140, height: 360, strokeColor: "#334155", backgroundColor: "#ffffff", keywords: ["vertical number line"] },
  { type: "math_function_graph", displayName: "Function Graph", category: "mathematics", renderKind: "math", description: "Plotted mathematical function curve on Cartesian plane", width: 360, height: 300, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["function graph", "plot", "quadratic", "linear", "sine", "curve"] },
  { type: "math_vector", displayName: "Vector Space", category: "mathematics", renderKind: "math", description: "Vectors with components, magnitude, and resultant", width: 340, height: 260, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["vector", "resultant", "magnitude", "direction"] },
  { type: "math_angle", displayName: "Geometric Angle", category: "mathematics", renderKind: "math", description: "Rays forming an angle with degree measurement", width: 160, height: 120, strokeColor: "#4f46e5", backgroundColor: "#ffffff", keywords: ["angle", "degrees", "ray"] },
  { type: "math_triangle", displayName: "Geometric Triangle", category: "mathematics", renderKind: "math", description: "Structured triangle primitive", width: 160, height: 120, strokeColor: "#4f46e5", backgroundColor: "#eef2ff", keywords: ["triangle", "geometry"] },
  { type: "math_circle_geometry", displayName: "Circle Geometry", category: "mathematics", renderKind: "math", description: "Circle with radius/diameter measurement", width: 160, height: 140, strokeColor: "#4f46e5", backgroundColor: "#ffffff", keywords: ["circle geometry", "radius", "diameter"] },
  { type: "math_formula", displayName: "Formula Block", category: "mathematics", renderKind: "math", description: "Editable mathematical equation container", width: 240, height: 68, strokeColor: "#6366f1", backgroundColor: "#eef2ff", keywords: ["formula", "equation", "math"] },

  // Charts & Data Visualization (all 13 types)
  { type: "chart_bar", displayName: "Bar Chart", category: "charts", renderKind: "chart", description: "Structured vertical bar chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["bar chart", "bar graph"] },
  { type: "chart_bar_horizontal", displayName: "Horizontal Bar Chart", category: "charts", renderKind: "chart", description: "Horizontal bar chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["horizontal bar"] },
  { type: "chart_bar_vertical", displayName: "Vertical Bar Chart", category: "charts", renderKind: "chart", description: "Vertical column chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["vertical bar", "column chart"] },
  { type: "chart_line", displayName: "Line Chart", category: "charts", renderKind: "chart", description: "Continuous line chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["line chart", "trend"] },
  { type: "chart_multi_line", displayName: "Multi-Series Line Chart", category: "charts", renderKind: "chart", description: "Multi-series comparison line chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["multi line", "multi-series"] },
  { type: "chart_pie", displayName: "Pie Chart", category: "charts", renderKind: "chart", description: "Proportional pie chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["pie chart", "proportion"] },
  { type: "chart_donut", displayName: "Donut Chart", category: "charts", renderKind: "chart", description: "Ring / donut proportion chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["donut chart"] },
  { type: "chart_scatter", displayName: "Scatter Plot", category: "charts", renderKind: "chart", description: "XY scatter plot", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["scatter plot", "correlation"] },
  { type: "chart_histogram", displayName: "Histogram", category: "charts", renderKind: "chart", description: "Frequency distribution histogram", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["histogram", "distribution"] },
  { type: "chart_area", displayName: "Area Chart", category: "charts", renderKind: "chart", description: "Filled area chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["area chart"] },
  { type: "chart_stacked_bar", displayName: "Stacked Bar Chart", category: "charts", renderKind: "chart", description: "Cumulative stacked bar chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["stacked bar"] },
  { type: "chart_grouped_bar", displayName: "Grouped Bar Chart", category: "charts", renderKind: "chart", description: "Side-by-side grouped bar chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["grouped bar"] },
  { type: "chart_stacked_area", displayName: "Stacked Area Chart", category: "charts", renderKind: "chart", description: "Cumulative stacked area chart", width: 420, height: 280, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["stacked area"] },

  // Science
  { type: "science_molecule", displayName: "Molecule Structure", category: "science", renderKind: "science", description: "Structured atoms and single/double/triple bonds", width: 260, height: 190, strokeColor: "#0891b2", backgroundColor: "#ecfeff", keywords: ["molecule", "chemistry", "atom", "bond"] },
  { type: "science_physics_forces", displayName: "Physics Force Diagram", category: "science", renderKind: "science", description: "Free-body forces, velocity, acceleration, energy", width: 280, height: 230, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["force", "physics", "free body", "velocity", "acceleration"] },
  { type: "science_circuit", displayName: "Circuit Diagram", category: "science", renderKind: "science", description: "Electrical components and connected wires", width: 380, height: 220, strokeColor: "#d97706", backgroundColor: "#fffbeb", keywords: ["circuit", "resistor", "battery", "led", "capacitor"] },
  { type: "science_bio_cell", displayName: "Biological Structure", category: "science", renderKind: "science", description: "Structured cell / organelle / chloroplast / biological process diagram", width: 320, height: 230, strokeColor: "#059669", backgroundColor: "#ecfdf5", keywords: ["cell", "biology", "nucleus", "membrane", "chloroplast", "photosynthesis", "mitochondria", "organelle", "respiration"] },

  // Mind Maps, Hierarchies, Relationships, Comparison/Decision, Cycles
  { type: "mind_map_radial", displayName: "Radial Mind Map", category: "mind_maps", renderKind: "mind_map", description: "Radial central concept with expandable branches", width: 520, height: 360, strokeColor: "#4f46e5", backgroundColor: "#ffffff", keywords: ["mind map", "brainstorm", "radial"] },
  { type: "mind_map_hierarchical", displayName: "Hierarchical Mind Map", category: "mind_maps", renderKind: "mind_map", description: "Left-to-right hierarchical mind map", width: 520, height: 320, strokeColor: "#4f46e5", backgroundColor: "#ffffff", keywords: ["hierarchical mind map"] },
  { type: "hierarchy_top_down", displayName: "Top-Down Hierarchy", category: "hierarchies", renderKind: "hierarchy", description: "Multi-level top-down tree hierarchy", width: 460, height: 280, strokeColor: "#334155", backgroundColor: "#ffffff", keywords: ["hierarchy", "org chart", "tree"] },
  { type: "hierarchy_left_right", displayName: "Horizontal Hierarchy", category: "hierarchies", renderKind: "hierarchy", description: "Left-to-right hierarchy diagram", width: 460, height: 280, strokeColor: "#334155", backgroundColor: "#ffffff", keywords: ["horizontal hierarchy"] },
  { type: "relationship_network", displayName: "Relationship Network", category: "relationships", renderKind: "relationship", description: "Directed and undirected entity relationships", width: 420, height: 280, strokeColor: "#334155", backgroundColor: "#ffffff", keywords: ["relationship", "network", "dependencies"] },
  { type: "comparison_side_by_side", displayName: "Side-by-Side Comparison", category: "comparison_decision", renderKind: "comparison", description: "Structured side-by-side comparison with similarities", width: 440, height: 220, strokeColor: "#2563eb", backgroundColor: "#ffffff", keywords: ["comparison", "versus", "vs"] },
  { type: "decision_branch", displayName: "Decision Tree Branch", category: "comparison_decision", renderKind: "decision", description: "Conditional decision node with outcome branches", width: 340, height: 220, strokeColor: "#d97706", backgroundColor: "#ffffff", keywords: ["decision", "branch", "conditional"] },
  { type: "cycle_diagram", displayName: "Cycle Diagram", category: "cycles", renderKind: "cycle", description: "Circular iterative process with feedback transitions", width: 360, height: 320, strokeColor: "#059669", backgroundColor: "#ffffff", keywords: ["cycle", "circular", "loop", "feedback"] },
];

for (const spec of PHASE3_SPECIALIZED_DEFINITIONS) {
  VisualElementRegistry.register({
    type: spec.type,
    displayName: spec.displayName,
    category: spec.category,
    description: spec.description,
    renderKind: spec.renderKind,
    defaultDimensions: { width: spec.width, height: spec.height },
    defaultStyle: {
      strokeColor: spec.strokeColor,
      backgroundColor: spec.backgroundColor,
    },
    connectionAnchors: ["top", "right", "bottom", "left"],
    interactionCapabilities: STANDARD_INTERACTION,
    validationRules: { minWidth: 80, minHeight: 40 },
    aiCompatible: true,
    layoutCompatible: true,
    dslActionType: "create_visual_element",
    semanticPrimitiveType: spec.type,
    keywords: spec.keywords,
  });
}
