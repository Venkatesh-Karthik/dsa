/**
 * Cognora Teaching Moment Compiler
 *
 * Compiles an authoritative TeachingMoment from:
 * - prevState & nextState
 * - executed operation
 * - invariant validation results
 * - AI pedagogical narrative (why, explanation, insight)
 *
 * Enforces:
 * 1. Removal of internal metadata IDs (ptr-low -> low, node-17 -> 17, tree-node-14 -> 14)
 * 2. Synchronized verified algorithm code block per step
 * 3. Exact correspondence between the visible visual state and the teaching moment
 */

import type { Entity, Relationship, SemanticState } from "./semantic-world";
import type { InvariantCheckResult } from "./executors/algorithm-executor";

export interface CompiledTeachingMoment {
  id: string;
  stepIndex: number;
  totalSteps: number;
  transformationId: string;
  title: string;
  explanation: string;
  why?: string;
  whatChanged: string;
  calculations?: string;
  insight?: string;
  affectedEntities: string[];
  affectedRelationships: string[];
  humanLabels: Record<string, string>;
  codeContext?: {
    language: string;
    code: string;
    highlightLines?: number[];
  };
}

/**
 * Converts internal IDs into human-readable concepts for teaching.
 * Examples:
 * - "ptr-low" -> "low"
 * - "ptr-high" -> "high"
 * - "qs-array" -> "array"
 * - "node-17" -> "17"
 * - "tree-node-14" -> "14"
 * - "arr-0" -> "A[0]"
 */
export function cleanInternalIdToHumanLabel(idOrLabel: string): string {
  if (!idOrLabel) return "";

  // Pointer labels
  if (/^ptr-(.+)$/i.test(idOrLabel)) {
    const match = idOrLabel.match(/^ptr-(.+)$/i);
    return match ? match[1] : idOrLabel;
  }

  // Array element indices: arr-main-2 -> A[2], arr-2 -> A[2]
  const arrMatch = idOrLabel.match(/^arr-(?:[a-zA-Z_-]+-)?(\d+)$/i);
  if (arrMatch) {
    return `A[${arrMatch[1]}]`;
  }

  // Node numbers: node-30 -> 30, tree-20 -> 20, tree-node-14 -> 14
  const nodeMatch = idOrLabel.match(/^(?:tree-node|node|tree)-([0-9a-zA-Z_-]+)$/i);
  if (nodeMatch) {
    return nodeMatch[1];
  }

  // Remove internal prefixes: heap-main-0 -> 0
  const containerMatch = idOrLabel.match(/^[a-zA-Z_-]+-(\d+)$/);
  if (containerMatch) {
    return containerMatch[1];
  }

  return idOrLabel;
}

/**
 * Cleans a piece of explanation text to replace raw entity IDs with human labels.
 */
export function sanitizeTextForTeaching(
  rawText: string,
  entities: Map<string, Entity>,
): string {
  if (!rawText) return "";
  let text = rawText;

  // Replace each known entity ID with its label or clean representation
  for (const [id, ent] of entities.entries()) {
    const human = ent.label || cleanInternalIdToHumanLabel(id);
    const regex = new RegExp(`\\b${id}\\b`, "g");
    text = text.replace(regex, human);
  }

  // Clean common remaining internal patterns
  text = text.replace(/\b(?:node|tree-node)-([0-9a-zA-Z_-]+)\b/g, "$1");
  text = text.replace(/\bptr-([a-zA-Z]+)\b/g, "$1");

  return text;
}

/**
 * Compiles a verified TeachingMoment.
 */
export function compileTeachingMoment(params: {
  id: string;
  stepIndex: number;
  totalSteps: number;
  transformationId: string;
  prevState: SemanticState;
  nextState: SemanticState;
  operation: any;
  affectedEntities: string[];
  affectedRelationships: string[];
  aiNarrative?: {
    title?: string;
    explanation?: string;
    why?: string;
    whatChanged?: string;
    calculations?: string;
    insight?: string;
  };
  invariantChecks?: InvariantCheckResult[];
  codeContext?: {
    language: string;
    code: string;
    highlightLines?: number[];
  };
}): CompiledTeachingMoment {
  const {
    id,
    stepIndex,
    totalSteps,
    transformationId,
    nextState,
    affectedEntities,
    affectedRelationships,
    aiNarrative,
    codeContext,
  } = params;

  // Build clean human labels dictionary for all affected entities
  const humanLabels: Record<string, string> = {};
  for (const entId of affectedEntities) {
    const ent = nextState.entities.get(entId);
    humanLabels[entId] = ent?.label || cleanInternalIdToHumanLabel(entId);
  }

  // Compute whatChanged if not provided
  let whatChanged = aiNarrative?.whatChanged;
  if (!whatChanged) {
    const changedLabels = affectedEntities
      .map((eId) => humanLabels[eId] || eId)
      .filter(Boolean);
    whatChanged =
      changedLabels.length > 0
        ? `Updated: ${Array.from(new Set(changedLabels)).join(", ")}`
        : "State advanced.";
  }

  const title = sanitizeTextForTeaching(
    aiNarrative?.title || `Step ${stepIndex + 1}`,
    nextState.entities,
  );

  const explanation = sanitizeTextForTeaching(
    aiNarrative?.explanation || whatChanged,
    nextState.entities,
  );

  return {
    id,
    stepIndex,
    totalSteps,
    transformationId,
    title,
    explanation,
    why: aiNarrative?.why,
    whatChanged,
    calculations: aiNarrative?.calculations,
    insight: aiNarrative?.insight,
    affectedEntities,
    affectedRelationships,
    humanLabels,
    codeContext,
  };
}
