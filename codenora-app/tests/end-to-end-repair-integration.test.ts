import { describe, it, expect } from "vitest";

import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import { renderActions, RenderContext } from "../ai/visual-renderer";
import { createVisualElementByType } from "../ai/visual-elements/canvas-element-inserter";
import { reconcileSceneState } from "../ai/scene-reconciler";
import { deriveEntityBounds } from "../ai/layout-engine";
import { formatTeachingUserPrompt } from "../ai/backend/prompts";
import { validateTransformationTimeline } from "../ai/transformation-validator";
import { LessonPlaybackController } from "../ai/lesson-playback-controller";

describe("End-to-End System Repair Integration", () => {
  it("handles create_visual_element and update_visual_element in initialScene and transformations without downgrading", () => {
    const lesson = {
      id: "e2e-ve-lesson",
      title: "Truth Table & Chart Progression",
      concept: "Boolean Logic & Metrics",
      initialScene: [
        {
          type: "create_visual_element",
          id: "logic-tbl",
          elementType: "table_truth",
          title: "AND Gate Truth Table",
          properties: {
            columns: ["A", "B", "A AND B"],
            rows: [
              ["0", "0", "0"],
              ["0", "1", "0"],
            ],
          },
        },
      ],
      transformations: [
        {
          id: "t1",
          title: "Add Remaining Rows",
          explanation: "Add rows for A=1 and highlight the final row.",
          operations: [
            {
              type: "update_visual_element",
              target: "logic-tbl",
              rows: [
                ["0", "0", "0"],
                ["0", "1", "0"],
                ["1", "0", "0"],
                ["1", "1", "1"],
              ],
              highlightRowIndex: 3,
            },
            {
              type: "create_visual_element",
              id: "perf-chart",
              elementType: "chart_bar",
              title: "Gate Output Distribution",
              properties: {
                categories: ["False", "True"],
                series: [{ id: "s1", name: "Count", values: [3, 1] }],
              },
            },
          ],
        },
      ],
    };

    const processed = UniversalConceptIntelligenceEngine.processQuestion(
      "Explain AND gate truth table and output distribution",
      lesson as any,
    );

    expect(processed.timeline.states.length).toBe(2);
    const state0 = processed.timeline.states[0];
    const state1 = processed.timeline.states[1];

    expect(state0.graph.entities.get("logic-tbl")?.primitiveType).toBe("table_truth");
    expect(state1.graph.entities.get("logic-tbl")?.primitiveType).toBe("table_truth");
    expect((state1.graph.entities.get("logic-tbl")?.properties?.rows as any[]).length).toBe(4);
    expect(state1.graph.entities.get("perf-chart")?.primitiveType).toBe("chart_bar");

    const validation = validateTransformationTimeline(processed.timeline, {
      prompt: "Explain AND gate truth table",
      concept: "Boolean Logic",
    });
    expect(validation.valid).toBe(true);
    expect(validation.timeline.states.length).toBe(2);

    const rendered0 = reconcileSceneState(state0, [], lesson.id, false);
    const rendered1 = reconcileSceneState(state1, rendered0.elements, lesson.id, true);
    expect(rendered0.elements.length).toBeGreaterThan(4);
    expect(rendered1.elements.length).toBeGreaterThan(rendered0.elements.length);
  });

  it("renders create_visual_element via visual-renderer.ts without CommonJS require()", () => {
    const ctx = new RenderContext();
    const res = renderActions(
      [
        {
          type: "create_visual_element",
          id: "ve-cmp",
          elementType: "table_comparison",
          title: "REST vs GraphQL",
        },
      ],
      ctx,
    );
    expect(res.errors).toEqual([]);
    expect(res.elements.length).toBeGreaterThan(4);
  });

  it("renders distinct connector and timeline variants from VisualElementRegistry", () => {
    const elbow = createVisualElementByType("conn_elbow", { x: 0, y: 0, width: 200 });
    expect(elbow?.primaryElement.type).toBe("arrow");
    expect((elbow?.primaryElement as any).elbowed).toBe(true);
    expect((elbow?.primaryElement as any).points?.length).toBe(4);

    const dashed = createVisualElementByType("conn_dashed", { x: 0, y: 0, width: 200 });
    expect(dashed?.primaryElement.strokeStyle).toBe("dashed");

    const bidir = createVisualElementByType("conn_bidirectional", { x: 0, y: 0, width: 200 });
    expect((bidir?.primaryElement as any).startArrowhead).toBe("arrow");

    const milestone = createVisualElementByType("timeline_milestone", { label: "v1.0" });
    expect(milestone?.primaryElement.type).toBe("diamond");

    const event = createVisualElementByType("timeline_event", { label: "Deploy" });
    expect(event?.primaryElement.type).toBe("ellipse");

    const progress = createVisualElementByType("timeline_progress", { title: "Build", progress: 75 });
    expect(progress?.allElements.length).toBe(3);
    expect(progress?.primaryElement.customData?.timelineVariant).toBe("timeline_progress");
  });

  it("computes dynamic bounds for VisualElementRegistry tables instead of fixed 320x156", () => {
    const bounds = deriveEntityBounds({
      id: "wide-tbl",
      primitiveType: "table_comparison",
      semanticRole: "table",
      label: "Comparison",
      properties: {
        columns: ["Metric", "Approach Alpha Implementation", "Approach Beta Implementation", "Notes"],
        rows: [
          ["Time Complexity", "O(n log n)", "O(n^2)", "Worst case comparison"],
          ["Space Complexity", "O(n)", "O(1)", "Auxiliary memory"],
          ["Stability", "Stable", "Unstable", "Order preservation"],
          ["Cache Locality", "Moderate", "High", "Sequential access"],
          ["Parallelism", "High", "Low", "Divide and conquer"],
        ],
      },
    });
    expect(bounds.width).toBeGreaterThan(320);
    expect(bounds.height).toBeGreaterThan(156);
  });

  it("injects VisualElementRegistry recommendations into live LLM user prompts", () => {
    const mathPrompt = formatTeachingUserPrompt({
      prompt: "Plot a quadratic function graph and show its tangent",
    });
    expect(mathPrompt).toContain("VISUAL ELEMENT REGISTRY GUIDANCE");
    expect(mathPrompt).toContain("math_function_graph");

    const chartPrompt = formatTeachingUserPrompt({
      prompt: "Show quarterly revenue distribution in a pie chart",
    });
    expect(chartPrompt).toContain("chart_pie");
  });

  it("prunes redundant no-op states and preserves meaningful progression in playback", () => {
    const lesson = {
      id: "prune-test",
      title: "State Progression",
      concept: "Progression",
      initialScene: [
        { type: "create_box", id: "n1", label: "Start" },
      ],
      transformations: [
        {
          id: "t1",
          title: "Activate",
          explanation: "Highlight n1",
          operations: [{ type: "highlight", target: "n1", color: "primary" }],
        },
        {
          id: "t2-noop",
          title: "No-op Duplicate",
          explanation: "Same highlight again",
          operations: [{ type: "highlight", target: "n1", color: "primary" }],
        },
        {
          id: "t3",
          title: "Complete",
          explanation: "Mark n1 success",
          operations: [{ type: "highlight", target: "n1", color: "success" }],
        },
      ],
    };

    const processed = UniversalConceptIntelligenceEngine.processQuestion(
      "Explain state progression",
      lesson as any,
    );
    const val = validateTransformationTimeline(processed.timeline, {
      prompt: "Explain state progression",
    });

    // t2-noop should be pruned, leaving fewer states than the 4 unpruned states (>= 2 distinct states)
    expect(val.timeline.states.length).toBeGreaterThanOrEqual(2);
    expect(val.timeline.states.length).toBeLessThan(4);

    const sceneUpdates: any[] = [];
    const mockApi: any = {
      isDestroyed: false,
      getSceneElements: () => [],
      getSceneElementsIncludingDeleted: () => [],
      getAppState: () => ({ scrollX: 0, scrollY: 0, zoom: { value: 1 }, width: 1200, height: 800 }),
      updateScene: (u: any) => sceneUpdates.push(u),
      setViewport: () => {},
    };
    const ctrl = new LessonPlaybackController(mockApi, val.timeline, 0);
    ctrl.renderInitial(false);
    expect(ctrl.getState().totalSteps).toBe(val.timeline.states.length);
    ctrl.next(false);
    expect(ctrl.getState().currentIndex).toBe(1);
    ctrl.prev(false);
    expect(ctrl.getState().currentIndex).toBe(0);
    ctrl.destroy();
    expect(sceneUpdates.length).toBeGreaterThanOrEqual(3);
  });
});
