import { describe, it, expect } from "vitest";
import { newElement, newTextElement } from "@excalidraw/element";
import {
  validateEducationalMetadata,
  tagElementWithMetadata,
  getEducationalMetadata,
  isEducationalElement,
  filterElementsByActivity,
  filterElementsByRole,
  filterElementsByScaffold,
  extractStudentResponses,
  calculateActivityMetrics,
  createTemplatePromptBox,
  createTemplateCodeBlock,
  createTemplateCoordinatePlane,
  createTemplateAnswerSlot,
  enforceTemplateLocking,
  layerTemplateElementsAtBase,
  createFeedbackElement,
  isFeedbackElement,
  splitSceneLayers,
  composeGradedScene,
  lockFeedbackForStudent,
  toggleFeedbackVisibility,
  FEEDBACK_PRESETS,
} from "../../codenora-app/src/components/whiteboard/educationalLayers";

describe("Educational Layers & Metadata Architecture", () => {
  describe("1. Educational Metadata (customData)", () => {
    it("validates valid educational metadata", () => {
      const result = validateEducationalMetadata({
        activityId: "act_binary_search",
        authorRole: "teacher",
        pedagogicalRole: "question_container",
        scaffoldLevel: "guided",
        maxPoints: 10,
        pointsAwarded: 8,
      });
      expect(result.valid).toBe(true);
      expect(result.errors.length).toBe(0);
    });

    it("rejects invalid metadata with explicit descriptive errors", () => {
      const result = validateEducationalMetadata({
        activityId: "",
        authorRole: "invalid_role",
        pedagogicalRole: "unsupported_role",
        scaffoldLevel: "super_hard",
        maxPoints: -5,
        pointsAwarded: -1,
      });
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(5);
      expect(result.errors.some((e) => e.includes("activityId"))).toBe(true);
      expect(result.errors.some((e) => e.includes("authorRole"))).toBe(true);
      expect(result.errors.some((e) => e.includes("pedagogicalRole"))).toBe(true);
      expect(result.errors.some((e) => e.includes("scaffoldLevel"))).toBe(true);
      expect(result.errors.some((e) => e.includes("maxPoints"))).toBe(true);
    });

    it("tags element with metadata and maintains versioning", () => {
      const rect = newElement({
        type: "rectangle",
        x: 10,
        y: 10,
        width: 100,
        height: 100,
      });
      const tagged = tagElementWithMetadata(rect, {
        activityId: "act_trees",
        pedagogicalRole: "prompt_statement",
        authorRole: "teacher",
        maxPoints: 5,
      });

      expect(isEducationalElement(tagged)).toBe(true);
      expect(getEducationalMetadata(tagged)?.activityId).toBe("act_trees");
      expect(getEducationalMetadata(tagged)?.maxPoints).toBe(5);
      expect(tagged.version).toBeGreaterThan(rect.version);
    });

    it("extracts and filters elements by activity, role, and scaffold", () => {
      const elem1 = tagElementWithMetadata(
        newElement({ type: "rectangle", x: 0, y: 0, width: 10, height: 10 }),
        {
          activityId: "act_1",
          pedagogicalRole: "prompt_statement",
          authorRole: "teacher",
          scaffoldLevel: "baseline",
        },
      );
      const elem2 = tagElementWithMetadata(
        newElement({ type: "rectangle", x: 20, y: 20, width: 10, height: 10 }),
        {
          activityId: "act_1",
          pedagogicalRole: "student_response",
          authorRole: "student",
          scaffoldLevel: "guided",
        },
      );
      const elem3 = tagElementWithMetadata(
        newElement({ type: "rectangle", x: 40, y: 40, width: 10, height: 10 }),
        {
          activityId: "act_2",
          pedagogicalRole: "scratchpad",
          authorRole: "student",
        },
      );

      const all = [elem1, elem2, elem3];
      expect(filterElementsByActivity(all, "act_1").length).toBe(2);
      expect(filterElementsByRole(all, "prompt_statement").length).toBe(1);
      expect(filterElementsByScaffold(all, "guided").length).toBe(1);

      const studentResponses = extractStudentResponses(all);
      expect(studentResponses.length).toBe(2); // elem2 (student_response) and elem3 (scratchpad/student)
    });

    it("correctly calculates activity metrics across elements", () => {
      const template = createTemplatePromptBox({
        activityId: "act_math",
        promptId: "p1",
        title: "Calculus",
        instructionText: "Find the derivative",
        x: 0,
        y: 0,
        maxPoints: 10,
        rubricKey: "derivation",
      });

      const studentDrawing = newElement({
        type: "freedraw",
        x: 50,
        y: 150,
        width: 100,
        height: 50,
      });
      const taggedStudent = tagElementWithMetadata(studentDrawing, {
        activityId: "act_math",
        promptId: "p1",
        pedagogicalRole: "student_response",
        authorRole: "student",
      });

      const feedback = createFeedbackElement({
        type: "arrow",
        feedbackType: "praise",
        activityId: "act_math",
        teacherId: "teacher_1",
        x: 60,
        y: 160,
        pointsAwarded: 10,
        rubricKey: "derivation",
      });

      const metrics = calculateActivityMetrics([
        ...template,
        taggedStudent,
        feedback,
      ]);
      expect(metrics.totalElements).toBe(4);
      expect(metrics.templateElementsCount).toBe(2);
      expect(metrics.studentElementsCount).toBe(1);
      expect(metrics.feedbackElementsCount).toBe(1);
      expect(metrics.totalMaxPoints).toBe(10);
      expect(metrics.totalPointsAwarded).toBe(10);
      expect(metrics.answeredPrompts).toContain("p1");
      expect(metrics.rubricKeys).toContain("derivation");
    });
  });

  describe("2. Instructional Template Layer & Locking", () => {
    it("creates prompt boxes with locked: true on all components", () => {
      const elements = createTemplatePromptBox({
        activityId: "act_1",
        promptId: "prompt_1",
        title: "Solve for X",
        instructionText: "Show your working step-by-step",
        x: 100,
        y: 100,
      });

      expect(elements.length).toBe(2);
      expect(elements[0].locked).toBe(true);
      expect(elements[1].locked).toBe(true);
      expect(elements[0].customData?.isTemplate).toBe(true);
      expect(elements[0].customData?.templateLocked).toBe(true);
    });

    it("creates code blocks with dark styling and monospace font", () => {
      const elements = createTemplateCodeBlock({
        activityId: "act_code",
        promptId: "p_code",
        code: "function add(a, b) { return a + b; }",
        x: 0,
        y: 0,
      });

      expect(elements.length).toBe(2);
      expect(elements[0].locked).toBe(true);
      expect(elements[1].locked).toBe(true);
      expect(elements[0].backgroundColor).toBe("#0f172a");
    });

    it("creates coordinate plane with locked axes", () => {
      const plane = createTemplateCoordinatePlane({
        activityId: "act_plane",
        promptId: "p_plane",
        x: 0,
        y: 0,
        width: 300,
        height: 300,
      });

      expect(plane.length).toBe(2);
      expect(plane[0].locked).toBe(true);
      expect(plane[1].locked).toBe(true);
      expect(plane[0].customData?.pedagogicalRole).toBe("diagram_base");
    });

    it("creates dashed answer slot", () => {
      const slotElements = createTemplateAnswerSlot({
        activityId: "act_slot",
        promptId: "p_slot",
        slotLabel: "Drop answer here",
        x: 50,
        y: 50,
        width: 200,
        height: 80,
      });

      expect(slotElements.length).toBe(2);
      expect(slotElements[0].locked).toBe(true);
      expect(slotElements[0].strokeStyle).toBe("dashed");
      expect(slotElements[1].locked).toBe(true);
    });

    it("enforces template locking against student tampering", () => {
      const promptElements = createTemplatePromptBox({
        activityId: "act_1",
        promptId: "prompt_1",
        title: "Prompt",
        instructionText: "Instruction",
        x: 0,
        y: 0,
      });

      // Simulate student unlocking and deleting template element
      const tamperedElements = promptElements.map((el) => ({
        ...el,
        locked: false,
        isDeleted: true,
      }));

      const restored = enforceTemplateLocking(tamperedElements);
      expect(restored[0].locked).toBe(true);
      expect(restored[0].isDeleted).toBe(false);
      expect(restored[1].locked).toBe(true);
      expect(restored[1].isDeleted).toBe(false);
    });

    it("places template elements at base (layer 0) in z-order", () => {
      const studentElement = newElement({
        type: "freedraw",
        x: 10,
        y: 10,
        width: 20,
        height: 20,
      });
      const templateElements = createTemplatePromptBox({
        activityId: "act_1",
        promptId: "p1",
        title: "T",
        instructionText: "I",
        x: 0,
        y: 0,
      });

      // Pass student elements before template elements
      const disordered = [studentElement, ...templateElements];
      const ordered = layerTemplateElementsAtBase(disordered);

      expect(ordered[0].customData?.isTemplate).toBe(true);
      expect(ordered[1].customData?.isTemplate).toBe(true);
      expect(ordered[2].id).toBe(studentElement.id);
    });
  });

  describe("3. Teacher Feedback Annotation Layer", () => {
    it("creates distinct feedback elements with preset styling and metadata", () => {
      const fb = createFeedbackElement({
        type: "arrow",
        feedbackType: "correction",
        activityId: "act_graphs",
        teacherId: "teacher_42",
        x: 100,
        y: 100,
        rubricKey: "edge_weight",
      });

      expect(isFeedbackElement(fb)).toBe(true);
      expect(fb.strokeColor).toBe(FEEDBACK_PRESETS.CORRECTION.strokeColor);
      expect(fb.customData?.authorRole).toBe("teacher");
      expect(fb.customData?.feedbackType).toBe("correction");
    });

    it("partitions scene layers into template, student, and feedback", () => {
      const template = createTemplateCoordinatePlane({
        activityId: "act_math",
        promptId: "p1",
        x: 0,
        y: 0,
        width: 200,
        height: 200,
      });

      const studentEl = newElement({
        type: "rectangle",
        x: 10,
        y: 10,
        width: 30,
        height: 30,
      });
      const feedbackEl = createFeedbackElement({
        type: "text",
        text: "Well aligned",
        feedbackType: "praise",
        activityId: "act_math",
        teacherId: "t1",
        x: 50,
        y: 50,
      });

      const layers = splitSceneLayers([...template, studentEl, feedbackEl]);
      expect(layers.templateElements.length).toBe(2);
      expect(layers.studentElements.length).toBe(1);
      expect(layers.feedbackElements.length).toBe(1);
      expect(layers.feedbackElements[0].id).toBe(feedbackEl.id);
    });

    it("locks feedback elements for student viewing and composes graded scene", () => {
      const feedbackEl = createFeedbackElement({
        type: "text",
        text: "Good start",
        feedbackType: "comment",
        activityId: "act_1",
        teacherId: "t1",
        x: 0,
        y: 0,
      });
      expect(feedbackEl.locked).toBe(false); // Editable in teacher studio

      const lockedFeedback = lockFeedbackForStudent([feedbackEl]);
      expect(lockedFeedback[0].locked).toBe(true); // Immutable in student viewer

      const studentEl = newElement({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 50,
        height: 50,
      });
      const composed = composeGradedScene([studentEl], [feedbackEl], {
        lockFeedback: true,
      });
      expect(composed.length).toBe(2);
      expect(composed[0].id).toBe(studentEl.id);
      expect(composed[1].locked).toBe(true);
    });

    it("toggles feedback visibility without mutating underlying work", () => {
      const studentEl = newElement({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 50,
        height: 50,
      });
      const feedbackEl = createFeedbackElement({
        type: "text",
        text: "Check units",
        feedbackType: "correction",
        activityId: "act_1",
        teacherId: "t1",
        x: 20,
        y: 20,
      });

      const scene = [studentEl, feedbackEl];
      const hidden = toggleFeedbackVisibility(scene, false);
      expect(hidden.length).toBe(1);
      expect(hidden[0].id).toBe(studentEl.id);

      const restored = toggleFeedbackVisibility(scene, true);
      expect(restored.length).toBe(2);
    });
  });
});
