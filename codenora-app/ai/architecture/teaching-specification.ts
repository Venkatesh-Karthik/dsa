/**
 * SMART ZERO — Layered Teaching & Visual Output Specification
 *
 * Defines versioned, compact, subject-extensible teaching, visual, and
 * transformation standards. Avoids dumping giant static documentation to
 * the model; instead composes only the relevant layers for each request.
 */

import { CONTRACT_VERSIONS } from "./versions";

export type TeachingIntentCategory =
  | "conceptual_explanation"
  | "algorithm_demonstration"
  | "mathematical_derivation"
  | "problem_solving"
  | "code_explanation"
  | "comparison"
  | "interactive_practice"
  | "revision"
  | "process_demonstration"
  | "diagram_based_explanation";

export type SubjectDomainCategory =
  | "sorting_algorithms"
  | "trees"
  | "graphs"
  | "networking"
  | "operating_systems"
  | "mathematics"
  | "data_structures"
  | "databases"
  | "science"
  | "general";

export type CompositionStrategyKind =
  | "horizontal_sequence"
  | "vertical_sequence"
  | "grid"
  | "hierarchical_tree"
  | "graph"
  | "matrix"
  | "timeline"
  | "flowchart"
  | "network_diagram"
  | "equation_derivation"
  | "interaction_sequence"
  | "mixed_composition";

export interface SubjectGuidanceSpec {
  id: SubjectDomainCategory;
  displayName: string;
  keywords: string[];
  preferredCompositions: CompositionStrategyKind[];
  recommendedElementTypes: string[];
  teachingStructureHints: string[];
  visualStandards: string[];
  invariants: string[];
}

export interface TeachingSpecificationLayer1 {
  version: string;
  teachingStandards: readonly string[];
  visualStandards: readonly string[];
  transformationStandards: readonly string[];
}

export const GLOBAL_TEACHING_SPEC_L1: TeachingSpecificationLayer1 = {
  version: CONTRACT_VERSIONS.TEACHING_SPEC,
  teachingStandards: [
    "State a clear learning objective and match requested depth and scope.",
    "Maintain factual and mathematical correctness; respect user-supplied inputs.",
    "Order explanations sequentially with explicit step-to-step continuity.",
    "Use consistent terminology and synchronize every explanation with visible state.",
    "Conclude with a meaningful final summary of invariants and outcomes.",
  ],
  visualStandards: [
    "Establish clear visual hierarchy (primary subject vs supporting tables/queues vs annotations).",
    "Keep labels concise and readable; never overlap text, nodes, or connectors.",
    "Use explicit grouping and semantic color tokens (never raw hex or CSS colors).",
    "Never specify raw pixel coordinates; declare semantic layout intent and relationships.",
  ],
  transformationStandards: [
    "Every transformation must have a clear pedagogical purpose and produce a valid state change.",
    "Preserve stable entity IDs across steps; never invent unsupported operations.",
    "Intermediate and final states must satisfy domain invariants and expected calculations.",
  ],
};

const INTENT_GUIDANCE: Record<TeachingIntentCategory, string[]> = {
  conceptual_explanation: [
    "Start with the core mental model, decompose key components, then show how relationships interact.",
    "Avoid forcing unrelated algorithmic step-counting onto conceptual explanations.",
  ],
  algorithm_demonstration: [
    "Initialize State 0 with the true baseline input before any operation runs.",
    "Show each comparison, split/merge, relaxation, or rotation as a distinct state transition.",
    "Include exact calculations and verify the final algorithmic result.",
  ],
  mathematical_derivation: [
    "Present given premises/equations, show step-by-step algebraic or visual transformations, and box/highlight the derived result.",
    "Include coordinate planes, number lines, vectors, or formula blocks where helpful.",
  ],
  problem_solving: [
    "Decompose given constraints, evaluate intermediate states deterministically, and verify the solution.",
  ],
  code_explanation: [
    "Map execution flow or data structure state directly to concise code context and variable transitions.",
  ],
  comparison: [
    "Use structured side-by-side comparison or comparison tables highlighting similarities, trade-offs, and criteria.",
  ],
  interactive_practice: [
    "Present an actionable initial state and guide the learner through prediction/decision checkpoints.",
  ],
  revision: [
    "Organize key takeaways, core invariants, and compact visual summaries for quick recall.",
  ],
  process_demonstration: [
    "Model stages, transitions, actors, and directional flows in chronological or causal order.",
  ],
  diagram_based_explanation: [
    "Build the visual composition progressively by introducing related groups and labeled connectors.",
  ],
};

class SubjectSpecificationRegistryImpl {
  private specs = new Map<string, SubjectGuidanceSpec>();

  constructor() {
    this.registerDefaults();
  }

  private registerDefaults(): void {
    const defaults: SubjectGuidanceSpec[] = [
      {
        id: "sorting_algorithms",
        displayName: "Sorting Algorithms",
        keywords: ["sort", "merge sort", "quicksort", "bubble sort", "insertion sort", "selection sort"],
        preferredCompositions: ["horizontal_sequence", "hierarchical_tree", "mixed_composition"],
        recommendedElementTypes: ["create_array", "annotate_pointer"],
        teachingStructureHints: [
          "Show unsorted baseline array first, then partition/split, pairwise comparisons, swaps/merges, and final sorted array.",
        ],
        visualStandards: [
          "Use array cells with LOW/MID/HIGH/PIVOT pointers and distinct semantic highlights for active vs sorted elements.",
        ],
        invariants: ["Multiset of elements is preserved; final array is monotonically ordered."],
      },
      {
        id: "trees",
        displayName: "Trees & Balanced Trees",
        keywords: ["tree", "avl", "bst", "heap", "trie", "rotation", "balance factor"],
        preferredCompositions: ["hierarchical_tree", "mixed_composition"],
        recommendedElementTypes: ["create_tree", "create_array"],
        teachingStructureHints: [
          "Show insertion/lookup path, pre-rotation imbalance with exact heights and balance factors, then post-rotation balanced tree.",
        ],
        visualStandards: [
          "Preserve stable tree node IDs across rotations; render hierarchical parent-child layout without sibling overlap.",
        ],
        invariants: ["BST order (left < node < right); AVL |BF| <= 1 after balancing."],
      },
      {
        id: "graphs",
        displayName: "Graph Algorithms",
        keywords: ["graph", "dijkstra", "bfs", "dfs", "bellman", "shortest path", "topological", "mst"],
        preferredCompositions: ["graph", "mixed_composition"],
        recommendedElementTypes: ["create_graph", "create_matrix", "create_queue"],
        teachingStructureHints: [
          "Show initial graph with source distance 0 and others ∞, then step-by-step extraction, edge relaxation, and settled shortest-path tree.",
        ],
        visualStandards: [
          "Keep graph primary, distance/state table and priority queue in non-overlapping supporting regions.",
        ],
        invariants: ["Visited nodes retain settled optimal distances; relaxed edges decrease tentative distances."],
      },
      {
        id: "networking",
        displayName: "Networking & Protocols",
        keywords: ["tcp", "handshake", "http", "dns", "tls", "packet", "syn", "ack", "protocol"],
        preferredCompositions: ["interaction_sequence", "network_diagram"],
        recommendedElementTypes: ["create_box", "create_arrow", "create_text", "timeline_sequence_block"],
        teachingStructureHints: [
          "Identify communicating endpoints and their initial protocol states, then trace each packet exchange and state transition in sequence.",
        ],
        visualStandards: [
          "Position endpoints in distinct horizontal columns with clear directional arrows labeled with protocol flags/sequence numbers.",
        ],
        invariants: ["Message sequence order and state transitions (e.g., CLOSED -> SYN-SENT -> ESTABLISHED) remain consistent."],
      },
      {
        id: "operating_systems",
        displayName: "Operating Systems & Concurrency",
        keywords: ["banker", "deadlock", "scheduling", "semaphore", "mutex", "paging", "virtual memory", "process", "thread"],
        preferredCompositions: ["matrix", "mixed_composition", "flowchart"],
        recommendedElementTypes: ["create_matrix", "table_standard", "table_state_transition", "create_queue"],
        teachingStructureHints: [
          "Present Allocation, Max, Available, and Need matrices explicitly; evaluate each candidate process check and show the resulting safe sequence.",
        ],
        visualStandards: [
          "Render matrices with explicit row/column headers and highlight evaluated process rows clearly.",
        ],
        invariants: ["Need[i] = Max[i] - Allocation[i]; Work updates as Work = Work + Allocation[i] for safe processes."],
      },
      {
        id: "mathematics",
        displayName: "Mathematics",
        keywords: ["equation", "derivative", "integral", "matrix", "vector", "function", "coordinate", "number line", "geometry", "triangle", "angle"],
        preferredCompositions: ["equation_derivation", "grid", "mixed_composition"],
        recommendedElementTypes: ["math_coordinate_plane", "math_function_graph", "math_number_line", "math_vector", "math_formula", "math_triangle"],
        teachingStructureHints: [
          "Link symbolic formulas directly with geometric or plotted visual representations.",
        ],
        visualStandards: [
          "Keep axes, ticks, labels, and formula blocks cleanly separated.",
        ],
        invariants: ["Numerical evaluations and algebraic equalities must hold across steps."],
      },
      {
        id: "data_structures",
        displayName: "Linear Data Structures",
        keywords: ["linked list", "doubly", "stack", "queue", "hash table", "array", "lru"],
        preferredCompositions: ["horizontal_sequence", "vertical_sequence", "mixed_composition"],
        recommendedElementTypes: ["create_linked_list", "create_stack", "create_queue", "create_array"],
        teachingStructureHints: [
          "Preserve variant (e.g. doubly vs singly linked list) and show each pointer/index update individually.",
        ],
        visualStandards: [
          "Maintain clear directional links and head/tail/top/front markers.",
        ],
        invariants: ["Pointer consistency and structural invariants hold after each mutation."],
      },
      {
        id: "databases",
        displayName: "Databases & Transactions",
        keywords: ["sql", "acid", "transaction", "rollback", "index", "b-tree", "normalization", "join"],
        preferredCompositions: ["matrix", "flowchart", "mixed_composition"],
        recommendedElementTypes: ["table_standard", "create_matrix", "create_box", "create_arrow"],
        teachingStructureHints: [
          "Show initial table/state, transaction log or query operations, failure/rollback or join output.",
        ],
        visualStandards: [
          "Use structured tables for records and clear state transitions.",
        ],
        invariants: ["Atomicity/consistency outcomes match transaction commit or rollback."],
      },
      {
        id: "science",
        displayName: "Science & Engineering",
        keywords: ["molecule", "atom", "circuit", "force", "physics", "cell", "biology", "cycle", "photosynthesis", "energy"],
        preferredCompositions: ["mixed_composition", "network_diagram", "flowchart"],
        recommendedElementTypes: ["science_molecule", "science_physics_forces", "science_circuit", "science_bio_cell", "cycle_diagram"],
        teachingStructureHints: [
          "Show physical components, causal forces/flows, and conservation or cyclic transformations.",
        ],
        visualStandards: [
          "Use domain-specific science primitives where registered rather than generic placeholders.",
        ],
        invariants: ["Causal/physical flow relationships remain connected and labeled."],
      },
      {
        id: "general",
        displayName: "General Conceptual",
        keywords: [],
        preferredCompositions: ["flowchart", "mixed_composition", "hierarchical_tree"],
        recommendedElementTypes: ["create_box", "create_arrow", "table_comparison", "mind_map_radial", "timeline_horizontal"],
        teachingStructureHints: [
          "Decompose into clear conceptual entities, meaningful relationships, and progressive insight steps.",
        ],
        visualStandards: [
          "Choose the most expressive diagram type (comparison, timeline, cycle, hierarchy, flowchart) for the concept.",
        ],
        invariants: ["Every step adds or clarifies semantic meaning."],
      },
    ];

    for (const spec of defaults) {
      this.specs.set(spec.id, spec);
    }
  }

  register(spec: SubjectGuidanceSpec): void {
    this.specs.set(spec.id, spec);
  }

  get(id: string): SubjectGuidanceSpec | undefined {
    return this.specs.get(id);
  }

  listAll(): SubjectGuidanceSpec[] {
    return Array.from(this.specs.values());
  }

  resolveForPrompt(prompt: string): SubjectGuidanceSpec {
    const lower = (prompt || "").toLowerCase();
    for (const spec of this.specs.values()) {
      if (spec.id === "general") continue;
      if (spec.keywords.some((kw) => lower.includes(kw))) {
        return spec;
      }
    }
    return this.specs.get("general")!;
  }
}

export const SubjectSpecificationRegistry = new SubjectSpecificationRegistryImpl();

export function classifyTeachingIntent(prompt: string): TeachingIntentCategory {
  const lower = (prompt || "").toLowerCase();
  if (/\b(compare|contrast|versus|vs\.?|difference between)\b/.test(lower)) {
    return "comparison";
  }
  if (/\b(derive|derivation|prove|proof|solve equation|integral|derivative|calculate)\b/.test(lower)) {
    return "mathematical_derivation";
  }
  if (/\b(practice|quiz|exercise|test me|challenge)\b/.test(lower)) {
    return "interactive_practice";
  }
  if (/\b(revise|revision|summary|cheat sheet|quick review|exam)\b/.test(lower)) {
    return "revision";
  }
  if (/\b(code|implement|pseudocode|function|program)\b/.test(lower)) {
    return "code_explanation";
  }
  if (
    /\b(sort|search|avl|bst|dijkstra|bfs|dfs|bellman|banker|algorithm|insert|delete|rotate|heap)\b/.test(
      lower,
    )
  ) {
    return "algorithm_demonstration";
  }
  if (/\b(solve|find safe sequence|shortest path|compute)\b/.test(lower)) {
    return "problem_solving";
  }
  if (/\b(handshake|lifecycle|pipeline|workflow|process|cycle|protocol|how .* works)\b/.test(lower)) {
    return "process_demonstration";
  }
  if (/\b(diagram|architecture|visualize|draw|chart|mind map|timeline)\b/.test(lower)) {
    return "diagram_based_explanation";
  }
  return "conceptual_explanation";
}

/**
 * Formats a compact, layered specification string containing ONLY the global rules,
 * intent guidance, and matched subject guidance (never bloating prompts).
 */
export function buildCompactSpecificationContext(params: {
  prompt: string;
  intent?: TeachingIntentCategory;
  subject?: SubjectGuidanceSpec;
}): string {
  const intent = params.intent ?? classifyTeachingIntent(params.prompt);
  const subject = params.subject ?? SubjectSpecificationRegistry.resolveForPrompt(params.prompt);
  const intentHints = INTENT_GUIDANCE[intent] || [];

  return [
    `SPECIFICATION v${GLOBAL_TEACHING_SPEC_L1.version}`,
    `INTENT: ${intent} | SUBJECT: ${subject.displayName} (${subject.id})`,
    `PREFERRED COMPOSITIONS: ${subject.preferredCompositions.join(", ")}`,
    "TEACHING & VISUAL RULES:",
    ...GLOBAL_TEACHING_SPEC_L1.teachingStandards.slice(0, 3).map((s) => `- ${s}`),
    ...GLOBAL_TEACHING_SPEC_L1.visualStandards.slice(0, 3).map((s) => `- ${s}`),
    ...GLOBAL_TEACHING_SPEC_L1.transformationStandards.slice(0, 2).map((s) => `- ${s}`),
    ...(intentHints.length > 0 ? ["INTENT GUIDANCE:", ...intentHints.map((h) => `- ${h}`)] : []),
    `SUBJECT GUIDANCE (${subject.displayName}):`,
    ...subject.teachingStructureHints.map((h) => `- ${h}`),
    ...subject.visualStandards.map((s) => `- ${s}`),
    `INVARIANTS: ${subject.invariants.join(" ")}`,
  ].join("\n");
}
