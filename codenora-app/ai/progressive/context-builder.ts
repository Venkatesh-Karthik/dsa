import { VisualElementRegistry } from "../visual-elements/element-registry";
import { formatCompactManifestForPrompt } from "../architecture/capability-manifest";
import type { MasterTeachingBlueprint } from "../architecture/master-blueprint";

import type {
  GenerationUnit,
  LessonBlueprint,
  StagedLessonState,
  UnitGenerationContext,
} from "./types";

const BASE_ACTION_SCHEMAS = [
  'create_box: { "type": "create_box", "id": string, "label": string, "role"?: string, "style"?: { "color"?: SemanticColor } }',
  'create_arrow: { "type": "create_arrow", "id"?: string, "from": string, "to": string, "label"?: string }',
  'highlight: { "type": "highlight", "target": string, "color"?: SemanticColor }',
  'delete: { "type": "delete", "target": string }',
];

const SCHEMA_BY_VISUAL_TYPE: Record<string, string[]> = {
  diagram: [
    'create_tree: { "type": "create_tree", "id": string, "root": string, "nodes": [{ "id": string, "value": string|number, "left"?: string, "right"?: string }] }',
    'create_graph: { "type": "create_graph", "id": string, "nodes": [{ "id": string, "label": string }], "edges": [{ "from": string, "to": string, "weight"?: number, "directed"?: boolean }] }',
    'create_array: { "type": "create_array", "id": string, "elements": [{ "value": string|number, "highlight"?: string }] }',
    'create_circle: { "type": "create_circle", "id": string, "label": string }',
    'create_text: { "type": "create_text", "id": string, "text": string }',
  ],
  table: [
    'create_matrix: { "type": "create_matrix", "id": string, "label"?: string, "colHeaders"?: string[], "rowHeaders"?: string[], "rows": (string|number)[][] }',
    'create_visual_element (tables): { "type": "create_visual_element", "id": string, "elementType": "table_standard|table_comparison|table_truth|table_trace|table_state_transition", "title"?: string, "properties": { "columns": string[], "rows": string[][] } }',
  ],
  chart: [
    'create_visual_element (charts): { "type": "create_visual_element", "id": string, "elementType": "chart_bar|chart_line|chart_pie|chart_donut|chart_scatter|chart_histogram|chart_area", "title"?: string, "properties": { "data": [{ "label": string, "value": number }] } }',
  ],
  timeline: [
    'create_visual_element (timeline): { "type": "create_visual_element", "id": string, "elementType": "timeline_horizontal|timeline_vertical|timeline_milestone", "title"?: string, "properties": { "items": [{ "timeLabel": string, "label": string }] } }',
  ],
  science: [
    'create_visual_element (science): { "type": "create_visual_element", "id": string, "elementType": "science_molecule|science_physics_forces|science_circuit|science_bio_cell", "title"?: string, "properties": Record<string, unknown> }',
  ],
  math: [
    'create_visual_element (math): { "type": "create_visual_element", "id": string, "elementType": "math_coordinate_plane|math_number_line|math_function_graph|math_vector|math_angle|math_triangle|math_circle_geometry|math_formula", "title"?: string, "properties": Record<string, unknown> }',
  ],
  comparison: [
    'create_visual_element (comparison): { "type": "create_visual_element", "id": string, "elementType": "comparison_side_by_side|decision_branch", "title"?: string, "properties": Record<string, unknown> }',
  ],
};

function selectRelevantRegistryElementTypes(
  unit: GenerationUnit,
  strictMinimized: boolean,
): string[] {
  const maxItems = strictMinimized ? 4 : 10;
  const chosen = new Set<string>(unit.expectedElements);

  const schemaKeys = new Set<string>([
    unit.unitType,
    ...unit.relevantVisualSchemas.map((s) => s.toLowerCase()),
  ]);

  const categoryMatches: string[] = [];
  if (schemaKeys.has("table")) categoryMatches.push("tables");
  if (schemaKeys.has("chart")) categoryMatches.push("charts");
  if (schemaKeys.has("timeline")) categoryMatches.push("timeline");
  if (schemaKeys.has("science")) categoryMatches.push("science");
  if (schemaKeys.has("math")) categoryMatches.push("mathematics");
  if (schemaKeys.has("comparison")) categoryMatches.push("comparison_decision");
  if (schemaKeys.has("diagram") || schemaKeys.has("composite")) {
    categoryMatches.push("flowchart", "basic_shapes");
  }

  for (const cat of categoryMatches) {
    const defs = VisualElementRegistry.listByCategory(cat as any);
    for (const def of defs) {
      if (chosen.size >= maxItems) break;
      chosen.add(def.type);
    }
  }

  return Array.from(chosen).slice(0, maxItems);
}

function selectRelevantActionSchemas(
  unit: GenerationUnit,
  strictMinimized: boolean,
): string[] {
  const schemas = new Set<string>(BASE_ACTION_SCHEMAS);
  const keys = new Set<string>([
    unit.unitType,
    ...unit.relevantVisualSchemas.map((v) => v.toLowerCase()),
  ]);

  if (keys.has("composite")) {
    keys.add("diagram");
    keys.add("table");
  }

  for (const key of keys) {
    const matched = SCHEMA_BY_VISUAL_TYPE[key];
    if (matched) {
      for (const line of matched) {
        schemas.add(line);
      }
    }
  }

  if (strictMinimized) {
    return Array.from(schemas).slice(0, 5);
  }
  return Array.from(schemas);
}

export interface BuildUnitContextParams {
  originalIntent: string;
  blueprint: LessonBlueprint;
  unit: GenerationUnit;
  stagedLesson: StagedLessonState;
  retryErrors?: string[];
  manualOverrideHints?: string[];
  strictMinimized?: boolean;
}

/**
 * Builds a minimal, deterministic, unit-scoped generation context.
 * Excludes full conversation history, unrelated DSL, and unused Registry schemas.
 */
export function buildUnitGenerationContext(
  params: BuildUnitContextParams,
): UnitGenerationContext {
  const strictMinimized = Boolean(params.strictMinimized);
  const retryErrors = (params.retryErrors || []).slice(0, strictMinimized ? 2 : 5);
  const manualOverrideHints = strictMinimized
    ? []
    : (params.manualOverrideHints || []).slice(0, 4);

  const dependencySummaries = params.unit.dependencies
    .map((depId) => {
      const artifact = params.stagedLesson.unitArtifacts[depId];
      if (!artifact) return null;
      return {
        unitId: depId,
        title: artifact.topic || depId,
        exportedSemanticIds: artifact.exportedSemanticIds.slice(
          0,
          strictMinimized ? 8 : 20,
        ),
      };
    })
    .filter(
      (
        d,
      ): d is {
        unitId: string;
        title: string;
        exportedSemanticIds: string[];
      } => d !== null,
    );

  const availableSemanticIds = Array.from(
    new Set(
      dependencySummaries.flatMap((d) => d.exportedSemanticIds),
    ),
  ).slice(0, strictMinimized ? 12 : 30);

  const relevantElementTypes = selectRelevantRegistryElementTypes(
    params.unit,
    strictMinimized,
  );
  const relevantActionSchemas = selectRelevantActionSchemas(
    params.unit,
    strictMinimized,
  );

  const blueprintSummary = {
    title: params.blueprint.title,
    sectionTitles: params.blueprint.sections.map((s) => ({
      id: s.id,
      title: s.title,
    })),
    sharedReferences: strictMinimized
      ? []
      : params.blueprint.sharedReferences.slice(0, 8),
  };

  const lines: string[] = [
    `UNIT GENERATION TASK [${params.unit.id}]: ${params.unit.title}`,
    `OVERALL LESSON: ${blueprintSummary.title}`,
    `ORIGINAL INTENT: ${params.originalIntent.slice(0, strictMinimized ? 220 : 480)}`,
    `UNIT SCOPE: ${params.unit.scope}`,
    `REQUIRED OUTPUT: ${params.unit.requiredOutput}`,
  ];

  if (dependencySummaries.length > 0) {
    lines.push(
      `DEPENDENCIES (already generated — reuse these IDs instead of duplicating):`,
    );
    for (const dep of dependencySummaries) {
      lines.push(
        `- ${dep.unitId} (${dep.title}): IDs [${dep.exportedSemanticIds.join(", ")}]`,
      );
    }
  }

  if (relevantElementTypes.length > 0) {
    lines.push(
      `RELEVANT ELEMENT TYPES: [${relevantElementTypes.join(", ")}]`,
    );
  }

  // Inject compact capability manifest & master blueprint slice (if present) without bloating prompt
  const masterBp = (params.blueprint as LessonBlueprint & { masterBlueprint?: MasterTeachingBlueprint }).masterBlueprint;
  if (masterBp && !strictMinimized) {
    lines.push(
      `MASTER BLUEPRINT CONTRACT (spec=${masterBp.specVersion}, layout=${masterBp.visualComposition.layoutStrategy}, domain=${masterBp.understanding.subjectDomain}):`,
    );
    if (masterBp.validationRequirements.expectedCalculations.length > 0) {
      lines.push(
        `EXPECTED INVARIANTS/CHECKS: ${masterBp.validationRequirements.expectedCalculations
          .slice(0, 4)
          .map((c) => `${c.expression} = ${JSON.stringify(c.expectedResult)}`)
          .join("; ")}`,
      );
    }
    lines.push(
      formatCompactManifestForPrompt({
        prompt: params.originalIntent,
        visualTypes: relevantElementTypes,
      }),
    );
  }

  lines.push("RELEVANT DSL ACTIONS:");
  for (const s of relevantActionSchemas) {
    lines.push(`- ${s}`);
  }

  if (manualOverrideHints.length > 0) {
    lines.push(`PRESERVE MANUAL OVERRIDES: ${manualOverrideHints.join("; ")}`);
  }

  if (retryErrors.length > 0) {
    lines.push(
      `FIX PREVIOUS ERRORS:\n- ${retryErrors.join("\n- ")}`,
    );
  }

  lines.push(
    'Return ONLY valid JSON matching { "topic", "message", "visualLesson": { "id", "title", "concept", "initialScene": [...], "transformations": [...] } } for THIS unit only.',
  );

  const formattedPrompt = lines.join("\n");
  const approximateContextChars = formattedPrompt.length;

  return {
    unitId: params.unit.id,
    originalIntent: params.originalIntent,
    blueprintSummary,
    unit: params.unit,
    dependencySummaries,
    relevantElementTypes,
    relevantActionSchemas,
    availableSemanticIds,
    retryErrors,
    manualOverrideHints,
    strictMinimized,
    approximateContextChars,
    approximateContextTokens: Math.ceil(approximateContextChars / 4),
    isExactTokenCount: false,
    formattedPrompt,
  };
}
