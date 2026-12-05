import { VisualElementRegistry } from "../visual-elements/element-registry";

import type {
  GenerationStrategy,
  WorkloadAssessment,
  WorkloadClassification,
  WorkloadThresholds,
} from "./types";

export const DEFAULT_WORKLOAD_THRESHOLDS: WorkloadThresholds = {
  smallMaxScore: 22,
  mediumMaxScore: 46,
  largeMaxScore: 76,
  smallMaxPromptChars: 240,
  mediumMaxPromptChars: 750,
  largeMaxPromptChars: 1800,
};

const DIAGRAM_REGEX =
  /\b(diagram|flowchart|flow\s*chart|architecture|pipeline|graph|tree|linked\s*list|stack|queue|network|cycle|system\s*design|mind\s*map|hierarchy|swimlane)\b/gi;
const TABLE_REGEX =
  /\b(table|comparison\s*table|truth\s*table|trace\s*table|state[\s-]transition|matrix|decision\s*table|ranking\s*table|frequency\s*table|summary\s*table|versus|compare|comparison)\b/gi;
const CHART_REGEX =
  /\b(chart|bar\s*chart|line\s*chart|pie\s*chart|donut|scatter|histogram|area\s*chart|plot|distribution|benchmark|metrics)\b/gi;
const TIMELINE_REGEX =
  /\b(timeline|chronology|history|milestone|roadmap|phases|sequence\s*of\s*events|step[\s-]by[\s-]step\s*history)\b/gi;
const SCIENCE_REGEX =
  /\b(molecule|molecular|atom|chemical|bond|physics|force|free[\s-]body|velocity|acceleration|energy\s*bar|circuit|resistor|capacitor|battery|voltage|biology|cell|organelle|mitochondria|nucleus|membrane|dna|enzyme|heart\s*anatomy|circulation)\b/gi;
const MATH_REGEX =
  /\b(coordinate\s*plane|number\s*line|function\s*graph|parabola|quadratic|vector|angle|triangle|circle\s*geometry|formula|equation|calculus|derivative|integral|matrix\s*algebra)\b/gi;
const MULTI_SECTION_REGEX =
  /\b(chapter|comprehensive|complete\s*guide|in[\s-]depth|multi[\s-]part|multi[\s-]section|all\s*of|section\s*\d+|part\s*\d+|module\s*\d+|with\s+examples\s+and|followed\s+by|additionally|furthermore|and\s+also)\b/gi;
const DEPENDENCY_REGEX =
  /\b(depend|connect|relate|link|transition|compare\s+with|based\s+on|leads\s+to|interacting|cross[\s-]reference|flow\s+from)\b/gi;

function countMatches(text: string, regex: RegExp): number {
  const matches = text.match(new RegExp(regex.source, regex.flags));
  return matches ? matches.length : 0;
}

function splitTopicClauses(prompt: string): number {
  const lines = prompt
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const bulletCount = lines.filter((l) =>
    /^([-*•]|\d+[.)]|section\s+\d+|part\s+\d+)/i.test(l),
  ).length;
  const conjClauses = prompt
    .split(/\b(?:and\s+also|followed\s+by|as\s+well\s+as|then\s+explain|then\s+show)\b|;/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 6).length;

  return Math.max(1, bulletCount, conjClauses);
}

/**
 * Deterministically analyzes a teaching prompt and classifies its workload
 * without making an AI call. Approximate token estimates are explicitly
 * marked as non-exact heuristic estimates.
 */
export function analyzeGenerationRequest(
  rawPrompt: string,
  customThresholds?: Partial<WorkloadThresholds>,
): WorkloadAssessment {
  const thresholds: WorkloadThresholds = {
    ...DEFAULT_WORKLOAD_THRESHOLDS,
    ...customThresholds,
  };

  const prompt = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
  const promptLength = prompt.length;

  if (!prompt) {
    return {
      promptLength: 0,
      estimatedTopics: 1,
      estimatedConcepts: 1,
      requestedSections: 1,
      requestedVisualTypes: ["diagram"],
      explicitCounts: {
        diagrams: 0,
        tables: 0,
        charts: 0,
        timelines: 0,
        science: 0,
        math: 0,
      },
      dependencyComplexity: "low",
      expectedOutputSizeClass: "compact",
      approximateInputTokens: 0,
      isExactTokenCount: false,
      workloadScore: 0,
      classification: "SMALL",
      strategy: "FAST_SINGLE",
      reasons: ["Empty or minimal prompt defaults to FAST_SINGLE"],
    };
  }

  const diagrams = countMatches(prompt, DIAGRAM_REGEX);
  const tables = countMatches(prompt, TABLE_REGEX);
  const charts = countMatches(prompt, CHART_REGEX);
  const timelines = countMatches(prompt, TIMELINE_REGEX);
  const science = countMatches(prompt, SCIENCE_REGEX);
  const math = countMatches(prompt, MATH_REGEX);
  const multiSectionSignals = countMatches(prompt, MULTI_SECTION_REGEX);
  const dependencySignals = countMatches(prompt, DEPENDENCY_REGEX);

  const requestedVisualTypes: string[] = [];
  if (diagrams > 0) requestedVisualTypes.push("diagram");
  if (tables > 0) requestedVisualTypes.push("table");
  if (charts > 0) requestedVisualTypes.push("chart");
  if (timelines > 0) requestedVisualTypes.push("timeline");
  if (science > 0) requestedVisualTypes.push("science");
  if (math > 0) requestedVisualTypes.push("math");

  // Also check VisualElementRegistry keyword matches
  const resolvedDef = VisualElementRegistry.resolveForConcept(prompt);
  if (resolvedDef && !requestedVisualTypes.includes(resolvedDef.category)) {
    requestedVisualTypes.push(resolvedDef.category);
  }
  if (requestedVisualTypes.length === 0) {
    requestedVisualTypes.push("diagram");
  }

  const topicClauses = splitTopicClauses(prompt);
  const estimatedTopics = Math.max(1, topicClauses);
  const estimatedConcepts = Math.max(
    1,
    estimatedTopics + Math.floor((diagrams + tables + charts + timelines + science + math) / 2),
  );
  const requestedSections = Math.max(
    1,
    topicClauses,
    Math.min(10, (diagrams > 0 ? 1 : 0) + (tables > 0 ? 1 : 0) + (charts > 0 ? 1 : 0) + (timelines > 0 ? 1 : 0) + (science > 0 ? 1 : 0) + (math > 0 ? 1 : 0)),
  );

  // Score components (heuristic, configurable via thresholds)
  let score = 0;
  const reasons: string[] = [];

  if (promptLength > thresholds.largeMaxPromptChars) {
    score += 36;
    reasons.push(`Long prompt (${promptLength} chars)`);
  } else if (promptLength > thresholds.mediumMaxPromptChars) {
    score += 24;
    reasons.push(`Medium-long prompt (${promptLength} chars)`);
  } else if (promptLength > thresholds.smallMaxPromptChars) {
    score += 12;
    reasons.push(`Moderate prompt (${promptLength} chars)`);
  } else {
    score += 4;
  }

  const distinctVisualKinds = new Set(requestedVisualTypes).size;
  score += Math.min(30, distinctVisualKinds * 8);
  if (distinctVisualKinds >= 2) {
    reasons.push(`Multiple visualization types (${distinctVisualKinds})`);
  }

  score += Math.min(24, (requestedSections - 1) * 7);
  if (requestedSections >= 3) {
    reasons.push(`Multi-section structure (${requestedSections} sections)`);
  }

  score += Math.min(16, multiSectionSignals * 6);
  score += Math.min(12, dependencySignals * 4);

  const dependencyComplexity: "low" | "medium" | "high" =
    dependencySignals >= 3 || requestedSections >= 5
      ? "high"
      : dependencySignals >= 1 || requestedSections >= 3
        ? "medium"
        : "low";

  let classification: WorkloadClassification;
  if (score <= thresholds.smallMaxScore && promptLength <= thresholds.smallMaxPromptChars && requestedSections <= 2) {
    classification = "SMALL";
  } else if (score <= thresholds.mediumMaxScore) {
    classification = "MEDIUM";
  } else if (score <= thresholds.largeMaxScore) {
    classification = "LARGE";
  } else {
    classification = "VERY_LARGE";
  }

  const strategyMap: Record<WorkloadClassification, GenerationStrategy> = {
    SMALL: "FAST_SINGLE",
    MEDIUM: "CONSOLIDATED_PLANNED",
    LARGE: "BLUEPRINT_STAGED",
    VERY_LARGE: "GRANULAR_RESUMABLE",
  };

  const expectedOutputSizeClass: WorkloadAssessment["expectedOutputSizeClass"] =
    classification === "SMALL"
      ? "compact"
      : classification === "MEDIUM"
        ? "moderate"
        : classification === "LARGE"
          ? "large"
          : "extensive";

  return {
    promptLength,
    estimatedTopics,
    estimatedConcepts,
    requestedSections,
    requestedVisualTypes,
    explicitCounts: {
      diagrams,
      tables,
      charts,
      timelines,
      science,
      math,
    },
    dependencyComplexity,
    expectedOutputSizeClass,
    approximateInputTokens: Math.ceil(promptLength / 4),
    isExactTokenCount: false,
    workloadScore: score,
    classification,
    strategy: strategyMap[classification],
    reasons: reasons.length > 0 ? reasons : [`Score ${score} -> ${classification}`],
  };
}

export function selectGenerationStrategy(
  assessment: WorkloadAssessment,
): GenerationStrategy {
  return assessment.strategy;
}
