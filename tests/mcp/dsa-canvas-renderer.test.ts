import { describe, expect, it } from "vitest";
import { newElement, newElementWith, newTextElement } from "@excalidraw/element";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import {
  ARRAY_START_X,
  ARRAY_START_Y,
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  renderDsaStateToElements,
  type DsaLayoutOverrides,
} from "../../codenora-app/src/dsa-mcp/dsaCanvasRenderer";

describe("DSA Canvas Renderer & Bidirectional Sync", () => {
  it("renders arrays, stacked pointers, variables, and comparisons while preserving user annotations", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ name: "low", arrayId: "nums", index: 0 });
    engine.createPointer({ name: "mid", arrayId: "nums", index: 0 });
    engine.createVariable({ name: "largest", value: 10 });
    engine.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
    });

    const userNote = newTextElement({
      text: "My handwritten note",
      x: 40,
      y: 20,
    });
    const userBox = newElement({
      type: "rectangle",
      x: 500,
      y: 50,
      width: 120,
      height: 80,
    });

    const state = engine.getCanvasState();
    const rendered = renderDsaStateToElements(state);
    expect(rendered.length).toBeGreaterThan(10);

    // Multiple pointers on same index should have distinct X anchors
    const ptrArrows = rendered.filter(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "arrow",
    );
    expect(ptrArrows).toHaveLength(2);
    expect(ptrArrows[0].x).not.toBe(ptrArrows[1].x);

    // Reconcile onto a canvas containing user elements
    const reconciled = reconcileDsaCanvas(state, [userNote, userBox]);
    expect(reconciled.some((e) => e.id === userNote.id)).toBe(true);
    expect(reconciled.some((e) => e.id === userBox.id)).toBe(true);
    expect(reconciled.some((e) => e.customData?.isDsaMcp)).toBe(true);
  });

  it("re-anchors bound pointers when user drags an array and detects manual cell edits", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 20, 30] });
    engine.createPointer({ name: "i", arrayId: "nums", index: 1 });

    const layoutOverrides: DsaLayoutOverrides = {};
    const state = engine.getCanvasState();
    const initial = reconcileDsaCanvas(state, [], layoutOverrides);

    const ptrArrowBefore = initial.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "arrow",
    )!;

    // Simulate dragging all array elements by (+100, +80) and editing cell 1 text from "20" to "99"
    const draggedAndEdited = initial.map((el) => {
      if (el.customData?.dsaKind === "array_cell") {
        if (el.customData.dsaSubRole === "value" && el.customData.dsaIndex === 1) {
          return newElementWith(el, {
            x: el.x + 100,
            y: el.y + 80,
            text: "99",
            originalText: "99",
          } as any);
        }
        return newElementWith(el, {
          x: el.x + 100,
          y: el.y + 80,
        });
      }
      return el;
    });

    const userNote = newTextElement({
      text: "Check index 1",
      x: 10,
      y: 10,
    });
    const withNote = [...draggedAndEdited, userNote];

    const firstCellRect = withNote.find(
      (e) =>
        e.customData?.dsaKind === "array_cell" &&
        e.customData?.dsaSubRole === "rect",
    )!;
    const detected = detectManualCanvasEdits({
      prevElements: initial,
      currentElements: withNote,
      selectedElementIds: { [firstCellRect.id]: true },
      currentState: state,
      layoutOverrides,
    });

    expect(detected.needsLocalReconcile).toBe(true);
    expect(detected.hasSemanticUpdates).toBe(true);
    expect(layoutOverrides.nums).toEqual({
      originX: ARRAY_START_X + 100,
      originY: ARRAY_START_Y + 80,
    });
    expect(detected.syncPayload.elementValueEdits).toHaveLength(1);
    expect(detected.syncPayload.elementValueEdits![0].value).toBe("99");
    expect(detected.syncPayload.userAnnotations).toHaveLength(1);
    expect(detected.syncPayload.selection?.dsaTargets[0].kind).toBe("array_element");

    // Reconciling after drag moves pointer arrow along with the array
    const afterReconcile = reconcileDsaCanvas(state, withNote, layoutOverrides);
    const ptrArrowAfter = afterReconcile.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "arrow",
    )!;
    expect(ptrArrowAfter.x - ptrArrowBefore.x).toBe(100);
    expect(ptrArrowAfter.y - ptrArrowBefore.y).toBe(80);
  });

  it("avoids overlap between pointer at index 0 and title, sizes comparison badges to fit text, and avoids user annotations for detached badges", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ name: "i", arrayId: "nums", index: 0 });
    engine.createVariable({ name: "largest", value: 10 });
    engine.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
      label: "Check nums[1] > largest",
    });

    const rendered = renderDsaStateToElements(engine.getCanvasState());
    const titleEl = rendered.find((e) => e.customData?.dsaKind === "array_title")!;
    const ptrBadge = rendered.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "badge_rect",
    )!;
    expect(titleEl.y + 22).toBeLessThan(ptrBadge.y);

    const cmpRect = rendered.find(
      (e) =>
        e.customData?.dsaKind === "comparison" &&
        e.customData?.dsaSubRole === "rect",
    )!;
    const cmpLabel = rendered.find(
      (e) =>
        e.customData?.dsaKind === "comparison" &&
        e.customData?.dsaSubRole === "label",
    )!;
    expect(cmpRect.width).toBeGreaterThanOrEqual(cmpLabel.width);
    expect(cmpLabel.x).toBeGreaterThanOrEqual(cmpRect.x);

    // Now remove element 0 so pointer 'i' detaches, with a user note right beside the array
    engine.removeElement({ arrayId: "nums", index: 0 });
    const blockingNote = newTextElement({
      text: "User note: check max",
      x: ARRAY_START_X + 200,
      y: ARRAY_START_Y,
    });
    const reconciled = reconcileDsaCanvas(engine.getCanvasState(), [blockingNote]);
    const detachedRect = reconciled.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "detached_rect",
    )!;
    const overlapsHorizontally =
      detachedRect.x < blockingNote.x + Math.max(blockingNote.width, 160) &&
      detachedRect.x + detachedRect.width > blockingNote.x;
    const overlapsVertically =
      detachedRect.y < blockingNote.y + Math.max(blockingNote.height, 24) &&
      detachedRect.y + detachedRect.height > blockingNote.y;
    expect(overlapsHorizontally && overlapsVertically).toBe(false);
  });
});
