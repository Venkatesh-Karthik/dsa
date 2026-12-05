import { describe, it, expect } from "vitest";

import {
  selectElements,
  selectGroup,
  selectAllElements,
  getSelectedElements,
  moveSelectedElements,
  resizeElements,
  groupElements,
  ungroupElements,
  alignElements,
  distributeElements,
  reorderLayers,
  setElementsLocked,
  copyElementsToClipboard,
  cutElements,
  pasteElementsFromClipboard,
  duplicateElements,
  deleteElements,
  updateElementsStyle,
  attachConnectorBetween,
  updateConnectorProperties,
  getContextualActionsForSelection,
  CanvasHistoryManager,
  preserveManualModifications,
} from "../ai/canvas-manipulation/canvas-manipulation-engine";
import { createShapePrimitive } from "../ai/visual-primitives/shape-library";
import { createVisualElementByType } from "../ai/visual-elements/canvas-element-inserter";

describe("Phase V: Advanced Canvas Manipulation and Visual Editing", () => {
  it("supports unified selection, multi-selection, group selection, and select all", () => {
    const s1 = createShapePrimitive({
      id: "s1",
      x: 50,
      y: 50,
      shapeKind: "rectangle",
      label: "Node 1",
    }).primaryElement;
    const s2 = createShapePrimitive({
      id: "s2",
      x: 250,
      y: 50,
      shapeKind: "ellipse",
      label: "Node 2",
    }).primaryElement;
    const s3 = createShapePrimitive({
      id: "s3",
      x: 450,
      y: 50,
      shapeKind: "diamond",
      label: "Node 3",
    }).primaryElement;

    let sel = selectElements({}, [s1.id], "replace");
    sel = selectElements(sel, [s2.id], "add");
    expect(getSelectedElements([s1, s2, s3], sel)).toHaveLength(2);
    sel = selectElements(sel, [s1.id], "remove");
    expect(Object.keys(sel)).toEqual([s2.id]);

    const grouped = groupElements([s1, s2, s3], {
      [s1.id]: true,
      [s2.id]: true,
    });
    const grpSel = selectGroup(grouped.elements, grouped.groupId);
    expect(grpSel[s1.id]).toBe(true);
    expect(grpSel[s2.id]).toBe(true);

    const allSel = selectAllElements(grouped.elements);
    expect(Object.keys(allSel)).toHaveLength(3);
  });

  it("moves, resizes, and keeps attached connectors synchronized", () => {
    const a = createShapePrimitive({
      id: "n1",
      x: 100,
      y: 100,
      width: 120,
      height: 60,
      shapeKind: "rectangle",
      label: "A",
    }).primaryElement;
    const b = createShapePrimitive({
      id: "n2",
      x: 360,
      y: 100,
      width: 120,
      height: 60,
      shapeKind: "rectangle",
      label: "B",
    }).primaryElement;

    let els = attachConnectorBetween([a, b], a.id, b.id, { id: "conn_ab" });
    els = moveSelectedElements(els, { [b.id]: true }, 100, 50);
    const movedB = els.find((e) => e.id === b.id)!;
    expect(movedB.x).toBe(460);
    expect(movedB.y).toBe(150);

    const arrow = els.find((e) => e.id === "conn_ab") as any;
    expect(arrow.points[1][0]).toBe(360);
    expect(arrow.points[1][1]).toBe(50);

    els = updateConnectorProperties(els, "conn_ab", {
      strokeStyle: "dashed",
      reverseDirection: true,
    });
    const revArrow = els.find((e) => e.id === "conn_ab") as any;
    expect(revArrow.strokeStyle).toBe("dashed");
    expect(revArrow.startBinding.elementId).toBe(b.id);

    els = resizeElements(
      els,
      { [a.id]: true },
      {
        width: 180,
        preserveAspectRatio: true,
      },
    );
    const resizedA = els.find((e) => e.id === a.id)!;
    expect(resizedA.width).toBe(180);
    expect(resizedA.height).toBe(90);
  });

  it("supports grouping, nested grouping, ungrouping, alignment, distribution, and layer ordering", () => {
    const a = createShapePrimitive({
      id: "g_a",
      x: 100,
      y: 100,
      width: 80,
      height: 40,
      shapeKind: "rectangle",
    }).primaryElement;
    const b = createShapePrimitive({
      id: "g_b",
      x: 220,
      y: 160,
      width: 80,
      height: 40,
      shapeKind: "rectangle",
    }).primaryElement;
    const c = createShapePrimitive({
      id: "g_c",
      x: 460,
      y: 220,
      width: 80,
      height: 40,
      shapeKind: "rectangle",
    }).primaryElement;

    const inner = groupElements(
      [a, b, c],
      { [a.id]: true, [b.id]: true },
      "inner_grp",
    );
    const outer = groupElements(
      inner.elements,
      { [a.id]: true, [b.id]: true, [c.id]: true },
      "outer_grp",
    );
    expect(outer.elements[0].groupIds).toContain("inner_grp");
    expect(outer.elements[0].groupIds).toContain("outer_grp");

    const ungroupedOnce = ungroupElements(outer.elements, { [a.id]: true });
    expect(ungroupedOnce[0].groupIds).toContain("inner_grp");
    expect(ungroupedOnce[0].groupIds).not.toContain("outer_grp");

    const aligned = alignElements(
      [a, b, c],
      { [a.id]: true, [b.id]: true, [c.id]: true },
      "top",
    );
    expect(aligned.every((e) => e.y === 100)).toBe(true);

    const distributed = distributeElements(
      aligned,
      { [a.id]: true, [b.id]: true, [c.id]: true },
      "horizontal",
    );
    const xs = distributed.map((e) => e.x);
    expect(xs[1] - xs[0]).toBe(xs[2] - xs[1]);

    const reordered = reorderLayers(
      distributed,
      { [a.id]: true },
      "bring_to_front",
    );
    expect(reordered[reordered.length - 1].id).toBe(a.id);
  });

  it("enforces locking protection, copy/cut/paste/duplicate/delete, and context-aware actions", () => {
    const a = createShapePrimitive({
      id: "lk_a",
      x: 40,
      y: 40,
      shapeKind: "hexagon",
      label: "A",
    }).primaryElement;
    const b = createShapePrimitive({
      id: "lk_b",
      x: 240,
      y: 40,
      shapeKind: "circle",
      label: "B",
    }).primaryElement;

    let els = setElementsLocked([a, b], { [a.id]: true }, true);
    els = moveSelectedElements(els, { [a.id]: true }, 50, 50);
    expect(els[0].x).toBe(40); // locked element did not move

    els = deleteElements(els, { [a.id]: true });
    expect(els[0].isDeleted).toBe(false); // locked element protected from delete

    const lockedActions = getContextualActionsForSelection(els, {
      [a.id]: true,
    });
    expect(lockedActions).toContain("unlock");
    expect(lockedActions).not.toContain("delete");

    els = setElementsLocked(els, { [a.id]: true }, false);
    const clip = copyElementsToClipboard(els, { [a.id]: true, [b.id]: true });
    const pasted = pasteElementsFromClipboard(els, clip, { dx: 40, dy: 40 });
    expect(pasted.pastedIds).toHaveLength(2);
    expect(pasted.pastedIds[0]).not.toBe(a.id);

    const dup = duplicateElements(els, { [b.id]: true });
    expect(dup.duplicatedIds).toHaveLength(1);

    const cut = cutElements(els, { [b.id]: true });
    expect(cut.clipboard.elements).toHaveLength(1);
    expect(cut.elements.find((e) => e.id === b.id)?.isDeleted).toBe(true);
  });

  it("supports style editing, undo/redo history, and preserves manual edits across AI updates", () => {
    const chart = createVisualElementByType("chart_bar", {
      id: "ch_1",
      x: 50,
      y: 50,
    })!;
    const history = new CanvasHistoryManager();
    const initialEls = chart.allElements;
    const sel = { [chart.primaryElement.id]: true };

    history.pushSnapshot(initialEls, sel, "style");
    const styled = updateElementsStyle(initialEls, sel, {
      strokeColor: "#1d4ed8",
      backgroundColor: "#dbeafe",
      opacity: 90,
    });
    expect(styled[0].strokeColor).toBe("#1d4ed8");
    expect(styled[0].customData?.userModified).toBe(true);

    const undone = history.undo(styled, sel)!;
    expect(undone.elements[0].strokeColor).toBe(initialEls[0].strokeColor);
    const redone = history.redo(undone.elements, sel)!;
    expect(redone.elements[0].strokeColor).toBe("#1d4ed8");

    // Manual edit preservation against incoming AI regeneration
    const movedByUser = moveSelectedElements(styled, sel, 120, 80);
    const freshAi = createVisualElementByType("chart_bar", {
      id: "ch_1",
      x: 50,
      y: 50,
    })!.allElements;
    const preserved = preserveManualModifications(movedByUser, freshAi);
    expect(preserved[0].x).toBe(170);
    expect(preserved[0].y).toBe(130);
    expect(preserved[0].strokeColor).toBe("#1d4ed8");
  });
});
