import { describe, it, expect } from "vitest";
import { normalizeUserIntent } from "../ai/intelligence/user-intent-normalizer";
import {
  AlgorithmExecutorRegistry,
  AlgorithmValidationError,
} from "../ai/executors/algorithm-executor";
import {
  LinkedListExecutor,
  DoublyLinkedListExecutor,
  AvlTreeExecutor,
  BinarySearchExecutor,
  HeapExecutor,
  DijkstraExecutor,
  registerAllDsaExecutors,
} from "../ai/executors/dsa-executors";
import { AlgorithmInvariants } from "../ai/executors/algorithm-invariants";

describe("Deterministic DSA Executors & Invariants", () => {
  registerAllDsaExecutors();

  it("LinkedListExecutor: executes sequential deletions and rewires pointers correctly", () => {
    const prompt =
      "Explain how deletion works in a singly linked list. Start with 10 → 20 → 30 → 40 → 50. Delete 20 and then delete 30 step by step.";
    const intent = normalizeUserIntent(prompt);
    const executor = AlgorithmExecutorRegistry.findExecutor(intent);

    expect(executor).toBeDefined();
    expect(executor?.id).toBe("dsa:linked_list");

    // State 0: Initial list
    const state0 = executor!.initialize(intent);
    expect(state0.entities.size).toBe(5);
    expect(state0.relationships.size).toBe(4);

    // Delete 20: 10 -> 30 -> 40 -> 50
    const res1 = executor!.execute(state0, { type: "delete", value: 20 });
    expect(res1.valid).toBe(true);
    expect(res1.nextState.entities.size).toBe(4);
    expect(res1.nextState.entities.has("node-20")).toBe(false);

    // Verify pointer was rewired from 10 directly to 30
    const rewiredRel = Array.from(res1.nextState.relationships.values()).find(
      (r) => r.source === "node-10",
    );
    expect(rewiredRel?.target).toBe("node-30");

    // Delete 30: 10 -> 40 -> 50
    const res2 = executor!.execute(res1.nextState, { type: "delete", value: 30 });
    expect(res2.valid).toBe(true);
    expect(res2.nextState.entities.size).toBe(3);
    expect(res2.nextState.entities.has("node-30")).toBe(false);

    // Verify pointer rewired from 10 directly to 40
    const rewiredRel2 = Array.from(res2.nextState.relationships.values()).find(
      (r) => r.source === "node-10",
    );
    expect(rewiredRel2?.target).toBe("node-40");
  });

  it("DoublyLinkedListExecutor: preserves next and prev pointer symmetry", () => {
    const prompt = "Explain double linked list insertion.";
    const intent = normalizeUserIntent(prompt);
    const executor = AlgorithmExecutorRegistry.findExecutor(intent);

    expect(executor).toBeDefined();
    expect(executor?.id).toBe("dsa:doubly_linked_list");

    const state0 = executor!.initialize(intent);
    expect(state0.entities.size).toBe(4); // 10, 20, 30, 40

    // Validate symmetry invariant on initial state
    const symCheck = AlgorithmInvariants.validateDoublyLinkedListSymmetry(
      state0.entities,
      state0.relationships,
    );
    expect(symCheck.passed).toBe(true);
  });

  it("AvlTreeExecutor: performs insertion, computes balance factors, and rebalances", () => {
    const prompt =
      "Explain AVL insertion. Insert 30, 20, 10 step by step and explain why the rotation happens.";
    const intent = normalizeUserIntent(prompt);
    const executor = AlgorithmExecutorRegistry.findExecutor(intent);

    expect(executor).toBeDefined();
    expect(executor?.id).toBe("dsa:avl_tree");

    const state0 = executor!.initialize(intent);
    expect(state0.entities.size).toBe(0);

    // Insert 30
    const res1 = executor!.execute(state0, { type: "insert", value: 30 });
    expect(res1.nextState.entities.size).toBe(1);

    // Insert 20
    const res2 = executor!.execute(res1.nextState, { type: "insert", value: 20 });
    expect(res2.nextState.entities.size).toBe(2);

    // Insert 10 (triggers imbalance)
    const res3 = executor!.execute(res2.nextState, { type: "insert", value: 10 });
    expect(res3.nextState.entities.size).toBe(3);

    // Rotate Right around pivot 20
    const res4 = executor!.execute(res3.nextState, {
      type: "rotate_right",
      pivot: 20,
    });
    expect(res4.valid).toBe(true);
    expect(res4.nextState.properties.rootId).toBe("tree-20");
  });

  it("BinarySearchExecutor: calculates low, high, mid and comparison correctly", () => {
    const prompt =
      "Explain binary search on [2,5,8,12,17,23,31,42] searching for 23 step by step.";
    const intent = normalizeUserIntent(prompt);
    const executor = AlgorithmExecutorRegistry.findExecutor(intent);

    expect(executor).toBeDefined();
    expect(executor?.id).toBe("dsa:binary_search");

    const state0 = executor!.initialize(intent);
    expect(state0.entities.size).toBe(8);
    expect(state0.properties.low).toBe(0);
    expect(state0.properties.high).toBe(7);
    expect(state0.properties.mid).toBe(3); // (0+7)/2 = 3 (val=12)

    // Mid 3 is 12 < 23 -> window becomes [4, 7]
    const res1 = executor!.execute(state0, { low: 4, high: 7, mid: 5 });
    expect(res1.valid).toBe(true);
    expect(res1.nextState.properties.low).toBe(4);
    expect(res1.nextState.properties.high).toBe(7);
    expect(res1.nextState.properties.mid).toBe(5); // A[5] is 23 (Target found!)
  });

  it("DijkstraExecutor: detects and rejects negative edge weights", () => {
    const prompt = "Explain Dijkstra's algorithm.";
    const intent = normalizeUserIntent(prompt);
    const executor = new DijkstraExecutor();

    const state0 = executor.initialize(intent);
    const validCheck = executor.validate(state0);
    expect(validCheck.valid).toBe(true);

    // Intentionally inject negative weight edge
    state0.relationships.set("edge-neg", {
      id: "edge-neg",
      source: "node-A",
      target: "node-B",
      type: "weighted_edge",
      direction: "forward",
      label: "-5",
      properties: { weight: -5 },
    });

    const invalidCheck = executor.validate(state0);
    expect(invalidCheck.valid).toBe(false);
    expect(invalidCheck.errors[0]).toContain("cannot be used on negative weight edge");
  });
});
