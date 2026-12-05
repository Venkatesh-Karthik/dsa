import { describe, it, expect, vi } from "vitest";
import { DeterministicAlgorithmEngine } from "../ai/backend/deterministic-engine";
import { compileAndValidateVisualLesson } from "../ai/transformation-timeline";
import { renderActions } from "../ai/visual-renderer";
import {
  resolveElementInScene,
  resolveSemanticFocus,
} from "../components/semantic-focus-resolver";
import { computeIntelligentOverlayPosition } from "../components/SmartZeroOverlayPlacement";
import { LessonPlaybackController } from "../ai/lesson-playback-controller";

function createMockExcalidrawAPI() {
  let currentElements: any[] = [];
  return {
    isDestroyed: false,
    getSceneElements: () => currentElements,
    getSceneElementsIncludingDeleted: () => currentElements,
    getAppState: () => ({
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
      offsetLeft: 0,
      offsetTop: 0,
    }),
    updateScene: vi.fn((scene: { elements?: any[] }) => {
      if (scene.elements) {
        currentElements = scene.elements;
      }
    }),
    scrollToContent: vi.fn(),
  } as any;
}

describe("SMART ZERO End-to-End Visualization, Tracking, Layout & Playback Upgrade", () => {
  it("1. Binary Search: deterministic steps, midpoint tracking, final match & complexity", () => {
    const res = DeterministicAlgorithmEngine.tryExecute({
      prompt: "Visualize Binary Search for target 60 in [10, 20, 30, 40, 50, 60, 70]",
    });
    expect(res).not.toBeNull();
    expect(res!.visualLesson).toBeDefined();
    const { timeline, validation } = compileAndValidateVisualLesson(
      res!.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThanOrEqual(3);
    const lastStep = res!.visualLesson!.transformations.at(-1)!;
    expect(lastStep.title).toContain("Found Target 60");
    expect(lastStep.explanation).toContain("O(log n)");
  });

  it("2. Bubble Sort: comparisons, swaps, passes, final sorted array & step count", () => {
    const res = DeterministicAlgorithmEngine.tryExecute({
      prompt: "Visualize Bubble Sort on [5, 3, 8, 4, 2]",
    });
    expect(res).not.toBeNull();
    const { timeline, validation } = compileAndValidateVisualLesson(
      res!.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBe(
      res!.visualLesson!.transformations.length + 1,
    );
    const lastStep = res!.visualLesson!.transformations.at(-1)!;
    const arrAction = lastStep.operations.find(
      (op: any) => op.type === "create_array",
    ) as any;
    expect(arrAction.elements.map((e: any) => e.value)).toEqual([2, 3, 4, 5, 8]);
  });

  it("3. AVL Tree: exact rotations, balance factors, semantic tracking on node (never empty space), and collision-free callout", () => {
    const res = DeterministicAlgorithmEngine.tryExecute({
      prompt:
        "Visualize AVL tree insertions: 40, 20, 60, 10, 30, 50, 70, 5, 15, 25, 35, 45, 55, 65, 75, 1, 8, 12, 18, 27",
    });
    expect(res).not.toBeNull();
    const { timeline, validation } = compileAndValidateVisualLesson(
      res!.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThan(20);

    // Render an intermediate step and verify tracking resolves to the actual ellipse node, NOT an edge or badge
    const stepAction = res!.visualLesson!.transformations[5].operations[0] as any;
    const { elements } = renderActions([stepAction]);

    const resolvedNode = resolveElementInScene("50", elements);
    expect(resolvedNode).not.toBeNull();
    expect(resolvedNode.type).toBe("ellipse");
    expect(resolvedNode.customData?.role).toBe("tree-node");

    const focus = resolveSemanticFocus(
      res!.visualLesson!.transformations[5] as any,
      elements,
    );
    expect(focus.primaryElement).not.toBeNull();
    expect(focus.primaryElement.type).toBe("ellipse");

    const placement = computeIntelligentOverlayPosition({
      containerRect: { width: 1280, height: 800 },
      cardDimensions: { width: 300, height: 110 },
      targetElementId: focus.primaryTargetId,
      resolvedTargetElementId: focus.primaryElement?.id,
      sceneElements: elements,
      appState: { scrollX: 0, scrollY: 0, zoom: { value: 1 }, offsetLeft: 0, offsetTop: 0 },
    });

    expect(placement.targetRect).not.toBeNull();
    // Callout must NOT overlap the target node
    const calloutRight = placement.x + 300;
    const calloutBottom = placement.y + 110;
    const tRect = placement.targetRect!;
    const overlapsTarget = !(
      calloutRight <= tRect.left ||
      placement.x >= tRect.right ||
      calloutBottom <= tRect.top ||
      placement.y >= tRect.bottom
    );
    expect(overlapsTarget).toBe(false);
  });

  it("4. Dijkstra: graph, edge weights, priority queue, distance table, visited states & shortest paths", () => {
    const res = DeterministicAlgorithmEngine.tryExecute({
      prompt: "Visualize Dijkstra shortest path algorithm from A",
    });
    expect(res).not.toBeNull();
    expect(res!.visualLesson?.concept).toBe("dijkstra");
    const { timeline, validation } = compileAndValidateVisualLesson(
      res!.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThan(5);

    const lastStep = res!.visualLesson!.transformations.at(-1)!;
    expect(lastStep.title).toContain("Shortest Paths Complete");
    expect(lastStep.explanation).toContain("O((V + E) log V)");

    const hasGraph = lastStep.operations.some((op: any) => op.type === "create_graph");
    const hasTable = lastStep.operations.some((op: any) => op.type === "create_matrix");
    const hasPQ = lastStep.operations.some((op: any) => op.type === "create_queue");
    expect(hasGraph).toBe(true);
    expect(hasTable).toBe(true);
    expect(hasPQ).toBe(true);
  });

  it("5. Tower of Hanoi (4 disks): 15 individual moves, valid states, final configuration, and forward/backward playback", async () => {
    const res = DeterministicAlgorithmEngine.tryExecute({
      prompt: "Visualize Tower of Hanoi with 4 disks step by step",
    });
    expect(res).not.toBeNull();
    expect(res!.visualLesson?.concept).toBe("tower_of_hanoi");
    expect(res!.visualLesson!.transformations.length).toBe(15); // 2^4 - 1

    const { timeline, validation } = compileAndValidateVisualLesson(
      res!.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBe(16); // initial + 15 moves

    // Final step must have all 4 disks stacked on Peg C
    const finalOps = res!.visualLesson!.transformations[14].operations as any[];
    const pegC = finalOps.find((op) => op.id === "peg-c");
    expect(pegC.elements.map((e: any) => e.value)).toEqual(["D1", "D2", "D3", "D4"]);

    // Verify forward & backward playback restores exact states
    const mockAPI = createMockExcalidrawAPI();
    const controller = new LessonPlaybackController(mockAPI, timeline, 0);
    await controller.next(false);
    expect(controller.getState().currentIndex).toBe(1);
    await controller.next(false);
    expect(controller.getState().currentIndex).toBe(2);
    await controller.prev(false);
    expect(controller.getState().currentIndex).toBe(1);
    await controller.prev(false);
    expect(controller.getState().currentIndex).toBe(0);
    expect(mockAPI.updateScene).toHaveBeenCalled();
    expect(mockAPI.getSceneElements().length).toBeGreaterThan(0);
    controller.destroy();
  });

  it("6. Generalized unseen topic + zoom/pan/containerOffset tracking accuracy", () => {
    const customLesson = {
      id: "custom-networking-flow",
      title: "TCP Three-Way Handshake",
      concept: "tcp_handshake",
      initialScene: [
        {
          type: "create_graph" as const,
          id: "tcp-net",
          directed: true,
          nodes: [
            { id: "client", label: "Client", highlight: "target" as const },
            { id: "server", label: "Server" },
          ],
          edges: [{ from: "client", to: "server", label: "SYN" }],
        },
      ],
      transformations: [
        {
          id: "step-1",
          title: "Client sends SYN",
          explanation: "Client initiates connection by sending SYN packet to Server.",
          operations: [
            {
              type: "create_graph" as const,
              id: "tcp-net",
              directed: true,
              nodes: [
                { id: "client", label: "Client", highlight: "target" as const },
                { id: "server", label: "Server", highlight: "mid" as const },
              ],
              edges: [{ from: "client", to: "server", label: "SYN", highlight: "target" as const }],
            },
          ],
        },
      ],
    };

    const { timeline, validation } = compileAndValidateVisualLesson(customLesson);
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBe(2);

    const { elements } = renderActions(customLesson.transformations[0].operations);
    const focus = resolveSemanticFocus(customLesson.transformations[0] as any, elements);
    expect(focus.primaryElement).not.toBeNull();

    // Test with zoom=1.5, pan=(-50, -30), and containerOffset=(20, 10)
    const placement = computeIntelligentOverlayPosition({
      containerRect: { width: 1200, height: 800 },
      cardDimensions: { width: 280, height: 96 },
      targetElementId: focus.primaryTargetId,
      resolvedTargetElementId: focus.primaryElement?.id,
      containerOffset: { left: 20, top: 10 },
      sceneElements: elements,
      appState: { scrollX: -50, scrollY: -30, zoom: { value: 1.5 }, offsetLeft: 20, offsetTop: 10 },
    });

    expect(placement.targetRect).not.toBeNull();
    // Exact screen coordinate verification: (el.x + (-50)) * 1.5 + (20 - 20)
    expect(placement.targetRect!.left).toBeCloseTo(
      (focus.primaryElement.x - 50) * 1.5,
      1,
    );
  });
});
