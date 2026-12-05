/**
 * SMART ZERO — Server-Driven Teaching Planner
 *
 * Produces a validated MasterTeachingBlueprint BEFORE detailed visual execution.
 * Combines:
 * - Intent classification & Subject Specification (Layer B)
 * - Relevant Dynamic Visual Capability Manifest slice (Layer C)
 * - Deterministic planning for supported structured algorithms (Merge Sort,
 *   AVL, BST, Binary Search, Dijkstra, BFS, Banker's Algorithm, TCP Handshake)
 * - AI-assisted blueprint planning via the configured TeachingProvider for
 *   arbitrary/unseen subjects, followed by 5-layer validation & bounded repair.
 */

import { extractJsonFromText } from "../backend/response-extractor";
import { analyzeGenerationRequest } from "../progressive/request-analyzer";
import { normalizeUserIntent } from "../intelligence/user-intent-normalizer";
import { decomposeConcept } from "../composition/semantic-decomposer";
import { selectVisualElementsForDecomposition } from "../composition/element-selector";
import { validateMasterBlueprint, type FiveLayerValidationResult } from "./blueprint-validator";
import {
  formatCompactManifestForPrompt,
  getCapabilityManifest,
} from "./capability-manifest";
import {
  computeDijkstraShortestPaths,
  solveBankersAlgorithm,
  type BankersInput,
} from "./deterministic-verifier";
import {
  createBaseMasterBlueprintSkeleton,
  type MasterTeachingBlueprint,
} from "./master-blueprint";
import {
  buildCompactSpecificationContext,
  classifyTeachingIntent,
  SubjectSpecificationRegistry,
  type SubjectDomainCategory,
} from "./teaching-specification";
import type { TeachingProvider } from "../backend/teaching-provider";
import type { TeachingRequest } from "../teaching-contract";

export interface ServerPlanningResult {
  success: boolean;
  blueprint: MasterTeachingBlueprint;
  validation: FiveLayerValidationResult;
  source: "deterministic" | "provider" | "deterministic_fallback";
  durationMs: number;
}

function extractNumbers(prompt: string): number[] {
  const matches = prompt.match(/-?\d+/g);
  return matches ? matches.map((n) => parseInt(n, 10)) : [];
}

function mapSubjectDomain(
  subjectId: SubjectDomainCategory,
  prompt: string,
): SubjectDomainCategory {
  const lower = prompt.toLowerCase();
  if (/\bbanker/i.test(lower)) return "operating_systems";
  if (/\b(tcp|handshake|http|dns|tls)\b/i.test(lower)) return "networking";
  if (/\b(merge\s*sort|quick\s*sort|bubble\s*sort|selection\s*sort|insertion\s*sort)\b/i.test(lower)) {
    return "sorting_algorithms";
  }
  if (/\b(avl|bst|binary\s*search\s*tree|tree)\b/i.test(lower)) return "trees";
  if (/\b(dijkstra|bfs|dfs|bellman|graph|shortest\s*path)\b/i.test(lower)) return "graphs";
  return subjectId;
}

/**
 * Builds a deterministic MasterTeachingBlueprint for recognized structured subjects,
 * or returns null so the AI provider plans open-ended / novel subjects.
 */
export function buildDeterministicMasterBlueprint(
  request: TeachingRequest,
): MasterTeachingBlueprint | null {
  const prompt = (request.prompt || "").trim();
  if (!prompt) return null;

  const lower = prompt.toLowerCase();
  const intent = normalizeUserIntent(prompt);
  const manifest = getCapabilityManifest();
  const teachingIntent = classifyTeachingIntent(prompt);
  const bpId = `bp-${Date.now().toString(36)}`;

  // 1. Merge Sort
  if (intent.concept === "merge_sort" || /\bmerge\s*sort\b/i.test(lower)) {
    const nums = extractNumbers(prompt);
    const values = nums.length >= 2 ? nums.slice(0, 10) : [38, 27, 43, 3, 9, 82, 10];
    const sorted = [...values].sort((a, b) => a - b);
    const bp = createBaseMasterBlueprintSkeleton({
      blueprintId: bpId,
      topic: "Merge Sort (Divide & Conquer)",
      userIntent: "algorithm_demonstration",
      subjectDomain: "sorting_algorithms",
      registryVersion: manifest.registryVersion,
      compositionStrategy: "horizontal_sequence",
    });
    bp.understanding.learningObjectives = [
      "Recursively divide the array into halves until single-element subarrays remain",
      "Merge sorted subarrays in non-decreasing order by comparing front elements",
    ];
    bp.understanding.explicitInputs = { values };
    bp.teachingStructure.sections = [
      {
        id: "sec-split",
        title: "Divide Phase (Recursive Splitting)",
        description: `Split [${values.join(", ")}] recursively at midpoints.`,
        dependsOn: [],
        visualTypes: ["diagram"],
        requiredElementTypes: ["create_array", "annotate_pointer"],
        expectedContent: ["Midpoint calculation", "Left and right subarrays"],
        sharedConcepts: ["merge-arr"],
        expectedTransitions: 2,
        estimatedWorkload: "medium",
      },
      {
        id: "sec-merge",
        title: "Conquer Phase (Sorted Merging)",
        description: `Compare and merge subarrays into [${sorted.join(", ")}].`,
        dependsOn: ["sec-split"],
        visualTypes: ["diagram"],
        requiredElementTypes: ["create_array", "annotate_pointer"],
        expectedContent: ["Pairwise comparison", "Final sorted array"],
        sharedConcepts: ["merge-arr"],
        expectedTransitions: 3,
        estimatedWorkload: "medium",
      },
    ];
    bp.visualComposition.selectedElementTypes = ["create_array", "annotate_pointer"];
    bp.visualComposition.elements = [
      {
        id: "merge-arr",
        elementType: "create_array",
        role: "primary",
        label: "Input Array",
        properties: { elements: values.map((v) => ({ value: v })) },
        initialValues: values,
      },
    ];
    bp.visualComposition.visualHierarchy.primaryIds = ["merge-arr"];
    bp.visualComposition.crossSectionConnectors = [
      { fromSectionId: "sec-split", toSectionId: "sec-merge", label: "merge subarrays" },
    ];
    bp.transformationPlan = [
      {
        operationId: "create_array",
        operationVersion: "1.0.0",
        stepId: "step-1",
        targetIds: ["merge-arr"],
        inputs: { id: "merge-arr", elements: values.map((v) => ({ value: v })) },
        preconditions: ["Array initialized"],
        dependencies: [],
        expectedStateChanges: ["Display unsorted baseline"],
        explanation: `Start with unsorted array [${values.join(", ")}].`,
      },
      {
        operationId: "create_array",
        operationVersion: "1.0.0",
        stepId: "step-final",
        targetIds: ["merge-arr"],
        inputs: { id: "merge-arr", elements: sorted.map((v) => ({ value: v, highlight: "found" })) },
        preconditions: ["All subarrays merged"],
        dependencies: ["step-1"],
        expectedStateChanges: ["Array sorted"],
        explanation: `All subarrays merged into [${sorted.join(", ")}].`,
      },
    ];
    bp.validationRequirements = {
      semanticInvariants: ["Multiset of array elements preserved", "Final array is non-decreasing"],
      expectedCalculations: [
        { expression: `floor(${values.length - 1} / 2)`, expectedResult: Math.floor((values.length - 1) / 2) },
      ],
      expectedFinalResult: sorted,
      requiredElementRefs: ["merge-arr"],
      requiredRelationships: [],
      supportedOperations: ["create_array", "annotate_pointer", "highlight"],
    };
    bp.finalLessonState.expectedFinalSemanticState = { sortedValues: sorted };
    return bp;
  }

  // 2. Banker's Algorithm
  if (/\bbanker/i.test(lower)) {
    const defaultBanker: BankersInput = {
      processes: ["P0", "P1", "P2", "P3", "P4"],
      resources: ["A", "B", "C"],
      allocation: [
        [0, 1, 0],
        [2, 0, 0],
        [3, 0, 2],
        [2, 1, 1],
        [0, 0, 2],
      ],
      max: [
        [7, 5, 3],
        [3, 2, 2],
        [9, 0, 2],
        [2, 2, 2],
        [4, 3, 3],
      ],
      available: [3, 3, 2],
    };
    const solved = solveBankersAlgorithm(defaultBanker);
    const bp = createBaseMasterBlueprintSkeleton({
      blueprintId: bpId,
      topic: "Banker's Algorithm (Deadlock Avoidance)",
      userIntent: "algorithm_demonstration",
      subjectDomain: "operating_systems",
      registryVersion: manifest.registryVersion,
      compositionStrategy: "matrix",
    });
    bp.understanding.explicitInputs = { bankers: defaultBanker };
    bp.understanding.learningObjectives = [
      "Compute the Need matrix as Need = Max - Allocation",
      "Simulate resource safety checks to find a valid Safe Sequence",
    ];
    bp.teachingStructure.sections = [
      {
        id: "sec-matrices",
        title: "Resource Matrices & Need Computation",
        description: "Compute Need = Max - Allocation and initialize Work = Available.",
        dependsOn: [],
        visualTypes: ["table"],
        requiredElementTypes: ["create_matrix"],
        expectedContent: ["Allocation", "Max", "Need", "Available"],
        sharedConcepts: ["banker-alloc", "banker-need", "banker-avail"],
        expectedTransitions: 2,
        estimatedWorkload: "medium",
      },
      {
        id: "sec-safety",
        title: "Safety Algorithm Execution",
        description: `Iteratively grant Work to processes with Need <= Work to produce [${solved.safeSequence.join(" -> ")}].`,
        dependsOn: ["sec-matrices"],
        visualTypes: ["table"],
        requiredElementTypes: ["create_matrix"],
        expectedContent: ["Work vector updates", "Safe sequence"],
        sharedConcepts: ["banker-need", "banker-avail"],
        expectedTransitions: solved.steps.length,
        estimatedWorkload: "medium",
      },
    ];
    bp.visualComposition.selectedElementTypes = ["create_matrix"];
    bp.visualComposition.elements = [
      {
        id: "banker-alloc",
        elementType: "create_matrix",
        role: "primary",
        label: "Allocation & Max",
        properties: {
          colHeaders: ["Proc", "Alloc(A,B,C)", "Max(A,B,C)"],
          rows: defaultBanker.processes.map((p, i) => [
            p,
            defaultBanker.allocation[i].join(","),
            defaultBanker.max[i].join(","),
          ]),
        },
      },
      {
        id: "banker-need",
        elementType: "create_matrix",
        role: "supporting",
        label: "Need Matrix (Max - Alloc)",
        properties: {
          colHeaders: ["Proc", "Need(A,B,C)", "Finish"],
          rows: defaultBanker.processes.map((p, i) => [p, solved.need[i].join(","), "False"]),
        },
      },
      {
        id: "banker-avail",
        elementType: "create_matrix",
        role: "supporting",
        label: "Available / Work & Safe Sequence",
        properties: {
          colHeaders: ["Work(A,B,C)", "Safe Sequence"],
          rows: [[defaultBanker.available.join(","), "(pending)"]],
        },
      },
    ];
    bp.visualComposition.visualHierarchy = {
      primaryIds: ["banker-alloc"],
      supportingIds: ["banker-need", "banker-avail"],
      annotationIds: [],
    };
    bp.validationRequirements = {
      semanticInvariants: ["Need = Max - Allocation", "Work >= Need[i] before granting process i"],
      expectedCalculations: [],
      expectedFinalResult: solved.safeSequence,
      requiredElementRefs: ["banker-alloc", "banker-need", "banker-avail"],
      requiredRelationships: [],
      supportedOperations: ["create_matrix", "highlight"],
    };
    bp.finalLessonState.expectedFinalSemanticState = {
      needMatrix: solved.need,
      safeSequence: solved.safeSequence,
    };
    return bp;
  }

  // 3. TCP Three-Way Handshake
  if (/\btcp\b/i.test(lower) && /\b(handshake|3-way|three[\s-]way|syn)\b/i.test(lower)) {
    const bp = createBaseMasterBlueprintSkeleton({
      blueprintId: bpId,
      topic: "TCP Three-Way Handshake",
      userIntent: "process_demonstration",
      subjectDomain: "networking",
      registryVersion: manifest.registryVersion,
      compositionStrategy: "interaction_sequence",
    });
    bp.understanding.learningObjectives = [
      "Trace SYN, SYN-ACK, and ACK segments between Client and Server",
      "Verify sequence/acknowledgment numbers and socket state transitions to ESTABLISHED",
    ];
    bp.teachingStructure.sections = [
      {
        id: "sec-handshake",
        title: "SYN, SYN-ACK, ACK Exchange",
        description: "Client and Server synchronize sequence numbers across three packets.",
        dependsOn: [],
        visualTypes: ["diagram"],
        requiredElementTypes: ["create_box", "create_arrow"],
        expectedContent: ["SYN", "SYN-ACK", "ACK", "ESTABLISHED"],
        sharedConcepts: ["tcp-client", "tcp-server"],
        expectedTransitions: 3,
        estimatedWorkload: "low",
      },
    ];
    bp.visualComposition.selectedElementTypes = ["create_box", "create_arrow"];
    bp.visualComposition.elements = [
      { id: "tcp-client", elementType: "create_box", role: "primary", label: "Client (CLOSED)", properties: { role: "endpoint" } },
      { id: "tcp-server", elementType: "create_box", role: "primary", label: "Server (LISTEN)", properties: { role: "endpoint" } },
    ];
    bp.visualComposition.visualHierarchy.primaryIds = ["tcp-client", "tcp-server"];
    bp.transformationPlan = [
      {
        operationId: "create_arrow",
        operationVersion: "1.0.0",
        stepId: "step-syn",
        targetIds: ["msg-syn"],
        inputs: { id: "msg-syn", from: "tcp-client", to: "tcp-server", label: "1. SYN (seq=x)" },
        preconditions: ["Server in LISTEN"],
        dependencies: [],
        expectedStateChanges: ["Client enters SYN-SENT"],
        explanation: "Client initiates connection by sending SYN with initial sequence number x.",
      },
      {
        operationId: "create_arrow",
        operationVersion: "1.0.0",
        stepId: "step-syn-ack",
        targetIds: ["msg-syn-ack"],
        inputs: { id: "msg-syn-ack", from: "tcp-server", to: "tcp-client", label: "2. SYN-ACK (seq=y, ack=x+1)" },
        preconditions: ["SYN received"],
        dependencies: ["step-syn"],
        expectedStateChanges: ["Server enters SYN-RECEIVED"],
        explanation: "Server acknowledges x+1 and sends its own SYN with sequence number y.",
      },
      {
        operationId: "create_arrow",
        operationVersion: "1.0.0",
        stepId: "step-ack",
        targetIds: ["msg-ack"],
        inputs: { id: "msg-ack", from: "tcp-client", to: "tcp-server", label: "3. ACK (ack=y+1)" },
        preconditions: ["SYN-ACK received"],
        dependencies: ["step-syn-ack"],
        expectedStateChanges: ["Both endpoints ESTABLISHED"],
        explanation: "Client acknowledges y+1; both Client and Server transition to ESTABLISHED.",
      },
    ];
    bp.validationRequirements = {
      semanticInvariants: ["SYN precedes SYN-ACK which precedes ACK", "Both endpoints reach ESTABLISHED"],
      expectedCalculations: [],
      expectedFinalResult: "ESTABLISHED",
      requiredElementRefs: ["tcp-client", "tcp-server"],
      requiredRelationships: [],
      supportedOperations: ["create_box", "create_arrow", "update", "highlight"],
    };
    return bp;
  }

  // 4. Dijkstra's Algorithm
  if (intent.concept === "dijkstra" || /\bdijkstra\b/i.test(lower)) {
    const defaultVertices = ["A", "B", "C", "D", "E", "Z"];
    const defaultEdges = [
      { from: "A", to: "B", weight: 4 },
      { from: "A", to: "C", weight: 2 },
      { from: "B", to: "C", weight: 1 },
      { from: "B", to: "D", weight: 5 },
      { from: "C", to: "D", weight: 8 },
      { from: "C", to: "E", weight: 10 },
      { from: "D", to: "E", weight: 2 },
      { from: "D", to: "Z", weight: 6 },
      { from: "E", to: "Z", weight: 3 },
    ];
    const solved = computeDijkstraShortestPaths(defaultVertices, defaultEdges, "A");
    const bp = createBaseMasterBlueprintSkeleton({
      blueprintId: bpId,
      topic: "Dijkstra's Shortest Path Algorithm",
      userIntent: "algorithm_demonstration",
      subjectDomain: "graphs",
      registryVersion: manifest.registryVersion,
      compositionStrategy: "mixed_composition",
    });
    bp.understanding.learningObjectives = [
      "Greedily extract the unvisited vertex with minimum tentative distance",
      "Relax outgoing edges and maintain the distance/predecessor table and priority queue",
    ];
    bp.teachingStructure.sections = [
      {
        id: "sec-dijkstra",
        title: "Greedy Relaxation & Shortest Path Tree",
        description: "Initialize source distance 0, extract min vertex, relax neighbors until all reachable nodes settle.",
        dependsOn: [],
        visualTypes: ["diagram", "table"],
        requiredElementTypes: ["create_graph", "create_matrix", "create_queue"],
        expectedContent: ["Graph", "Distance Table", "Priority Queue"],
        sharedConcepts: ["dijkstra-graph", "dijkstra-table", "dijkstra-pq"],
        expectedTransitions: 5,
        estimatedWorkload: "medium",
      },
    ];
    bp.visualComposition.selectedElementTypes = ["create_graph", "create_matrix", "create_queue"];
    bp.visualComposition.elements = [
      { id: "dijkstra-graph", elementType: "create_graph", role: "primary", label: "Weighted Graph", properties: { nodes: defaultVertices.map((id) => ({ id, label: id })), edges: defaultEdges } },
      { id: "dijkstra-table", elementType: "create_matrix", role: "supporting", label: "Distance & Predecessor Table", properties: { rows: [] } },
      { id: "dijkstra-pq", elementType: "create_queue", role: "supporting", label: "Priority Queue", properties: { elements: [] } },
    ];
    bp.visualComposition.visualHierarchy = {
      primaryIds: ["dijkstra-graph"],
      supportingIds: ["dijkstra-table", "dijkstra-pq"],
      annotationIds: [],
    };
    bp.validationRequirements = {
      semanticInvariants: ["Visited distances are final", "Relaxation only decreases distances"],
      expectedCalculations: [],
      expectedFinalResult: solved.distances,
      requiredElementRefs: ["dijkstra-graph", "dijkstra-table", "dijkstra-pq"],
      requiredRelationships: [],
      supportedOperations: ["create_graph", "create_matrix", "create_queue", "highlight"],
    };
    bp.finalLessonState.expectedFinalSemanticState = { distances: solved.distances };
    return bp;
  }

  // 5. AVL Tree
  if (intent.concept === "avl_tree" || /\bavl\b/i.test(lower)) {
    const nums = extractNumbers(prompt);
    const values = nums.length >= 2 ? Array.from(new Set(nums)) : [30, 20, 10, 25, 40, 50, 5];
    const bp = createBaseMasterBlueprintSkeleton({
      blueprintId: bpId,
      topic: "AVL Tree Self-Balancing",
      userIntent: teachingIntent,
      subjectDomain: "trees",
      registryVersion: manifest.registryVersion,
      compositionStrategy: "hierarchical_tree",
    });
    bp.understanding.explicitInputs = { values };
    bp.teachingStructure.sections = [
      {
        id: "sec-avl",
        title: "Insertions, Balance Factors & Rotations",
        description: `Insert [${values.join(", ")}], check BF = height(left) - height(right), and apply LL/RR/LR/RL rotations.`,
        dependsOn: [],
        visualTypes: ["diagram"],
        requiredElementTypes: ["create_tree"],
        expectedContent: ["Balance factors", "Imbalance detection", "Rotation"],
        sharedConcepts: ["avl-tree"],
        expectedTransitions: Math.max(2, values.length),
        estimatedWorkload: "medium",
      },
    ];
    bp.visualComposition.selectedElementTypes = ["create_tree"];
    bp.visualComposition.elements = [
      { id: "avl-tree", elementType: "create_tree", role: "primary", label: "AVL Tree", properties: { root: `n${values[0]}`, nodes: [{ id: `n${values[0]}`, value: values[0] }] } },
    ];
    bp.visualComposition.visualHierarchy.primaryIds = ["avl-tree"];
    bp.validationRequirements = {
      semanticInvariants: ["BST ordering preserved", "|BF| <= 1 for all nodes after rebalancing"],
      expectedCalculations: [],
      requiredElementRefs: ["avl-tree"],
      requiredRelationships: [],
      supportedOperations: ["create_tree", "delete", "highlight"],
    };
    return bp;
  }

  return null;
}

export function buildServerBlueprintPrompt(request: TeachingRequest): string {
  const assessment = analyzeGenerationRequest(request.prompt);
  const spec = buildCompactSpecificationContext({ prompt: request.prompt });
  const manifestSlice = formatCompactManifestForPrompt({
    prompt: request.prompt,
    visualTypes: assessment.requestedVisualTypes,
  });

  return [
    "SERVER TEACHING PLANNER — OUTPUT ONLY A VALID MasterTeachingBlueprint JSON OBJECT (v1.0.0).",
    "Do NOT invent element types or operations outside the Capability Manifest.",
    "Do NOT assign raw pixel coordinates.",
    "",
    spec,
    "",
    manifestSlice,
    "",
    `USER REQUEST:\n${request.prompt.trim()}`,
    "",
    "REQUIRED JSON SCHEMA:",
    "{",
    '  "version": "1.0.0",',
    '  "specVersion": "1.0.0",',
    '  "manifestVersion": "1.0.0",',
    '  "registryVersion": 1,',
    '  "blueprintId": "string",',
    '  "understanding": { "topic": "string", "userIntent": "conceptual_explanation|algorithm_demonstration|mathematical_derivation|problem_solving|code_explanation|comparison|interactive_practice|revision|process_demonstration|diagram_based_explanation", "subjectDomain": "string", "scope": "focused|standard|comprehensive", "difficultyLevel": "introductory|intermediate|advanced", "prerequisites": ["string"], "learningObjectives": ["string"], "assumptions": ["string"] },',
    '  "teachingStructure": { "introduction": "string", "sections": [{ "id": "sec-1", "title": "string", "description": "string", "dependsOn": [], "visualTypes": ["diagram"], "requiredElementTypes": ["create_box"], "expectedContent": ["string"], "sharedConcepts": [], "expectedTransitions": 2, "estimatedWorkload": "low|medium|high" }], "orderedSteps": [], "keyConcepts": ["string"], "expectedLearningOutcomes": ["string"], "finalSummary": "string" },',
    '  "visualComposition": { "selectedElementTypes": ["string"], "elements": [{ "id": "el-1", "elementType": "string", "role": "primary|supporting|annotation|group", "label": "string", "properties": {} }], "semanticRelationships": [{ "id": "rel-1", "from": "el-1", "to": "el-2", "relationType": "connects", "directed": true }], "groups": [], "visualHierarchy": { "primaryIds": ["el-1"], "supportingIds": [], "annotationIds": [] }, "compositionStrategy": "mixed_composition", "layoutStrategy": "mixed_composition", "annotations": [], "crossSectionConnectors": [] },',
    '  "transformationPlan": [{ "operationId": "highlight", "operationVersion": "1.0.0", "stepId": "step-1", "targetIds": ["el-1"], "inputs": {}, "preconditions": [], "dependencies": [], "expectedStateChanges": ["string"], "explanation": "string" }],',
    '  "validationRequirements": { "semanticInvariants": [], "expectedCalculations": [], "requiredElementRefs": ["el-1"], "requiredRelationships": [], "supportedOperations": [] },',
    '  "finalLessonState": { "expectedVisualComposition": "string", "expectedFinalSemanticState": {}, "finalExplanation": "string", "summary": "string" }',
    "}",
  ].join("\n");
}

export function buildDeterministicFallbackMasterBlueprint(
  request: TeachingRequest,
): MasterTeachingBlueprint {
  const prompt = (request.prompt || "").trim();
  const assessment = analyzeGenerationRequest(prompt);
  const subject = SubjectSpecificationRegistry.resolveForPrompt(prompt);
  const intent = classifyTeachingIntent(prompt);
  const manifest = getCapabilityManifest();
  const decomposition = decomposeConcept(prompt);
  const selection = selectVisualElementsForDecomposition(decomposition);

  const strategyFromDecomp =
    decomposition.intent === "comparison"
      ? "matrix"
      : decomposition.intent === "hierarchy"
        ? "hierarchical_tree"
        : decomposition.intent === "relationship"
          ? "network_diagram"
          : decomposition.intent === "process" || decomposition.intent === "cycle"
            ? "flowchart"
            : subject.preferredCompositions[0] || "mixed_composition";

  const bp = createBaseMasterBlueprintSkeleton({
    blueprintId: `bp-${Date.now().toString(36)}`,
    topic: decomposition.coreConcept || prompt.split("\n")[0].slice(0, 72) || "Visual Concept",
    userIntent: intent,
    subjectDomain: mapSubjectDomain(subject.id, prompt),
    registryVersion: manifest.registryVersion,
    compositionStrategy: strategyFromDecomp,
  });

  bp.understanding.learningObjectives = [...decomposition.teachingObjectives];
  const primaryType = selection.primary.definition.type || subject.recommendedElementTypes[0] || "create_box";
  const supportingTypes = selection.supporting.map((s) => s.definition.type);

  bp.visualComposition.selectedElementTypes = Array.from(
    new Set([primaryType, ...supportingTypes, ...subject.recommendedElementTypes.slice(0, 2)]),
  ).slice(0, 5);

  const conceptEntities = decomposition.entities.slice(0, 5);
  const entitySpecs = conceptEntities.map((label, idx) => ({
    id: `concept-node-${idx + 1}`,
    elementType: idx === 0 ? primaryType : supportingTypes[idx - 1] || "create_box",
    role: (idx === 0 ? "primary" : "supporting") as "primary" | "supporting",
    label,
    properties: { label },
  }));

  bp.visualComposition.elements = entitySpecs;
  bp.visualComposition.visualHierarchy.primaryIds = [entitySpecs[0]?.id || "concept-node-1"];
  bp.visualComposition.visualHierarchy.supportingIds = entitySpecs.slice(1).map((e) => e.id);
  bp.visualComposition.semanticRelationships = decomposition.relationships
    .slice(0, Math.max(0, entitySpecs.length - 1))
    .map((rel, idx) => ({
      id: `rel-${idx + 1}`,
      from: entitySpecs[idx].id,
      to: entitySpecs[idx + 1].id,
      relationType: "connects",
      label: rel.label,
      directed: true,
    }));

  const clauses = prompt
    .split(/\n+|;\s*|\b(?:and\s+also|followed\s+by|then\s+show)\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 4)
    .slice(0, 6);

  const segments =
    clauses.length >= 2
      ? clauses
      : conceptEntities.length >= 2
        ? conceptEntities
        : [prompt.slice(0, 120)];

  bp.teachingStructure.keyConcepts = [...conceptEntities];
  bp.teachingStructure.sections = segments.map((seg, idx) => ({
    id: `sec-${idx + 1}`,
    title: seg.length > 52 ? `${seg.slice(0, 49)}...` : seg,
    description: seg,
    dependsOn: idx > 0 ? [`sec-${idx}`] : [],
    visualTypes: [assessment.requestedVisualTypes[idx % assessment.requestedVisualTypes.length] || "diagram"],
    requiredElementTypes: [idx === 0 ? primaryType : supportingTypes[0] || primaryType],
    expectedContent: [seg.slice(0, 80)],
    sharedConcepts: entitySpecs.map((e) => e.id),
    expectedTransitions: 2,
    estimatedWorkload: assessment.classification === "VERY_LARGE" ? "medium" : "low",
  }));

  bp.visualComposition.crossSectionConnectors = bp.teachingStructure.sections
    .slice(1)
    .map((s, idx) => ({
      fromSectionId: bp.teachingStructure.sections[idx].id,
      toSectionId: s.id,
    }));

  bp.transformationPlan = entitySpecs.map((el, idx) => ({
    operationId: "highlight",
    operationVersion: "1.0.0",
    stepId: `step-${idx + 1}`,
    targetIds: [el.id],
    inputs: { target: el.id, color: idx === 0 ? "primary" : "accent" },
    preconditions: idx === 0 ? [] : [`${entitySpecs[idx - 1].label} introduced`],
    dependencies: idx === 0 ? [] : [`step-${idx}`],
    expectedStateChanges: [`Highlight and explain ${el.label}`],
    explanation: `Examine ${el.label} and its role within ${bp.understanding.topic}.`,
  }));

  bp.validationRequirements.requiredElementRefs = entitySpecs.map((e) => e.id);
  bp.validationRequirements.semanticInvariants = [...subject.invariants];
  return bp;
}

export class ServerTeachingPlanner {
  /**
   * Plans and validates a MasterTeachingBlueprint on the server.
   * Uses deterministic planning where supported, otherwise delegates blueprint
   * planning to the TeachingProvider with compact spec + Capability Manifest,
   * validating all 5 layers before returning.
   */
  public static async plan(
    request: TeachingRequest,
    provider?: TeachingProvider,
  ): Promise<ServerPlanningResult> {
    const t0 = Date.now();

    // 1. Try deterministic blueprint for supported structured topics
    const det = buildDeterministicMasterBlueprint(request);
    if (det) {
      const val = validateMasterBlueprint(det, {
        expectedTopicPrompt: request.prompt,
        allowBoundedRepair: true,
      });
      if (val.valid && val.blueprint) {
        return {
          success: true,
          blueprint: val.blueprint,
          validation: val,
          source: "deterministic",
          durationMs: Math.max(1, Date.now() - t0),
        };
      }
    }

    // 2. Provider-driven Master Blueprint planning for arbitrary/open-ended concepts
    if (provider && provider.id !== "mock") {
      try {
        const bpPrompt = buildServerBlueprintPrompt(request);
        const resp = await provider.generateTeachingResponse({
          prompt: bpPrompt,
          requestId: `${request.requestId || "plan"}-bp`,
          generationId: request.generationId,
          requestType: "blueprint",
          timeoutMs: request.timeoutMs,
        });
        const candidate =
          (resp as any).blueprint ||
          (typeof resp.message === "string" && resp.message.trim().startsWith("{")
            ? extractJsonFromText(resp.message)
            : null);
        if (candidate) {
          const val = validateMasterBlueprint(candidate, {
            expectedTopicPrompt: request.prompt,
            allowBoundedRepair: true,
          });
          if (val.valid && val.blueprint) {
            return {
              success: true,
              blueprint: val.blueprint,
              validation: val,
              source: "provider",
              durationMs: Math.max(1, Date.now() - t0),
            };
          }
        }
      } catch {
        // Fall through to deterministic structural planner below
      }
    }

    // 3. Deterministic structural fallback blueprint (never fails unvalidated)
    const fallback = buildDeterministicFallbackMasterBlueprint(request);
    const fallbackVal = validateMasterBlueprint(fallback, {
      expectedTopicPrompt: request.prompt,
      allowBoundedRepair: true,
    });
    return {
      success: fallbackVal.valid,
      blueprint: fallbackVal.blueprint || fallback,
      validation: fallbackVal,
      source: "deterministic_fallback",
      durationMs: Math.max(1, Date.now() - t0),
    };
  }
}
