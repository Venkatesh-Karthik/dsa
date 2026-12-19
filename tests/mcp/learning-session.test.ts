import { describe, expect, it } from "vitest";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import {
  LearningSessionEngine,
  computeDsaStateDiff,
  hasDsaSemanticDelta,
} from "../../server/dsa/learningSessionModel";

describe("LearningSessionEngine", () => {
  it("records multi-step teaching sessions with semantic diffs and restores checkpoints on Prev/Next", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    // Step 1: create array and largest=10
    dsa.createArray({ id: "nums", values: [10, 25, 7, 42, 18] });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });
    dsa.createVariable({ name: "largest", value: 10 });

    const session = learning.createSession({
      title: "Finding the Largest Element",
      topic: "Arrays / Linear Scan",
      initialStepTitle: "Initialize largest and pointer i",
      initialExplanation: "Assume nums[0] = 10 is the largest so far.",
      snapshot: dsa.getSnapshot(),
      mode: "teach",
    });

    expect(session.steps).toHaveLength(1);
    expect(session.currentStepIndex).toBe(0);

    // Step 2: advance pointer i -> 1, highlight & update largest -> 25
    dsa.movePointer({ pointerId: "ptr-i", index: 1 });
    dsa.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
    });
    dsa.setVariable({ name: "largest", value: 25 });

    const step2 = learning.addStep({
      title: "Check index 1 (25)",
      explanation: "25 > 10, so update largest to 25.",
      snapshot: dsa.getSnapshot(),
    });

    expect(step2.index).toBe(1);
    expect(step2.diffs.some((d) => d.kind === "pointer" && d.action === "moved")).toBe(
      true,
    );
    expect(step2.diffs.some((d) => d.kind === "variable" && d.action === "updated")).toBe(
      true,
    );

    // Step 3: advance pointer i -> 2 (7 < 25, keep 25)
    dsa.movePointer({ pointerId: "ptr-i", index: 2 });
    dsa.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 2 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
    });
    const step3 = learning.addStep({
      title: "Check index 2 (7)",
      explanation: "7 is not greater than 25, so keep largest = 25.",
      snapshot: dsa.getSnapshot(),
    });
    expect(step3.index).toBe(2);

    // Navigate backward to Step 1 (index 0) and confirm DSA state reverts cleanly
    const backTo1 = learning.goToStep(0, dsa);
    expect(backTo1.step.index).toBe(0);
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(0);
    expect(dsa.getSnapshot().variables["largest"].value).toBe(10);

    // Navigate forward to Step 2 (index 1)
    const nextTo2 = learning.nextStep(dsa);
    expect(nextTo2.step.index).toBe(1);
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(1);
    expect(dsa.getSnapshot().variables["largest"].value).toBe(25);

    // Navigate backward again via previousStep
    const prevTo1 = learning.previousStep(dsa);
    expect(prevTo1.step.index).toBe(0);
    expect(dsa.getSnapshot().variables["largest"].value).toBe(10);
  });

  it("preserves student DSA edits on currentSnapshot across Next -> Previous while keeping handwritten annotations", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    dsa.createArray({ id: "nums", values: [10, 25, 7] });
    dsa.createVariable({ name: "largest", value: 10 });
    learning.createSession({
      title: "Max Scan",
      initialExplanation: "Step 1 initial",
      snapshot: dsa.getSnapshot(),
    });

    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 25 });
    dsa.setVariable({ name: "largest", value: 25 });
    learning.addStep({
      title: "Step 2",
      explanation: "Inspect index 1",
      snapshot: dsa.getSnapshot(),
    });

    // Student edits nums[1] to 99 during Step 2 and adds a handwritten whiteboard annotation
    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 99 });
    dsa.applyUserCanvasSync({
      userAnnotations: [
        {
          id: "note-1",
          type: "text",
          text: "What if nums[1] is 99?",
          x: 20,
          y: 20,
          width: 140,
          height: 30,
        },
      ],
    });
    const syncRes = learning.syncUserModification(dsa.getSnapshot());
    expect(syncRes.updated).toBe(true);
    expect(syncRes.step?.modifiedByUser).toBe(true);

    // Navigate backward to Step 1 -> student annotation MUST stay intact!
    learning.previousStep(dsa);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);
    expect(dsa.getSnapshot().userAnnotations[0].text).toBe(
      "What if nums[1] is 99?",
    );
    expect(dsa.getSnapshot().structures.nums.elements[1].value).toBe(25);

    // Navigate forward back to Step 2 -> student's 99 edit on Step 2 MUST still be preserved!
    const backTo2 = learning.nextStep(dsa);
    expect(backTo2.step.modifiedByUser).toBe(true);
    expect(dsa.getSnapshot().structures.nums.elements[1].value).toBe(99);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);

    // Explicit Reset Step restores initial teacher value (25) while keeping annotation
    const reset = learning.resetStep(dsa, 1);
    expect(reset.step.modifiedByUser).toBe(false);
    expect(dsa.getSnapshot().structures.nums.elements[1].value).toBe(25);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);
  });

  it("ignores annotation-only updates in semantic delta check and resets full lesson cleanly", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    dsa.createArray({ id: "nums", values: [5, 12] });
    learning.createSession({
      title: "Lesson",
      initialExplanation: "Start",
      snapshot: dsa.getSnapshot(),
    });
    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 15 });
    learning.addStep({
      title: "Update",
      explanation: "Changed index 1 to 15",
      snapshot: dsa.getSnapshot(),
    });

    const beforeAnno = dsa.getSnapshot();
    dsa.applyUserCanvasSync({
      userAnnotations: [
        { id: "anno-a", type: "freedraw", x: 1, y: 2, width: 10, height: 10 },
      ],
    });
    const afterAnno = dsa.getSnapshot();
    expect(hasDsaSemanticDelta(beforeAnno, afterAnno)).toBe(false);

    learning.syncUserModification(afterAnno);
    expect(learning.getCurrentStep()?.modifiedByUser).toBe(false);

    // Now make a real DSA edit, then resetLesson back to step 0
    dsa.updateArrayElement({ arrayId: "nums", index: 0, value: 100 });
    learning.syncUserModification(dsa.getSnapshot());
    expect(learning.getCurrentStep()?.modifiedByUser).toBe(true);

    const resetAll = learning.resetLesson(dsa);
    expect(resetAll.step?.index).toBe(0);
    expect(dsa.getSnapshot().structures.nums.elements[0].value).toBe(5);
    expect(
      computeDsaStateDiff(beforeAnno, resetAll.restoredState).length,
    ).toBeGreaterThan(0);
  });
});
