/**
 * @file intent-pipeline-integrity.test.ts
 * Rigorous End-to-End Integrity Verification for SMART ZERO:
 * 1. Prompt context isolation & anti-bleed (no stale context poisoning new requests).
 * 2. 6-step linked-list insertion with strictly verified titles, explanations, and glimpse callouts (no "found" wording).
 * 3. Binary Search execution & intent fidelity (sorted array, pointers, halving rationale, no linked list nodes).
 * 4. TeachingIntent Gate verification (rejects concept/structure mismatches).
 */

import { describe, it, expect } from "vitest";
import {
  normalizeUserIntent,
  type NormalizedUserIntent,
} from "../ai/intelligence/user-intent-normalizer";
import { understandQuestion } from "../ai/question-understanding";
import { verifyTeachingPlanIntegrity } from "../ai/backend/teaching-intent-gate";
import { OrderedOperationEngine } from "../ai/ordered-operation-engine";
import { deriveCompactGlimpse } from "../components/glimpse-extractor";

describe("SMART ZERO End-to-End Teaching Pipeline Integrity", () => {
  // =========================================================================
  // 1. Context Bleed & Intent Normalization Isolation
  // =========================================================================
  describe("Context Bleed Immunity & Intent Isolation", () => {
    it("isolates 'Explain Binary Search step by step' even if context header is attached", () => {
      const contaminatedPrompt = `[COGNORA_CONTEXT]
Prior lesson was on Singly Linked List insertion: 10 -> 40 -> 60, inserting 25.
[LEARNER_QUESTION]
Explain Binary Search step by step.`;

      const intent = normalizeUserIntent(contaminatedPrompt);
      expect(intent.concept).toBe("binary_search");
      expect(intent.variant).toBe("sorted_array");
      expect(intent.concept).not.toBe("linked_list");
    });

    it("parses clean Binary Search prompt without context", () => {
      const prompt = "Explain Binary Search step by step.";
      const intent = normalizeUserIntent(prompt);
      expect(intent.concept).toBe("binary_search");
      expect(intent.variant).toBe("sorted_array");

      const understanding = understandQuestion(prompt);
      expect(understanding.concept).toBe("Binary Search");
    });

    it("extracts linked list insertion with target value 25 and baseline [10, 40, 60]", () => {
      const prompt = "insert 25 into linked list 10 -> 40 -> 60";
      const intent = normalizeUserIntent(prompt);

      expect(intent.concept).toBe("linked_list");
      expect(intent.variant).toBe("singly");
      expect(intent.operation).toBe("insert");
      expect(intent.operations.length).toBeGreaterThan(0);
      expect(intent.operations[0].value).toBe(25);
      expect(intent.initialValues).toEqual([10, 40, 60]);

      const understanding = understandQuestion(prompt);
      expect(understanding.concept).toBe("Linked List");
      expect(understanding.requestedOperation).toBe("insert");
    });

    it("does not pollute 'explain Dijkstra Algorithm' with prior array or search context", () => {
      const dijkstraPrompt = "explain Dijkstra Algorithm";
      const intent = normalizeUserIntent(dijkstraPrompt);

      expect(intent.concept).toBe("dijkstra");
      expect(intent.variant).toBe("weighted_graph");

      const understanding = understandQuestion(dijkstraPrompt);
      expect(understanding.concept).toBe("Dijkstra's Algorithm");
    });
  });

  // =========================================================================
  // 2. 6-Step Linked List Insertion Verification
  // =========================================================================
  describe("6-Step Linked List Insertion Semantics", () => {
    it("synthesizes exactly 6 discrete states for inserting 25 into 10 -> 40 -> 60", () => {
      const steps = OrderedOperationEngine.synthesizeOrderedSteps(
        "linked_list",
        [{ op: "insert", value: 25, order: 1 }],
        [10, 40, 60],
        "insert 25 into linked list 10 -> 40 -> 60",
      );

      expect(steps).toBeDefined();
      expect(steps.length).toBe(6);

      // Step 1: Initial State
      expect(steps[0].title).toMatch(/Initial Linked List/i);
      expect(steps[0].explanation).toContain("10, 40, 60");

      // Step 2: Locate Insertion Point
      expect(steps[1].title).toMatch(/Locate Insertion Point/i);
      expect(steps[1].explanation).toMatch(/predecessor.*10.*successor.*40/i);

      // Step 3: Allocate Node 25
      expect(steps[2].title).toMatch(/Allocate Node 25/i);
      expect(steps[2].explanation).toMatch(/allocated in memory/i);

      // Step 4: Link 25 -> 40 (Successor)
      expect(steps[3].title).toMatch(/Link.*Successor|25 -> 40/i);
      expect(steps[3].explanation).toMatch(/25\.next = 40|successor/i);

      // Step 5: Rewire Predecessor 10 -> 25
      expect(steps[4].title).toMatch(/Rewire Predecessor: 10\.next = 25/i);
      expect(steps[4].explanation).toMatch(/predecessor.*10.*25/i);
      expect(steps[4].explanation).not.toContain("found");

      // Step 6: Verify Final State
      expect(steps[5].title).toMatch(/Verify Final State|10 -> 25 -> 40 -> 60/i);
      expect(steps[5].explanation).toContain("10 -> 25 -> 40 -> 60");
    });

    it("guarantees callout glimpse for step 5 never displays 'highlighted as found'", () => {
      const steps = OrderedOperationEngine.synthesizeOrderedSteps(
        "linked_list",
        [{ op: "insert", value: 25, order: 1 }],
        [10, 40, 60],
        "insert 25 into linked list 10 -> 40 -> 60",
      );

      const step5 = steps[4];

      // Test compact glimpse derivation
      const glimpse = deriveCompactGlimpse({
        title: step5.title,
        whatChanged: "'25' inserted into structure.",
        explanation: step5.explanation,
      });

      expect(glimpse.glimpse).not.toMatch(/found/i);
      expect(glimpse.glimpse).not.toMatch(/'25' highlighted as found/i);
      expect(glimpse.glimpse.length).toBeGreaterThan(10);
    });
  });

  // =========================================================================
  // 3. Binary Search Step-by-Step Verification
  // =========================================================================
  describe("Binary Search Execution Fidelity", () => {
    it("synthesizes deterministic binary search with pointers and zero linked list nodes", () => {
      const steps = OrderedOperationEngine.synthesizeOrderedSteps(
        "binary_search",
        [{ op: "search", value: 42, order: 1 }],
        [3, 8, 12, 17, 23, 31, 42, 56, 67],
        "Explain Binary Search step by step",
      );

      expect(steps.length).toBeGreaterThanOrEqual(3);

      // Verify all actions across all steps never touch LinkedListNode
      for (const step of steps) {
        if (step.actions) {
          for (const action of step.actions) {
            if ("entity" in action && action.entity) {
              expect(action.entity.primitiveType).not.toBe("LinkedListNode");
            }
          }
        }
      }

      // Check step titles and explanations have binary search concepts
      const allTitles = steps.map((s) => s.title).join(" ");
      const allExps = steps.map((s) => s.explanation).join(" ");

      expect(allTitles).toMatch(/Initial|Mid|Range|Found/i);
      expect(allExps).toMatch(/low|high|mid|halv|target|search range/i);

      // Verify final step finds target 42
      const finalStep = steps[steps.length - 1];
      expect(finalStep.title).toMatch(/Target 42 Found|Found Target 42|Target Found/i);
    });
  });

  // =========================================================================
  // 4. TeachingIntent Gate Integrity
  // =========================================================================
  describe("TeachingIntent Gate Integrity Checks", () => {
    it("rejects proposal when user asked for binary_search but proposal returned linked list nodes", () => {
      const intent: NormalizedUserIntent = {
        domain: "dsa",
        concept: "binary_search",
        variant: "sorted_array",
        operation: "search",
        initialValues: [3, 8, 12, 17, 23, 31, 42, 56, 67],
        operations: [{ type: "search", value: 42 }],
        mode: "step_by_step",
        rawPrompt: "Explain Binary Search step by step",
      };

      const invalidProposal = {
        title: "Binary Search",
        concept: "binary_search",
        explanation_steps: [
          {
            title: "Linked list first Baseline",
            explanation: "Initial state of the linked list.",
            actions: [
              {
                type: "create" as const,
                entity: {
                  id: "node_1",
                  primitiveType: "LinkedListNode",
                  value: 10,
                },
              },
            ],
          },
        ],
      };

      const result = verifyTeachingPlanIntegrity(intent, invalidProposal);
      expect(result.valid).toBe(false);
      expect(result.mismatchReason).toMatch(/binary_search.*linked.*list|linked list/i);
    });

    it("accepts proposal that matches intent structure and concept", () => {
      const intent: NormalizedUserIntent = {
        domain: "dsa",
        concept: "binary_search",
        variant: "sorted_array",
        operation: "search",
        initialValues: [3, 8, 12, 17, 23, 31, 42, 56, 67],
        operations: [{ type: "search", value: 42 }],
        mode: "step_by_step",
        rawPrompt: "Explain Binary Search step by step",
      };

      const validProposal = {
        title: "Binary Search on Sorted Array",
        concept: "binary_search",
        explanation_steps: [
          {
            title: "Initial Sorted Array",
            explanation: "Sorted array ready for binary search.",
            actions: [
              {
                type: "create" as const,
                entity: {
                  id: "cell_0",
                  primitiveType: "ArrayCell",
                  value: 3,
                },
              },
            ],
          },
        ],
      };

      const result = verifyTeachingPlanIntegrity(intent, validProposal);
      expect(result.valid).toBe(true);
      expect(result.mismatchReason).toBeUndefined();
    });
  });
});
