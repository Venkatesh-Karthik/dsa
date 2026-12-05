import { describe, it, expect } from "vitest";

import {
  inspectCanvasSelection,
  extractCanvasRelationships,
  navigateToRelatedElement,
  buildContextualFollowUpRequest,
  ContextualExplanationCache,
} from "../ai/inspector/contextual-inspector-engine";
import { createVisualElementByType } from "../ai/visual-elements/canvas-element-inserter";
import {
  attachConnectorBetween,
  groupElements,
} from "../ai/canvas-manipulation/canvas-manipulation-engine";

describe("Phase VI: Contextual Inspector & Teaching Intelligence", () => {
  it("dynamically inspects diverse visual elements with element-specific insights", () => {
    const cache = new ContextualExplanationCache();
    const elementTypes = [
      "table_truth",
      "chart_bar",
      "math_coordinate_plane",
      "math_formula",
      "fc_decision",
      "science_molecule",
      "mind_map_radial",
    ];

    for (const type of elementTypes) {
      const created = createVisualElementByType(type, { x: 40, y: 40 })!;
      const res = inspectCanvasSelection(
        created.primaryElement,
        created.allElements,
        { stepIndex: 1, stepTitle: "Explore", cache },
      );
      expect(res.elementType).toBe(type);
      expect(res.learningInsights.length).toBeGreaterThan(0);
      expect(res.followUpPrompts.length).toBeGreaterThanOrEqual(3);
      expect(res.stepContext?.stepTitle).toBe("Explore");
      expect(res.fromCache).toBe(false);
    }
  });

  it("extracts real canvas relationships (connectors and groups) and navigates safely", () => {
    const start = createVisualElementByType("fc_start", {
      id: "n_start",
      x: 40,
      y: 40,
    })!;
    const dec = createVisualElementByType("fc_decision", {
      id: "n_dec",
      x: 260,
      y: 40,
    })!;
    const end = createVisualElementByType("fc_end", {
      id: "n_end",
      x: 500,
      y: 40,
    })!;

    let elements = [
      ...start.allElements,
      ...dec.allElements,
      ...end.allElements,
    ];
    elements = attachConnectorBetween(
      elements,
      start.primaryElement.id,
      dec.primaryElement.id,
      { id: "arr_1" },
    );
    elements = attachConnectorBetween(
      elements,
      dec.primaryElement.id,
      end.primaryElement.id,
      { id: "arr_2" },
    );
    elements = groupElements(
      elements,
      { [start.primaryElement.id]: true, [dec.primaryElement.id]: true },
      "flow_grp",
    ).elements;

    const rels = extractCanvasRelationships(dec.primaryElement, elements);
    expect(
      rels.some(
        (r) => r.direction === "incoming" && r.id === start.primaryElement.id,
      ),
    ).toBe(true);
    expect(
      rels.some(
        (r) => r.direction === "outgoing" && r.id === end.primaryElement.id,
      ),
    ).toBe(true);

    // Connector inspection reports both endpoints
    const arrEl = elements.find((e) => e.id === "arr_1")!;
    const arrInspect = inspectCanvasSelection(arrEl, elements);
    expect(arrInspect.relationships).toHaveLength(2);

    // Safe navigation
    let selectedIds: Record<string, boolean> = {};
    const mockApi = {
      getSceneElements: () => elements,
      updateScene: (p: any) => {
        if (p.appState?.selectedElementIds) {
          selectedIds = p.appState.selectedElementIds;
        }
      },
    };
    expect(navigateToRelatedElement(mockApi, end.primaryElement.id)).toBe(true);
    expect(selectedIds[end.primaryElement.id]).toBe(true);
    expect(navigateToRelatedElement(mockApi, "nonexistent_id")).toBe(false);
  });

  it("caches contextual explanations and builds grounded follow-up TeachingRequests", () => {
    const cache = new ContextualExplanationCache();
    const chart = createVisualElementByType("chart_line", {
      id: "ch_ctx",
      x: 20,
      y: 20,
    })!;

    const first = inspectCanvasSelection(
      chart.primaryElement,
      chart.allElements,
      {
        stepIndex: 0,
        stepTitle: "Trend Overview",
        cache,
      },
    );
    expect(first.fromCache).toBe(false);

    const second = inspectCanvasSelection(
      chart.primaryElement,
      chart.allElements,
      {
        stepIndex: 0,
        stepTitle: "Trend Overview",
        cache,
      },
    );
    expect(second.fromCache).toBe(true);

    // Step change invalidates cache key cleanly
    const stepTwo = inspectCanvasSelection(
      chart.primaryElement,
      chart.allElements,
      {
        stepIndex: 1,
        stepTitle: "Peak Analysis",
        cache,
      },
    );
    expect(stepTwo.fromCache).toBe(false);
    expect(stepTwo.stepContext?.stepIndex).toBe(1);

    const req = buildContextualFollowUpRequest(
      stepTwo,
      stepTwo.followUpPrompts[0].question,
      chart.allElements,
    );
    expect(req.prompt).toContain(stepTwo.elementType);
    expect((req.context?.selectedElements as any)?.[0]?.dslId).toBe(
      chart.primaryElement.id,
    );
    expect(req.context?.currentStep).toBe("Peak Analysis");
  });
});
