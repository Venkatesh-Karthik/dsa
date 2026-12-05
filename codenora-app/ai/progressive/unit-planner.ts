import type {
  BlueprintSection,
  DependencyGraph,
  GenerationStrategy,
  GenerationUnit,
  LessonBlueprint,
  UnitType,
  WorkloadAssessment,
} from "./types";

function inferUnitType(section: BlueprintSection): UnitType {
  const types = section.visualTypes.map((v) => v.toLowerCase());
  const elems = section.requiredElementTypes.map((e) => e.toLowerCase());

  if (types.includes("science") || elems.some((e) => e.startsWith("science_"))) {
    return "science";
  }
  if (types.includes("table") || elems.some((e) => e.startsWith("table_"))) {
    return types.includes("diagram") ? "composite" : "table";
  }
  if (types.includes("chart") || elems.some((e) => e.startsWith("chart_"))) {
    return "chart";
  }
  if (types.includes("timeline") || elems.some((e) => e.startsWith("timeline_"))) {
    return "timeline";
  }
  if (types.includes("math") || elems.some((e) => e.startsWith("math_"))) {
    return "math";
  }
  if (types.includes("comparison") || elems.some((e) => e.includes("comparison"))) {
    return "comparison";
  }
  if (types.length > 1) {
    return "composite";
  }
  return "diagram";
}

function defaultRetriesForStrategy(strategy: GenerationStrategy): number {
  switch (strategy) {
    case "FAST_SINGLE":
      return 1;
    case "CONSOLIDATED_PLANNED":
      return 2;
    case "BLUEPRINT_STAGED":
      return 2;
    case "GRANULAR_RESUMABLE":
      return 2;
  }
}

/**
 * Resolves a dependency graph over GenerationUnits, detecting and breaking
 * cycles deterministically so topological generation order is always valid.
 */
export function resolveDependencyGraph(units: GenerationUnit[]): DependencyGraph {
  const nodeIds = units.map((u) => u.id);
  const validSet = new Set(nodeIds);
  const warnings: string[] = [];
  const cyclesBroken: Array<{ from: string; to: string }> = [];

  // Map sanitized unique dependencies (from = dependency, to = dependent)
  const depsByNode = new Map<string, string[]>();
  for (const unit of units) {
    const cleanDeps = Array.from(
      new Set(
        unit.dependencies.filter((d) => {
          if (d === unit.id) {
            warnings.push(`Removed self-dependency on unit "${unit.id}".`);
            return false;
          }
          if (!validSet.has(d)) {
            warnings.push(
              `Removed unknown dependency "${d}" from unit "${unit.id}".`,
            );
            return false;
          }
          return true;
        }),
      ),
    );
    unit.dependencies = cleanDeps;
    depsByNode.set(unit.id, cleanDeps);
  }

  // DFS cycle detection & back-edge removal
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  for (const id of nodeIds) color.set(id, WHITE);

  const visit = (uId: string) => {
    color.set(uId, GRAY);
    const deps = depsByNode.get(uId) || [];
    const kept: string[] = [];
    for (const depId of deps) {
      const c = color.get(depId) ?? WHITE;
      if (c === GRAY) {
        cyclesBroken.push({ from: depId, to: uId });
        warnings.push(
          `Broke dependency cycle between "${depId}" and "${uId}".`,
        );
      } else {
        kept.push(depId);
        if (c === WHITE) {
          visit(depId);
        }
      }
    }
    depsByNode.set(uId, kept);
    const unit = units.find((u) => u.id === uId);
    if (unit) unit.dependencies = kept;
    color.set(uId, BLACK);
  };

  for (const id of nodeIds) {
    if (color.get(id) === WHITE) {
      visit(id);
    }
  }

  // Kahn topological ordering
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const id of nodeIds) {
    inDegree.set(id, 0);
    dependents.set(id, []);
  }
  const edges: Array<{ from: string; to: string }> = [];
  for (const unit of units) {
    for (const dep of unit.dependencies) {
      edges.push({ from: dep, to: unit.id });
      inDegree.set(unit.id, (inDegree.get(unit.id) || 0) + 1);
      dependents.get(dep)!.push(unit.id);
    }
  }

  const queue: string[] = nodeIds.filter((id) => (inDegree.get(id) || 0) === 0);
  const topologicalOrder: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topologicalOrder.push(curr);
    for (const next of dependents.get(curr) || []) {
      const deg = (inDegree.get(next) || 0) - 1;
      inDegree.set(next, deg);
      if (deg === 0) {
        queue.push(next);
      }
    }
  }

  // Assign topological order index back to units
  const orderIndex = new Map<string, number>();
  topologicalOrder.forEach((id, idx) => orderIndex.set(id, idx));
  units.sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));
  units.forEach((u, idx) => {
    u.order = idx;
  });

  return {
    nodes: nodeIds,
    edges,
    topologicalOrder,
    cyclesBroken,
    warnings,
  };
}

/**
 * Plans coherent, dependency-aware GenerationUnits from a validated LessonBlueprint.
 */
export function planGenerationUnits(
  blueprint: LessonBlueprint,
  assessment: WorkloadAssessment,
  strategy: GenerationStrategy = assessment.strategy,
): { units: GenerationUnit[]; dependencyGraph: DependencyGraph } {
  const units: GenerationUnit[] = [];
  const sectionToUnitIds = new Map<string, string[]>();
  const maxRetries = defaultRetriesForStrategy(strategy);

  // MEDIUM strategy: consolidate up to 2 lightweight adjacent sections to avoid over-splitting
  if (
    strategy === "CONSOLIDATED_PLANNED" &&
    blueprint.sections.length > 2
  ) {
    for (let i = 0; i < blueprint.sections.length; i += 2) {
      const first = blueprint.sections[i];
      const second = blueprint.sections[i + 1];
      const groupSections = second ? [first, second] : [first];
      const unitId = `unit-${Math.floor(i / 2) + 1}-${first.id}`;

      for (const s of groupSections) {
        sectionToUnitIds.set(s.id, [unitId]);
      }

      const combinedVisuals = Array.from(
        new Set(groupSections.flatMap((s) => s.visualTypes)),
      );
      const combinedElements = Array.from(
        new Set(groupSections.flatMap((s) => s.requiredElementTypes)),
      );

      units.push({
        id: unitId,
        sectionId: first.id,
        title: groupSections.map((s) => s.title).join(" & "),
        unitType: combinedVisuals.length > 1 ? "composite" : inferUnitType(first),
        scope: groupSections.map((s) => `${s.title}: ${s.description}`).join("\n"),
        requiredOutput: `Generate visual actions and transitions for: ${groupSections
          .map((s) => s.title)
          .join(", ")}`,
        dependencies: [], // populated below from sectionToUnitIds
        relevantVisualSchemas: combinedVisuals,
        expectedElements: combinedElements,
        estimatedComplexity:
          groupSections.some((s) => s.estimatedWorkload === "high")
            ? "high"
            : "medium",
        maxRetries,
        validationRequirements: [
          "valid_dsl",
          "stable_ids",
          "no_dangling_targets",
        ],
        order: units.length,
        splitDepth: 0,
      });
    }

    // Wire consolidated dependencies
    for (let i = 0; i < blueprint.sections.length; i += 2) {
      const groupSections = blueprint.sections.slice(i, i + 2);
      const targetUnitId = sectionToUnitIds.get(groupSections[0].id)?.[0];
      const targetUnit = units.find((u) => u.id === targetUnitId);
      if (!targetUnit) continue;
      for (const sec of groupSections) {
        for (const depSecId of sec.dependsOn) {
          const depUnitIds = sectionToUnitIds.get(depSecId) || [];
          for (const depUnitId of depUnitIds) {
            if (depUnitId !== targetUnit.id) {
              targetUnit.dependencies.push(depUnitId);
            }
          }
        }
      }
    }

    const dependencyGraph = resolveDependencyGraph(units);
    return { units, dependencyGraph };
  }

  // LARGE / VERY_LARGE: 1 coherent unit per section, splitting only multi-modal high-workload sections in VERY_LARGE
  for (const sec of blueprint.sections) {
    const distinctModalities = Array.from(
      new Set(sec.visualTypes.map((v) => v.toLowerCase())),
    );
    const shouldSplitSection =
      strategy === "GRANULAR_RESUMABLE" &&
      sec.estimatedWorkload === "high" &&
      distinctModalities.length >= 2;

    if (shouldSplitSection) {
      const subUnitIds: string[] = [];
      distinctModalities.forEach((mod, idx) => {
        const unitId = `unit-${sec.id}-${mod}-${idx + 1}`;
        subUnitIds.push(unitId);
        const relatedElements = sec.requiredElementTypes.filter((et) =>
          mod === "table"
            ? et.startsWith("table_")
            : mod === "chart"
              ? et.startsWith("chart_")
              : mod === "timeline"
                ? et.startsWith("timeline_")
                : mod === "science"
                  ? et.startsWith("science_")
                  : mod === "math"
                    ? et.startsWith("math_")
                    : !et.startsWith("table_") && !et.startsWith("chart_"),
        );

        units.push({
          id: unitId,
          sectionId: sec.id,
          title: `${sec.title} (${mod})`,
          unitType:
            mod === "table" ||
            mod === "chart" ||
            mod === "timeline" ||
            mod === "science" ||
            mod === "math"
              ? mod
              : "diagram",
          scope: `${sec.description} — focus on ${mod} visualization`,
          requiredOutput: `Generate ${mod} visual actions for "${sec.title}"`,
          dependencies: idx > 0 ? [subUnitIds[idx - 1]] : [],
          relevantVisualSchemas: [mod],
          expectedElements:
            relatedElements.length > 0 ? relatedElements : sec.requiredElementTypes,
          estimatedComplexity: "medium",
          maxRetries,
          validationRequirements: [
            "valid_dsl",
            "stable_ids",
            "no_dangling_targets",
          ],
          order: units.length,
          splitDepth: 0,
        });
      });
      sectionToUnitIds.set(sec.id, subUnitIds);
    } else {
      const unitId = `unit-${sec.id}`;
      sectionToUnitIds.set(sec.id, [unitId]);
      units.push({
        id: unitId,
        sectionId: sec.id,
        title: sec.title,
        unitType: inferUnitType(sec),
        scope: sec.description,
        requiredOutput: `Generate visual actions and transitions for "${sec.title}"`,
        dependencies: [],
        relevantVisualSchemas: distinctModalities,
        expectedElements: sec.requiredElementTypes,
        estimatedComplexity: sec.estimatedWorkload,
        maxRetries,
        validationRequirements: [
          "valid_dsl",
          "stable_ids",
          "no_dangling_targets",
        ],
        order: units.length,
        splitDepth: 0,
      });
    }
  }

  // Wire section-level dependencies to first/last unit of each section
  for (const sec of blueprint.sections) {
    const targetIds = sectionToUnitIds.get(sec.id) || [];
    const entryUnit = units.find((u) => u.id === targetIds[0]);
    if (!entryUnit) continue;

    for (const depSecId of sec.dependsOn) {
      const depUnits = sectionToUnitIds.get(depSecId) || [];
      const depTail = depUnits[depUnits.length - 1];
      if (depTail && depTail !== entryUnit.id) {
        entryUnit.dependencies.push(depTail);
      }
    }
  }

  // Ensure cross-section connectors also imply generation order
  for (const conn of blueprint.crossSectionConnectors) {
    const fromUnits = sectionToUnitIds.get(conn.fromSectionId) || [];
    const toUnits = sectionToUnitIds.get(conn.toSectionId) || [];
    const fromTail = fromUnits[fromUnits.length - 1];
    const toHead = toUnits[0];
    if (fromTail && toHead && fromTail !== toHead) {
      const toUnit = units.find((u) => u.id === toHead);
      if (toUnit && !toUnit.dependencies.includes(fromTail)) {
        toUnit.dependencies.push(fromTail);
      }
    }
  }

  const dependencyGraph = resolveDependencyGraph(units);
  return { units, dependencyGraph };
}

/**
 * Splits an oversized unit into two sequential sub-units when OUTPUT_TOO_LARGE occurs.
 */
export function splitOversizedUnit(
  unit: GenerationUnit,
  maxSplitDepth: number = 1,
): GenerationUnit[] | null {
  const depth = unit.splitDepth ?? 0;
  if (depth >= maxSplitDepth) {
    return null;
  }

  const partAId = `${unit.id}-a`;
  const partBId = `${unit.id}-b`;

  const halfSchemas = Math.max(1, Math.ceil(unit.relevantVisualSchemas.length / 2));
  const schemasA = unit.relevantVisualSchemas.slice(0, halfSchemas);
  const schemasB =
    unit.relevantVisualSchemas.length > halfSchemas
      ? unit.relevantVisualSchemas.slice(halfSchemas)
      : unit.relevantVisualSchemas;

  const partA: GenerationUnit = {
    ...unit,
    id: partAId,
    title: `${unit.title} (Part 1: Core Structure)`,
    scope: `${unit.scope}\nFocus ONLY on the primary structure and first half of transitions.`,
    requiredOutput: `Compact visual actions for Part 1 of "${unit.title}"`,
    relevantVisualSchemas: schemasA,
    estimatedComplexity: "low",
    splitDepth: depth + 1,
  };

  const partB: GenerationUnit = {
    ...unit,
    id: partBId,
    title: `${unit.title} (Part 2: Supporting Details)`,
    scope: `${unit.scope}\nFocus ONLY on supporting details, transitions, and connections referencing Part 1.`,
    requiredOutput: `Compact visual actions for Part 2 of "${unit.title}"`,
    dependencies: [partAId],
    relevantVisualSchemas: schemasB,
    estimatedComplexity: "low",
    order: unit.order + 1,
    splitDepth: depth + 1,
  };

  return [partA, partB];
}
