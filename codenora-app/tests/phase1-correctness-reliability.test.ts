import { describe, it, expect, vi } from "vitest";

import { SemanticRepairEngine } from "../ai/correctness-engine";
import { validateTeachingResponse } from "../ai/backend/dsl-validator";
import { DeterministicAlgorithmEngine } from "../ai/backend/deterministic-engine";
import { AlgorithmInvariants } from "../ai/executors/algorithm-invariants";
import { LessonPlaybackController } from "../ai/lesson-playback-controller";
import {
  createEmptySceneGraph,
  addEntity,
  removeEntity,
} from "../ai/scene-graph";
import {
  createSceneGraphFromActions,
  createSceneState,
} from "../ai/scene-state";
import {
  compileVisualLesson,
  compileAndValidateVisualLesson,
} from "../ai/transformation-timeline";
import { validateTransformationTimeline } from "../ai/transformation-validator";
import { validateSceneVisualInvariants } from "../ai/visual-validation";
import { CONFIDENCE_KNOWN } from "../ai/confidence-model";

import type { SemanticState, SemanticWorld } from "../ai/semantic-world";

function createMockAPI(options?: { throwOnUpdate?: boolean }) {
  let elements: any[] = [];
  return {
    isDestroyed: false,
    getSceneElements: () => elements,
    getSceneElementsIncludingDeleted: () => elements,
    getAppState: () => ({
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
      offsetLeft: 0,
      offsetTop: 0,
    }),
    updateScene: vi.fn((scene: { elements?: any[] }) => {
      if (options?.throwOnUpdate) {
        throw new Error("Simulated render failure");
      }
      if (scene.elements) {
        elements = scene.elements;
      }
    }),
    scrollToContent: vi.fn(),
  } as any;
}

describe("Phase I: Visualization Correctness & Reliability Engine", () => {
  describe("1. Reliable Visualization State Model & Repair", () => {
    it("deduplicates world entities and drops dangling relationships in SemanticRepairEngine", () => {
      const world: SemanticWorld = {
        entities: [
          {
            id: "n1",
            type: "Box",
            label: "Node 1",
            properties: { color: "blue" },
          },
          {
            id: "n1",
            type: "Box",
            label: "Node 1 Updated",
            properties: { highlight: "accent" },
          },
          {
            id: "n2",
            type: "Box",
            label: "Node 2",
            properties: {},
          },
        ],
        relationships: [
          {
            id: "r1",
            type: "connects",
            source: "n1",
            target: "n2",
            direction: "forward",
          },
          {
            id: "r-dangling",
            type: "connects",
            source: "n1",
            target: "missing-node",
            direction: "forward",
          },
        ],
        properties: {},
        states: [],
        rules: [],
        constraints: [],
        goals: [],
        observations: [],
        derivedValues: [],
        dependencies: [],
        transformations: [],
        confidence: CONFIDENCE_KNOWN,
      };

      const { world: repaired, repairedCount } =
        SemanticRepairEngine.repairSemanticWorld(world);

      expect(repairedCount).toBeGreaterThanOrEqual(2);
      expect(repaired.entities).toHaveLength(2);
      const mergedN1 = repaired.entities.find((e) => e.id === "n1")!;
      expect(mergedN1.label).toBe("Node 1 Updated");
      expect(mergedN1.properties.color).toBe("blue");
      expect(mergedN1.properties.highlight).toBe("accent");
      expect(repaired.relationships).toHaveLength(1);
      expect(repaired.relationships[0].id).toBe("r1");
    });

    it("detects matrix row, highlightRowIndex, tree pointer, and balanceFactor changes in hasMeaningfulDifference", () => {
      const makeState = (
        index: number,
        rows: string[][],
        highlightRowIndex: number,
        balanceFactor: number,
      ): SemanticState => ({
        id: `s-${index}`,
        index,
        name: `State ${index}`,
        description: "desc",
        entities: new Map([
          [
            "tbl",
            {
              id: "tbl",
              type: "Table",
              label: "Table",
              properties: { rows, highlightRowIndex },
            },
          ],
          [
            "node-1",
            {
              id: "node-1",
              type: "TreeNode",
              label: "10",
              value: 10,
              properties: { balanceFactor, left: "node-2" },
            },
          ],
        ]),
        relationships: new Map(),
        properties: {},
        derivedValues: {},
        conditions: [],
        observations: [],
      });

      const s0 = makeState(0, [["A", "0"]], 0, 0);
      const sRowChanged = makeState(1, [["A", "5"]], 0, 0);
      const sRowHlChanged = makeState(1, [["A", "0"]], 1, 0);
      const sBfChanged = makeState(1, [["A", "0"]], 0, -1);

      expect(
        SemanticRepairEngine.hasMeaningfulDifference(s0, sRowChanged),
      ).toBe(true);
      expect(
        SemanticRepairEngine.hasMeaningfulDifference(s0, sRowHlChanged),
      ).toBe(true);
      expect(SemanticRepairEngine.hasMeaningfulDifference(s0, sBfChanged)).toBe(
        true,
      );
    });

    it("cascades deletions across relationships and annotations and clamps out-of-range table highlights", () => {
      const graph = createEmptySceneGraph();
      addEntity(graph, {
        id: "a",
        primitiveType: "GenericEntity",
        label: "A",
      });
      addEntity(graph, {
        id: "b",
        primitiveType: "GenericEntity",
        label: "B",
      });
      graph.relationships.set("e-ab", {
        id: "e-ab",
        type: "connects",
        sourceEntityId: "a",
        targetEntityId: "b",
      });
      graph.annotations.set("ann-a", {
        id: "ann-a",
        targetEntityId: "a",
        type: "pointer",
        text: "curr",
      });

      expect(removeEntity(graph, "a")).toBe(true);
      expect(graph.relationships.size).toBe(0);
      expect(graph.annotations.size).toBe(0);

      const matrixGraph = createSceneGraphFromActions([
        {
          type: "create_matrix",
          id: "m1",
          label: "Dist",
          colHeaders: ["Node", "Dist"],
          rows: [
            ["A", "0"],
            ["B", "4"],
          ],
          highlights: [{ row: 99, col: 0, color: "target" }],
        } as any,
      ]);
      const tbl = matrixGraph.entities.get("m1")!;
      expect(tbl.properties?.highlightRowIndex).toBe(1);
    });
  });

  describe("2. Visualization Validation Engine", () => {
    it("validates visualLesson.transformations in validateTeachingResponse", () => {
      const invalidLesson = {
        message: "Demo",
        visualLesson: {
          title: "Broken Lesson",
          initialScene: [{ type: "create_box", id: "b1", label: "B1" }],
          transformations: [
            {
              id: "t1",
              title: "",
              operations: [{ type: "not_a_real_action", id: "x" }],
            },
          ],
        },
      };

      const invalidRes = validateTeachingResponse(invalidLesson);
      expect(invalidRes.valid).toBe(false);
      expect(invalidRes.errors.length).toBeGreaterThanOrEqual(1);
      expect(
        invalidRes.errors.some((e) =>
          e.includes("visualLesson.transformations[0]"),
        ),
      ).toBe(true);

      const validLesson = {
        message: "Valid Demo",
        visualLesson: {
          title: "Valid Lesson",
          initialScene: [{ type: "create_box", id: "b1", label: "B1" }],
          transformations: [
            {
              id: "t1",
              title: "Highlight B1",
              explanation: "Focus on B1",
              operations: [
                { type: "highlight", target: "b1", color: "accent" },
              ],
            },
          ],
        },
      };

      const validRes = validateTeachingResponse(validLesson);
      expect(validRes.valid).toBe(true);
    });

    it("prunes dangling annotations and keeps states, meta, and moments 1:1 synchronized after duplicate-step pruning", () => {
      const g0 = createSceneGraphFromActions([
        { type: "create_box", id: "n1", label: "Start" } as any,
      ]);
      const g1Dup = createSceneGraphFromActions([
        { type: "create_box", id: "n1", label: "Start" } as any,
      ]);
      g1Dup.annotations.set("orphan-ann", {
        id: "orphan-ann",
        targetEntityId: "non-existent",
        type: "pointer",
        text: "ptr",
      });
      const g2 = createSceneGraphFromActions([
        { type: "create_box", id: "n1", label: "Start" } as any,
        { type: "create_box", id: "n2", label: "Done" } as any,
        { type: "create_arrow", id: "e1", from: "n1", to: "n2" } as any,
      ]);

      const s0 = createSceneState(
        g0,
        new Map([["n1", { x: 100, y: 100 }]]),
        undefined,
        0,
      );
      const s1 = createSceneState(
        g1Dup,
        new Map([["n1", { x: 100, y: 100 }]]),
        undefined,
        1,
      );
      const s2 = createSceneState(
        g2,
        new Map([
          ["n1", { x: 100, y: 100 }],
          ["n2", { x: 320, y: 100 }],
        ]),
        undefined,
        2,
      );

      const timeline = {
        lessonId: "sync-test",
        topic: "Sync",
        states: [s0, s1, s2],
        meta: [
          { id: "m0", title: "Step 0", explanation: "Init" },
          { id: "m1", title: "Step 1 Duplicate", explanation: "No-op" },
          { id: "m2", title: "Step 2 Final", explanation: "Added n2" },
        ],
        moments: [s0, s1, s2].map((st, idx) => ({
          id: `mom-${idx}`,
          transformationId: `m${idx}`,
          stepIndex: idx,
          totalSteps: 3,
          worldVersion: idx,
          beforeWorldVersion: Math.max(0, idx - 1),
          afterWorldVersion: idx,
          beforeState: st,
          afterState: st,
          semanticChanges: {
            addedEntities: [],
            removedEntities: [],
            updatedEntities: [],
            addedRelationships: [],
            removedRelationships: [],
          },
          visualState: st,
          affectedEntities: [],
          affectedRelationships: [],
          title: `Moment ${idx}`,
          explanation: `Exp ${idx}`,
          narration: `Exp ${idx}`,
          semanticFocus: { type: "region" as const, entityIds: [] },
          durationHint: 2000,
          importance: "NORMAL" as const,
        })),
        currentIndex: 0,
      };

      const res = validateTransformationTimeline(timeline);
      expect(res.valid).toBe(true);
      expect(res.repaired).toBe(true);
      expect(res.timeline.states).toHaveLength(2);
      expect(res.timeline.meta).toHaveLength(2);
      expect(res.timeline.moments).toHaveLength(2);
      expect(res.timeline.moments![1].title).toBe("Moment 2");
      expect(res.timeline.moments![1].stepIndex).toBe(1);
      expect(res.timeline.moments![1].totalSteps).toBe(2);
      expect(res.timeline.states[1].version).toBe(1);
    });

    it("detects non-finite coordinates and dangling relationships in validateSceneVisualInvariants", () => {
      const g = createEmptySceneGraph();
      addEntity(g, { id: "a", primitiveType: "GenericEntity", label: "A" });
      g.relationships.set("bad-rel", {
        id: "bad-rel",
        type: "connects",
        sourceEntityId: "a",
        targetEntityId: "missing",
      });
      const pos = new Map([["a", { x: Number.NaN, y: 100 }]]);
      const inv = validateSceneVisualInvariants(g, pos, {
        x: 0,
        y: 0,
        width: 200,
        height: 100,
      });
      expect(inv.valid).toBe(false);
      expect(
        inv.violations.some((v) => v.code === "RELATIONSHIP_VALIDITY"),
      ).toBe(true);
      expect(inv.violations.some((v) => v.code === "LAYOUT_VALIDITY")).toBe(
        true,
      );
    });
  });

  describe("3. Teaching Step Synchronization & Operation Correctness", () => {
    it("computes accurate semanticChanges and focused entityIds in compileVisualLesson", () => {
      const timeline = compileVisualLesson({
        id: "focus-sync",
        title: "Progressive Graph",
        concept: "graph",
        initialScene: [
          { type: "create_box", id: "n1", label: "Input" },
          { type: "create_box", id: "n2", label: "Output" },
        ],
        transformations: [
          {
            id: "t1",
            title: "Connect Input to Output",
            explanation: "Link n1 to n2 and highlight n2",
            operations: [
              { type: "create_arrow", id: "e1", from: "n1", to: "n2" },
              { type: "highlight", target: "n2", color: "target" },
            ],
          },
        ],
      } as any);

      expect(timeline.moments).toHaveLength(2);
      const step1Moment = timeline.moments![1];
      expect(step1Moment.semanticChanges.updatedEntities).toContain("n2");
      expect(step1Moment.semanticChanges.addedRelationships).toContain("e1");
      expect(step1Moment.semanticFocus.entityIds).toEqual(["n2"]);
    });

    it("rejects empty relationship endpoints and cascades tree node cleanup in applyOperationToGraph", () => {
      const timeline = compileVisualLesson({
        id: "tree-cleanup",
        title: "Tree Cleanup",
        concept: "tree",
        initialScene: [
          {
            type: "create_tree",
            id: "t",
            root: "n10",
            nodes: [
              { id: "n10", value: 10, left: "n5" },
              { id: "n5", value: 5 },
            ],
          },
          {
            type: "annotate_pointer",
            id: "ptr-5",
            target: "t-n5",
            label: "leaf",
          },
        ],
        transformations: [
          {
            id: "t1",
            title: "Prune n5 and ignore broken edge",
            explanation: "Remove n5 cleanly",
            operations: [
              {
                type: "create_tree",
                id: "t",
                root: "n10",
                nodes: [{ id: "n10", value: 10 }],
              },
              { type: "create_arrow", id: "bad-edge", from: "", to: "t-n10" },
            ],
          },
        ],
      } as any);

      const finalGraph = timeline.states[1].graph;
      expect(finalGraph.entities.has("t-n5")).toBe(false);
      expect(finalGraph.annotations.has("ptr-5")).toBe(false);
      expect(finalGraph.relationships.has("bad-edge")).toBe(false);
    });
  });

  describe("4. Playback State Reliability, Recovery & Error Handling", () => {
    const buildThreeStepTimeline = () =>
      compileVisualLesson({
        id: "playback-reliability",
        title: "Playback Reliability",
        concept: "array",
        initialScene: [
          {
            type: "create_array",
            id: "arr",
            elements: [{ value: 1 }, { value: 2 }],
          },
        ],
        transformations: [
          {
            id: "t1",
            title: "Highlight 0",
            explanation: "Check index 0",
            operations: [{ type: "highlight", target: "arr-0", color: "mid" }],
          },
          {
            id: "t2",
            title: "Highlight 1",
            explanation: "Check index 1",
            operations: [
              { type: "highlight", target: "arr-1", color: "found" },
            ],
          },
        ],
      } as any);

    it("cancels mid-transition pending index on pause() and stop()", () => {
      vi.useFakeTimers();
      const api = createMockAPI();
      const timeline = buildThreeStepTimeline();
      const ctrl = new LessonPlaybackController(api, timeline, 0);
      ctrl.renderInitial(false);

      expect(ctrl.next(true)).toBe(true);
      expect(ctrl.getStatus()).toBe("TRANSITIONING");
      expect(ctrl.getPendingIndex()).toBe(1);

      ctrl.pause();
      expect(ctrl.getStatus()).toBe("PAUSED");
      expect(ctrl.getCurrentIndex()).toBe(0);
      expect(ctrl.getPendingIndex()).toBe(0);

      ctrl.reconcileSceneToState();
      expect(ctrl.getCurrentIndex()).toBe(0);

      ctrl.destroy();
      vi.useRealTimers();
    });

    it("restores Step 0 on replay() after mountBranchMoment() even when currentIndex is 0", () => {
      const api = createMockAPI();
      const timeline = buildThreeStepTimeline();
      const ctrl = new LessonPlaybackController(api, timeline, 0);
      ctrl.renderInitial(false);

      const branchGraph = createSceneGraphFromActions([
        {
          type: "create_box",
          id: "whatif-box",
          label: "What-If Branch",
        } as any,
      ]);
      const branchState = createSceneState(
        branchGraph,
        new Map([["whatif-box", { x: 150, y: 150 }]]),
      );
      ctrl.mountBranchMoment({
        ...timeline.moments![0],
        visualState: branchState,
      });
      expect(
        api
          .getSceneElements()
          .some(
            (e: any) => !e.isDeleted && e.customData?.dslId === "whatif-box",
          ),
      ).toBe(true);

      ctrl.replay();
      expect(ctrl.getCurrentIndex()).toBe(0);
      expect(
        api
          .getSceneElements()
          .some(
            (e: any) => !e.isDeleted && e.customData?.dslId === "whatif-box",
          ),
      ).toBe(false);
      expect(
        api
          .getSceneElements()
          .some((e: any) => !e.isDeleted && e.customData?.dslId === "arr-0"),
      ).toBe(true);

      ctrl.destroy();
    });

    it("does not emit spurious PAUSED status on setSpeed() during active playback", () => {
      vi.useFakeTimers();
      const api = createMockAPI();
      const timeline = buildThreeStepTimeline();
      const ctrl = new LessonPlaybackController(api, timeline, 0);
      ctrl.renderInitial(false);

      const statuses: string[] = [];
      ctrl.subscribe((s) => statuses.push(s.status));

      ctrl.play();
      statuses.length = 0;
      ctrl.setSpeed(2);

      expect(statuses).not.toContain("PAUSED");
      expect(ctrl.getStatus()).toBe("PLAYING");
      expect(ctrl.getState().speed).toBe(2);

      ctrl.destroy();
      vi.useRealTimers();
    });

    it("rolls back pendingIndex, halts playback, and surfaces lastError if rendering throws", () => {
      const api = createMockAPI();
      const timeline = buildThreeStepTimeline();
      const ctrl = new LessonPlaybackController(api, timeline, 0);
      ctrl.renderInitial(false);

      api.updateScene = vi.fn(() => {
        throw new Error("Canvas write failed");
      });

      ctrl.next(false);
      expect(ctrl.getCurrentIndex()).toBe(0);
      expect(ctrl.getPendingIndex()).toBe(0);
      expect(ctrl.getStatus()).toBe("IDLE");
      expect(ctrl.getState().lastError).toBe("Canvas write failed");

      ctrl.clearError();
      expect(ctrl.getState().lastError).toBeNull();
      ctrl.destroy();
    });

    it("handles empty timeline safely without crashing", () => {
      const api = createMockAPI();
      const emptyTimeline = {
        lessonId: "empty",
        states: [],
        meta: [],
        currentIndex: 0,
      };
      const ctrl = new LessonPlaybackController(api, emptyTimeline, 0);
      expect(() => ctrl.renderInitial(false)).not.toThrow();
      expect(() => ctrl.replay()).not.toThrow();
      expect(() => ctrl.reconcileSceneToState()).not.toThrow();
      expect(ctrl.next(false)).toBe(false);
      expect(ctrl.prev(false)).toBe(false);
      ctrl.destroy();
    });
  });

  describe("5. Deterministic Simulators & Invariant Integration", () => {
    it.each([
      { prompt: "AVL tree insertions: 30, 20, 10, 25, 40, 50", concept: "avl" },
      {
        prompt: "Binary Search Tree insert 50, 30, 70, 20, 40",
        concept: "bst",
      },
      {
        prompt: "Binary search for target 40 in [10, 20, 30, 40, 50, 60]",
        concept: "binary_search",
      },
      { prompt: "Bubble sort [5, 1, 4, 2, 8]", concept: "bubble_sort" },
      { prompt: "Dijkstra shortest path from A", concept: "dijkstra" },
      { prompt: "BFS traversal starting from A", concept: "bfs" },
      { prompt: "Tower of Hanoi with 3 disks", concept: "hanoi" },
    ])(
      "produces valid DSL, compiled timeline, and synchronized moments for $concept",
      ({ prompt }) => {
        const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
        expect(res).not.toBeNull();
        const dslValidation = validateTeachingResponse(res);
        expect(dslValidation.valid).toBe(true);

        const { timeline, validation } = compileAndValidateVisualLesson(
          res!.visualLesson!,
          { prompt },
        );
        expect(validation.valid).toBe(true);
        expect(timeline.states.length).toBeGreaterThanOrEqual(2);
        expect(timeline.moments?.length).toBe(timeline.states.length);
      },
    );

    it("verifies AlgorithmInvariants for Heap, Linked List, DLL, and Dijkstra weights", () => {
      const heapEntities = new Map([
        [
          "h-0",
          {
            id: "h-0",
            type: "ArrayElement",
            label: "2",
            value: 2,
            properties: { index: 0 },
          },
        ],
        [
          "h-1",
          {
            id: "h-1",
            type: "ArrayElement",
            label: "5",
            value: 5,
            properties: { index: 1 },
          },
        ],
        [
          "h-2",
          {
            id: "h-2",
            type: "ArrayElement",
            label: "8",
            value: 8,
            properties: { index: 2 },
          },
        ],
      ]);
      expect(
        AlgorithmInvariants.validateHeapProperty(heapEntities, "min_heap")
          .passed,
      ).toBe(true);
      expect(
        AlgorithmInvariants.validateHeapProperty(heapEntities, "max_heap")
          .passed,
      ).toBe(false);

      const llEntities = new Map([
        [
          "n1",
          {
            id: "n1",
            type: "LinkedListNode",
            label: "1",
            value: 1,
            semanticRole: "head",
            properties: {},
          },
        ],
        [
          "n2",
          {
            id: "n2",
            type: "LinkedListNode",
            label: "2",
            value: 2,
            semanticRole: "node",
            properties: {},
          },
        ],
      ]);
      const llRels = new Map([
        [
          "next-1-2",
          {
            id: "next-1-2",
            type: "next",
            source: "n1",
            target: "n2",
            direction: "forward" as const,
          },
        ],
        [
          "prev-2-1",
          {
            id: "prev-2-1",
            type: "prev",
            source: "n2",
            target: "n1",
            direction: "forward" as const,
          },
        ],
      ]);
      expect(
        AlgorithmInvariants.validateLinkedListPointers(llEntities, llRels)
          .passed,
      ).toBe(true);
      expect(
        AlgorithmInvariants.validateDoublyLinkedListSymmetry(llEntities, llRels)
          .passed,
      ).toBe(true);

      const badWeights = new Map([
        [
          "e1",
          {
            id: "e1",
            type: "connects",
            source: "A",
            target: "B",
            direction: "forward" as const,
            properties: { weight: -3 },
          },
        ],
      ]);
      expect(
        AlgorithmInvariants.validateDijkstraWeights(badWeights).passed,
      ).toBe(false);
    });
  });
});
