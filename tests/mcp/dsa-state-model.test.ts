import { describe, expect, it } from "vitest";
import {
  DsaStateEngine,
  DsaStateError,
} from "../../server/dsa/dsaStateModel";

describe("DsaStateEngine (Canonical Stateful DSA Model)", () => {
  it("creates, inspects, updates, and swaps array elements while preserving element identity", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");

    const { array } = engine.createArray({
      id: "nums",
      label: "nums",
      values: [10, 25, 7, 42, 18],
    });

    expect(array.id).toBe("nums");
    expect(array.elements.map((e) => e.value)).toEqual([10, 25, 7, 42, 18]);

    const firstId = array.elements[0].elementId;
    const updated = engine.updateArrayElement({
      arrayId: "nums",
      index: 0,
      value: 12,
    });
    expect(updated.updatedElement.elementId).toBe(firstId);
    expect(updated.updatedElement.value).toBe(12);

    const swapped = engine.swapElements({
      arrayId: "nums",
      indexA: 1,
      indexB: 3,
    });
    expect(swapped.array.elements.map((e) => e.value)).toEqual([
      12, 42, 7, 25, 18,
    ]);
  });

  it("maintains element-bound pointers across insert and remove operations", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 25, 7, 42] });

    // Element-bound pointer to value 7 (index 2)
    engine.createPointer({
      name: "targetPtr",
      arrayId: "nums",
      index: 2,
      bindingMode: "element",
    });

    // Index-pinned pointer to index 2
    engine.createPointer({
      name: "idxPtr",
      arrayId: "nums",
      index: 2,
      bindingMode: "index",
    });

    // Insert 99 at index 1 -> value 7 shifts from index 2 to index 3
    const afterInsert = engine.insertElement({
      arrayId: "nums",
      index: 1,
      value: 99,
    });
    expect(afterInsert.array.elements.map((e) => e.value)).toEqual([
      10, 99, 25, 7, 42,
    ]);

    const stateAfterInsert = engine.getCanvasState();
    expect(stateAfterInsert.pointers.targetptr.targetIndex).toBe(3);
    expect(stateAfterInsert.pointers.idxptr.targetIndex).toBe(2);
    expect(
      stateAfterInsert.structures.nums.elements[
        stateAfterInsert.pointers.targetptr.targetIndex!
      ].value,
    ).toBe(7);
    expect(
      stateAfterInsert.structures.nums.elements[
        stateAfterInsert.pointers.idxptr.targetIndex!
      ].value,
    ).toBe(25);

    // Removing index 3 (element 7) detaches targetPtr cleanly while idxPtr stays at index 2
    engine.removeElement({ arrayId: "nums", index: 3 });
    const stateAfterRemove = engine.getCanvasState();
    expect(stateAfterRemove.pointers.targetptr.targetIndex).toBeNull();
    expect(stateAfterRemove.pointers.targetptr.targetElementId).toBeNull();
    expect(stateAfterRemove.pointers.targetptr.detachedReason).toBeTruthy();
    expect(stateAfterRemove.pointers.idxptr.targetIndex).toBe(2);
  });

  it("handles variables, comparisons, highlights, and clear_highlights", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 25, 7] });
    engine.createVariable({ name: "largest", value: 10 });

    const cmp = engine.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
      label: "Check new maximum",
    });

    expect(cmp.comparison.relation).toBe(">");
    expect(cmp.comparison.result).toBe(true);

    engine.setVariable({ name: "largest", value: 25 });
    engine.highlightElements({
      arrayId: "nums",
      indices: [1],
      style: "found",
      replace: true,
    });

    let snap = engine.getCanvasState();
    expect(snap.variables.largest.value).toBe(25);
    expect(Object.values(snap.highlights)[0].style).toBe("found");

    engine.clearHighlights({ arrayId: "nums" });
    snap = engine.getCanvasState();
    expect(Object.keys(snap.highlights)).toHaveLength(0);
    expect(snap.comparisons).toHaveLength(0);
  });

  it("applies manual user canvas edits and projects to SemanticState", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const { array } = engine.createArray({ id: "arr", values: [5, 10] });
    engine.createPointer({ name: "i", arrayId: "arr", index: 0 });
    engine.createVariable({ name: "sum", value: 15 });

    const syncRes = engine.applyUserCanvasSync({
      elementValueEdits: [
        {
          arrayId: "arr",
          elementId: array.elements[1].elementId,
          index: 1,
          value: "42",
        },
      ],
      variableValueEdits: [{ name: "sum", value: "47" }],
      userAnnotations: [
        { id: "note-1", type: "text", text: "Check edge case", x: 50, y: 20, width: 120, height: 24 },
      ],
      selection: {
        elementIds: ["el-rect-1"],
        dsaTargets: [
          {
            kind: "array_element",
            structureId: "arr",
            elementId: array.elements[1].elementId,
            index: 1,
          },
        ],
      },
    });

    expect(syncRes.semanticChanged).toBe(true);
    expect(syncRes.state.structures.arr.elements[1].value).toBe(42);
    expect(syncRes.state.variables.sum.value).toBe(47);
    expect(syncRes.state.userAnnotations).toHaveLength(1);
    expect(syncRes.state.selection.dsaTargets[0].index).toBe(1);

    const semantic = engine.projectToSemanticState();
    expect(semantic.entities.has("arr")).toBe(true);
    expect(semantic.entities.has(array.elements[1].elementId)).toBe(true);
    expect(semantic.relationships.size).toBeGreaterThanOrEqual(3);
  });

  it("throws structured DsaStateError on invalid inputs", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "arr", values: [1, 2] });

    expect(() =>
      engine.insertElement({ arrayId: "arr", index: 5, value: 9 }),
    ).toThrow(DsaStateError);

    expect(() =>
      engine.setVariable({ name: "missingVar", value: 1 }),
    ).toThrow(DsaStateError);

    expect(() => engine.getArray("unknown")).toThrow(DsaStateError);
  });

  it("supports contextual CRUD operations (rename/duplicate/remove array, updatePointer, rename/remove variable)", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 1 });
    engine.createVariable({ name: "max", value: 25 });

    // Rename & duplicate array
    const renamed = engine.renameArray({ arrayId: "nums", label: "scores" });
    expect(renamed.array.label).toBe("scores");

    const duplicated = engine.duplicateArray({ arrayId: "nums", newId: "nums_copy" });
    expect(duplicated.array.id).toBe("nums_copy");
    expect(duplicated.array.elements.map((e) => e.value)).toEqual([10, 25, 7]);

    // Update pointer (rename, switch target array, index, binding mode)
    const updatedPtr = engine.updatePointer({
      pointerId: "ptr-i",
      name: "j",
      arrayId: "nums_copy",
      index: 2,
      bindingMode: "index",
    });
    expect(updatedPtr.pointer.name).toBe("j");
    expect(updatedPtr.pointer.targetStructureId).toBe("nums_copy");
    expect(updatedPtr.pointer.targetIndex).toBe(2);
    expect(updatedPtr.pointer.bindingMode).toBe("index");

    // Remove source array without removing pointer bound to copy
    engine.removeArray({ arrayId: "nums" });
    expect(engine.getSnapshot().structures.nums).toBeUndefined();
    expect(engine.getSnapshot().pointers["ptr-i"]).toBeDefined();

    // Rename and remove variable
    const renamedVar = engine.renameVariable({ oldName: "max", newName: "best" });
    expect(renamedVar.variable.name).toBe("best");
    expect(engine.getSnapshot().variables.max).toBeUndefined();
    expect(engine.getSnapshot().variables.best.value).toBe(25);

    engine.removeVariable({ name: "best" });
    expect(engine.getSnapshot().variables.best).toBeUndefined();
  });
});
