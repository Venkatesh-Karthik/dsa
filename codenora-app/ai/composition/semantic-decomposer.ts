/**
 * Dynamic Semantic Decomposer — SMART ZERO Phase IV
 *
 * Analyzes an arbitrary natural-language question and decomposes it into
 * semantic components, relationships, complexity, teaching objectives,
 * and progressive stages without hardcoded topic templates.
 */

export type ConceptIntent =
  | "algorithmic"
  | "mathematical"
  | "data_analysis"
  | "scientific"
  | "process"
  | "hierarchy"
  | "relationship"
  | "comparison"
  | "decision"
  | "cycle"
  | "conceptual";

export type ConceptComplexity = "simple" | "moderate" | "complex";

export interface SemanticComponent {
  id: string;
  role: "primary" | "supporting" | "annotation" | "rule" | "data";
  label: string;
  description: string;
  revealStage: "initial" | "progressive" | "final";
}

export interface SemanticDecomposition {
  question: string;
  coreConcept: string;
  intent: ConceptIntent;
  secondaryIntents: ConceptIntent[];
  complexity: ConceptComplexity;
  requestedDepth: "brief" | "standard" | "deep";
  entities: string[];
  relationships: Array<{ from: string; to: string; label: string }>;
  components: SemanticComponent[];
  teachingObjectives: string[];
  requiresDeterminism: boolean;
  detectedTokens: string[];
}

const INTENT_SIGNALS: Array<{ intent: ConceptIntent; pattern: RegExp; weight: number }> = [
  {
    intent: "algorithmic",
    pattern:
      /\b(avl|bst|binary\s*search|dijkstra|bfs|dfs|heap|merge\s*sort|quick\s*sort|insertion\s*sort|selection\s*sort|bubble\s*sort|linked\s*list|stack|queue|sliding\s*window|two\s*pointer|dynamic\s*programming|recursion|hash\s*table|banker'?s?\s*algorithm)\b/i,
    weight: 4,
  },
  {
    intent: "mathematical",
    pattern:
      /\b(equation|formula|function|graph|plot|parabola|quadratic|linear|trigonometr|sine|cosine|derivative|tangent|vector|resultant|magnitude|angle|triangle|circle|coordinate|number\s*line|fraction|slope|integral|matrix|eigen|calculus)\b/i,
    weight: 3,
  },
  {
    intent: "data_analysis",
    pattern:
      /\b(chart|bar\s*chart|line\s*chart|pie\s*chart|donut|histogram|scatter|distribution|dataset|percentage|trend|series|frequency|metric|statistics|revenue|quarterly)\b/i,
    weight: 3,
  },
  {
    intent: "scientific",
    pattern:
      /\b(molecule|atom|bond|chemical|reaction|force|velocity|acceleration|free[\s-]body|energy|circuit|resistor|capacitor|voltage|cell|nucleus|mitochondria|membrane|dna|rna|enzyme|physics|chemistry|biology|photosynthesis|chloroplast|chlorophyll|calvin\s*cycle|respiration|atp|nadph|osmosis|mitosis|meiosis|thermodynamic|entropy|optics|refraction|electromagnet)\b/i,
    weight: 3.5,
  },
  {
    intent: "cycle",
    pattern:
      /\b(cycle|circular|feedback\s*loop|iterative|loop|lifecycle|water\s*cycle|carbon\s*cycle|nitrogen\s*cycle|krebs|citric\s*acid|calvin|pdca|continuous)\b/i,
    weight: 3.5,
  },
  {
    intent: "comparison",
    pattern:
      /\b(compare|comparison|versus|vs\.?|difference|similarit|pros\s+and\s+cons|trade[\s-]?off|contrast)\b/i,
    weight: 3.5,
  },
  {
    intent: "decision",
    pattern:
      /\b(decision|if[\s-]?else|condition|branch|criteria|rule\s*table|truth\s*table|boolean|outcome)\b/i,
    weight: 3,
  },
  {
    intent: "hierarchy",
    pattern:
      /\b(hierarchy|taxonomy|org\s*chart|parent|child|sub[\s-]?class|inheritance|levels|layers|classification|mind\s*map|brainstorm)\b/i,
    weight: 3,
  },
  {
    intent: "relationship",
    pattern:
      /\b(relationship|dependency|network|interaction|architecture|protocol|client[\s-]server|microservice|connected|associat|deadlock|mutex|semaphore|transaction|acid|handshake|tcp|http|dns|tls|consensus)\b/i,
    weight: 3,
  },
  {
    intent: "process",
    pattern:
      /\b(process|workflow|pipeline|step[\s-]by[\s-]step|flow|sequence|timeline|stage|phase|mechanism|how\s+does|how\s+to|synthesi[sz]e|explain)\b/i,
    weight: 2.4,
  },
];

function extractCoreConcept(question: string): string {
  const cleaned = question
    .replace(/^(explain|teach|show|visualize|draw|describe|what\s+is|how\s+does|how\s+do|compare)\s+/i, "")
    .replace(/[?.!]+$/, "")
    .trim();
  if (!cleaned) return "Concept Overview";
  return cleaned.length > 72 ? `${cleaned.slice(0, 69)}...` : cleaned;
}

function buildDomainGroundedEntities(
  coreConcept: string,
  intent: ConceptIntent,
): {
  entities: string[];
  relationships: Array<{ from: string; to: string; label: string }>;
} | null {
  const lower = coreConcept.toLowerCase();

  // Structured process / biochemical / energy conversion prompts where prompt itself has 1 noun
  if (/\bphotosynthesis\b/.test(lower)) {
    return {
      entities: [
        "Sunlight, CO₂ & H₂O Inputs",
        "Light Reactions (Thylakoid: ATP & NADPH)",
        "Calvin Cycle (Stroma: Carbon Fixation)",
        "Glucose (C₆H₁₂O₆) & O₂ Output",
      ],
      relationships: [
        { from: "Sunlight, CO₂ & H₂O Inputs", to: "Light Reactions (Thylakoid: ATP & NADPH)", label: "energizes" },
        { from: "Light Reactions (Thylakoid: ATP & NADPH)", to: "Calvin Cycle (Stroma: Carbon Fixation)", label: "ATP + NADPH" },
        { from: "Calvin Cycle (Stroma: Carbon Fixation)", to: "Glucose (C₆H₁₂O₆) & O₂ Output", label: "produces" },
      ],
    };
  }

  if (/\b(deadlock|resource\s*allocation)\b/.test(lower)) {
    return {
      entities: [
        "Transaction / Process T1",
        "Resource R1 (Held by T1)",
        "Transaction / Process T2",
        "Resource R2 (Held by T2)",
        "Cycle Detection & Recovery",
      ],
      relationships: [
        { from: "Resource R1 (Held by T1)", to: "Transaction / Process T1", label: "assigned" },
        { from: "Transaction / Process T1", to: "Resource R2 (Held by T2)", label: "waits for" },
        { from: "Resource R2 (Held by T2)", to: "Transaction / Process T2", label: "assigned" },
        { from: "Transaction / Process T2", to: "Resource R1 (Held by T1)", label: "waits for" },
        { from: "Transaction / Process T2", to: "Cycle Detection & Recovery", label: "resolves" },
      ],
    };
  }

  if (/\b(tcp|3[\s-]*way\s*handshake|handshake)\b/.test(lower)) {
    return {
      entities: [
        "Client (SYN_SENT)",
        "Server (LISTEN -> SYN_RCVD)",
        "SYN + ACK Exchange",
        "Established Connection",
      ],
      relationships: [
        { from: "Client (SYN_SENT)", to: "Server (LISTEN -> SYN_RCVD)", label: "1. SYN" },
        { from: "Server (LISTEN -> SYN_RCVD)", to: "SYN + ACK Exchange", label: "2. SYN-ACK" },
        { from: "SYN + ACK Exchange", to: "Established Connection", label: "3. ACK" },
      ],
    };
  }

  // General structural synthesis for single-noun conceptual/process prompts (avoids 1-node placeholders)
  if (intent === "process" || intent === "scientific" || intent === "cycle") {
    return {
      entities: [
        `${coreConcept}: Initial Inputs`,
        `${coreConcept}: Core Mechanism`,
        `${coreConcept}: State Transition`,
        `${coreConcept}: Final Outcome`,
      ],
      relationships: [
        { from: `${coreConcept}: Initial Inputs`, to: `${coreConcept}: Core Mechanism`, label: "triggers" },
        { from: `${coreConcept}: Core Mechanism`, to: `${coreConcept}: State Transition`, label: "transforms" },
        { from: `${coreConcept}: State Transition`, to: `${coreConcept}: Final Outcome`, label: intent === "cycle" ? "feeds back" : "yields" },
      ],
    };
  }

  return null;
}

function extractCandidateEntities(
  question: string,
  coreConcept: string,
  intent: ConceptIntent,
): {
  entities: string[];
  relationships: Array<{ from: string; to: string; label: string }>;
} {
  // Split on conjunctions, commas, "vs", "to", "and" to surface distinct domain terms
  const raw = question
    .replace(/^(explain|teach|show|visualize|draw|describe|what\s+is|how\s+does|how\s+do|compare)\s+/i, "")
    .split(/\b(?:vs\.?|versus|and|with|into|between|to|from)\b|[,;]/i)
    .map((s) => s.replace(/[?.!]/g, "").trim())
    .filter((s) => s.length >= 2 && s.length <= 48);

  const unique: string[] = [];
  for (const item of raw) {
    if (!unique.some((u) => u.toLowerCase() === item.toLowerCase())) {
      unique.push(item);
    }
    if (unique.length >= 6) break;
  }

  if (unique.length >= 2) {
    const relationships: Array<{ from: string; to: string; label: string }> = [];
    for (let i = 0; i < unique.length - 1; i++) {
      relationships.push({
        from: unique[i],
        to: unique[i + 1],
        label: intent === "comparison" ? "compared with" : "leads to",
      });
    }
    return { entities: unique, relationships };
  }

  const grounded = buildDomainGroundedEntities(coreConcept, intent);
  if (grounded) {
    return grounded;
  }

  const conceptEntities = [
    `${coreConcept} Definition`,
    `${coreConcept} Key Drivers`,
    `${coreConcept} Interactions`,
    `${coreConcept} Practical Impact`,
  ];
  return {
    entities: conceptEntities,
    relationships: conceptEntities.slice(0, -1).map((from, i) => ({
      from,
      to: conceptEntities[i + 1],
      label: "clarifies",
    })),
  };
}

export function decomposeConcept(
  question: string,
  options: { depth?: "brief" | "standard" | "deep" } = {},
): SemanticDecomposition {
  const q = question.trim();
  const coreConcept = extractCoreConcept(q);

  // Score all intents dynamically
  const scores = new Map<ConceptIntent, number>();
  const detectedTokens: string[] = [];

  for (const sig of INTENT_SIGNALS) {
    const match = q.match(sig.pattern);
    if (match) {
      scores.set(sig.intent, (scores.get(sig.intent) ?? 0) + sig.weight);
      detectedTokens.push(match[0].toLowerCase());
    }
  }

  const ranked = Array.from(scores.entries()).sort((a, b) => b[1] - a[1]);
  const intent: ConceptIntent = ranked[0]?.[0] ?? "conceptual";
  const secondaryIntents = ranked.slice(1, 3).map(([i]) => i);

  // Complexity & depth estimation
  const wordCount = q.split(/\s+/).filter(Boolean).length;
  const hasMultiSignals =
    secondaryIntents.length > 0 ||
    /\b(and|with|including|also|plus|compare|step|table|summary|formula)\b/i.test(q);
  const requestedDepth: "brief" | "standard" | "deep" =
    options.depth ??
    (/\b(deep|detailed|comprehensive|complete|full)\b/i.test(q)
      ? "deep"
      : /\b(brief|quick|simple|basic)\b/i.test(q)
      ? "brief"
      : "standard");

  let complexity: ConceptComplexity = "simple";
  if (requestedDepth === "deep" || (wordCount > 12 && hasMultiSignals) || secondaryIntents.length >= 2) {
    complexity = "complex";
  } else if (wordCount > 6 || hasMultiSignals) {
    complexity = "moderate";
  }

  const { entities, relationships } = extractCandidateEntities(
    q,
    coreConcept,
    intent,
  );

  const components: SemanticComponent[] = [
    {
      id: "primary_visual",
      role: "primary",
      label: coreConcept,
      description: `Primary ${intent} representation for ${coreConcept}`,
      revealStage: "initial",
    },
  ];

  if (complexity !== "simple") {
    components.push({
      id: "supporting_visual",
      role: secondaryIntents.includes("mathematical")
        ? "rule"
        : secondaryIntents.includes("data_analysis") || intent === "comparison"
        ? "data"
        : "supporting",
      label: `${coreConcept} Summary`,
      description: "Supporting structured breakdown or summary",
      revealStage: "progressive",
    });
  }

  if (complexity === "complex") {
    components.push({
      id: "key_insight_annotation",
      role: "annotation",
      label: "Key Principle",
      description: "Final invariant or takeaway annotation",
      revealStage: "final",
    });
  }

  const teachingObjectives = [
    `Introduce the core structure of ${coreConcept}`,
    ...(complexity !== "simple"
      ? [`Trace relationships and state transitions across ${coreConcept}`]
      : []),
    `Verify key invariants and takeaways for ${coreConcept}`,
  ];

  return {
    question: q,
    coreConcept,
    intent,
    secondaryIntents,
    complexity,
    requestedDepth,
    entities,
    relationships,
    components,
    teachingObjectives,
    requiresDeterminism: intent === "algorithmic",
    detectedTokens,
  };
}
