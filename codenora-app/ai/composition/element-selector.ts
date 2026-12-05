/**
 * Capability-Based Visual Element Selector — SMART ZERO Phase IV
 *
 * Dynamically selects primary and supporting visual elements from the
 * VisualElementRegistry using element capabilities, categories, keywords,
 * and the semantic decomposition of the user's question.
 */

import {
  VisualElementRegistry,
  type VisualElementCategory,
  type VisualElementDefinition,
} from "../visual-elements/element-registry";
import type {
  ConceptIntent,
  SemanticDecomposition,
} from "./semantic-decomposer";

export interface SelectedElementPlan {
  definition: VisualElementDefinition;
  role: "primary" | "supporting";
  score: number;
  rationale: string;
}

export interface ElementSelectionResult {
  primary: SelectedElementPlan;
  supporting: SelectedElementPlan[];
  consideredCount: number;
}

const INTENT_CATEGORY_AFFINITY: Record<ConceptIntent, VisualElementCategory[]> = {
  algorithmic: ["flowchart", "tables", "containers"],
  mathematical: ["mathematics", "charts"],
  data_analysis: ["charts", "tables"],
  scientific: ["science", "cycles", "flowchart", "relationships"],
  process: ["flowchart", "timeline", "swimlanes", "relationships"],
  hierarchy: ["hierarchies", "mind_maps", "containers"],
  relationship: ["relationships", "containers", "flowchart"],
  comparison: ["comparison_decision", "tables", "charts"],
  decision: ["comparison_decision", "flowchart", "tables"],
  cycle: ["cycles", "flowchart", "relationships"],
  conceptual: ["relationships", "flowchart", "comparison_decision", "mind_maps"],
};

function scoreElementDefinition(
  def: VisualElementDefinition,
  questionLower: string,
  intent: ConceptIntent,
  secondaryIntents: ConceptIntent[],
  role: "primary" | "supporting",
): { score: number; reasons: string[] } {
  if (!def.aiCompatible || !def.layoutCompatible) {
    return { score: -100, reasons: ["Not AI/layout compatible"] };
  }

  let score = 0;
  const reasons: string[] = [];

  const primaryCats = INTENT_CATEGORY_AFFINITY[intent] || [];
  const catIndex = primaryCats.indexOf(def.category);
  if (catIndex === 0) {
    score += 40;
    reasons.push(`Primary category match (${def.category}) for intent '${intent}'`);
  } else if (catIndex > 0) {
    score += 22 - catIndex * 4;
    reasons.push(`Secondary category match (${def.category}) for intent '${intent}'`);
  }

  for (const sec of secondaryIntents) {
    const secCats = INTENT_CATEGORY_AFFINITY[sec] || [];
    if (secCats.includes(def.category)) {
      score += role === "supporting" ? 30 : 12;
      reasons.push(`Supports secondary intent '${sec}'`);
    }
  }

  // Keyword matching against actual user question
  if (def.keywords) {
    let kwHits = 0;
    for (const kw of def.keywords) {
      if (questionLower.includes(kw.toLowerCase())) {
        kwHits += 1;
        score += 35;
        reasons.push(`Matched capability keyword '${kw}'`);
      }
    }
    if (kwHits === 0 && questionLower.includes(def.displayName.toLowerCase())) {
      score += 30;
      reasons.push(`Matched displayName '${def.displayName}'`);
    }
  }

  // Supporting role prefers structured summary / formula / table elements
  if (role === "supporting") {
    if (def.category === "tables" || def.type === "math_formula") {
      score += 18;
      reasons.push("Well-suited as structured supporting element");
    }
  }

  // Prefer multi-element capable interactive items
  if (def.interactionCapabilities.editableText && def.interactionCapabilities.connectable) {
    score += 4;
  }

  return { score, reasons };
}

export function selectVisualElementsForDecomposition(
  decomposition: SemanticDecomposition,
): ElementSelectionResult {
  const allDefs = VisualElementRegistry.listAll();
  const qLower = decomposition.question.toLowerCase();

  // Score for primary role
  const primaryRanked = allDefs
    .map((def) => {
      const { score, reasons } = scoreElementDefinition(
        def,
        qLower,
        decomposition.intent,
        decomposition.secondaryIntents,
        "primary",
      );
      return {
        definition: def,
        role: "primary" as const,
        score,
        rationale: reasons.join("; ") || `Default fit for ${def.category}`,
      };
    })
    .sort((a, b) => b.score - a.score);

  const primary = primaryRanked[0];

  // Select supporting elements only when complexity warrants them (cognitive load discipline)
  const supporting: SelectedElementPlan[] = [];
  const maxSupporting =
    decomposition.complexity === "simple"
      ? 0
      : decomposition.complexity === "moderate"
      ? 1
      : 2;

  if (maxSupporting > 0) {
    const supportingRanked = allDefs
      .filter(
        (d) =>
          d.type !== primary.definition.type &&
          d.category !== primary.definition.category,
      )
      .map((def) => {
        const { score, reasons } = scoreElementDefinition(
          def,
          qLower,
          decomposition.intent,
          decomposition.secondaryIntents,
          "supporting",
        );
        return {
          definition: def,
          role: "supporting" as const,
          score,
          rationale: reasons.join("; ") || `Complementary ${def.category} view`,
        };
      })
      .sort((a, b) => b.score - a.score);

    for (const candidate of supportingRanked) {
      if (supporting.length >= maxSupporting) break;
      if (candidate.score > 10) {
        supporting.push(candidate);
      }
    }
  }

  return {
    primary,
    supporting,
    consideredCount: allDefs.length,
  };
}

/**
 * Formats registered visual element capabilities into a concise summary
 * for AI provider system prompts.
 */
export function buildRegistryCapabilitySummary(): string {
  const categories = VisualElementRegistry.getCategories();
  const lines = categories.map((cat) => {
    const types = VisualElementRegistry.listByCategory(cat.id)
      .slice(0, 10)
      .map((d) => d.type)
      .join(", ");
    return `- ${cat.label} (${cat.id}): ${types}`;
  });
  return lines.join("\n");
}
