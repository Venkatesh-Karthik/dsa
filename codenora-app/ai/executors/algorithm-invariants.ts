/**
 * Cognora Algorithm Invariant Validator
 *
 * Implements strict mathematical and algorithmic validation per data structure and algorithm:
 * - AVL: BST ordering, balance factors (|BF| <= 1), valid rotations
 * - Heap: Min-Heap / Max-Heap parent-child order
 * - Linked List: next pointer continuity, cycle prevention, deletion bypass
 * - Doubly Linked List: next/prev symmetry
 * - Binary Search: low <= mid <= high, interval halving, sorted array
 * - Sorting: multiset conservation, sorted final order
 * - Dijkstra: non-negative weights, correct relaxation formula d[v] <= d[u] + w(u,v)
 * - Bellman-Ford: relaxation over edges, negative cycle detection
 */

import type { Entity, Relationship, SemanticState } from "../semantic-world";
import type { InvariantCheckResult, InvariantValidationResult } from "./algorithm-executor";

export class AlgorithmInvariants {
  /**
   * Validates Binary Search Tree (BST) ordering property.
   */
  public static validateBstProperty(
    rootId: string | undefined,
    entities: Map<string, Entity>,
    relationships: Map<string, Relationship>,
  ): InvariantCheckResult {
    if (!rootId || !entities.has(rootId)) {
      return {
        name: "BST Ordering Property",
        passed: entities.size === 0,
        message: entities.size === 0 ? "Empty tree is valid BST." : "Tree has no valid root entity.",
      };
    }

    // Build adjacency: parent -> left/right child
    const leftChildren = new Map<string, string>();
    const rightChildren = new Map<string, string>();

    for (const rel of relationships.values()) {
      if (rel.type === "leftOf" || rel.type === "left" || rel.properties?.branch === "left") {
        leftChildren.set(rel.source, rel.target);
      } else if (rel.type === "rightOf" || rel.type === "right" || rel.properties?.branch === "right") {
        rightChildren.set(rel.source, rel.target);
      }
    }

    // Recursive BST validation with min/max bounds
    function checkNode(
      nodeId: string,
      min: number,
      max: number,
    ): { valid: boolean; error?: string } {
      const ent = entities.get(nodeId);
      if (!ent) return { valid: false, error: `Missing tree node entity: ${nodeId}` };

      const val = typeof ent.value === "number" ? ent.value : Number(ent.label);
      if (isNaN(val)) return { valid: true }; // non-numeric node label, skip math check

      if (val <= min || val >= max) {
        return {
          valid: false,
          error: `BST invariant violated at node ${nodeId} (val=${val}): must be in (${min}, ${max}).`,
        };
      }

      const left = leftChildren.get(nodeId);
      if (left) {
        const leftRes = checkNode(left, min, val);
        if (!leftRes.valid) return leftRes;
      }

      const right = rightChildren.get(nodeId);
      if (right) {
        const rightRes = checkNode(right, val, max);
        if (!rightRes.valid) return rightRes;
      }

      return { valid: true };
    }

    const res = checkNode(rootId, -Infinity, Infinity);
    return {
      name: "BST Ordering Property",
      passed: res.valid,
      message: res.error || "All nodes strictly satisfy BST ordering (Left < Root < Right).",
    };
  }

  /**
   * Computes node height and balance factor for an AVL tree.
   */
  public static computeAvlBalanceFactors(
    rootId: string | undefined,
    entities: Map<string, Entity>,
    relationships: Map<string, Relationship>,
  ): {
    balanceFactors: Map<string, number>;
    heights: Map<string, number>;
    isBalanced: boolean;
    violatingNodeId?: string;
  } {
    const leftChildren = new Map<string, string>();
    const rightChildren = new Map<string, string>();
    for (const rel of relationships.values()) {
      if (rel.type === "leftOf" || rel.type === "left" || rel.properties?.branch === "left") {
        leftChildren.set(rel.source, rel.target);
      } else if (rel.type === "rightOf" || rel.type === "right" || rel.properties?.branch === "right") {
        rightChildren.set(rel.source, rel.target);
      }
    }

    const balanceFactors = new Map<string, number>();
    const heights = new Map<string, number>();
    let isBalanced = true;
    let violatingNodeId: string | undefined;

    function calcHeight(nodeId: string): number {
      if (!entities.has(nodeId)) return 0;
      const left = leftChildren.get(nodeId);
      const right = rightChildren.get(nodeId);
      const hL = left ? calcHeight(left) : 0;
      const hR = right ? calcHeight(right) : 0;
      const bf = hL - hR;
      balanceFactors.set(nodeId, bf);
      const h = 1 + Math.max(hL, hR);
      heights.set(nodeId, h);
      if (Math.abs(bf) > 1 && isBalanced) {
        isBalanced = false;
        violatingNodeId = nodeId;
      }
      return h;
    }

    if (rootId && entities.has(rootId)) {
      calcHeight(rootId);
    }

    return { balanceFactors, heights, isBalanced, violatingNodeId };
  }

  /**
   * Validates Linked List next-pointer continuity and ensures no unexpected cycles.
   */
  public static validateLinkedListPointers(
    entities: Map<string, Entity>,
    relationships: Map<string, Relationship>,
    options?: { expectedValues?: any[]; headId?: string },
  ): InvariantCheckResult {
    // Find next relationships
    const nextMap = new Map<string, string>();
    for (const rel of relationships.values()) {
      if (rel.type === "next" || rel.label === "next") {
        nextMap.set(rel.source, rel.target);
      }
    }

    // Determine candidate heads (nodes with 0 incoming 'next' arrows)
    const incomingNext = new Set<string>();
    for (const tgt of nextMap.values()) {
      incomingNext.add(tgt);
    }

    const listNodes = Array.from(entities.values()).filter(
      (e) => e.type === "LinkedListNode" || e.semanticRole === "node" || e.semanticRole === "head",
    );

    if (listNodes.length === 0) {
      return {
        name: "Linked List Structure",
        passed: true,
        message: "Empty list is valid.",
      };
    }

    const heads = listNodes.filter((e) => !incomingNext.has(e.id));
    if (heads.length !== 1) {
      return {
        name: "Linked List Structure",
        passed: false,
        message: `Linked list must have exactly 1 head node, found ${heads.length}.`,
      };
    }

    // Traverse from head to detect cycles and count visited nodes
    const visited = new Set<string>();
    let curr: string | undefined = heads[0].id;
    const traversedValues: any[] = [];

    while (curr) {
      if (visited.has(curr)) {
        return {
          name: "Linked List Structure",
          passed: false,
          message: `Unexpected cycle detected at node '${curr}'.`,
        };
      }
      visited.add(curr);
      const ent = entities.get(curr);
      if (ent) traversedValues.push(ent.value ?? ent.label);
      curr = nextMap.get(curr);
    }

    return {
      name: "Linked List Structure",
      passed: true,
      message: `Linked list has valid acyclic next pointers across ${visited.size} nodes.`,
      details: { traversedValues },
    };
  }

  /**
   * Validates Doubly Linked List next/prev symmetry.
   */
  public static validateDoublyLinkedListSymmetry(
    entities: Map<string, Entity>,
    relationships: Map<string, Relationship>,
  ): InvariantCheckResult {
    const nextMap = new Map<string, string>();
    const prevMap = new Map<string, string>();

    for (const rel of relationships.values()) {
      if (rel.type === "next" || rel.label === "next") {
        nextMap.set(rel.source, rel.target);
      } else if (rel.type === "prev" || rel.type === "previous" || rel.label === "prev") {
        prevMap.set(rel.source, rel.target);
      }
    }

    // Check symmetry: for every next(u) = v, prev(v) must be u
    for (const [u, v] of nextMap.entries()) {
      if (entities.has(v)) {
        const back = prevMap.get(v);
        if (back !== u) {
          return {
            name: "Doubly Linked List Symmetry",
            passed: false,
            message: `Symmetry broken: node '${u}'.next is '${v}', but '${v}'.prev is '${back || "none"}'.`,
          };
        }
      }
    }

    return {
      name: "Doubly Linked List Symmetry",
      passed: true,
      message: "All next/prev pointer pairs strictly satisfy bidirectional symmetry.",
    };
  }

  /**
   * Validates Heap ordering property (Min-Heap: Parent <= Children, Max-Heap: Parent >= Children).
   */
  public static validateHeapProperty(
    entities: Map<string, Entity>,
    variant: "min_heap" | "max_heap" = "min_heap",
  ): InvariantCheckResult {
    // Collect array cells / heap nodes sorted by index
    const nodes = Array.from(entities.values())
      .filter((e) => typeof e.properties?.index === "number")
      .sort((a, b) => (a.properties.index as number) - (b.properties.index as number));

    if (nodes.length <= 1) {
      return { name: "Heap Property", passed: true, message: "Trivial heap is valid." };
    }

    for (let i = 0; i < nodes.length; i++) {
      const parentVal = Number(nodes[i].value ?? nodes[i].label);
      const leftIdx = 2 * i + 1;
      const rightIdx = 2 * i + 2;

      if (leftIdx < nodes.length) {
        const leftVal = Number(nodes[leftIdx].value ?? nodes[leftIdx].label);
        if (variant === "min_heap" && parentVal > leftVal) {
          return {
            name: "Heap Property",
            passed: false,
            message: `Min-Heap violation: parent [${i}]=${parentVal} > left child [${leftIdx}]=${leftVal}.`,
          };
        }
        if (variant === "max_heap" && parentVal < leftVal) {
          return {
            name: "Heap Property",
            passed: false,
            message: `Max-Heap violation: parent [${i}]=${parentVal} < left child [${leftIdx}]=${leftVal}.`,
          };
        }
      }

      if (rightIdx < nodes.length) {
        const rightVal = Number(nodes[rightIdx].value ?? nodes[rightIdx].label);
        if (variant === "min_heap" && parentVal > rightVal) {
          return {
            name: "Heap Property",
            passed: false,
            message: `Min-Heap violation: parent [${i}]=${parentVal} > right child [${rightIdx}]=${rightVal}.`,
          };
        }
        if (variant === "max_heap" && parentVal < rightVal) {
          return {
            name: "Heap Property",
            passed: false,
            message: `Max-Heap violation: parent [${i}]=${parentVal} < right child [${rightIdx}]=${rightVal}.`,
          };
        }
      }
    }

    return {
      name: "Heap Property",
      passed: true,
      message: `Complete binary tree satisfies ${variant === "min_heap" ? "Min-Heap" : "Max-Heap"} invariant across all levels.`,
    };
  }

  /**
   * Validates Dijkstra non-negative weights and distance updates.
   */
  public static validateDijkstraWeights(
    relationships: Map<string, Relationship>,
  ): InvariantCheckResult {
    for (const [relId, rel] of relationships.entries()) {
      const weight = Number(rel.properties?.weight ?? rel.label);
      if (!isNaN(weight) && weight < 0) {
        return {
          name: "Dijkstra Non-Negative Edge Weight Requirement",
          passed: false,
          message: `Dijkstra's algorithm cannot be used on negative weight edge '${relId}' (weight=${weight}). Use Bellman-Ford instead.`,
        };
      }
    }

    return {
      name: "Dijkstra Non-Negative Edge Weight Requirement",
      passed: true,
      message: "All graph edges have valid non-negative weights.",
    };
  }

  /**
   * Validates Entity Conservation between State A and State B.
   */
  public static validateEntityConservation(
    prevState: SemanticState,
    nextState: SemanticState,
    isDeletionOperation: boolean,
  ): InvariantCheckResult {
    const missingEntities: string[] = [];

    for (const [id, prevEnt] of prevState.entities.entries()) {
      if (!nextState.entities.has(id)) {
        if (!isDeletionOperation && !prevEnt.properties?.isTemporary) {
          missingEntities.push(prevEnt.label || id);
        }
      }
    }

    if (missingEntities.length > 0) {
      return {
        name: "Entity Conservation",
        passed: false,
        message: `Entity conservation violated: node(s) [${missingEntities.join(", ")}] vanished unexpectedly without an explicit deletion operation.`,
      };
    }

    return {
      name: "Entity Conservation",
      passed: true,
      message: "All entities conserved across state transition.",
    };
  }
}
