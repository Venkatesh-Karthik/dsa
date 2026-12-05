import { describe, it, expect } from "vitest";

import {
  VisualElementRegistry,
  type VisualElementCategory,
} from "../ai/visual-elements/element-registry";
import {
  createCoordinatePlane,
  createNumberLine,
  createFunctionGraph,
  createVectorVisualization,
  createGeometricElement,
  createMathAnnotation,
  updateMathVisualization,
  type GeometricKind,
} from "../ai/visual-primitives/math-visualization";
import {
  createChartPrimitive,
  validateChartData,
  addChartDataPoint,
  removeChartDataPoint,
  updateChartDataPoint,
  addChartSeries,
  removeChartSeries,
  updateChartPrimitive,
  type ChartPrimitiveProps,
  type ChartType,
} from "../ai/visual-primitives/chart-primitive";
import {
  createMoleculePrimitive,
  validateMoleculeStructure,
  addAtom,
  addBond,
  createPhysicsDiagramPrimitive,
  createCircuitPrimitive,
  createBioStructurePrimitive,
  updateSciencePrimitive,
  type MoleculePrimitiveProps,
} from "../ai/visual-primitives/science-visualization";
import {
  createMindMapPrimitive,
  addMindMapBranch,
  removeMindMapBranch,
  toggleMindMapNodeCollapse,
  updateMindMapNodeLabel,
  createHierarchyPrimitive,
  addHierarchyChild,
  highlightHierarchyPath,
  createRelationshipDiagramPrimitive,
  highlightConnectedNodes,
  createComparisonDiagramPrimitive,
  createDecisionDiagramPrimitive,
  createCycleDiagramPrimitive,
  addCycleNode,
  removeCycleNode,
  reorderCycleNodes,
  type MindMapProps,
  type HierarchyProps,
  type CycleDiagramProps,
} from "../ai/visual-primitives/structured-diagrams";
import {
  createVisualElementByType,
  insertVisualElementToCanvas,
} from "../ai/visual-elements/canvas-element-inserter";
import { validateVisualAction } from "../ai/backend/dsl-validator";
import { createSceneGraphFromActions } from "../ai/scene-state";
import {
  createVisualPrimitive,
  updateVisualPrimitive,
} from "../ai/visual-primitives/primitive-factory";
import { deriveEntityBounds } from "../ai/layout-engine";

describe("Phase III: Specialized Visualization Elements", () => {
  it("builds mathematical coordinate planes, number lines, function graphs, vectors, geometry, and formulas", () => {
    const plane = createCoordinatePlane({
      id: "plane_1",
      x: 50,
      y: 50,
      points: [{ x: 2, y: 3, label: "(2,3)" }],
    });
    expect(plane.allElements.length).toBeGreaterThan(8);
    const mapped = plane.worldToCanvas(0, 0);
    expect(mapped.x).toBeGreaterThan(50);

    const nl = createNumberLine({
      id: "nl_1",
      x: 40,
      y: 40,
      format: "fraction",
      points: [{ value: 1.5, label: "3/2" }],
      highlightRanges: [{ from: -1, to: 2 }],
    });
    expect(nl.allElements.some((e) => e.customData?.subId === "range_0")).toBe(
      true,
    );

    const fnGraph = createFunctionGraph({
      id: "fn_1",
      x: 40,
      y: 40,
      functions: [
        {
          kind: "quadratic",
          a: 0.5,
          b: 0,
          c: -1,
          label: "0.5x²-1",
          tangentAt: 2,
        },
        { kind: "trigonometric", a: 2, b: 1, label: "2sin(x)" },
      ],
    });
    expect(
      fnGraph.allElements.some((e) => e.customData?.subId === "fn_0"),
    ).toBe(true);
    expect(
      fnGraph.allElements.some((e) => e.customData?.subId === "tangent_0"),
    ).toBe(true);

    const vec = createVectorVisualization({
      id: "vec_1",
      x: 20,
      y: 20,
      operation: "add",
      showComponents: true,
    });
    expect(
      vec.allElements.some((e) => e.customData?.subId === "resultant"),
    ).toBe(true);

    const geomKinds: GeometricKind[] = [
      "point",
      "segment",
      "line",
      "ray",
      "angle",
      "circle_geometry",
      "triangle",
      "polygon_geometry",
      "perpendicular",
      "parallel",
    ];
    for (const kind of geomKinds) {
      const g = createGeometricElement({
        id: `geom_${kind}`,
        x: 10,
        y: 10,
        kind,
        label: kind,
      });
      expect(g.allElements.length).toBeGreaterThanOrEqual(2);
    }

    const formula = createMathAnnotation({
      id: "eq_1",
      x: 10,
      y: 10,
      formula: "E = mc²",
      label: "Mass-Energy",
      highlight: true,
    });
    const moved = updateMathVisualization(formula.allElements, {
      x: 110,
      y: 90,
    });
    expect(moved[0].x).toBe(110);
  });

  it("supports all 13 chart types, data validation, editing, selection, and dynamic updates", () => {
    const chartTypes: ChartType[] = [
      "bar",
      "bar_horizontal",
      "bar_vertical",
      "line",
      "pie",
      "donut",
      "scatter",
      "histogram",
      "area",
      "stacked_bar",
      "grouped_bar",
      "stacked_area",
      "multi_line",
    ];

    for (const ct of chartTypes) {
      const res = createChartPrimitive({
        id: `ch_${ct}`,
        x: 50,
        y: 50,
        chartType: ct,
        categories: ["A", "B", "C"],
        series: [
          { id: "s1", name: "Primary", values: [10, 25, 18] },
          { id: "s2", name: "Secondary", values: [14, 19, 22] },
        ],
        selectedSeriesId: "s1",
        selectedPoint: { seriesId: "s1", index: 1 },
      });
      expect(res.allElements.length).toBeGreaterThan(4);
    }

    let props: ChartPrimitiveProps = {
      id: "ch_edit",
      x: 20,
      y: 20,
      chartType: "bar",
      categories: ["Jan", "Feb"],
      series: [{ id: "s1", name: "Sales", values: [100, 140] }],
    };
    expect(validateChartData(props).valid).toBe(true);
    expect(
      validateChartData({ ...props, selectedSeriesId: "missing" }).valid,
    ).toBe(false);

    props = addChartDataPoint(props, "Mar", { s1: 180 });
    expect(props.series[0].values).toHaveLength(3);
    props = updateChartDataPoint(props, "s1", 2, 200);
    props = addChartSeries(props, {
      id: "s2",
      name: "Cost",
      values: [60, 80, 90],
    });
    expect(props.series).toHaveLength(2);
    const rendered = createChartPrimitive(props);
    const updated = updateChartPrimitive(rendered.allElements, {
      ...props,
      x: 100,
    });
    expect(updated[0].x).toBe(100);
    props = removeChartSeries(removeChartDataPoint(props, 0), "s2");
    expect(props.series).toHaveLength(1);
    expect(props.series[0].values).toHaveLength(2);
  });

  it("supports chemistry molecules, physics forces, circuits, and biological structures", () => {
    let molProps: MoleculePrimitiveProps = {
      id: "mol_1",
      x: 50,
      y: 50,
      atoms: [
        { id: "c1", symbol: "C", dx: 80, dy: 90 },
        { id: "o1", symbol: "O", dx: 180, dy: 90 },
      ],
      bonds: [{ from: "c1", to: "o1", order: 2 }],
    };
    expect(validateMoleculeStructure(molProps).valid).toBe(true);
    molProps = addAtom(molProps, { id: "o2", symbol: "O", dx: 260, dy: 90 });
    molProps = addBond(molProps, { from: "o1", to: "o2", order: 1 });
    const mol = createMoleculePrimitive(molProps);
    expect(
      mol.allElements.some((e) => e.customData?.subId === "bond_0_1"),
    ).toBe(true);

    const phys = createPhysicsDiagramPrimitive({
      id: "phys_1",
      x: 40,
      y: 40,
      energyLevels: [
        { label: "KE", value: 70 },
        { label: "PE", value: 30 },
      ],
    });
    expect(
      phys.allElements.some((e) => e.customData?.subId === "en_bar_0"),
    ).toBe(true);

    const circuit = createCircuitPrimitive({ id: "circ_1", x: 10, y: 10 });
    expect(
      circuit.allElements.some((e) => e.customData?.subId === "comp_r1"),
    ).toBe(true);

    const bio = createBioStructurePrimitive({ id: "bio_1", x: 10, y: 10 });
    const movedBio = updateSciencePrimitive(bio.allElements, { x: 90, y: 80 });
    expect(movedBio[0].x).toBe(90);
  });

  it("supports mind maps, hierarchies, relationship diagrams, comparisons, decisions, and cycles", () => {
    let mm: MindMapProps = { id: "mm_1", x: 40, y: 40, layout: "radial" };
    mm = addMindMapBranch(mm, {
      id: "b4",
      label: "Branch 4",
      parentId: "root",
    });
    mm = updateMindMapNodeLabel(mm, "b4", "Updated Branch");
    const mmRes = createMindMapPrimitive(mm);
    expect(
      mmRes.allElements.some((e) => e.customData?.subId === "node_b4"),
    ).toBe(true);

    const collapsed = toggleMindMapNodeCollapse(mm, "b1");
    const mmColRes = createMindMapPrimitive(collapsed);
    expect(
      mmColRes.allElements.some((e) => e.customData?.subId === "node_b1a"),
    ).toBe(false);
    const removed = removeMindMapBranch(mm, "b1");
    expect(removed.nodes?.some((n) => n.id === "b1a")).toBe(false);

    let hier: HierarchyProps = {
      id: "hier_1",
      x: 20,
      y: 20,
      orientation: "top_down",
    };
    hier = addHierarchyChild(hier, {
      id: "h_b1",
      label: "Team B1",
      parentId: "h_b",
    });
    hier = highlightHierarchyPath(hier, ["h_root", "h_b", "h_b1"]);
    const hierRes = createHierarchyPrimitive(hier);
    expect(
      hierRes.allElements.some((e) => e.customData?.subId === "node_h_b1"),
    ).toBe(true);

    const rel = highlightConnectedNodes(
      {
        id: "rel_1",
        x: 10,
        y: 10,
        nodes: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
          { id: "c", label: "C" },
        ],
        edges: [{ from: "a", to: "b", label: "uses", kind: "dependency" }],
      },
      "a",
    );
    const relRes = createRelationshipDiagramPrimitive(rel);
    expect(
      relRes.allElements.some((e) => e.customData?.subId === "edge_0"),
    ).toBe(true);

    const cmp = createComparisonDiagramPrimitive({ id: "cmp_1", x: 10, y: 10 });
    expect(cmp.allElements.length).toBeGreaterThan(4);

    const dec = createDecisionDiagramPrimitive({ id: "dec_1", x: 10, y: 10 });
    expect(
      dec.allElements.some((e) => e.customData?.subId === "decision"),
    ).toBe(true);

    let cyc: CycleDiagramProps = { id: "cyc_1", x: 20, y: 20 };
    cyc = addCycleNode(cyc, { id: "c5", label: "Deploy" });
    cyc = reorderCycleNodes(cyc, 4, 0);
    const cycRes = createCycleDiagramPrimitive({
      ...cyc,
      activeTransitionIndex: 0,
    });
    expect(
      cycRes.allElements.some((e) => e.customData?.subId === "node_c5"),
    ).toBe(true);
    cyc = removeCycleNode(cyc, "c5");
    expect(cyc.nodes).toHaveLength(4);
  });

  it("integrates all Phase III elements into VisualElementRegistry, canvas insertion, DSL, layout, and primitive factory", () => {
    const p3Categories: VisualElementCategory[] = [
      "mathematics",
      "charts",
      "science",
      "mind_maps",
      "hierarchies",
      "relationships",
      "comparison_decision",
      "cycles",
    ];
    const catIds = VisualElementRegistry.getCategories().map((c) => c.id);
    for (const c of p3Categories) {
      expect(catIds).toContain(c);
      const defs = VisualElementRegistry.listByCategory(c);
      expect(defs.length).toBeGreaterThan(0);
      for (const d of defs) {
        const created = createVisualElementByType(d.type, { x: 40, y: 40 });
        expect(created).not.toBeNull();
        expect(created!.allElements.length).toBeGreaterThanOrEqual(2);
      }
    }

    let sceneElements: any[] = [];
    const mockApi = {
      getSceneElements: () => sceneElements,
      getAppState: () => ({
        scrollX: 0,
        scrollY: 0,
        zoom: { value: 1 },
        width: 1200,
        height: 800,
      }),
      updateScene: (p: any) => {
        if (p.elements) {
          sceneElements = p.elements;
        }
      },
    };
    const inserted = insertVisualElementToCanvas(mockApi, "chart_line");
    expect(inserted).not.toBeNull();
    expect(sceneElements.length).toBe(inserted!.elements.length);

    const chartValErrors = validateVisualAction(
      {
        type: "create_visual_element",
        id: "bad_chart",
        elementType: "chart_bar",
        properties: { series: [] },
      },
      0,
      new Set<string>(),
    );
    expect(chartValErrors.length).toBeGreaterThan(0);

    const graph = createSceneGraphFromActions([
      {
        type: "create_visual_element",
        id: "mm_ai",
        elementType: "mind_map_radial",
        label: "Neural Networks",
      } as any,
    ]);
    const entity = graph.entities.get("mm_ai")!;
    expect(entity).toBeDefined();

    const bounds = deriveEntityBounds(entity, { x: 50, y: 50 });
    expect(bounds.width).toBeGreaterThanOrEqual(400);

    const rendered = createVisualPrimitive(entity, { x: 50, y: 50 });
    expect(rendered.allElements.length).toBeGreaterThan(4);
    const updated = updateVisualPrimitive(rendered.allElements, entity, {
      x: 150,
      y: 120,
    });
    expect(updated[0].x).toBe(150);
  });
});
