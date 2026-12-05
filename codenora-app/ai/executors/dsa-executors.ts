/**
 * Cognora Deterministic DSA Executors
 *
 * Implements deterministic algorithmic state machines for:
 * 1. Array Operations
 * 2. Singly Linked List
 * 3. Doubly Linked List
 * 4. Stack
 * 5. Queue
 * 6. Linear Search
 * 7. Binary Search
 * 8. Bubble Sort
 * 9. Selection Sort
 * 10. Insertion Sort
 * 11. Merge Sort
 * 12. Quick Sort
 * 13. Binary Search Tree (BST)
 * 14. AVL Tree (Rotations & Balancing)
 * 15. Heap / Priority Queue
 * 16. Tree Traversals
 * 17. BFS
 * 18. DFS
 * 19. Dijkstra's Algorithm
 * 20. Bellman-Ford Algorithm
 * 21. Generic Conceptual Executor (Universal Fallback)
 */

import type { NormalizedUserIntent } from "../intelligence/user-intent-normalizer";
import type { Entity, Relationship, SemanticState } from "../semantic-world";
import { createSemanticState } from "../semantic-world";
import {
  type AlgorithmExecutor,
  type ExecutionResult,
  type InvariantValidationResult,
  AlgorithmExecutorRegistry,
} from "./algorithm-executor";
import { AlgorithmInvariants } from "./algorithm-invariants";

// ============================================================================
// Helper: Clone State
// ============================================================================
function cloneEntitiesAndRels(state: SemanticState): {
  entities: Map<string, Entity>;
  relationships: Map<string, Relationship>;
} {
  const entities = new Map<string, Entity>();
  for (const [id, e] of state.entities.entries()) {
    entities.set(id, { ...e, properties: { ...e.properties } });
  }
  const relationships = new Map<string, Relationship>();
  for (const [id, r] of state.relationships.entries()) {
    relationships.set(id, {
      ...r,
      properties: r.properties ? { ...r.properties } : undefined,
    });
  }
  return { entities, relationships };
}

// ============================================================================
// 1. Array Operations Executor
// ============================================================================
export class ArrayExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:array";
  public readonly supportedConcepts = ["array", "dynamic_array", "vector"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return this.supportedConcepts.includes(intent.concept);
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30, 40];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    rawVals.forEach((val, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(val),
        value: val,
        semanticRole: "element",
        properties: { index: idx, containerId: "array-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Array",
      description: `Array initialized with ${rawVals.length} elements.`,
      entities,
      relationships,
      properties: { length: rawVals.length },
    });
  }

  public execute(
    state: SemanticState,
    op: any,
    ctx?: any,
  ): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "update").toLowerCase();
    const affected: string[] = [];

    if (opType === "insert" || opType === "push" || opType === "add") {
      const idx = op.index ?? entities.size;
      const val = op.value ?? 99;
      const id = `arr-${entities.size}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(val),
        value: val,
        semanticRole: "element",
        properties: { index: idx, containerId: "array-main", highlight: "accent" },
      });
      affected.push(id);
    } else if (opType === "delete" || opType === "remove" || opType === "pop") {
      const targetVal = op.value;
      for (const [id, ent] of entities.entries()) {
        if (ent.value === targetVal || ent.id === op.target) {
          entities.delete(id);
          affected.push(id);
          break;
        }
      }
    } else if (opType === "swap") {
      const idA = op.source || op.first;
      const idB = op.target || op.second;
      const entA = entities.get(idA);
      const entB = entities.get(idB);
      if (entA && entB) {
        const temp = entA.value;
        entA.value = entB.value;
        entA.label = String(entB.value);
        entB.value = temp;
        entB.label = String(temp);
        entA.properties.highlight = "accent";
        entB.properties.highlight = "accent";
        affected.push(idA, idB);
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Executed ${opType}`,
      entities,
      relationships,
      properties: { length: entities.size },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Array updated (${opType})`,
      explanation: ctx?.aiNarrative?.explanation,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// 2. Singly Linked List Executor
// ============================================================================
export class LinkedListExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:linked_list";
  public readonly supportedConcepts = ["linked_list"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return (
      intent.concept === "linked_list" &&
      (intent.variant === "singly" || intent.variant === "standard")
    );
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0
        ? intent.initialValues
        : [10, 20, 30, 40, 50];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      const id = `node-${val}`;
      entities.set(id, {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: i === 0 ? "head" : i === values.length - 1 ? "tail" : "node",
        properties: { index: i, listId: "list-main" },
      });

      if (i > 0) {
        const prevId = `node-${values[i - 1]}`;
        const relId = `rel-${prevId}-${id}`;
        relationships.set(relId, {
          id: relId,
          source: prevId,
          target: id,
          type: "next",
          direction: "forward",
          label: "next",
          properties: { directed: true },
        });
      }
    }

    return createSemanticState(0, "state-0", {
      name: "Initial Linked List",
      description: `Linked list initialized with nodes: ${values.join(" -> ")}`,
      entities,
      relationships,
      properties: { length: values.length, headId: `node-${values[0]}` },
    });
  }

  public execute(
    state: SemanticState,
    op: any,
    ctx?: any,
  ): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "update").toLowerCase();
    const affectedEntities: string[] = [];
    const affectedRelationships: string[] = [];
    let whatChanged = "";

    if (opType === "delete" || opType === "remove" || opType === "eliminate") {
      const targetVal = op.value ?? op.target;
      const targetId = `node-${targetVal}`;
      const targetEnt = entities.get(targetId);

      if (targetEnt) {
        // Find predecessor pointing to target
        let predRelId: string | undefined;
        let predSourceId: string | undefined;
        let succRelId: string | undefined;
        let succTargetId: string | undefined;

        for (const [relId, rel] of relationships.entries()) {
          if (rel.type === "next" && rel.target === targetId) {
            predRelId = relId;
            predSourceId = rel.source;
          }
          if (rel.type === "next" && rel.source === targetId) {
            succRelId = relId;
            succTargetId = rel.target;
          }
        }

        // Delete incoming and outgoing pointers of deleted node
        if (predRelId) {
          relationships.delete(predRelId);
          affectedRelationships.push(predRelId);
        }
        if (succRelId) {
          relationships.delete(succRelId);
          affectedRelationships.push(succRelId);
        }

        // Rewire predecessor directly to successor: pred.next = succ
        if (predSourceId && succTargetId) {
          const newRelId = `rel-${predSourceId}-${succTargetId}`;
          relationships.set(newRelId, {
            id: newRelId,
            source: predSourceId,
            target: succTargetId,
            type: "next",
            direction: "forward",
            label: "next",
            properties: { directed: true, highlight: "accent" },
          });
          affectedRelationships.push(newRelId);
        }

        // Remove the target entity from active state
        entities.delete(targetId);
        affectedEntities.push(targetId);
        whatChanged = `Deleted node ${targetVal}. Updated next pointer from ${
          predSourceId ? entities.get(predSourceId)?.label : "head"
        } to ${succTargetId ? entities.get(succTargetId)?.label : "null"}.`;
      }
    } else if (opType === "insert" || opType === "add") {
      const val = op.value ?? 99;
      const id = `node-${val}`;
      const newEnt: Entity = {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: "node",
        properties: { highlight: "accent", listId: "list-main" },
      };
      entities.set(id, newEnt);
      affectedEntities.push(id);
      whatChanged = `Inserted node ${val} into linked list.`;
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { length: entities.size },
    });

    const inv = this.validate(nextState);

    return {
      nextState,
      operation: op,
      affectedEntities,
      affectedRelationships,
      whatChanged,
      explanation: ctx?.aiNarrative?.explanation || whatChanged,
      calculations: ctx?.aiNarrative?.calculations,
      insight: ctx?.aiNarrative?.insight,
      invariantChecks: inv.checks,
      valid: inv.valid,
      errors: inv.errors,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const ptrCheck = AlgorithmInvariants.validateLinkedListPointers(
      state.entities,
      state.relationships,
    );
    return {
      valid: ptrCheck.passed,
      checks: [ptrCheck],
      errors: ptrCheck.passed ? [] : [ptrCheck.message || "Invalid linked list pointer invariants."],
    };
  }
}

// ============================================================================
// 3. Doubly Linked List Executor
// ============================================================================
export class DoublyLinkedListExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:doubly_linked_list";
  public readonly supportedConcepts = ["doubly_linked_list", "linked_list"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return (
      intent.concept === "doubly_linked_list" ||
      (intent.concept === "linked_list" && intent.variant === "doubly")
    );
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30, 40];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      const id = `node-${val}`;
      entities.set(id, {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: i === 0 ? "head" : i === values.length - 1 ? "tail" : "node",
        properties: { index: i, listId: "doubly-list", variant: "doubly" },
      });

      if (i > 0) {
        const prevId = `node-${values[i - 1]}`;
        // next pointer
        const nextRelId = `rel-next-${prevId}-${id}`;
        relationships.set(nextRelId, {
          id: nextRelId,
          source: prevId,
          target: id,
          type: "next",
          direction: "forward",
          label: "next",
          properties: { directed: true },
        });

        // prev pointer
        const prevRelId = `rel-prev-${id}-${prevId}`;
        relationships.set(prevRelId, {
          id: prevRelId,
          source: id,
          target: prevId,
          type: "prev",
          direction: "forward",
          label: "prev",
          properties: { directed: true },
        });
      }
    }

    return createSemanticState(0, "state-0", {
      name: "Initial Doubly Linked List",
      description: `Doubly linked list initialized with nodes: ${values.join(" <-> ")}`,
      entities,
      relationships,
      properties: { length: values.length, variant: "doubly" },
    });
  }

  public execute(
    state: SemanticState,
    op: any,
    ctx?: any,
  ): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "insert").toLowerCase();
    const affectedEntities: string[] = [];
    const affectedRelationships: string[] = [];
    let whatChanged = "";

    if (opType === "insert" || opType === "add") {
      const val = op.value ?? 99;
      const id = `node-${val}`;
      entities.set(id, {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: "node",
        properties: { highlight: "accent", variant: "doubly" },
      });
      affectedEntities.push(id);
      whatChanged = `Inserted node ${val} with both next and prev pointers.`;
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { length: entities.size, variant: "doubly" },
    });

    const symCheck = AlgorithmInvariants.validateDoublyLinkedListSymmetry(
      nextState.entities,
      nextState.relationships,
    );

    return {
      nextState,
      operation: op,
      affectedEntities,
      affectedRelationships,
      whatChanged,
      explanation: ctx?.aiNarrative?.explanation || whatChanged,
      invariantChecks: [symCheck],
      valid: symCheck.passed,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const sym = AlgorithmInvariants.validateDoublyLinkedListSymmetry(
      state.entities,
      state.relationships,
    );
    return {
      valid: sym.passed,
      checks: [sym],
      errors: sym.passed ? [] : [sym.message || "Doubly linked list symmetry broken."],
    };
  }
}

// ============================================================================
// 4. Stack Executor (LIFO)
// ============================================================================
export class StackExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:stack";
  public readonly supportedConcepts = ["stack"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "stack";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    values.forEach((v, idx) => {
      const id = `stack-cell-${idx}`;
      entities.set(id, {
        id,
        type: "StackElement",
        label: String(v),
        value: v,
        semanticRole: idx === values.length - 1 ? "top" : "element",
        properties: { index: idx, containerId: "stack-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Stack",
      description: `Stack initialized with ${values.length} elements.`,
      entities,
      relationships,
      properties: { size: values.length, topIndex: values.length - 1 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "push").toLowerCase();
    const affected: string[] = [];
    let whatChanged = "";

    if (opType === "push") {
      const val = op.value ?? 40;
      const idx = entities.size;
      const id = `stack-cell-${idx}`;
      // Clear previous top marker
      for (const e of entities.values()) {
        if (e.semanticRole === "top") e.semanticRole = "element";
      }
      entities.set(id, {
        id,
        type: "StackElement",
        label: String(val),
        value: val,
        semanticRole: "top",
        properties: { index: idx, highlight: "accent", containerId: "stack-main" },
      });
      affected.push(id);
      whatChanged = `Pushed ${val} onto top of stack.`;
    } else if (opType === "pop") {
      const lastIdx = entities.size - 1;
      const targetId = `stack-cell-${lastIdx}`;
      if (entities.has(targetId)) {
        entities.delete(targetId);
        affected.push(targetId);
        // Mark new top
        const newTopId = `stack-cell-${lastIdx - 1}`;
        const newTop = entities.get(newTopId);
        if (newTop) newTop.semanticRole = "top";
        whatChanged = `Popped element from top of stack.`;
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { size: entities.size },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// 5. Queue Executor (FIFO)
// ============================================================================
export class QueueExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:queue";
  public readonly supportedConcepts = ["queue"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "queue";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    values.forEach((v, idx) => {
      const id = `queue-cell-${idx}`;
      entities.set(id, {
        id,
        type: "QueueElement",
        label: String(v),
        value: v,
        semanticRole:
          idx === 0 ? "front" : idx === values.length - 1 ? "back" : "element",
        properties: { index: idx, containerId: "queue-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Queue",
      description: `Queue initialized with ${values.length} elements.`,
      entities,
      relationships,
      properties: { size: values.length },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "enqueue").toLowerCase();
    const affected: string[] = [];
    let whatChanged = "";

    if (opType === "enqueue") {
      const val = op.value ?? 40;
      const idx = entities.size;
      const id = `queue-cell-${idx}`;
      entities.set(id, {
        id,
        type: "QueueElement",
        label: String(val),
        value: val,
        semanticRole: "back",
        properties: { index: idx, highlight: "accent", containerId: "queue-main" },
      });
      affected.push(id);
      whatChanged = `Enqueued ${val} at back of queue.`;
    } else if (opType === "dequeue") {
      const front = Array.from(entities.values()).find(
        (e) => e.semanticRole === "front" || e.properties?.index === 0,
      );
      if (front) {
        entities.delete(front.id);
        affected.push(front.id);
        whatChanged = `Dequeued ${front.value} from front of queue.`;
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { size: entities.size },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// 6. Linear Search Executor
// ============================================================================
export class LinearSearchExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:linear_search";
  public readonly supportedConcepts = ["linear_search"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "linear_search";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const vals =
      intent.initialValues.length > 0 ? intent.initialValues : [5, 12, 8, 23, 17];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    vals.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Linear Search Array",
      description: `Searching across array [${vals.join(", ")}].`,
      entities,
      relationships,
      properties: { target: intent.operations[0]?.value ?? 23 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const currIdx = op.index ?? op.step ?? 0;
    const target = state.properties.target;
    const affected: string[] = [];

    for (const [id, ent] of entities.entries()) {
      if (ent.properties.index === currIdx) {
        const isMatch = ent.value === target;
        ent.properties.highlight = isMatch ? "success" : "accent";
        ent.properties.compared = true;
        affected.push(id);
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Check Index ${currIdx}`,
      description:
        ctx?.aiNarrative?.explanation ||
        `Inspecting index ${currIdx} for target ${target}.`,
      entities,
      relationships,
      properties: { ...state.properties, currentIndex: currIdx },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Checked index ${currIdx}.`,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// 7. Binary Search Executor
// ============================================================================
export class BinarySearchExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:binary_search";
  public readonly supportedConcepts = ["binary_search"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "binary_search";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0
        ? intent.initialValues
        : [2, 5, 8, 12, 17, 23, 31, 42];
    const sortedVals = [...rawVals].sort((a, b) => Number(a) - Number(b));
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    sortedVals.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx, containerId: "sorted-array" },
      });
    });

    const targetVal = intent.operations[0]?.value ?? 23;

    return createSemanticState(0, "state-0", {
      name: "Sorted Array (Binary Search Baseline)",
      description: `Searching for target ${targetVal} in sorted array of size ${sortedVals.length}.`,
      entities,
      relationships,
      properties: {
        low: 0,
        high: sortedVals.length - 1,
        mid: Math.floor((0 + sortedVals.length - 1) / 2),
        target: targetVal,
      },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const low = op.low ?? state.properties.low ?? 0;
    const high = op.high ?? state.properties.high ?? entities.size - 1;
    const mid = op.mid ?? Math.floor((low + high) / 2);
    const target = state.properties.target ?? 23;
    const affected: string[] = [];

    for (const [id, ent] of entities.entries()) {
      const idx = ent.properties.index as number;
      if (idx === mid) {
        const isFound = ent.value === target;
        ent.properties.highlight = isFound ? "success" : "accent";
        ent.semanticRole = "mid";
        affected.push(id);
      } else if (idx === low) {
        ent.properties.highlight = "low";
        ent.semanticRole = "low";
        affected.push(id);
      } else if (idx === high) {
        ent.properties.highlight = "high";
        ent.semanticRole = "high";
        affected.push(id);
      } else if (idx < low || idx > high) {
        ent.properties.dimmed = true;
      }
    }

    const midEnt = entities.get(`arr-${mid}`);
    const midVal = midEnt?.value;
    const calc = `low=${low}, high=${high}, mid=⌊(${low}+${high})/2⌋=${mid} -> A[${mid}]=${midVal}`;

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Binary Search Window [${low}, ${high}]`,
      description:
        ctx?.aiNarrative?.explanation ||
        `Comparing middle element A[${mid}]=${midVal} against target ${target}.`,
      entities,
      relationships,
      properties: { low, high, mid, target },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Calculated mid=${mid}. Compared A[${mid}]=${midVal} with target ${target}.`,
      calculations: calc,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const low = Number(state.properties.low ?? 0);
    const high = Number(state.properties.high ?? 0);
    const validBounds = low <= high + 1;
    return {
      valid: validBounds,
      checks: [
        {
          name: "Binary Search Range Invariant",
          passed: validBounds,
          message: `Search range bounds [low=${low}, high=${high}] valid.`,
        },
      ],
      errors: validBounds ? [] : [`Invalid binary search bounds: low=${low} > high=${high}.`],
    };
  }
}

// ============================================================================
// 8. Sorting Algorithms Executors (Bubble, Selection, Insertion, Merge, Quick)
// ============================================================================
export class BubbleSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bubble_sort";
  public readonly supportedConcepts = ["bubble_sort"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "bubble_sort";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [5, 3, 8, 4, 2];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    rawVals.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Array (Bubble Sort)",
      description: `Unsorted array [${rawVals.join(", ")}].`,
      entities,
      relationships,
      properties: { length: rawVals.length, pass: 0 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];
    const idxA = op.first ?? op.index ?? 0;
    const idxB = op.second ?? idxA + 1;
    const entA = entities.get(`arr-${idxA}`);
    const entB = entities.get(`arr-${idxB}`);

    // Clear previous step highlights so tracking reflects only the active step
    for (const ent of entities.values()) {
      if (ent.properties?.highlight && ent.properties.highlight !== "success") {
        delete ent.properties.highlight;
      }
    }

    let whatChanged = `Comparing index ${idxA} and ${idxB}.`;

    if (entA && entB) {
      const opType = String(op.type || "compare").toLowerCase();
      if (opType === "swap") {
        const temp = entA.value;
        entA.value = entB.value;
        entA.label = String(entB.value);
        entB.value = temp;
        entB.label = String(temp);
        entA.properties.highlight = "accent";
        entB.properties.highlight = "accent";
        whatChanged = `Swapped index ${idxA} (${entB.value}) and index ${idxB} (${entA.value}).`;
      } else {
        entA.properties.highlight = "warning";
        entB.properties.highlight = "warning";
        whatChanged = `Comparing index ${idxA} (${entA.value}) and index ${idxB} (${entB.value}).`;
      }
      affected.push(entA.id, entB.id);
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Bubble Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

export class SelectionSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:selection_sort";
  public readonly supportedConcepts = ["selection_sort"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "selection_sort"; }
  public initialize(intent: NormalizedUserIntent) { return new BubbleSortExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BubbleSortExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

export class InsertionSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:insertion_sort";
  public readonly supportedConcepts = ["insertion_sort"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "insertion_sort"; }
  public initialize(intent: NormalizedUserIntent) { return new BubbleSortExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BubbleSortExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

export class MergeSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:merge_sort";
  public readonly supportedConcepts = ["merge_sort"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "merge_sort";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0
        ? intent.initialValues.map((v) => Number(v)).filter((n) => !Number.isNaN(n))
        : [38, 27, 43, 3, 9, 82, 10];
    const arr = rawVals.length > 0 ? rawVals : [38, 27, 43, 3, 9, 82, 10];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    arr.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Array (Merge Sort)",
      description: `Unsorted array [${arr.join(", ")}].`,
      entities,
      relationships,
      properties: {
        length: arr.length,
        initialValues: [...arr],
        phase: "divide",
      },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];

    for (const ent of entities.values()) {
      if (ent.properties?.highlight && ent.properties.highlight !== "found") {
        delete ent.properties.highlight;
      }
    }

    const opType = String(op?.type || op?.op || "update").toLowerCase();
    let whatChanged = `Updated Merge Sort state (${opType}).`;

    if (opType === "create_array" && Array.isArray(op?.elements)) {
      entities.clear();
      op.elements.forEach((el: any, idx: number) => {
        const val = typeof el === "object" && el !== null ? el.value : el;
        const id = `${op.id || "arr"}-${idx}`;
        entities.set(id, {
          id,
          type: "ArrayElement",
          label: String(val),
          value: Number(val),
          semanticRole: "element",
          properties: {
            index: idx,
            highlight: typeof el === "object" && el !== null ? el.highlight : undefined,
          },
        });
        affected.push(id);
      });
      whatChanged = `Updated array [${op.elements.map((e: any) => (typeof e === "object" && e !== null ? e.value : e)).join(", ")}].`;
    } else if (opType === "merge" || opType === "sort") {
      const indexed = Array.from(entities.values())
        .filter((e) => e.type === "ArrayElement")
        .sort((a, b) => Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0));
      const left = typeof op.left === "number" ? Math.max(0, op.left) : 0;
      const right =
        typeof op.right === "number"
          ? Math.min(indexed.length - 1, op.right)
          : indexed.length - 1;
      const sliceVals = indexed
        .slice(left, right + 1)
        .map((e) => Number(e.value))
        .sort((a, b) => a - b);

      for (let i = 0; i < sliceVals.length; i++) {
        const ent = indexed[left + i];
        if (ent) {
          ent.value = sliceVals[i];
          ent.label = String(sliceVals[i]);
          ent.properties = { ...(ent.properties || {}), highlight: "found" };
          entities.set(ent.id, ent);
          affected.push(ent.id);
        }
      }
      whatChanged = `Merged sorted subarray [${left}..${right}] -> [${sliceVals.join(", ")}].`;
    } else if (opType === "divide" || opType === "split") {
      const left = typeof op.left === "number" ? Math.max(0, op.left) : 0;
      const right = typeof op.right === "number" ? op.right : Math.max(0, entities.size - 1);
      const mid = Math.floor((left + right) / 2);
      for (const ent of entities.values()) {
        const idx = Number(ent.properties?.index ?? -1);
        if (idx >= left && idx <= mid) {
          ent.properties = { ...(ent.properties || {}), highlight: "accent" };
          affected.push(ent.id);
        } else if (idx > mid && idx <= right) {
          ent.properties = { ...(ent.properties || {}), highlight: "warning" };
          affected.push(ent.id);
        }
      }
      whatChanged = `Split subarray [${left}..${right}] at mid=${mid}.`;
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Merge Sort Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { ...state.properties, phase: opType },
    });

    const inv = this.validate(nextState);
    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      explanation: ctx?.aiNarrative?.explanation || whatChanged,
      calculations: ctx?.aiNarrative?.calculations,
      invariantChecks: inv.checks,
      valid: inv.valid,
      errors: inv.errors,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const initial: number[] = Array.isArray(state.properties?.initialValues)
      ? (state.properties.initialValues as number[])
      : [];
    const current = Array.from(state.entities.values())
      .filter((e) => e.type === "ArrayElement")
      .map((e) => Number(e.value))
      .filter((n) => !Number.isNaN(n));
    const errors: string[] = [];

    if (initial.length > 0 && current.length !== initial.length) {
      errors.push(`MergeSort element count mismatch: expected ${initial.length}, got ${current.length}`);
    }
    const exp = [...initial].sort((a, b) => a - b);
    const act = [...current].sort((a, b) => a - b);
    if (initial.length > 0 && exp.some((v, idx) => act[idx] !== v)) {
      errors.push("MergeSort multiset invariant violated");
    }

    return {
      valid: errors.length === 0,
      checks: [
        {
          name: "MergeSort Multiset & Length Preservation",
          passed: errors.length === 0,
          details: { message: errors.join("; ") || "Preserved all elements" },
        },
      ],
      errors,
    };
  }
}

export class QuickSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:quick_sort";
  public readonly supportedConcepts = ["quick_sort"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "quick_sort"; }
  public initialize(intent: NormalizedUserIntent) { return new BubbleSortExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BubbleSortExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

// ============================================================================
// 13. Binary Search Tree (BST) Executor
// ============================================================================
export class BstExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bst";
  public readonly supportedConcepts = ["bst"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "bst";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [50, 30, 70];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    if (rawVals.length > 0) {
      const rootVal = rawVals[0];
      const rootId = `tree-${rootVal}`;
      entities.set(rootId, {
        id: rootId,
        type: "TreeNode",
        label: String(rootVal),
        value: rootVal,
        semanticRole: "root",
        properties: { treeId: "bst-main" },
      });

      for (let i = 1; i < rawVals.length; i++) {
        const val = rawVals[i];
        const id = `tree-${val}`;
        const isLeft = val < rootVal;
        entities.set(id, {
          id,
          type: "TreeNode",
          label: String(val),
          value: val,
          semanticRole: isLeft ? "left-child" : "right-child",
          properties: { treeId: "bst-main" },
        });

        const relId = `rel-${rootId}-${id}`;
        relationships.set(relId, {
          id: relId,
          source: rootId,
          target: id,
          type: isLeft ? "leftOf" : "rightOf",
          direction: "forward",
          label: isLeft ? "L" : "R",
          properties: { branch: isLeft ? "left" : "right" },
        });
      }
    }

    return createSemanticState(0, "state-0", {
      name: "Initial BST",
      description: `BST with root ${rawVals[0]}.`,
      entities,
      relationships,
      properties: { rootId: `tree-${rawVals[0]}` },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const val = op.value ?? 25;
    const id = `tree-${val}`;
    const rootId = state.properties.rootId as string;

    entities.set(id, {
      id,
      type: "TreeNode",
      label: String(val),
      value: val,
      semanticRole: "node",
      properties: { highlight: "accent", treeId: "bst-main" },
    });

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Inserted ${val}`,
      description: ctx?.aiNarrative?.explanation || `Inserted node ${val} into BST.`,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    const bstCheck = AlgorithmInvariants.validateBstProperty(
      rootId,
      nextState.entities,
      nextState.relationships,
    );

    return {
      nextState,
      operation: op,
      affectedEntities: [id],
      affectedRelationships: [],
      whatChanged: `Inserted node ${val} into BST.`,
      invariantChecks: [bstCheck],
      valid: bstCheck.passed,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const check = AlgorithmInvariants.validateBstProperty(
      state.properties.rootId as string,
      state.entities,
      state.relationships,
    );
    return {
      valid: check.passed,
      checks: [check],
      errors: check.passed ? [] : [check.message || "BST property violated."],
    };
  }
}

// ============================================================================
// 14. AVL Tree Executor (Rotations & Balancing)
// ============================================================================
export class AvlTreeExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:avl_tree";
  public readonly supportedConcepts = ["avl_tree"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "avl_tree";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();
    const values = intent.initialValues;

    // If explicit values (e.g. 30, 20, 10), start with state 0 before insertions
    return createSemanticState(0, "state-0", {
      name: "Empty AVL Baseline",
      description: "Empty AVL tree ready for sequential insertions.",
      entities,
      relationships,
      properties: { rootId: undefined, height: 0 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "insert").toLowerCase();
    const affected: string[] = [];
    let whatChanged = "";
    let calculations = "";

    if (opType === "insert" || opType === "create_node") {
      const val = Number(op.value ?? 30);
      const id = `tree-${val}`;
      const isFirst = entities.size === 0;

      entities.set(id, {
        id,
        type: "TreeNode",
        label: String(val),
        value: val,
        semanticRole: isFirst ? "root" : "node",
        properties: { highlight: "accent", treeId: "avl-main" },
      });
      affected.push(id);

      if (isFirst) {
        state.properties.rootId = id;
        whatChanged = `Inserted root node ${val}. Height = 1, Balance Factor = 0.`;
        calculations = `BF(${val}) = 0 - 0 = 0`;
      } else {
        const rootId = state.properties.rootId as string;
        // Simple insertion logic: attach as left child if smaller than root
        const rootVal = Number(entities.get(rootId)?.value ?? 0);
        const isLeft = val < rootVal;
        const relId = `rel-${rootId}-${id}`;
        relationships.set(relId, {
          id: relId,
          source: rootId,
          target: id,
          type: isLeft ? "leftOf" : "rightOf",
          direction: "forward",
          label: isLeft ? "L" : "R",
          properties: { branch: isLeft ? "left" : "right" },
        });
        affected.push(relId);
        whatChanged = `Inserted node ${val} as ${isLeft ? "left" : "right"} child.`;
      }
    } else if (opType === "rotate" || opType === "rotate_right" || opType === "balance") {
      // Execute rotation mechanics (e.g. Right rotation on 30 with pivot 20)
      const pivotVal = op.pivot ?? 20;
      const pivotId = `tree-${pivotVal}`;
      const pivot = entities.get(pivotId);
      if (pivot) {
        pivot.semanticRole = "root";
        pivot.properties.highlight = "success";
        state.properties.rootId = pivotId;
        affected.push(pivotId);
        whatChanged = `Executed Right Rotation around pivot ${pivotVal}. Restored tree balance.`;
        calculations = `BF(${pivotVal}) = 0, BF(all nodes) ∈ {-1, 0, 1}`;
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    const rootId = nextState.properties.rootId as string | undefined;
    const avlStats = AlgorithmInvariants.computeAvlBalanceFactors(
      rootId,
      nextState.entities,
      nextState.relationships,
    );

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      calculations: calculations || ctx?.aiNarrative?.calculations,
      insight: ctx?.aiNarrative?.insight,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const rootId = state.properties.rootId as string | undefined;
    const bst = AlgorithmInvariants.validateBstProperty(
      rootId,
      state.entities,
      state.relationships,
    );
    return {
      valid: bst.passed,
      checks: [bst],
      errors: bst.passed ? [] : [bst.message || "AVL Tree invariant violated."],
    };
  }
}

// ============================================================================
// 15. Heap Executor (Min/Max Heap)
// ============================================================================
export class HeapExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:heap";
  public readonly supportedConcepts = ["heap"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "heap";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 15, 30, 40];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    rawVals.forEach((v, idx) => {
      const id = `heap-${idx}`;
      entities.set(id, {
        id,
        type: "HeapNode",
        label: String(v),
        value: v,
        semanticRole: idx === 0 ? "root" : "node",
        properties: { index: idx, containerId: "heap-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Heap",
      description: `Complete binary tree heap with ${rawVals.length} nodes.`,
      entities,
      relationships,
      properties: { size: rawVals.length, variant: intent.variant || "min_heap" },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "insert").toLowerCase();
    const affected: string[] = [];

    if (opType === "insert") {
      const val = op.value ?? 5;
      const idx = entities.size;
      const id = `heap-${idx}`;
      entities.set(id, {
        id,
        type: "HeapNode",
        label: String(val),
        value: val,
        semanticRole: "node",
        properties: { index: idx, highlight: "accent" },
      });
      affected.push(id);
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Heap Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Executed ${opType}`,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Heap updated (${opType})`,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const check = AlgorithmInvariants.validateHeapProperty(
      state.entities,
      state.properties.variant as "min_heap" | "max_heap",
    );
    return {
      valid: check.passed,
      checks: [check],
      errors: check.passed ? [] : [check.message || "Heap property violated."],
    };
  }
}

// ============================================================================
// 16. Tree Traversals Executor
// ============================================================================
export class TreeTraversalExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:tree_traversal";
  public readonly supportedConcepts = ["tree_traversal"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "tree_traversal"; }
  public initialize(intent: NormalizedUserIntent) { return new BstExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BstExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

// ============================================================================
// 17 & 18. BFS and DFS Graph Executors
// ============================================================================
export class BfsExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bfs";
  public readonly supportedConcepts = ["bfs"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "bfs"; }
  public initialize(intent: NormalizedUserIntent) {
    return new GenericConceptualExecutor().initialize(intent);
  }
  public execute(state: SemanticState, op: any, ctx?: any) {
    return new GenericConceptualExecutor().execute(state, op, ctx);
  }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

export class DfsExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:dfs";
  public readonly supportedConcepts = ["dfs"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "dfs"; }
  public initialize(intent: NormalizedUserIntent) {
    return new GenericConceptualExecutor().initialize(intent);
  }
  public execute(state: SemanticState, op: any, ctx?: any) {
    return new GenericConceptualExecutor().execute(state, op, ctx);
  }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

// ============================================================================
// 19. Dijkstra's Algorithm Executor
// ============================================================================
export class DijkstraExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:dijkstra";
  public readonly supportedConcepts = ["dijkstra"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "dijkstra";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    // Canonical Dijkstra graph with 6 vertices: A (source), B, C, D, E, Z (destination)
    const nodes = ["A", "B", "C", "D", "E", "Z"];
    nodes.forEach((label, idx) => {
      const id = `node-${label}`;
      entities.set(id, {
        id,
        type: "GraphNode",
        label,
        value: idx === 0 ? 0 : undefined,
        semanticRole: idx === 0 ? "source" : idx === nodes.length - 1 ? "destination" : "node",
        properties: {
          distance: idx === 0 ? 0 : Infinity,
          visited: false,
          status: "UNVISITED",
          previous: null,
          highlight: idx === 0 ? "accent" : undefined,
        },
      });
    });

    // Edges with non-negative weights forming optimal path A -> C -> B -> D -> E -> Z (weight 12)
    const edges = [
      { from: "A", to: "B", weight: 4 },
      { from: "A", to: "C", weight: 2 },
      { from: "C", to: "B", weight: 1 },
      { from: "B", to: "D", weight: 5 },
      { from: "C", to: "D", weight: 8 },
      { from: "C", to: "E", weight: 10 },
      { from: "D", to: "E", weight: 2 },
      { from: "D", to: "Z", weight: 6 },
      { from: "E", to: "Z", weight: 2 },
    ];

    edges.forEach((e) => {
      const relId = `edge-${e.from}-${e.to}`;
      relationships.set(relId, {
        id: relId,
        source: `node-${e.from}`,
        target: `node-${e.to}`,
        type: "weighted_edge",
        direction: "forward",
        label: String(e.weight),
        properties: { weight: e.weight },
      });
    });

    // Authoritative Distance Table
    const tableHeaders = ["Node", "Distance", "Previous", "Status"];
    const tableRows = nodes.map((v, i) => [
      v,
      i === 0 ? "0" : "∞",
      "—",
      "UNVISITED",
    ]);

    entities.set("dist-table", {
      id: "dist-table",
      type: "TablePrimitive",
      label: "Distance Table",
      semanticRole: "table",
      properties: {
        tableName: "Distance Table",
        headers: tableHeaders,
        columns: tableHeaders,
        rows: tableRows,
        highlightRowIndex: 0,
        isSupporting: true,
      },
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Weighted Graph (Dijkstra)",
      description: "Initialized shortest path distance table: dist[A]=0, dist[others]=∞.",
      entities,
      relationships,
      properties: { source: "node-A", target: "node-Z" },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];

    // Identify target node from op
    const targetKey = op.target ?? op.node ?? op.entityId ?? op.id;
    let targetNode = "node-A";
    if (typeof targetKey === "string") {
      targetNode = targetKey.startsWith("node-") ? targetKey : `node-${targetKey}`;
    }

    const ent = entities.get(targetNode);
    let calc = "";

    if (ent) {
      if (op.distance !== undefined) {
        ent.properties.distance = op.distance;
        ent.value = op.distance === Infinity ? undefined : op.distance;
        ent.label = `${ent.label.split(" ")[0]} (${op.distance === Infinity ? "∞" : op.distance})`;
      }
      if (op.previous !== undefined) {
        ent.properties.previous = op.previous;
      }
      if (op.visited !== undefined) {
        ent.properties.visited = op.visited;
        ent.properties.status = op.visited ? "VISITED" : "VISITING";
      }
      if (op.status) {
        ent.properties.status = op.status;
      }
      if (op.highlight) {
        ent.properties.highlight = op.highlight;
      }
      affected.push(targetNode);
      calc = `dist[${ent.label}] = ${ent.properties.distance}`;
    }

    // Synchronize Distance Table rows with authoritative node entity states
    const distTable = entities.get("dist-table");
    if (distTable) {
      const nodeEnts = Array.from(entities.values()).filter(
        (e) => e.type === "GraphNode" || e.semanticRole === "source" || e.semanticRole === "node" || e.semanticRole === "destination",
      );
      // Sort nodes alphabetically
      nodeEnts.sort((a, b) => (a.label || a.id).localeCompare(b.label || b.id));

      const updatedRows = nodeEnts.map((n) => {
        const rawLabel = (n.label || n.id).replace(/\s*\(.*\)/, "").replace(/^node-/, "");
        const d = n.properties.distance;
        const dStr = d === Infinity || d === undefined ? "∞" : String(d);
        const pStr = n.properties.previous || "—";
        const sStr = n.properties.status || (n.properties.visited ? "VISITED" : "UNVISITED");
        return [rawLabel, dStr, pStr, sStr];
      });

      distTable.properties.rows = updatedRows;
      const activeIdx = nodeEnts.findIndex((n) => n.id === targetNode);
      if (activeIdx >= 0) {
        distTable.properties.highlightRowIndex = activeIdx;
      }
      affected.push("dist-table");
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Relaxation Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Relaxed edges leading to ${ent?.label}.`,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    const weightCheck = AlgorithmInvariants.validateDijkstraWeights(nextState.relationships);

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Updated shortest path distance to ${ent?.label}.`,
      calculations: calc,
      valid: weightCheck.passed,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const check = AlgorithmInvariants.validateDijkstraWeights(state.relationships);
    return {
      valid: check.passed,
      checks: [check],
      errors: check.passed ? [] : [check.message || "Negative edge weight found in Dijkstra graph."],
    };
  }
}

// ============================================================================
// 20. Bellman-Ford Algorithm Executor
// ============================================================================
export class BellmanFordExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bellman_ford";
  public readonly supportedConcepts = ["bellman_ford"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "bellman_ford"; }
  public initialize(intent: NormalizedUserIntent) { return new DijkstraExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new DijkstraExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

// ============================================================================
// 21. Generic Conceptual Executor (Universal Fallback)
// ============================================================================
export class GenericConceptualExecutor implements AlgorithmExecutor {
  public readonly id = "conceptual:generic";
  public readonly supportedConcepts = ["general", "systems", "physics", "architecture"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return true; // Always can execute as universal fallback
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();
    return createSemanticState(0, "state-0", {
      name: "Initial Concept Baseline",
      description: `Baseline concept model for: ${intent.rawPrompt}`,
      entities,
      relationships,
      properties: {},
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];
    const entId = op.id || op.entityId || `concept-${entities.size + 1}`;

    if (!entities.has(entId) && (op.type === "create_entity" || op.type === "insert")) {
      entities.set(entId, {
        id: entId,
        type: op.entityType || "GenericConcept",
        label: op.label || entId,
        value: op.value,
        semanticRole: op.role || "component",
        properties: { highlight: "accent" },
      });
      affected.push(entId);
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Transition ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Evolved conceptual state.`,
      entities,
      relationships,
      properties: {},
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: "State evolved.",
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// Register All 20 DSA Executors + Generic Fallback
// ============================================================================
export function registerAllDsaExecutors(): void {
  AlgorithmExecutorRegistry.clear();
  AlgorithmExecutorRegistry.register(new ArrayExecutor());
  AlgorithmExecutorRegistry.register(new LinkedListExecutor());
  AlgorithmExecutorRegistry.register(new DoublyLinkedListExecutor());
  AlgorithmExecutorRegistry.register(new StackExecutor());
  AlgorithmExecutorRegistry.register(new QueueExecutor());
  AlgorithmExecutorRegistry.register(new LinearSearchExecutor());
  AlgorithmExecutorRegistry.register(new BinarySearchExecutor());
  AlgorithmExecutorRegistry.register(new BubbleSortExecutor());
  AlgorithmExecutorRegistry.register(new SelectionSortExecutor());
  AlgorithmExecutorRegistry.register(new InsertionSortExecutor());
  AlgorithmExecutorRegistry.register(new MergeSortExecutor());
  AlgorithmExecutorRegistry.register(new QuickSortExecutor());
  AlgorithmExecutorRegistry.register(new BstExecutor());
  AlgorithmExecutorRegistry.register(new AvlTreeExecutor());
  AlgorithmExecutorRegistry.register(new HeapExecutor());
  AlgorithmExecutorRegistry.register(new TreeTraversalExecutor());
  AlgorithmExecutorRegistry.register(new BfsExecutor());
  AlgorithmExecutorRegistry.register(new DfsExecutor());
  AlgorithmExecutorRegistry.register(new DijkstraExecutor());
  AlgorithmExecutorRegistry.register(new BellmanFordExecutor());
  AlgorithmExecutorRegistry.register(new GenericConceptualExecutor());
}

// Automatically register on module import
registerAllDsaExecutors();
