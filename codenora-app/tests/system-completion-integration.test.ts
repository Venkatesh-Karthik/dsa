import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/element";

import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import { LessonPlaybackController } from "../ai/lesson-playback-controller";
import {
  syncCanvasChangesToSemanticModel,
  applySpecializedElementEdit,
  serializeLessonSession,
  restoreLessonSession,
  createEmptyManualOverrides,
} from "../ai/canvas-semantic-sync";
import { VisualElementRegistry } from "../ai/visual-elements/element-registry";
import { createVisualElementByType } from "../ai/visual-elements/canvas-element-inserter";
import { deriveEntityBounds } from "../ai/layout-engine";
import { inspectCanvasSelection } from "../ai/inspector/contextual-inspector-engine";
import { SpecializedElementEditor } from "../components/SpecializedElementEditor";
import { SmartZeroContextualPanel } from "../components/SmartZeroContextualPanel";
import {
  attemptDeterministicDslRepair,
  classifyValidationFailure,
} from "../ai/backend/dsl-recovery";
import { NvidiaNemotronProvider } from "../ai/backend/nvidia-provider";
import { ProviderRouter } from "../ai/backend/provider-router";

function makeMockExcalidrawApi(initialElements: any[] = []) {
  let sceneElements = [...initialElements];
  const updates: any[] = [];
  return {
    isDestroyed: false,
    getSceneElements: () => sceneElements,
    getSceneElementsIncludingDeleted: () => sceneElements,
    getAppState: () => ({
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
      width: 1200,
      height: 800,
      selectedElementIds: {},
    }),
    updateScene: (u: any) => {
      updates.push(u);
      if (u.elements) sceneElements = [...u.elements];
    },
    setViewport: () => {},
    getUpdates: () => updates,
  };
}

describe("Final System Completion Integration", () => {
  it("synchronizes manual move, style, text, deletion, and undo back to semantic model and preserves across playback", () => {
    const lesson = {
      id: "sync-lesson",
      title: "Two-Way Sync",
      concept: "Graph Nodes",
      initialScene: [
        { type: "create_box", id: "node-a", label: "Alpha" },
        { type: "create_box", id: "node-b", label: "Beta" },
        { type: "create_arrow", id: "rel-ab", from: "node-a", to: "node-b", label: "links" },
      ],
      transformations: [
        {
          id: "t1",
          title: "Highlight Beta",
          explanation: "Highlight Beta as active.",
          operations: [{ type: "highlight", target: "node-b", color: "primary" }],
        },
        {
          id: "t2",
          title: "Complete Beta",
          explanation: "Highlight Beta as success.",
          operations: [{ type: "highlight", target: "node-b", color: "success" }],
        },
      ],
    };

    const processed = UniversalConceptIntelligenceEngine.processQuestion(
      "Explain node-a to node-b",
      lesson as any,
    );
    const api = makeMockExcalidrawApi();
    const ctrl = new LessonPlaybackController(api as any, processed.timeline, 0);
    ctrl.renderInitial(false);

    const step0Els = api.getSceneElements();
    const nodeAEl = step0Els.find(
      (e) => e.customData?.semanticId === "node-a" && e.type !== "text",
    );
    const nodeATextEl = step0Els.find(
      (e) => e.customData?.semanticId === "node-a" && e.type === "text",
    );
    expect(nodeAEl).toBeDefined();

    // Simulate user dragging node-a, changing its color, editing text, and adding a manual note
    const manualNote = {
      ...nodeAEl,
      id: "user-note-1",
      x: 500,
      y: 400,
      customData: { userNote: true },
    };
    const editedEls = step0Els.map((el) => {
      if (el.id === nodeAEl.id) {
        return newElementWith(el, {
          x: 340,
          y: 260,
          strokeColor: "#dc2626",
        });
      }
      if (nodeATextEl && el.id === nodeATextEl.id) {
        return newElementWith(el as any, { text: "Alpha-Edited" });
      }
      return el;
    });
    editedEls.push(manualNote);

    const syncRes = syncCanvasChangesToSemanticModel({
      currentElements: editedEls,
      previousElements: step0Els,
      timeline: processed.timeline,
      authoritativeModel: processed.authoritativeModel,
      currentIndex: 0,
    });

    expect(syncRes.changed).toBe(true);
    expect(syncRes.overrides.modifiedEntities.has("node-a")).toBe(true);
    expect(processed.timeline.states[0].layoutState?.get("node-a")).toEqual({ x: 340, y: 260 });

    api.updateScene({ elements: syncRes.stampedElements || editedEls });

    // Advance playback forward & backward — manual edits and manual note must NOT be overwritten
    ctrl.next(false);
    const afterNext = api.getSceneElements();
    const nodeAAfterNext = afterNext.find((e) => e.id === nodeAEl.id);
    expect(nodeAAfterNext?.x).toBe(340);
    expect(nodeAAfterNext?.y).toBe(260);
    expect(nodeAAfterNext?.strokeColor).toBe("#dc2626");
    expect(afterNext.some((e) => e.id === "user-note-1")).toBe(true);

    ctrl.prev(false);
    const afterPrev = api.getSceneElements();
    expect(afterPrev.find((e) => e.id === nodeAEl.id)?.x).toBe(340);

    // Simulate manual deletion of node-a and verify it stays deleted on next step, then undo restores it
    const deletedEls = afterPrev.map((e) =>
      e.customData?.semanticId === "node-a" ? newElementWith(e, { isDeleted: true }) : e,
    );
    syncCanvasChangesToSemanticModel({
      currentElements: deletedEls,
      previousElements: afterPrev,
      timeline: processed.timeline,
      authoritativeModel: processed.authoritativeModel,
      currentIndex: 0,
    });
    expect(processed.timeline.manualOverrides?.deletedEntityIds.has("node-a")).toBe(true);
    api.updateScene({ elements: deletedEls });

    ctrl.next(false);
    const activeAfterDeleteNext = api
      .getSceneElements()
      .filter((e) => !e.isDeleted && e.customData?.semanticId === "node-a");
    expect(activeAfterDeleteNext.length).toBe(0);

    // Undo deletion
    syncCanvasChangesToSemanticModel({
      currentElements: afterPrev,
      previousElements: deletedEls,
      timeline: processed.timeline,
      authoritativeModel: processed.authoritativeModel,
      currentIndex: 1,
    });
    expect(processed.timeline.manualOverrides?.deletedEntityIds.has("node-a")).toBe(false);
    ctrl.destroy();
  });

  it("applies interactive SpecializedElementEditor updates with Undo capture and playback preservation", () => {
    const tbl = createVisualElementByType("table_truth", {
      id: "tbl-1",
      x: 100,
      y: 100,
      title: "Truth Table",
    })!;
    const api = makeMockExcalidrawApi(tbl.allElements);

    const onApply = vi.fn((semanticId: string, elementType: string, nextProps: Record<string, any>) => {
      applySpecializedElementEdit({
        excalidrawAPI: api,
        semanticId,
        elementType,
        nextProps,
      });
    });

    const { getByTestId, getByText } = render(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId: "tbl-1",
          elementType: "table_truth",
          displayName: "Truth Table",
          props: tbl.primaryElement.customData?.visualProps || {},
        },
        onApplyEdit: onApply,
      }),
    );

    expect(getByTestId("specialized-editor-table")).toBeTruthy();
    fireEvent.click(getByText("+ Row"));
    expect(onApply).toHaveBeenCalledTimes(1);

    const lastUpdate = api.getUpdates()[api.getUpdates().length - 1];
    expect(lastUpdate.captureUpdate).toBe(CaptureUpdateAction.IMMEDIATELY);
    const updatedPrimary = api
      .getSceneElements()
      .find((e) => e.customData?.subId === "container");
    expect(updatedPrimary?.customData?.rowCount).toBe(5);
    expect(updatedPrimary?.customData?.userModified).toBe(true);
  });

  it("renders SpecializedElementEditor in SmartZeroContextualPanel even without an active AI lesson", () => {
    const tbl = createVisualElementByType("chart_bar", { id: "ch-1", x: 50, y: 50 })!;
    const { getByTestId } = render(
      React.createElement(SmartZeroContextualPanel, {
        activeTab: "analyze",
        onTabChange: () => {},
        onClose: () => {},
        analyzeData: {
          title: "Selected: Bar Chart",
          selectedEntity: { id: "ch-1", label: "Bar Chart", type: "chart_bar" },
        },
        specializedEditor: {
          semanticId: "ch-1",
          elementType: "chart_bar",
          displayName: "Bar Chart",
          props: tbl.primaryElement.customData?.visualProps || {},
        },
        onApplySpecializedEdit: () => {},
      }),
    );
    expect(getByTestId("specialized-editor-chart")).toBeTruthy();
  });

  it("performs deterministic DSL recovery and bounded 1-turn provider correction in ProviderRouter", async () => {
    const repairablePayload = {
      topic: "Truth Table",
      message: "Truth table demo",
      visual_actions: [
        {
          type: "create_visual_element",
          elementType: "truth_table",
          label: "AND Gate",
        },
      ],
    };
    const repairRes = attemptDeterministicDslRepair(repairablePayload, [
      "visual_actions[0] must have a non-empty string 'id'.",
      "visual_actions[0].elementType 'truth_table' must be a registered visual element type.",
    ]);
    expect(repairRes.repaired).toBe(true);
    expect((repairRes.data?.visual_actions?.[0] as any)?.elementType).toBe("table_truth");

    // Corrupted root structure must NOT be falsely repaired locally
    const unrepairable = attemptDeterministicDslRepair(
      { topic: "", message: "Bad", visual_actions: "not-an-array" },
      ["Field 'visual_actions' must be an array of VisualAction items."],
    );
    expect(unrepairable.repaired).toBe(false);
    expect(classifyValidationFailure(["failed intent integrity check"]).providerRetryable).toBe(false);

    // Bounded 1-turn recovery via ProviderRouter
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: "not json at all" } }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  topic: "Stacks",
                  message: "Stack pushes items LIFO.",
                  visual_actions: [{ type: "create_box", id: "s1", label: "Top" }],
                  steps: [
                    {
                      title: "Push",
                      explanation: "Push element",
                      visual_actions: [{ type: "highlight", target: "s1", color: "primary" }],
                    },
                  ],
                }),
              },
            },
          ],
        }),
      });

    const provider = new NvidiaNemotronProvider({
      apiKey: "test-key",
      fetchFn: mockFetch as unknown as typeof fetch,
    });
    const router = new ProviderRouter({ primaryProvider: provider });
    const recovered = await router.generateTeachingResponse({
      prompt: "Explain stack push",
      requestId: "req-recover",
    });
    expect(recovered.topic).toBe("Stacks");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("serializes and restores lesson sessions with specialized visualProps and manualOverrides", () => {
    const chart = createVisualElementByType("chart_pie", {
      id: "pie-1",
      x: 40,
      y: 60,
      title: "Budget",
      categories: ["Ops", "R&D"],
      series: [{ id: "s1", name: "Spend", values: [30, 70] }],
    })!;
    const overrides = createEmptyManualOverrides();
    overrides.deletedEntityIds.add("old-node");
    overrides.modifiedEntities.set("pie-1", {
      semanticId: "pie-1",
      x: 40,
      y: 60,
      visualElementType: "chart_pie",
      visualProps: chart.primaryElement.customData?.visualProps,
      editedAtStep: 0,
      fields: ["geometry", "visualProps"],
      updatedAt: Date.now(),
    });

    const raw = serializeLessonSession({
      lesson: { id: "l1", title: "Budget", concept: "Budget", initialScene: [], transformations: [] },
      currentIndex: 0,
      elements: chart.allElements,
      overrides,
    });

    const restored = restoreLessonSession(raw);
    expect(restored.valid).toBe(true);
    expect(restored.manualOverrides.deletedEntityIds.has("old-node")).toBe(true);
    expect(restored.manualOverrides.modifiedEntities.get("pie-1")?.visualProps?.title).toBe("Budget");
    expect(restored.elements.length).toBe(chart.allElements.length);

    const bad = restoreLessonSession("{broken");
    expect(bad.valid).toBe(false);
  });

  it("passes full lifecycle (create -> bounds -> inspect) for every element in VisualElementRegistry", () => {
    const allDefs = VisualElementRegistry.listAll();
    expect(allDefs.length).toBeGreaterThanOrEqual(70);

    for (const def of allDefs) {
      const created = createVisualElementByType(def.type, { x: 100, y: 100 });
      expect(created).not.toBeNull();
      expect(created!.allElements.length).toBeGreaterThan(0);
      expect(created!.primaryElement.customData?.visualElementType).toBe(def.type);

      const bounds = deriveEntityBounds({
        id: created!.primaryElement.id,
        primitiveType: def.type,
        semanticRole: "component",
        label: def.displayName,
        properties: created!.primaryElement.customData?.visualProps || {},
      });
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.height).toBeGreaterThan(0);

      const inspected = inspectCanvasSelection(created!.primaryElement, created!.allElements);
      expect(inspected.elementId).toBe(created!.primaryElement.id);
    }
  });
});
