import { describe, it, expect } from "vitest";
import { normalizeUserIntent } from "../ai/intelligence/user-intent-normalizer";
import {
  verifyTeachingPlanIntegrity,
  assertTeachingPlanIntegrity,
  TeachingIntentMismatchError,
} from "../ai/backend/teaching-intent-gate";

describe("User Intent Normalizer & Teaching Plan Integrity Gate", () => {
  it("correctly extracts singly linked list deletion intent", () => {
    const prompt =
      "Explain how deletion works in a singly linked list. Start with 10 → 20 → 30 → 40 → 50. Delete 20 and then delete 30 step by step. Show how next pointers change after each deletion.";
    const intent = normalizeUserIntent(prompt);

    expect(intent.concept).toBe("linked_list");
    expect(intent.variant).toBe("singly");
    expect(intent.operation).toBe("delete");
    expect(intent.initialValues).toEqual([10, 20, 30, 40, 50]);
    expect(intent.mode).toBe("step_by_step");
    expect(intent.visualRequirement).toBe("pointer_changes");
    expect(intent.operations.length).toBeGreaterThanOrEqual(2);
    expect(intent.operations[0].value).toBe(20);
    expect(intent.operations[1].value).toBe(30);
  });

  it("correctly extracts doubly linked list insertion intent", () => {
    const prompt = "Explain double linked list insertion.";
    const intent = normalizeUserIntent(prompt);

    expect(intent.concept).toBe("doubly_linked_list");
    expect(intent.variant).toBe("doubly");
    expect(intent.operation).toBe("insert");
  });

  it("correctly extracts AVL insertion intent with multiple numbers", () => {
    const prompt =
      "Explain AVL insertion. Insert 30, 20, 10 step by step and explain why the rotation happens.";
    const intent = normalizeUserIntent(prompt);

    expect(intent.concept).toBe("avl_tree");
    expect(intent.variant).toBe("avl");
    expect(intent.operation).toBe("insert");
    expect(intent.initialValues).toEqual([30, 20, 10]);
    expect(intent.mode).toBe("step_by_step");
  });

  it("correctly extracts binary search with array bounds", () => {
    const prompt =
      "Explain binary search on [2,5,8,12,17,23,31,42] searching for 23 step by step.";
    const intent = normalizeUserIntent(prompt);

    expect(intent.concept).toBe("binary_search");
    expect(intent.initialValues).toEqual([2, 5, 8, 12, 17, 23, 31, 42]);
    expect(intent.operations[0].value).toBe(23);
  });

  it("rejects when user asks for Doubly Linked List but AI returns Singly Linked List", () => {
    const intent = normalizeUserIntent("Explain doubly linked list insertion.");
    const invalidAiResponse = {
      topic: "Singly Linked List",
      visualLesson: {
        title: "Linked List Insertion",
        concept: "linked_list",
        domain: "singly",
        initialScene: [{ type: "create_linked_list", variant: "singly" }],
        transformations: [{ id: "t-1", title: "Insert Node" }],
      },
    };

    const result = verifyTeachingPlanIntegrity(intent, invalidAiResponse);
    expect(result.valid).toBe(false);
    expect(result.mismatchReason).toContain("Doubly Linked List");

    expect(() =>
      assertTeachingPlanIntegrity(intent, invalidAiResponse),
    ).toThrow(TeachingIntentMismatchError);
  });

  it("rejects when user asks for Deletion but AI returns pure Insertion without deletion", () => {
    const intent = normalizeUserIntent(
      "Explain linked list deletion. Start with 10 -> 20 -> 30. Delete 20.",
    );
    const invalidAiResponse = {
      topic: "Linked List",
      visualLesson: {
        title: "Linked List Building",
        concept: "linked_list",
        domain: "singly",
        transformations: [
          { id: "t-1", title: "Insert 10", operations: [{ type: "insert" }] },
          { id: "t-2", title: "Insert 20", operations: [{ type: "insert" }] },
        ],
      },
    };

    const result = verifyTeachingPlanIntegrity(intent, invalidAiResponse);
    expect(result.valid).toBe(false);
    expect(result.mismatchReason).toContain("Deletion lesson");
  });

  it("passes when AI response faithfully matches requested intent", () => {
    const intent = normalizeUserIntent("Explain AVL tree insertion.");
    const validAiResponse = {
      topic: "AVL Tree",
      visualLesson: {
        title: "AVL Tree Insertion",
        concept: "avl_tree",
        domain: "avl",
        transformations: [
          { id: "t-1", title: "Insert 30", operations: [{ type: "insert" }] },
          { id: "t-2", title: "Rotate", operations: [{ type: "rotate" }] },
        ],
      },
    };

    const result = verifyTeachingPlanIntegrity(intent, validAiResponse);
    expect(result.valid).toBe(true);
  });
});
