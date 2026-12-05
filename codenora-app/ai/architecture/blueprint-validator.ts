/**
 * SMART ZERO — 5-Layer Master Blueprint & Semantic Validator
 *
 * Layer 1: Structural & Security validation (schema version, limits, unique IDs, sanitization)
 * Layer 2: Capability validation (Registry elements, supported props, allowlisted operations)
 * Layer 3: Semantic validation (topic/intent alignment, acyclic dependencies, non-empty transitions)
 * Layer 4: Deterministic correctness validation (independent verification of math/algorithms)
 * Layer 5: Execution readiness + bounded repair for recoverable defects
 */

import {
  checkElementCapability,
  checkOperationCapability,
  getCapabilityManifest,
} from "./capability-manifest";
import {
  evaluateSafeArithmetic,
  verifyAvlTreeInvariants,
  verifyBankersResult,
  verifySortingResult,
  type BankersInput,
} from "./deterministic-verifier";
import { sanitizeModelPayload } from "./security-sanitizer";
import { checkContractCompatibility, CONTRACT_VERSIONS } from "./versions";
import {
  isGenericPlaceholderText,
  isInternalIdentifierText,
} from "../visual-reasoning/text-sanitizer";
import type { MasterTeachingBlueprint } from "./master-blueprint";

export interface BlueprintLayerReport {
  layer: 1 | 2 | 3 | 4 | 5;
  name: string;
  passed: boolean;
  errors: string[];
  warnings: string[];
}

export interface FiveLayerValidationResult {
  valid: boolean;
  repaired: boolean;
  blueprint: MasterTeachingBlueprint | null;
  layers: BlueprintLayerReport[];
  errors: string[];
  warnings: string[];
}

function detectDependencyCycles(
  sections: Array<{ id: string; dependsOn: string[] }>,
): string[] {
  const color = new Map<string, 0 | 1 | 2>();
  const depsById = new Map<string, string[]>();
  for (const s of sections) {
    color.set(s.id, 0);
    depsById.set(s.id, s.dependsOn || []);
  }
  const cycles: string[] = [];

  const visit = (id: string, stack: string[]) => {
    color.set(id, 1);
    for (const dep of depsById.get(id) || []) {
      const c = color.get(dep) ?? 0;
      if (c === 1) {
        cycles.push(`Cycle detected: ${[...stack, id, dep].join(" -> ")}`);
      } else if (c === 0 && depsById.has(dep)) {
        visit(dep, [...stack, id]);
      }
    }
    color.set(id, 2);
  };

  for (const s of sections) {
    if (color.get(s.id) === 0) {
      visit(s.id, []);
    }
  }
  return cycles;
}

export function validateMasterBlueprint(
  rawInput: unknown,
  options?: {
    expectedTopicPrompt?: string;
    allowBoundedRepair?: boolean;
  },
): FiveLayerValidationResult {
  const allowRepair = options?.allowBoundedRepair !== false;
  const layers: BlueprintLayerReport[] = [];
  const allErrors: string[] = [];
  const allWarnings: string[] = [];
  let repaired = false;

  // -------------------------------------------------------------------------
  // LAYER 1: Structural & Security Validation
  // -------------------------------------------------------------------------
  const l1Errors: string[] = [];
  const l1Warnings: string[] = [];

  const sanitized = sanitizeModelPayload<Record<string, unknown>>(rawInput);
  allWarnings.push(...sanitized.report.warnings);
  if (!sanitized.report.safe) {
    l1Errors.push(...sanitized.report.violations);
  }

  const raw = sanitized.value;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    l1Errors.push("Blueprint payload must be a non-null JSON object.");
    layers.push({ layer: 1, name: "Structural & Security", passed: false, errors: l1Errors, warnings: l1Warnings });
    return { valid: false, repaired: false, blueprint: null, layers, errors: l1Errors, warnings: [...allWarnings, ...l1Warnings] };
  }

  const versionCheck = checkContractCompatibility("MASTER_BLUEPRINT", raw.version as string | undefined);
  if (!versionCheck.compatible) {
    l1Errors.push(versionCheck.reason || "Incompatible MasterBlueprint version.");
  }

  const specCheck = checkContractCompatibility("TEACHING_SPEC", raw.specVersion as string | undefined);
  if (!specCheck.compatible) {
    l1Warnings.push(specCheck.reason || "Missing or incompatible specVersion.");
  }

  const bp = structuredClone(raw) as unknown as MasterTeachingBlueprint;

  if (!bp.blueprintId || typeof bp.blueprintId !== "string") {
    if (allowRepair) {
      bp.blueprintId = `bp-${Date.now().toString(36)}`;
      repaired = true;
      l1Warnings.push("Generated missing blueprintId.");
    } else {
      l1Errors.push("Missing blueprintId.");
    }
  }

  if (!bp.understanding || typeof bp.understanding.topic !== "string" || !bp.understanding.topic.trim()) {
    l1Errors.push("Missing understanding.topic.");
  }

  if (!bp.teachingStructure || !Array.isArray(bp.teachingStructure.sections) || bp.teachingStructure.sections.length === 0) {
    l1Errors.push("teachingStructure.sections must be a non-empty array.");
  }

  if (!bp.visualComposition || !Array.isArray(bp.visualComposition.elements)) {
    l1Errors.push("visualComposition.elements must be an array.");
  }

  if (!Array.isArray(bp.transformationPlan)) {
    l1Errors.push("transformationPlan must be an array.");
  }

  // Unique section IDs & element IDs
  const sectionIds = new Set<string>();
  for (const sec of bp.teachingStructure?.sections || []) {
    if (!sec.id || typeof sec.id !== "string") {
      l1Errors.push("Blueprint section missing valid string id.");
      continue;
    }
    if (sectionIds.has(sec.id)) {
      l1Errors.push(`Duplicate section id "${sec.id}".`);
    }
    sectionIds.add(sec.id);
  }

  const elementIds = new Set<string>();
  for (const el of bp.visualComposition?.elements || []) {
    if (!el.id || typeof el.id !== "string") {
      l1Errors.push("Blueprint visual element missing valid string id.");
      continue;
    }
    if (elementIds.has(el.id)) {
      l1Errors.push(`Duplicate visual element id "${el.id}".`);
    }
    elementIds.add(el.id);
  }

  layers.push({
    layer: 1,
    name: "Structural & Security",
    passed: l1Errors.length === 0,
    errors: l1Errors,
    warnings: l1Warnings,
  });
  allErrors.push(...l1Errors);
  allWarnings.push(...l1Warnings);

  if (l1Errors.length > 0) {
    return { valid: false, repaired, blueprint: null, layers, errors: allErrors, warnings: allWarnings };
  }

  // -------------------------------------------------------------------------
  // LAYER 2: Capability Validation
  // -------------------------------------------------------------------------
  const l2Errors: string[] = [];
  const l2Warnings: string[] = [];
  const manifest = getCapabilityManifest();

  if (
    typeof bp.registryVersion === "number" &&
    bp.registryVersion > manifest.registryVersion
  ) {
    l2Errors.push(
      `Registry version mismatch: blueprint targets v${bp.registryVersion}, current Registry is v${manifest.registryVersion}.`,
    );
  }

  for (const el of bp.visualComposition.elements) {
    const cap = checkElementCapability(el.elementType);
    if (!cap.supported) {
      l2Errors.push(cap.reason || `Unsupported element type "${el.elementType}".`);
    } else if (cap.substitutedFrom && cap.resolvedId) {
      if (allowRepair) {
        l2Warnings.push(`Normalized element type "${cap.substitutedFrom}" -> "${cap.resolvedId}".`);
        el.elementType = cap.resolvedId;
        repaired = true;
      } else {
        l2Errors.push(`Element type "${el.elementType}" is an unnormalized alias.`);
      }
    } else if (cap.resolvedId) {
      const entry = manifest.elements[cap.resolvedId];
      if (entry) {
        const supportedNames = new Set(entry.supportedProperties.map((p) => p.name));
        for (const propKey of Object.keys(el.properties || {})) {
          // Allow standard style/layout metadata plus manifest-declared properties
          if (
            !supportedNames.has(propKey) &&
            !["color", "fill", "highlight", "width", "height", "x", "y", "variant", "role", "elements", "nodes", "edges", "rows", "columns", "headers", "colHeaders", "rowHeaders", "highlights", "root", "label", "title", "text", "from", "to", "direction", "placement", "target"].includes(propKey)
          ) {
            l2Warnings.push(`Element "${el.id}" (${el.elementType}) declares uncataloged property "${propKey}".`);
          }
        }
      }
    }
  }

  for (const op of bp.transformationPlan) {
    const opCap = checkOperationCapability(op.operationId);
    if (!opCap.supported) {
      l2Errors.push(opCap.reason || `Unsupported operation "${op.operationId}".`);
    } else {
      const opDef = manifest.operations[op.operationId];
      if (opDef) {
        for (const reqInput of opDef.requiredInputs) {
          const hasInInputs = op.inputs && op.inputs[reqInput] !== undefined;
          const hasInTargets =
            (reqInput === "target" || reqInput === "id") &&
            Array.isArray(op.targetIds) &&
            op.targetIds.length > 0;
          if (!hasInInputs && !hasInTargets) {
            l2Errors.push(
              `Operation "${op.operationId}" (step "${op.stepId}") missing required input "${reqInput}".`,
            );
          }
        }
      }
    }
  }

  layers.push({
    layer: 2,
    name: "Capability Validation",
    passed: l2Errors.length === 0,
    errors: l2Errors,
    warnings: l2Warnings,
  });
  allErrors.push(...l2Errors);
  allWarnings.push(...l2Warnings);

  // -------------------------------------------------------------------------
  // LAYER 3: Semantic Validation
  // -------------------------------------------------------------------------
  const l3Errors: string[] = [];
  const l3Warnings: string[] = [];

  if (options?.expectedTopicPrompt) {
    const promptWords = options.expectedTopicPrompt
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !["explain", "step", "show", "draw", "please", "with", "that", "this", "what", "how"].includes(w));
    const bpText = `${bp.understanding.topic} ${bp.teachingStructure.introduction} ${bp.teachingStructure.sections.map((s) => s.title).join(" ")}`.toLowerCase();
    if (promptWords.length > 0 && !promptWords.some((w) => bpText.includes(w))) {
      l3Warnings.push(
        `Blueprint topic "${bp.understanding.topic}" has low lexical overlap with prompt "${options.expectedTopicPrompt.slice(0, 60)}".`,
      );
    }
  }

  const cycles = detectDependencyCycles(bp.teachingStructure.sections);
  if (cycles.length > 0) {
    l3Errors.push(...cycles);
  }

  for (const sec of bp.teachingStructure.sections) {
    for (const dep of sec.dependsOn || []) {
      if (dep === sec.id) {
        l3Errors.push(`Section "${sec.id}" cannot depend on itself.`);
      } else if (!sectionIds.has(dep)) {
        l3Errors.push(`Section "${sec.id}" depends on unknown section "${dep}".`);
      }
    }
  }

  for (const rel of bp.visualComposition.semanticRelationships) {
    if (!elementIds.has(rel.from) || !elementIds.has(rel.to)) {
      l3Errors.push(
        `Relationship "${rel.id}" references missing element (${rel.from} -> ${rel.to}).`,
      );
    }
  }

  for (const el of bp.visualComposition.elements) {
    if (
      typeof el.label === "string" &&
      (isGenericPlaceholderText(el.label) || isInternalIdentifierText(el.label))
    ) {
      l3Errors.push(
        `Visual element "${el.id}" uses forbidden placeholder or internal label "${el.label}".`,
      );
    }
  }

  for (const op of bp.transformationPlan) {
    if (!op.explanation || !op.explanation.trim()) {
      l3Warnings.push(`Transformation in step "${op.stepId}" (${op.operationId}) has empty explanation.`);
    }
  }

  layers.push({
    layer: 3,
    name: "Semantic Validation",
    passed: l3Errors.length === 0,
    errors: l3Errors,
    warnings: l3Warnings,
  });
  allErrors.push(...l3Errors);
  allWarnings.push(...l3Warnings);

  // -------------------------------------------------------------------------
  // LAYER 4: Deterministic Correctness Validation
  // -------------------------------------------------------------------------
  const l4Errors: string[] = [];
  const l4Warnings: string[] = [];

  for (const calc of bp.validationRequirements?.expectedCalculations || []) {
    const evalVal = evaluateSafeArithmetic(calc.expression);
    if (evalVal !== null && typeof calc.expectedResult === "number") {
      if (Math.abs(evalVal - calc.expectedResult) > 1e-6) {
        l4Errors.push(
          `Calculation mismatch for "${calc.expression}": expected ${evalVal}, got ${calc.expectedResult}.`,
        );
      }
    }
  }

  const finalState = bp.finalLessonState?.expectedFinalSemanticState || {};
  const explicitInputs = bp.understanding?.explicitInputs || {};

  if (
    bp.understanding.subjectDomain === "sorting_algorithms" &&
    Array.isArray(explicitInputs.values) &&
    Array.isArray(finalState.sortedValues)
  ) {
    const sortCheck = verifySortingResult(
      explicitInputs.values as number[],
      finalState.sortedValues as number[],
      bp.understanding.topic,
    );
    if (!sortCheck.verified) {
      l4Errors.push(...sortCheck.errors);
    }
  }

  if (
    bp.understanding.subjectDomain === "trees" &&
    /avl/i.test(bp.understanding.topic) &&
    Array.isArray(finalState.treeNodes) &&
    typeof finalState.treeRoot === "string"
  ) {
    const avlCheck = verifyAvlTreeInvariants(finalState.treeNodes as any[], finalState.treeRoot);
    if (!avlCheck.verified) {
      l4Errors.push(...avlCheck.errors);
    }
  }

  if (
    bp.understanding.subjectDomain === "operating_systems" &&
    /banker/i.test(bp.understanding.topic) &&
    explicitInputs.bankers &&
    Array.isArray(finalState.safeSequence)
  ) {
    const bankersCheck = verifyBankersResult(
      explicitInputs.bankers as BankersInput,
      finalState.safeSequence as string[],
      finalState.needMatrix as number[][] | undefined,
    );
    if (!bankersCheck.verified) {
      l4Errors.push(...bankersCheck.errors);
    }
  }

  layers.push({
    layer: 4,
    name: "Deterministic Correctness",
    passed: l4Errors.length === 0,
    errors: l4Errors,
    warnings: l4Warnings,
  });
  allErrors.push(...l4Errors);
  allWarnings.push(...l4Warnings);

  // -------------------------------------------------------------------------
  // LAYER 5: Execution Readiness
  // -------------------------------------------------------------------------
  const l5Errors: string[] = [];
  const l5Warnings: string[] = [];

  for (const ref of bp.validationRequirements?.requiredElementRefs || []) {
    if (!elementIds.has(ref)) {
      if (allowRepair) {
        l5Warnings.push(`Pruned unresolved requiredElementRef "${ref}".`);
        repaired = true;
      } else {
        l5Errors.push(`Required element reference "${ref}" does not exist in visualComposition.`);
      }
    }
  }
  if (allowRepair && bp.validationRequirements?.requiredElementRefs) {
    bp.validationRequirements.requiredElementRefs =
      bp.validationRequirements.requiredElementRefs.filter((r) => elementIds.has(r));
  }

  // Verify every transformation target references a known element or an element created by a prior/current operation
  const knownRuntimeIds = new Set<string>(elementIds);
  for (const op of bp.transformationPlan) {
    const isCreator =
      op.operationId.startsWith("create_") ||
      op.operationId === "annotate_pointer" ||
      op.operationId === "group";
    if (isCreator) {
      for (const tid of op.targetIds || []) {
        knownRuntimeIds.add(tid);
      }
      if (typeof op.inputs?.id === "string") {
        knownRuntimeIds.add(op.inputs.id);
      }
    } else if (op.operationId === "highlight" || op.operationId === "update" || op.operationId === "delete" || op.operationId === "move" || op.operationId === "resize") {
      for (const tid of op.targetIds || []) {
        // Allow sub-element targets like arr-0 or tree-n10 when container arr or tree is known
        const containerMatch = Array.from(knownRuntimeIds).some(
          (kid) => tid === kid || tid.startsWith(`${kid}-`),
        );
        if (!containerMatch) {
          l5Errors.push(
            `Operation "${op.operationId}" in step "${op.stepId}" references unknown target "${tid}".`,
          );
        }
      }
    }
  }

  // Ensure supportedOperations in validationRequirements matches manifest
  if (allowRepair) {
    bp.version = CONTRACT_VERSIONS.MASTER_BLUEPRINT;
    bp.specVersion = CONTRACT_VERSIONS.TEACHING_SPEC;
    bp.manifestVersion = CONTRACT_VERSIONS.CAPABILITY_MANIFEST;
    bp.registryVersion = manifest.registryVersion;
  }

  layers.push({
    layer: 5,
    name: "Execution Readiness",
    passed: l5Errors.length === 0,
    errors: l5Errors,
    warnings: l5Warnings,
  });
  allErrors.push(...l5Errors);
  allWarnings.push(...l5Warnings);

  return {
    valid: allErrors.length === 0,
    repaired,
    blueprint: allErrors.length === 0 ? bp : null,
    layers,
    errors: allErrors,
    warnings: allWarnings,
  };
}
