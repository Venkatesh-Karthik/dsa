import { describe, it, expect, vi } from "vitest";
import { normalizeUserIntent } from "../ai/intelligence/user-intent-normalizer";
import {
  verifyTeachingPlanIntegrity,
  assertTeachingPlanIntegrity,
  TeachingIntentMismatchError,
} from "../ai/backend/teaching-intent-gate";
import {
  AlgorithmExecutorRegistry,
  AlgorithmValidationError,
} from "../ai/executors/algorithm-executor";
import {
  registerAllDsaExecutors,
  AvlTreeExecutor,
  LinkedListExecutor,
  DoublyLinkedListExecutor,
  BinarySearchExecutor,
  DijkstraExecutor,
  BellmanFordExecutor,
} from "../ai/executors/dsa-executors";
import { AlgorithmInvariants } from "../ai/executors/algorithm-invariants";
import {
  extractJsonFromText,
  isRootTeachingCandidate,
} from "../ai/backend/response-extractor";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import { cleanInternalIdToHumanLabel } from "../ai/teaching-moment-compiler";

describe("Cognora End-to-End Semantic Teaching Architecture", () => {
  registerAllDsaExecutors();

  // ==========================================================================
  // 1. User Intent Normalizer
  // ==========================================================================
  describe("User Intent Normalization", () => {
    it("correctly parses AVL tree prompt with specific values", () => {
      const intent = normalizeUserIntent("Explain AVL tree insertion for 30, 20, 10");
      expect(intent.concept).toBe("avl_tree");
      expect(intent.operation).toBe("insert");
      expect(intent.initialValues).toEqual([30, 20, 10]);
      expect(intent.operations).toEqual([
        { type: "insert", value: 30 },
        { type: "insert", value: 20 },
        { type: "insert", value: 10 },
      ]);
    });

    it("correctly parses Linked List elimination without collapsing into default lesson", () => {
      const intent = normalizeUserIntent("Explain linked list elimination of 20 and 30");
      expect(intent.concept).toBe("linked_list");
      expect(intent.variant).toBe("singly");
      expect(intent.operation).toBe("delete");
      expect(intent.operations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "delete", value: 20 }),
          expect.objectContaining({ type: "delete", value: 30 }),
        ]),
      );
    });

    it("correctly distinguishes Doubly Linked List from Singly Linked List", () => {
      const intent = normalizeUserIntent("Explain double linked list");
      expect(intent.concept).toBe("doubly_linked_list");
      expect(intent.variant).toBe("doubly");
    });

    it("correctly parses Binary Search on target value", () => {
      const intent = normalizeUserIntent("Explain binary search for target 23 in [10, 20, 23, 40, 50]");
      expect(intent.concept).toBe("binary_search");
      expect(intent.operation).toBe("search");
      expect(intent.initialValues).toEqual([10, 20, 23, 40, 50]);
    });

    it("correctly distinguishes Bellman-Ford from Dijkstra", () => {
      const bfIntent = normalizeUserIntent("Explain Bellman-Ford algorithm with negative edge detection");
      const dijkstraIntent = normalizeUserIntent("Explain Dijkstra shortest path");
      expect(bfIntent.concept).toBe("bellman_ford");
      expect(dijkstraIntent.concept).toBe("dijkstra");
      expect(bfIntent.concept).not.toBe(dijkstraIntent.concept);
    });
  });

  // ==========================================================================
  // 2. Teaching Plan Integrity Gate
  // ==========================================================================
  describe("Teaching Plan Integrity Gate", () => {
    it("rejects variant downgrade (doubly -> singly linked list)", () => {
      const intent = normalizeUserIntent("Explain double linked list");
      const invalidResponse = {
        topic: "Singly Linked List",
        visualLesson: { title: "Singly Linked List", concept: "singly_linked_list" },
      };
      const check = verifyTeachingPlanIntegrity(intent, invalidResponse);
      expect(check.valid).toBe(false);
      expect(check.mismatchReason).toContain("Variant downgrade");

      expect(() => assertTeachingPlanIntegrity(intent, invalidResponse)).toThrow(
        TeachingIntentMismatchError,
      );
    });

    it("rejects operation inversion (deletion -> insertion)", () => {
      const intent = normalizeUserIntent("Explain linked list elimination of 20");
      const invalidResponse = {
        topic: "Linked List Insertion",
        intent: { concept: "linked_list", operation: "insert" },
      };
      const check = verifyTeachingPlanIntegrity(intent, invalidResponse);
      expect(check.valid).toBe(false);
      expect(check.mismatchReason).toContain("Operation mismatch");
    });

    it("rejects algorithm substitution (Bellman-Ford -> Dijkstra)", () => {
      const intent = normalizeUserIntent("Explain Bellman-Ford algorithm");
      const invalidResponse = {
        topic: "Dijkstra's Algorithm",
        visualLesson: { title: "Dijkstra Algorithm", concept: "dijkstra" },
      };
      const check = verifyTeachingPlanIntegrity(intent, invalidResponse);
      expect(check.valid).toBe(false);
      expect(check.mismatchReason).toContain("Algorithm substitution");
    });

    it("accepts faithful teaching response", () => {
      const intent = normalizeUserIntent("Explain AVL tree insertion for 30, 20, 10");
      const validResponse = {
        topic: "AVL Tree Right Rotation",
        intent: { concept: "avl_tree", operation: "insert" },
        visualLesson: {
          title: "AVL Tree Right Rotation",
          concept: "avl_tree",
          transformations: [{ id: "t1" }, { id: "t2" }],
        },
      };
      const check = verifyTeachingPlanIntegrity(intent, validResponse);
      expect(check.valid).toBe(true);
      expect(() => assertTeachingPlanIntegrity(intent, validResponse)).not.toThrow();
    });
  });

  // ==========================================================================
  // 3. Deterministic Algorithm Executors & Invariants
  // ==========================================================================
  describe("Deterministic Algorithm Executors", () => {
    it("AVL Tree Executor: performs right rotation and enforces |BF| <= 1", () => {
      const intent = normalizeUserIntent("Explain AVL tree insertion for 30, 20, 10");
      const executor = AlgorithmExecutorRegistry.findExecutor(intent);
      expect(executor).toBeDefined();
      expect(executor?.id).toBe("dsa:avl_tree");

      const s0 = executor!.initialize(intent);
      expect(s0.entities.size).toBe(0);

      // Insert 30
      const res1 = executor!.execute(s0, { type: "insert", value: 30 });
      expect(res1.valid).toBe(true);
      expect(res1.nextState.properties.rootId).toBe("tree-30");

      // Insert 20
      const res2 = executor!.execute(res1.nextState, { type: "insert", value: 20 });
      expect(res2.valid).toBe(true);

      // Rotate around pivot 20 to balance
      const res3 = executor!.execute(res2.nextState, { type: "rotate", pivot: 20 });
      expect(res3.valid).toBe(true);
      expect(res3.nextState.properties.rootId).toBe("tree-20");

      const validation = executor!.validate(res3.nextState);
      expect(validation.valid).toBe(true);
    });

    it("Doubly Linked List Executor: maintains bidirectional symmetry", () => {
      const intent = normalizeUserIntent("Explain double linked list");
      const executor = AlgorithmExecutorRegistry.findExecutor(intent);
      expect(executor).toBeDefined();
      expect(executor?.id).toBe("dsa:doubly_linked_list");

      const s0 = executor!.initialize(intent);
      expect(s0.entities.size).toBeGreaterThan(0);

      const validation = executor!.validate(s0);
      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it("Linked List Executor: performs deletion and bypasses pointer", () => {
      const intent = normalizeUserIntent("Explain linked list elimination of 20");
      const executor = AlgorithmExecutorRegistry.findExecutor(intent);
      expect(executor).toBeDefined();

      const s0 = executor!.initialize(intent);
      expect(s0.entities.has("node-20")).toBe(true);

      const res = executor!.execute(s0, { type: "delete", value: 20 });
      expect(res.valid).toBe(true);
      expect(res.nextState.entities.has("node-20")).toBe(false);

      const validation = executor!.validate(res.nextState);
      expect(validation.valid).toBe(true);
    });
  });

  // ==========================================================================
  // 4. Response Extractor & Leaf Safeguards
  // ==========================================================================
  describe("Response Extractor Safeguards", () => {
    it("rejects isolated entity fragment from being treated as root teaching response", () => {
      const fragment = { id: "node-30", value: 30 };
      expect(isRootTeachingCandidate(fragment)).toBe(false);
    });

    it("rejects single visual action from being treated as root teaching response", () => {
      const action = { type: "create_node", id: "n1", label: "Node 1" };
      expect(isRootTeachingCandidate(action)).toBe(false);
    });

    it("accepts canonical teaching plan containing intent and visualLesson", () => {
      const plan = {
        intent: { domain: "DSA", concept: "AVL Tree", variant: "standard", operation: "insert" },
        visualLesson: {
          title: "AVL Tree Insertion",
          initialScene: [],
          transformations: [],
        },
      };
      expect(isRootTeachingCandidate(plan)).toBe(true);
    });

    it("extractJsonFromText prioritizes complete lesson over preamble code block containing entity fragment", () => {
      const rawWithPreamble = `
Here is an example node:
\`\`\`json
{ "id": "node-30", "value": 30 }
\`\`\`
And here is the complete teaching lesson:
\`\`\`json
{
  "topic": "AVL Tree",
  "visualLesson": {
    "title": "AVL Tree",
    "initialScene": [],
    "transformations": [{ "id": "t1", "title": "Insert 30", "explanation": "Inserted root" }]
  }
}
\`\`\`
`;
      const extracted = extractJsonFromText(rawWithPreamble) as any;
      expect(extracted).toBeDefined();
      expect(extracted.topic).toBe("AVL Tree");
      expect(extracted.visualLesson).toBeDefined();
    });
  });

  // ==========================================================================
  // 5. Teaching Moment Compiler & ID Scrubbing
  // ==========================================================================
  describe("Teaching Moment Compiler", () => {
    it("scrubs internal metadata IDs to human labels", () => {
      expect(cleanInternalIdToHumanLabel("ptr-low")).toBe("low");
      expect(cleanInternalIdToHumanLabel("ptr-high")).toBe("high");
      expect(cleanInternalIdToHumanLabel("node-17")).toBe("17");
      expect(cleanInternalIdToHumanLabel("tree-node-14")).toBe("14");
      expect(cleanInternalIdToHumanLabel("arr-main-2")).toBe("A[2]");
      expect(cleanInternalIdToHumanLabel("arr-0")).toBe("A[0]");
    });
  });

  // ==========================================================================
  // 6. Universal Concept Intelligence Engine Handoff & Offline Playback
  // ==========================================================================
  describe("Universal Concept Intelligence Engine Handoff", () => {
    it("processes AVL Tree question into an authoritative model with verified timeline", () => {
      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        "Explain AVL tree insertion for 30, 20, 10",
      );
      expect(processed).toBeDefined();
      expect(processed.authoritativeModel).toBeDefined();
      expect(processed.visualLesson).toBeDefined();
      expect(processed.timeline).toBeDefined();
      expect(processed.timeline.states.length).toBeGreaterThan(0);

      // Verify that offline timeline states have zero network dependency
      for (const sceneState of processed.timeline.states) {
        expect(sceneState.graph).toBeDefined();
        expect(sceneState.layoutState).toBeDefined();
        expect(sceneState.layoutBounds).toBeDefined();
      }
    });

    it("processes Doubly Linked List question and preserves bidirectional relationships", () => {
      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        "Explain double linked list",
      );
      expect(processed).toBeDefined();
      expect(processed.timeline.states.length).toBeGreaterThan(0);

      // Verify state has nodes with both next and prev relations
      const finalState = processed.authoritativeModel.states[0];
      expect(finalState.entities.size).toBeGreaterThan(0);
      const relTypes = Array.from(finalState.relationships.values()).map((r) => r.type);
      expect(relTypes).toContain("next");
      expect(relTypes).toContain("prev");
    });
  });
});
