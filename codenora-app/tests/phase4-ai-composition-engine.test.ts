import { describe, it, expect } from "vitest";

import { decomposeConcept } from "../ai/composition/semantic-decomposer";
import {
  selectVisualElementsForDecomposition,
  buildRegistryCapabilitySummary,
} from "../ai/composition/element-selector";
import {
  composeConceptVisualization,
  validateLessonComposition,
  validateAndRecoverComposition,
} from "../ai/composition/ai-composition-engine";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import { MockTeachingProvider } from "../ai/backend/mock-provider";
import { createVisualPrimitive } from "../ai/visual-primitives/primitive-factory";

describe("Phase IV: AI-Native Visual Composition Engine", () => {
  it("dynamically decomposes arbitrary concepts across domains and scales complexity", () => {
    const simpleMath = decomposeConcept("Plot a quadratic function graph", {
      depth: "brief",
    });
    expect(simpleMath.intent).toBe("mathematical");
    expect(simpleMath.complexity).toBe("simple");
    expect(simpleMath.components).toHaveLength(1);

    const complexSci = decomposeConcept(
      "Explain a chemical molecule reaction with energy bar chart and comparison of states",
      { depth: "deep" },
    );
    expect(complexSci.complexity).toBe("complex");
    expect(complexSci.components.length).toBeGreaterThanOrEqual(2);
    expect(complexSci.teachingObjectives.length).toBeGreaterThanOrEqual(2);

    const cycle = decomposeConcept(
      "How does the nitrogen cycle feedback loop work?",
    );
    expect(cycle.intent).toBe("cycle");

    const cmp = decomposeConcept("Compare REST API versus GraphQL");
    expect(cmp.intent).toBe("comparison");
    expect(cmp.entities.length).toBeGreaterThanOrEqual(2);
  });

  it("selects appropriate visual elements from VisualElementRegistry based on capabilities", () => {
    const mathDec = decomposeConcept(
      "Explain quadratic function graph with tangent",
    );
    const mathSel = selectVisualElementsForDecomposition(mathDec);
    expect(mathSel.primary.definition.category).toBe("mathematics");
    expect(mathSel.consideredCount).toBeGreaterThan(50);

    const chartDec = decomposeConcept(
      "Show quarterly revenue distribution in a pie chart",
    );
    const chartSel = selectVisualElementsForDecomposition(chartDec);
    expect(chartSel.primary.definition.type).toBe("chart_pie");

    const chemDec = decomposeConcept(
      "Visualize a water molecule with covalent bonds",
    );
    const chemSel = selectVisualElementsForDecomposition(chemDec);
    expect(chemSel.primary.definition.type).toBe("science_molecule");

    const simpleDec = decomposeConcept("Draw a vector", { depth: "brief" });
    const simpleSel = selectVisualElementsForDecomposition(simpleDec);
    expect(simpleSel.supporting).toHaveLength(0);

    const summary = buildRegistryCapabilitySummary();
    expect(summary).toContain("Mathematics");
    expect(summary).toContain("Charts & Data");
  });

  it("composes multi-component lessons with progressive reveal, layout, and timeline sync", () => {
    const result = composeConceptVisualization({
      question:
        "Compare microservices architecture versus monolith with a metrics bar chart and summary table",
      depth: "deep",
    });

    expect(result.validation.valid).toBe(true);
    expect(result.plan.supportingVisuals.length).toBeGreaterThanOrEqual(1);
    expect(result.lesson.initialScene.length).toBeGreaterThanOrEqual(1);
    expect(result.lesson.transformations.length).toBeGreaterThanOrEqual(2);
    expect(result.timeline.moments?.length).toBeGreaterThanOrEqual(3);
    expect(result.sceneGraph.entities.size).toBeGreaterThanOrEqual(1);

    for (const ent of result.sceneGraph.entities.values()) {
      const rendered = createVisualPrimitive(ent, { x: 100, y: 100 });
      expect(rendered.allElements.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("validates compositions, repairs partial errors, and falls back safely on malformed input", () => {
    const brokenLesson: any = {
      id: "broken-1",
      title: "Test Repair",
      topic: "Test Repair",
      initialScene: [
        {
          type: "create_visual_element",
          id: "ok_1",
          elementType: "mind_map_radial",
          label: "Valid Node",
        },
        {
          type: "create_visual_element",
          id: "bad_1",
          elementType: "nonexistent_element_type",
        },
      ],
      transformations: [
        {
          id: "t1",
          title: "Step 1",
          explanation: "Highlight",
          operations: [
            { type: "highlight", target: "ok_1", color: "primary" },
            { type: "highlight", target: "bad_1", color: "danger" },
          ],
        },
      ],
    };

    const errs = validateLessonComposition(brokenLesson);
    expect(errs.length).toBeGreaterThan(0);

    const recovered = validateAndRecoverComposition(
      brokenLesson,
      "Test Repair",
    );
    expect(recovered.report.valid).toBe(true);
    expect(recovered.report.repaired).toBe(true);
    expect(recovered.report.usedFallback).toBe(false);
    expect(validateLessonComposition(recovered.lesson)).toHaveLength(0);

    const emptyRecovered = validateAndRecoverComposition(
      {
        id: "empty",
        title: "Fallback",
        topic: "Fallback",
        initialScene: [],
        transformations: [],
      },
      "Fallback Concept",
    );
    expect(emptyRecovered.report.valid).toBe(true);
    expect(emptyRecovered.report.usedFallback).toBe(true);
    expect(emptyRecovered.lesson.initialScene.length).toBe(1);
  });

  it("grounds deterministic algorithms and replaces generic placeholders in MockTeachingProvider", async () => {
    const detComposed = UniversalConceptIntelligenceEngine.composeVisualization(
      "Explain AVL tree insertion of 10, 20, 30",
    );
    expect(detComposed.validation.valid).toBe(true);
    expect(detComposed.timeline.moments?.length).toBeGreaterThanOrEqual(2);

    const mock = new MockTeachingProvider({ simulateDelayMs: 0 });
    const resp = await mock.generateTeachingLesson({
      prompt: "Explain photosynthesis cycle and energy flow",
    });
    expect(resp.visualLesson).toBeDefined();
    expect(JSON.stringify(resp.visual_actions)).not.toContain("Component 1");
    expect(resp.visualLesson!.initialScene.length).toBeGreaterThanOrEqual(1);
  });
});
