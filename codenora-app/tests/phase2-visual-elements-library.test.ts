import { describe, it, expect } from "vitest";

import {
  VisualElementRegistry,
  type VisualElementCategory,
} from "../ai/visual-elements/element-registry";
import {
  createPresetTable,
  createTablePrimitive,
  updateTablePrimitive,
  addTableRow,
  removeTableRow,
  addTableColumn,
  removeTableColumn,
  updateTableCell,
  updateTableHeader,
  type TablePrimitiveProps,
  type TableVariant,
} from "../ai/visual-primitives/table-primitive";
import {
  createShapePrimitive,
  createFlowchartPrimitive,
  updateShapePrimitive,
  getElementConnectionAnchors,
  type ShapeVariant,
  type FlowchartVariant,
} from "../ai/visual-primitives/shape-library";
import {
  createContainerPrimitive,
  fitContainerToElements,
  groupElementsIntoContainer,
  ungroupContainer,
  createSwimlanePrimitive,
  addSwimlaneLane,
  removeSwimlaneLane,
  getLaneContentBounds,
  type ContainerVariant,
} from "../ai/visual-primitives/container-swimlane";
import {
  createTimelinePrimitive,
  addTimelineItem,
  removeTimelineItem,
  updateTimelinePrimitive,
  type TimelinePrimitiveProps,
  type TimelineVariant,
} from "../ai/visual-primitives/timeline-primitive";
import { createConnectorPrimitive } from "../ai/connector-renderer";
import {
  snapPointToElementAnchors,
  type ConnectorVariant,
} from "../ai/visual-reasoning/connector-router";
import {
  createVisualElementByType,
  findNonOverlappingPosition,
  insertVisualElementToCanvas,
} from "../ai/visual-elements/canvas-element-inserter";
import { validateVisualAction } from "../ai/backend/dsl-validator";
import { createSceneGraphFromActions } from "../ai/scene-state";
import { createVisualPrimitive } from "../ai/visual-primitives/primitive-factory";
import { deriveEntityBounds } from "../ai/layout-engine";

describe("Phase II: Core Visual Elements Library", () => {
  it("VisualElementRegistry covers all 7 categories and validates/resolves elements", () => {
    const categories = VisualElementRegistry.getCategories();
    const expected: VisualElementCategory[] = [
      "basic_shapes",
      "flowchart",
      "tables",
      "containers",
      "swimlanes",
      "connectors",
      "timeline",
    ];
    const categoryIds = categories.map((c) => c.id);
    for (const cat of expected) {
      expect(categoryIds).toContain(cat);
      expect(VisualElementRegistry.listByCategory(cat).length).toBeGreaterThan(
        0,
      );
    }
    expect(VisualElementRegistry.listAll().length).toBeGreaterThanOrEqual(70);

    const validation = VisualElementRegistry.validateProps("hexagon", {
      width: 10,
      height: 10,
    });
    expect(validation.valid).toBe(false);
    expect(validation.errors.length).toBeGreaterThan(0);

    const resolved = VisualElementRegistry.resolveForConcept("truth table");
    expect(resolved?.type).toBe("table_truth");
  });

  it("supports all 12 structured table variants and row/col/cell editing", () => {
    const variants: TableVariant[] = [
      "standard",
      "comparison",
      "matrix",
      "decision",
      "truth",
      "frequency",
      "trace",
      "state_transition",
      "io",
      "summary",
      "ranking",
      "timeline",
    ];
    for (const variant of variants) {
      const table = createPresetTable(variant, `tbl_${variant}`, 100, 100);
      expect(table.variant).toBe(variant);
      expect(table.allElements.length).toBeGreaterThan(4);
      expect(table.bounds.width).toBeGreaterThan(80);
    }

    let props: TablePrimitiveProps = {
      id: "edit_tbl",
      x: 50,
      y: 50,
      columns: ["Key", "Value"],
      rows: [["A", "1"]],
      highlightColIndex: 1,
      highlightCells: [{ row: 0, col: 1 }],
    };
    props = addTableRow(props, ["B", "2"]);
    expect(props.rows).toHaveLength(2);
    props = addTableColumn(props, "Notes", "ok");
    expect(props.columns).toHaveLength(3);
    props = updateTableCell(props, 1, 2, "updated");
    props = updateTableHeader(props, 2, "Status");
    const rendered = createTablePrimitive(props);
    const cellEl = rendered.allElements.find(
      (e) => e.customData?.subId === "cell_1_2",
    ) as any;
    expect(cellEl?.text).toBe("updated");
    const colEl = rendered.allElements.find(
      (e) => e.customData?.subId === "col_2",
    ) as any;
    expect(colEl?.text).toBe("Status");

    const updatedEls = updateTablePrimitive(rendered.allElements, {
      ...props,
      x: 150,
      y: 120,
    });
    expect(updatedEls[0].x).toBe(150);

    const shrunk = removeTableColumn(removeTableRow(props, 0), 2);
    expect(shrunk.rows).toHaveLength(1);
    expect(shrunk.columns).toHaveLength(2);
  });

  it("creates and updates expanded basic shapes and flowchart elements with anchors", () => {
    const shapes: ShapeVariant[] = [
      "diamond",
      "rhombus",
      "hexagon",
      "pentagon",
      "trapezoid",
      "parallelogram",
      "octagon",
      "capsule",
      "cloud",
      "star",
      "cross",
      "callout",
      "speech_bubble",
      "thought_bubble",
      "document",
      "multi_document",
      "database_cylinder",
      "manual_input",
      "display",
      "preparation",
      "delay",
      "bracket_left",
      "bracket_right",
    ];
    for (const s of shapes) {
      const res = createShapePrimitive({
        id: `sh_${s}`,
        x: 40,
        y: 60,
        shapeKind: s,
        label: s,
      });
      expect(res.allElements.length).toBeGreaterThanOrEqual(1);
      expect(res.anchors.length).toBe(5);
    }

    const fcTypes: FlowchartVariant[] = [
      "fc_start",
      "fc_end",
      "fc_process",
      "fc_decision",
      "fc_input",
      "fc_output",
      "fc_io",
      "fc_document",
      "fc_multi_document",
      "fc_database",
      "fc_manual_operation",
      "fc_preparation",
      "fc_delay",
      "fc_predefined_process",
      "fc_subroutine",
      "fc_merge",
      "fc_connector",
      "fc_off_page_connector",
      "fc_annotation",
    ];
    for (const fc of fcTypes) {
      const res = createFlowchartPrimitive({
        id: `fc_${fc}`,
        x: 100,
        y: 100,
        shapeKind: fc,
      });
      expect(res.primaryElement.customData?.shapeKind).toBe(fc);
    }

    const hex = createShapePrimitive({
      id: "hex_move",
      x: 10,
      y: 20,
      shapeKind: "hexagon",
      label: "Before",
    });
    const moved = updateShapePrimitive(hex.allElements, {
      x: 110,
      y: 120,
      label: "After",
      highlight: true,
    });
    expect(moved[0].x).toBe(110);
    const anchors = getElementConnectionAnchors({
      id: "hex_move",
      x: 100,
      y: 100,
      width: 120,
      height: 80,
    });
    expect(anchors.find((a) => a.side === "right")?.x).toBe(220);
  });

  it("supports containers, grouping/ungrouping, and horizontal/vertical swimlanes", () => {
    const containerTypes: ContainerVariant[] = [
      "basic",
      "section",
      "system_boundary",
      "logical_group",
      "layer",
      "nested",
    ];
    for (const cv of containerTypes) {
      const c = createContainerPrimitive({
        id: `cont_${cv}`,
        x: 50,
        y: 50,
        variant: cv,
      });
      expect(c.primaryElement.customData?.containerVariant).toBe(cv);
    }

    const s1 = createShapePrimitive({
      id: "c1",
      x: 100,
      y: 100,
      shapeKind: "rectangle",
      label: "A",
    });
    const s2 = createShapePrimitive({
      id: "c2",
      x: 300,
      y: 140,
      shapeKind: "ellipse",
      label: "B",
    });
    const children = [s1.primaryElement, s2.primaryElement];
    const fitted = fitContainerToElements(children, 24, 32);
    expect(fitted.width).toBeGreaterThan(200);

    const grouped = groupElementsIntoContainer("grp_1", children, {
      title: "API Layer",
      variant: "layer",
    });
    expect(grouped.updatedChildren[0].groupIds).toContain(
      grouped.container.groupId,
    );

    const ungrouped = ungroupContainer(grouped.container.groupId, [
      ...grouped.container.allElements,
      ...grouped.updatedChildren,
    ]);
    expect(ungrouped.some((e) => e.customData?.semanticId === "grp_1")).toBe(
      false,
    );
    expect(ungrouped[0].groupIds).not.toContain(grouped.container.groupId);

    let swProps = {
      id: "sw_1",
      x: 40,
      y: 40,
      orientation: "horizontal" as const,
      lanes: ["Client", "Server"],
    };
    swProps = addSwimlaneLane(swProps, "Database") as any;
    expect(swProps.lanes).toHaveLength(3);
    const sw = createSwimlanePrimitive(swProps);
    expect(sw.laneBounds).toHaveLength(3);
    expect(getLaneContentBounds(sw, 1)?.title).toBe("Server");
    swProps = removeSwimlaneLane(swProps, 2) as any;
    expect(swProps.lanes).toHaveLength(2);
  });

  it("supports all 10 connector variants, anchor snapping, and all 7 timeline variants", () => {
    const connVariants: ConnectorVariant[] = [
      "straight",
      "elbow",
      "orthogonal",
      "curved",
      "bezier",
      "arc",
      "bidirectional",
      "dashed",
      "dotted",
      "branching",
    ];
    for (const v of connVariants) {
      const c = createConnectorPrimitive({
        id: `conn_${v}`,
        x: 50,
        y: 50,
        endX: 250,
        endY: 110,
        variant: v,
        label: v,
      });
      expect(c.primaryElement.type).toBe("arrow");
      if (v === "branching") {
        expect(
          c.allElements.some((e) => e.customData?.subId === "branch"),
        ).toBe(true);
      }
    }

    const snapped = snapPointToElementAnchors(
      { x: 205, y: 148 },
      { x: 100, y: 100, width: 100, height: 100 },
      24,
    );
    expect(snapped.snapped).toBe(true);
    expect(snapped.side).toBe("right");

    const tlVariants: TimelineVariant[] = [
      "timeline_horizontal",
      "timeline_vertical",
      "milestone",
      "event_marker",
      "sequence_block",
      "duration_block",
      "progress_indicator",
    ];
    for (const tv of tlVariants) {
      const tl = createTimelinePrimitive({
        id: `tl_${tv}`,
        x: 60,
        y: 80,
        variant: tv,
        title: tv,
      });
      expect(tl.allElements.length).toBeGreaterThanOrEqual(2);
    }

    let tlProps: TimelinePrimitiveProps = {
      id: "tl_edit",
      x: 0,
      y: 0,
      items: [{ label: "Step 1" }, { label: "Step 2" }],
    };
    tlProps = addTimelineItem(tlProps, { label: "Step 3" });
    expect(tlProps.items).toHaveLength(3);
    const tlCreated = createTimelinePrimitive(tlProps);
    const tlMoved = updateTimelinePrimitive(tlCreated.allElements, {
      x: 80,
      y: 90,
    });
    expect(tlMoved[0].x).toBe(80);
    tlProps = removeTimelineItem(tlProps, 0);
    expect(tlProps.items).toHaveLength(2);
  });

  it("inserts every registered visual element onto canvas without overlap and integrates with AI DSL/layout", () => {
    for (const def of VisualElementRegistry.listAll()) {
      const created = createVisualElementByType(def.type, { x: 50, y: 50 });
      expect(created).not.toBeNull();
      expect(created!.allElements.length).toBeGreaterThanOrEqual(1);
    }

    let sceneElements: any[] = [];
    let appState: any = {
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
      width: 1000,
      height: 700,
    };
    const mockApi = {
      getSceneElements: () => sceneElements,
      getAppState: () => appState,
      updateScene: (payload: any) => {
        if (payload.elements) {
          sceneElements = payload.elements;
        }
        if (payload.appState) {
          appState = { ...appState, ...payload.appState };
        }
      },
    };

    const first = insertVisualElementToCanvas(mockApi, "fc_decision");
    const second = insertVisualElementToCanvas(mockApi, "table_truth");
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(sceneElements.length).toBe(
      first!.elements.length + second!.elements.length,
    );
    expect(appState.selectedElementIds[second!.primaryId]).toBe(true);

    const pos = findNonOverlappingPosition(sceneElements, 150, 80, {
      x: first!.bounds.x,
      y: first!.bounds.y,
    });
    expect(pos.x !== first!.bounds.x || pos.y !== first!.bounds.y).toBe(true);

    // AI DSL validation + SceneGraph + PrimitiveFactory + LayoutEngine
    const validErrors = validateVisualAction(
      {
        type: "create_visual_element",
        id: "ve_1",
        elementType: "hexagon",
        label: "Service",
      },
      0,
      new Set<string>(),
    );
    expect(validErrors).toHaveLength(0);

    const invalidErrors = validateVisualAction(
      {
        type: "create_visual_element",
        id: "ve_bad",
        elementType: "unknown_widget_xyz",
      },
      0,
      new Set<string>(),
    );
    expect(invalidErrors.length).toBeGreaterThan(0);

    const graph = createSceneGraphFromActions([
      {
        type: "create_visual_element",
        id: "ve_1",
        elementType: "swimlane_horizontal",
        title: "Auth Flow",
        properties: { lanes: ["Browser", "Backend"] },
      } as any,
    ]);
    const entity = graph.entities.get("ve_1");
    expect(entity).toBeDefined();

    const rendered = createVisualPrimitive(entity!, { x: 100, y: 120 });
    expect(rendered.allElements.length).toBeGreaterThan(3);

    const bounds = deriveEntityBounds(
      {
        id: "sw_bounds",
        primitiveType: "Swimlane",
        properties: { lanes: ["A", "B", "C"] },
      } as any,
      { x: 10, y: 20 },
    );
    expect(bounds.width).toBeGreaterThanOrEqual(500);
    expect(bounds.height).toBeGreaterThanOrEqual(400);
  });
});
