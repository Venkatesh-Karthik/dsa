/**
 * Bounded AI Visual DSL Classification & Recovery Pipeline — Phase 4
 *
 * Distinguishes locally repairable DSL defects, provider-retryable schema/JSON
 * errors, and unrecoverable failures (e.g. intent mismatch, corrupted root types).
 */

import { VisualElementRegistry } from "../visual-elements/element-registry";
import { validateTeachingResponse, type TeachingResponseValidationOptions } from "./dsl-validator";
import { isInternalIdentifierText } from "../visual-reasoning/text-sanitizer";
import type { TeachingResponse } from "../teaching-contract";

export type FailureRecoveryKind =
  | "INTENT_MISMATCH"
  | "MALFORMED_JSON"
  | "ROOT_STRUCTURE_INVALID"
  | "RECOVERABLE_DSL_DEFECT"
  | "UNRECOVERABLE";

export interface ErrorClassification {
  kind: FailureRecoveryKind;
  locallyRepairable: boolean;
  providerRetryable: boolean;
  summary: string;
}

const ELEMENT_TYPE_ALIASES: Record<string, string> = {
  bar_chart: "chart_bar",
  horizontal_bar_chart: "chart_bar_horizontal",
  vertical_bar_chart: "chart_bar_vertical",
  line_chart: "chart_line",
  pie_chart: "chart_pie",
  donut_chart: "chart_donut",
  scatter_plot: "chart_scatter",
  histogram: "chart_histogram",
  area_chart: "chart_area",
  stacked_bar_chart: "chart_stacked_bar",
  grouped_bar_chart: "chart_grouped_bar",
  truth_table: "table_truth",
  comparison_table: "table_comparison",
  decision_table: "table_decision",
  trace_table: "table_trace",
  state_transition_table: "table_state_transition",
  frequency_table: "table_frequency",
  summary_table: "table_summary",
  ranking_table: "table_ranking",
  matrix_table: "table_matrix",
  flowchart_start: "fc_start",
  flowchart_end: "fc_end",
  flowchart_process: "fc_process",
  flowchart_decision: "fc_decision",
  flowchart_input: "fc_input",
  flowchart_output: "fc_output",
  mindmap: "mind_map_radial",
  mind_map: "mind_map_radial",
  hierarchy: "hierarchy_top_down",
  org_chart: "hierarchy_top_down",
  cycle: "cycle_diagram",
  number_line: "math_number_line",
  coordinate_plane: "math_coordinate_plane",
  function_graph: "math_function_graph",
  vector: "math_vector",
  formula: "math_formula",
  molecule: "science_molecule",
  circuit: "science_circuit",
  force_diagram: "science_physics_forces",
  cell: "science_bio_cell",
};

export function classifyValidationFailure(errors: readonly string[]): ErrorClassification {
  if (!errors || errors.length === 0) {
    return {
      kind: "UNRECOVERABLE",
      locallyRepairable: false,
      providerRetryable: false,
      summary: "Unknown validation failure",
    };
  }

  const joined = errors.join("; ");
  if (joined.includes("failed intent integrity check")) {
    return {
      kind: "INTENT_MISMATCH",
      locallyRepairable: false,
      providerRetryable: false,
      summary: "Teaching plan failed intent integrity check.",
    };
  }

  if (
    joined.includes("not valid JSON") ||
    joined.includes("could not be parsed as structured JSON") ||
    joined.includes("empty completion")
  ) {
    return {
      kind: "MALFORMED_JSON",
      locallyRepairable: false,
      providerRetryable: true,
      summary: "Model output was not valid structured JSON.",
    };
  }

  if (
    joined.includes("Teaching response must be an object") ||
    joined.includes("Field 'visual_actions' must be an array") ||
    joined.includes("Field 'steps' must be an array")
  ) {
    return {
      kind: "ROOT_STRUCTURE_INVALID",
      locallyRepairable: false,
      providerRetryable: true,
      summary: "Top-level response structure violated DSL schema.",
    };
  }

  const isLocalDefect = errors.every(
    (e) =>
      e.includes("must be a registered visual element type") ||
      e.includes("must have a non-empty string 'id'") ||
      e.includes("must be a non-empty string") ||
      e.includes("missing required") ||
      e.includes("must have an id and name") ||
      e.includes("title") ||
      e.includes("explanation") ||
      e.includes("SemanticColor") ||
      e.includes("dangling") ||
      e.includes("reference"),
  );

  return {
    kind: isLocalDefect ? "RECOVERABLE_DSL_DEFECT" : "UNRECOVERABLE",
    locallyRepairable: isLocalDefect,
    providerRetryable: true,
    summary: errors[0],
  };
}

function resolveElementTypeAlias(rawType: string): string {
  const normalized = rawType.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const connAliasMatch = normalized.match(
    /^(?:co[nm]n?|connector)_(straight|elbow|orthogonal|curved|bezier|arc|bidirectional|dashed|dotted|branching)$/,
  );
  if (connAliasMatch) {
    return `conn_${connAliasMatch[1]}`;
  }
  if (VisualElementRegistry.has(normalized)) return normalized;
  if (ELEMENT_TYPE_ALIASES[normalized]) return ELEMENT_TYPE_ALIASES[normalized];
  const resolved = VisualElementRegistry.resolveForConcept(rawType);
  if (resolved) return resolved.type;
  return rawType;
}

function repairActionList(actions: unknown[]): unknown[] {
  let seq = 1;
  const labelToId = new Map<string, string>();
  const repaired: unknown[] = [];

  for (const raw of actions) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const act = { ...(raw as Record<string, any>) };

    if (typeof act.type === "string" && act.type.startsWith("create_") && !act.id) {
      act.id = `auto_${act.type.replace(/^create_/, "")}_${seq++}`;
    }

    if (typeof act.label === "string" && isInternalIdentifierText(act.label)) {
      delete act.label;
    }
    if (typeof act.title === "string" && isInternalIdentifierText(act.title)) {
      delete act.title;
    }

    if (act.type === "create_visual_element" && typeof act.elementType === "string") {
      act.elementType = resolveElementTypeAlias(act.elementType);
      const regDef = VisualElementRegistry.get(act.elementType);
      if (regDef?.category === "connectors") {
        const fromRef = act.from || act.source || act.properties?.from || act.properties?.source;
        const toRef = act.to || act.target || act.properties?.to || act.properties?.target;
        if (typeof fromRef === "string" && typeof toRef === "string" && fromRef && toRef) {
          act.type = "create_arrow";
          act.from = fromRef;
          act.to = toRef;
        } else {
          // Drop orphaned detached connector actions rather than rendering floating com_straight/conn_straight arrows
          continue;
        }
      }
      if (act.type === "create_visual_element" && act.elementType.startsWith("chart_") && act.properties?.series && Array.isArray(act.properties.series)) {
        act.properties = {
          ...act.properties,
          series: act.properties.series.map((s: any, idx: number) => ({
            id: s?.id || `s${idx + 1}`,
            name: s?.name || `Series ${idx + 1}`,
            values: Array.isArray(s?.values) && s.values.length > 0 ? s.values : [0],
          })),
        };
      }
    }

    if (typeof act.id === "string") {
      const lbl = String(act.label || act.title || act.text || "").trim().toLowerCase();
      if (lbl) labelToId.set(lbl, act.id);
    }
    repaired.push(act);
  }

  for (const item of repaired as Array<Record<string, any>>) {
    if (item.type === "create_arrow") {
      if (typeof item.from === "string" && labelToId.has(item.from.trim().toLowerCase())) {
        item.from = labelToId.get(item.from.trim().toLowerCase())!;
      }
      if (typeof item.to === "string" && labelToId.has(item.to.trim().toLowerCase())) {
        item.to = labelToId.get(item.to.trim().toLowerCase())!;
      }
    }
  }

  return repaired;
}

/**
 * Attempts safe deterministic repair of recoverable structural/alias DSL defects
 * without altering the pedagogical intent or silently accepting corrupted top-level payloads.
 */
export function attemptDeterministicDslRepair(
  input: unknown,
  errors: readonly string[],
  options?: TeachingResponseValidationOptions,
): { repaired: boolean; data?: TeachingResponse; errors: string[] } {
  const classification = classifyValidationFailure(errors);
  if (
    classification.kind === "INTENT_MISMATCH" ||
    classification.kind === "ROOT_STRUCTURE_INVALID" ||
    classification.kind === "MALFORMED_JSON"
  ) {
    return { repaired: false, errors: [...errors] };
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { repaired: false, errors: [...errors] };
  }

  const clone: Record<string, any> = JSON.parse(JSON.stringify(input));

  // Do not coerce non-array visual_actions/steps (preserves strict root-type rejection)
  if (clone.visual_actions !== undefined && !Array.isArray(clone.visual_actions)) {
    return { repaired: false, errors: [...errors] };
  }
  if (clone.steps !== undefined && !Array.isArray(clone.steps)) {
    return { repaired: false, errors: [...errors] };
  }

  if (Array.isArray(clone.visual_actions)) {
    clone.visual_actions = repairActionList(clone.visual_actions);
  }

  if (Array.isArray(clone.steps)) {
    clone.steps = clone.steps.map((s: any, idx: number) => {
      if (!s || typeof s !== "object") return s;
      return {
        ...s,
        id: typeof s.id === "string" && s.id.trim() ? s.id : `step-${idx + 1}`,
        title: typeof s.title === "string" && s.title.trim() ? s.title : `Step ${idx + 1}`,
        explanation:
          typeof s.explanation === "string" && s.explanation.trim()
            ? s.explanation
            : `Step ${idx + 1} progression.`,
        ...(Array.isArray(s.visual_actions)
          ? { visual_actions: repairActionList(s.visual_actions) }
          : {}),
        ...(Array.isArray(s.operations)
          ? { operations: repairActionList(s.operations) }
          : {}),
      };
    });
  }

  if (clone.visualLesson && typeof clone.visualLesson === "object") {
    const vl = { ...clone.visualLesson };
    if (Array.isArray(vl.initialScene)) {
      vl.initialScene = repairActionList(vl.initialScene);
    }
    if (Array.isArray(vl.transformations)) {
      vl.transformations = vl.transformations.map((t: any, idx: number) => {
        if (!t || typeof t !== "object") return t;
        return {
          ...t,
          id: t.id || `t-${idx + 1}`,
          title: typeof t.title === "string" && t.title.trim() ? t.title : `Step ${idx + 1}`,
          explanation:
            typeof t.explanation === "string" && t.explanation.trim()
              ? t.explanation
              : `Step ${idx + 1} transformation.`,
          ...(Array.isArray(t.operations)
            ? { operations: repairActionList(t.operations) }
            : {}),
        };
      });
    }
    clone.visualLesson = vl;
  }

  const revalidated = validateTeachingResponse(clone, options);
  if (revalidated.valid && revalidated.data) {
    return { repaired: true, data: revalidated.data, errors: [] };
  }

  return {
    repaired: false,
    errors: revalidated.errors,
  };
}
