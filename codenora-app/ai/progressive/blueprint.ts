import { extractJsonFromText } from "../backend/response-extractor";
import { VisualElementRegistry } from "../visual-elements/element-registry";
import { buildCompactSpecificationContext } from "../architecture/teaching-specification";
import { formatCompactManifestForPrompt } from "../architecture/capability-manifest";
import { decomposeConcept } from "../composition/semantic-decomposer";
import { selectVisualElementsForDecomposition } from "../composition/element-selector";

import type {
  BlueprintConnectorSpec,
  BlueprintSection,
  BlueprintValidationResult,
  LessonBlueprint,
  WorkloadAssessment,
} from "./types";

function sanitizeId(raw: string, fallback: string): string {
  const cleaned = (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

/**
 * Builds a compact blueprint-only prompt enriched with subject specification
 * and relevant capability manifest metadata (no conversation history bloat).
 */
export function buildBlueprintPrompt(
  prompt: string,
  assessment: WorkloadAssessment,
): string {
  const relevantCategories = assessment.requestedVisualTypes.join(", ");
  const specContext = buildCompactSpecificationContext({ prompt });
  const manifestSlice = formatCompactManifestForPrompt({
    prompt,
    visualTypes: assessment.requestedVisualTypes,
  });

  return [
    "PLANNING STAGE ONLY — DO NOT GENERATE CANVAS VISUAL ACTIONS YET.",
    "Return a single valid JSON blueprint object describing a subject-specific, pedagogically rich visual lesson.",
    "STRICT: Decompose the actual topic into domain-authentic components and relationships. NEVER use generic placeholders like 'Branch 1', 'Branch 2', 'Sub-topic A', 'Generic Node', 'Default Concept', or 'Untitled Element'.",
    "",
    specContext,
    "",
    manifestSlice,
    "",
    `USER PROMPT:\n${prompt.trim()}`,
    "",
    `WORKLOAD HINT: ${assessment.classification} (~${assessment.requestedSections} sections, visual categories: ${relevantCategories})`,
    "",
    "REQUIRED JSON SCHEMA:",
    "{",
    '  "id": "string",',
    '  "title": "string",',
    '  "objectives": ["string"],',
    '  "sharedReferences": ["string"],',
    '  "sections": [',
    "    {",
    '      "id": "sec-1",',
    '      "title": "Section Title",',
    '      "description": "Concise section goal",',
    '      "dependsOn": ["sec-id"],',
    '      "visualTypes": ["diagram|table|chart|timeline|science|math|comparison"],',
    '      "requiredElementTypes": ["create_box|table_comparison|chart_bar|science_circuit|..."],',
    '      "expectedContent": ["key concept"],',
    '      "sharedConcepts": ["concept-id"],',
    '      "expectedTransitions": 2,',
    '      "estimatedWorkload": "low|medium|high"',
    "    }",
    "  ],",
    '  "crossSectionConnectors": [{ "fromSectionId": "sec-1", "toSectionId": "sec-2", "label": "optional" }]',
    "}",
  ].join("\n");
}

/**
 * Deterministic fallback blueprint when provider blueprint output is unavailable
 * or unrecoverable, grounded via SemanticDecomposer + ElementSelector instead of generic stubs.
 */
export function createFallbackBlueprintFromAnalysis(
  prompt: string,
  assessment: WorkloadAssessment,
): LessonBlueprint {
  const decomposition = decomposeConcept(prompt);
  const selection = selectVisualElementsForDecomposition(decomposition);
  const clauses = prompt
    .split(/\n+|;\s*|\b(?:and\s+also|followed\s+by|then\s+show)\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);

  const rawSegments =
    clauses.length >= 2
      ? clauses.slice(0, 8)
      : decomposition.entities.length >= 2
        ? decomposition.entities
        : assessment.requestedVisualTypes.map(
            (vt, idx) => `${decomposition.coreConcept} — ${vt} view ${idx + 1}`,
          );

  const sections: BlueprintSection[] = rawSegments.map((seg, idx) => {
    const id = `sec-${idx + 1}`;
    const lower = seg.toLowerCase();
    const matchedDef = VisualElementRegistry.resolveForConcept(seg);
    const reqType =
      matchedDef?.type ||
      (idx === 0
        ? selection.primary.definition.type
        : selection.supporting[idx - 1]?.definition.type) ||
      "create_box";
    const visualTypes: string[] = [];
    if (/table|compar|truth|trace|matrix/.test(lower)) visualTypes.push("table");
    if (/chart|bar|line|pie|scatter|histogram/.test(lower)) visualTypes.push("chart");
    if (/timeline|history|phase|milestone/.test(lower)) visualTypes.push("timeline");
    if (/molecule|physics|force|circuit|cell|bio|heart|photosynth|chloroplast|calvin/.test(lower)) visualTypes.push("science");
    if (/math|coordinate|number\s*line|vector|triangle|function/.test(lower)) visualTypes.push("math");
    if (visualTypes.length === 0) visualTypes.push(assessment.requestedVisualTypes[idx % assessment.requestedVisualTypes.length] || "diagram");

    return {
      id,
      title: seg.length > 52 ? `${seg.slice(0, 49)}...` : seg,
      description: `${decomposition.coreConcept}: ${seg}`,
      dependsOn: idx > 0 ? [`sec-${idx}`] : [],
      visualTypes,
      requiredElementTypes: [reqType],
      expectedContent: [seg.slice(0, 80)],
      sharedConcepts: decomposition.entities.slice(0, 4),
      expectedTransitions: 1,
      estimatedWorkload: assessment.classification === "VERY_LARGE" ? "medium" : "low",
    };
  });

  return {
    id: `bp-${Date.now().toString(36)}`,
    title: decomposition.coreConcept || prompt.split("\n")[0].slice(0, 72) || "Visual Lesson",
    objectives:
      decomposition.teachingObjectives.length > 0
        ? decomposition.teachingObjectives
        : sections.map((s) => s.title),
    sections,
    sharedReferences: decomposition.entities.slice(0, 6),
    crossSectionConnectors: sections
      .slice(1)
      .map((s, idx) => ({
        fromSectionId: sections[idx].id,
        toSectionId: s.id,
        label: decomposition.relationships[idx]?.label,
      })),
    ordering: sections.map((s) => s.id),
  };
}

/**
 * Validates and deterministically repairs a LessonBlueprint (duplicate IDs,
 * missing fields, unknown dependencies, self-dependencies, ordering).
 */
export function validateAndRepairBlueprint(
  raw: unknown,
  fallbackPrompt?: string,
  fallbackAssessment?: WorkloadAssessment,
): BlueprintValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let repaired = false;

  if (!raw || typeof raw !== "object") {
    errors.push("Blueprint payload is not an object.");
    if (fallbackPrompt && fallbackAssessment) {
      return {
        valid: false,
        repaired: true,
        blueprint: createFallbackBlueprintFromAnalysis(
          fallbackPrompt,
          fallbackAssessment,
        ),
        errors,
        warnings: ["Used deterministic fallback blueprint."],
      };
    }
    return {
      valid: false,
      repaired: false,
      blueprint: {
        id: "invalid",
        title: "Invalid Blueprint",
        objectives: [],
        sections: [],
        sharedReferences: [],
        crossSectionConnectors: [],
        ordering: [],
      },
      errors,
      warnings,
    };
  }

  const obj = raw as Record<string, any>;
  const rawSections: any[] = Array.isArray(obj.sections) ? obj.sections : [];
  if (rawSections.length === 0) {
    errors.push("Blueprint contains zero sections.");
    if (fallbackPrompt && fallbackAssessment) {
      return {
        valid: false,
        repaired: true,
        blueprint: createFallbackBlueprintFromAnalysis(
          fallbackPrompt,
          fallbackAssessment,
        ),
        errors,
        warnings: ["Replaced empty blueprint with deterministic fallback."],
      };
    }
  }

  const seenIds = new Set<string>();
  const sections: BlueprintSection[] = [];

  for (let i = 0; i < rawSections.length; i++) {
    const s = rawSections[i];
    if (!s || typeof s !== "object") {
      warnings.push(`Skipped malformed section at index ${i}.`);
      repaired = true;
      continue;
    }

    let secId = sanitizeId(String(s.id || ""), `sec-${i + 1}`);
    if (seenIds.has(secId)) {
      const unique = `${secId}-${i + 1}`;
      warnings.push(`Duplicate section ID "${secId}" renamed to "${unique}".`);
      secId = unique;
      repaired = true;
    }
    seenIds.add(secId);

    const visualTypes = Array.isArray(s.visualTypes) && s.visualTypes.length > 0
      ? s.visualTypes.map((v: unknown) => String(v))
      : ["diagram"];
    if (!Array.isArray(s.visualTypes) || s.visualTypes.length === 0) {
      repaired = true;
    }

    const expectedTransitions =
      typeof s.expectedTransitions === "number" &&
      Number.isFinite(s.expectedTransitions) &&
      s.expectedTransitions >= 0
        ? Math.min(8, Math.round(s.expectedTransitions))
        : 1;

    const estWorkload: BlueprintSection["estimatedWorkload"] =
      s.estimatedWorkload === "low" ||
      s.estimatedWorkload === "medium" ||
      s.estimatedWorkload === "high"
        ? s.estimatedWorkload
        : "medium";

    sections.push({
      id: secId,
      title: String(s.title || `Section ${i + 1}`).trim(),
      description: String(s.description || s.title || `Section ${i + 1}`).trim(),
      dependsOn: Array.isArray(s.dependsOn)
        ? s.dependsOn.map((d: unknown) => sanitizeId(String(d), ""))
        : [],
      visualTypes,
      requiredElementTypes: Array.isArray(s.requiredElementTypes)
        ? s.requiredElementTypes.map((t: unknown) => String(t))
        : [],
      expectedContent: Array.isArray(s.expectedContent)
        ? s.expectedContent.map((c: unknown) => String(c))
        : [],
      sharedConcepts: Array.isArray(s.sharedConcepts)
        ? s.sharedConcepts.map((c: unknown) => String(c))
        : [],
      expectedTransitions,
      estimatedWorkload: estWorkload,
    });
  }

  // Prune invalid or self-referential dependencies
  const validIds = new Set(sections.map((s) => s.id));
  for (const sec of sections) {
    const filtered = sec.dependsOn.filter((dep) => {
      if (!dep || dep === sec.id || !validIds.has(dep)) {
        warnings.push(
          `Pruned invalid dependency "${dep}" from section "${sec.id}".`,
        );
        repaired = true;
        return false;
      }
      return true;
    });
    sec.dependsOn = Array.from(new Set(filtered));
  }

  const rawConnectors: any[] = Array.isArray(obj.crossSectionConnectors)
    ? obj.crossSectionConnectors
    : [];
  const crossSectionConnectors: BlueprintConnectorSpec[] = [];
  for (const conn of rawConnectors) {
    if (!conn || typeof conn !== "object") continue;
    const fromId = sanitizeId(String(conn.fromSectionId || ""), "");
    const toId = sanitizeId(String(conn.toSectionId || ""), "");
    if (validIds.has(fromId) && validIds.has(toId) && fromId !== toId) {
      crossSectionConnectors.push({
        fromSectionId: fromId,
        toSectionId: toId,
        label: conn.label ? String(conn.label) : undefined,
      });
    } else {
      warnings.push(`Pruned invalid cross-section connector (${fromId} -> ${toId}).`);
      repaired = true;
    }
  }

  const blueprint: LessonBlueprint = {
    id: sanitizeId(String(obj.id || ""), `bp-${Date.now().toString(36)}`),
    title: String(obj.title || fallbackPrompt?.slice(0, 72) || "Visual Lesson").trim(),
    objectives: Array.isArray(obj.objectives)
      ? obj.objectives.map((o: unknown) => String(o))
      : sections.map((s) => s.title),
    sections,
    sharedReferences: Array.isArray(obj.sharedReferences)
      ? obj.sharedReferences.map((r: unknown) => String(r))
      : [],
    crossSectionConnectors,
    ordering: sections.map((s) => s.id),
  };

  return {
    valid: errors.length === 0 && sections.length > 0,
    repaired,
    blueprint,
    errors,
    warnings,
  };
}

export function parseBlueprintText(
  rawText: string,
  fallbackPrompt?: string,
  fallbackAssessment?: WorkloadAssessment,
): BlueprintValidationResult {
  try {
    const extracted = extractJsonFromText(rawText);
    return validateAndRepairBlueprint(
      extracted,
      fallbackPrompt,
      fallbackAssessment,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const res = validateAndRepairBlueprint(
      null,
      fallbackPrompt,
      fallbackAssessment,
    );
    res.errors.unshift(`Blueprint JSON parse failed: ${msg}`);
    return res;
  }
}
