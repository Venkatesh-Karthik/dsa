import { describe, it, expect, beforeEach } from "vitest";
import {
  DualExperienceHarness,
  TeacherTestClient,
  StudentTestClient,
} from "../../harness/DualExperienceHarness";

describe("Tier 3: Cross-Feature Combinations & State Transitions", () => {
  let harness: DualExperienceHarness;
  let teacher: TeacherTestClient;
  let studentAlice: StudentTestClient;
  let studentBob: StudentTestClient;

  beforeEach(async () => {
    harness = await DualExperienceHarness.create();
    teacher = await harness.createTeacher({ name: "Dr. Feynman" });
    studentAlice = await harness.createStudent({ name: "Alice" });
    studentBob = await harness.createStudent({ name: "Bob" });
  });

  describe("1. Canonical Classroom State Flow (Dispatch Sequence)", () => {
    it("Teacher creates session -> Student joins -> Lecture mode blocks draw -> Collab allows draw -> Pause freezes student -> Resume unfreezes", () => {
      // Step 1: Teacher creates session
      const lesson = teacher.createLesson({ title: "Quantum Mechanics Fundamentals" });
      const session = teacher.launchSession(lesson.id, { mode: "independent" });
      expect(session.status).toBe("ACTIVE");

      // Step 2: Student joins
      studentAlice.joinSession(session.code);
      expect(studentAlice.getPermissions().canDraw).toBe(true);

      // Step 3: Teacher switches mode to Lecture
      teacher.setMode("lecture");
      expect(studentAlice.currentMode).toBe("lecture");
      expect(studentAlice.getPermissions().canDraw).toBe(false);
      expect(studentAlice.getPermissions().isLocked).toBe(true);

      // Step 4: Student draw attempt in Lecture mode is blocked
      expect(() => {
        studentAlice.drawElement({ type: "pen", x: 10, y: 10, width: 5, height: 5 });
      }).toThrow("Canvas is locked: drawing prohibited in current mode or state");

      // Step 5: Teacher switches to Collaborative mode
      teacher.setMode("collaborative");
      expect(studentAlice.currentMode).toBe("collaborative");
      expect(studentAlice.getPermissions().canDraw).toBe(true);
      expect(studentAlice.getPermissions().isLocked).toBe(false);

      // Step 6: Student draws successfully in Collaborative mode
      const drawnElement = studentAlice.drawElement({
        type: "pen",
        x: 10,
        y: 10,
        width: 5,
        height: 5,
      });
      expect(drawnElement.id).toBeDefined();

      // Step 7: Teacher Pauses all (Emergency Freeze)
      teacher.pauseSession(true);
      expect(studentAlice.isPaused).toBe(true);
      expect(studentAlice.getPermissions().isLocked).toBe(true);
      expect(studentAlice.getPermissions().canDraw).toBe(false);

      // Step 8: Student attempt to draw while Paused is blocked / frozen
      expect(() => {
        studentAlice.drawElement({ type: "pen", x: 20, y: 20, width: 5, height: 5 });
      }).toThrow("Canvas is locked: drawing prohibited in current mode or state");

      // Step 9: Teacher Resumes session
      teacher.pauseSession(false);
      expect(studentAlice.isPaused).toBe(false);
      expect(studentAlice.getPermissions().canDraw).toBe(true);

      // Step 10: Student can draw again
      const postResumeElement = studentAlice.drawElement({
        type: "pen",
        x: 30,
        y: 30,
        width: 5,
        height: 5,
      });
      expect(postResumeElement.id).toBeDefined();
    });
  });

  describe("2. Multi-Student Workspace Isolation in Independent Mode", () => {
    it("should ensure independent student workspaces do not leak strokes between students", () => {
      const lesson = teacher.createLesson({
        title: "Individual Equation Solving",
        templateElements: [
          { id: "eq_template", type: "text", x: 50, y: 50, width: 200, height: 30 },
        ],
      });

      const session = teacher.launchSession(lesson.id, { mode: "independent" });

      studentAlice.joinSession(session.code);
      studentBob.joinSession(session.code);

      // Both start with the template element
      expect(studentAlice.getCanvasElements().length).toBe(1);
      expect(studentBob.getCanvasElements().length).toBe(1);

      // Alice draws a circle
      studentAlice.drawElement({
        type: "ellipse",
        x: 100,
        y: 100,
        width: 50,
        height: 50,
        strokeColor: "#ff0000",
      });

      // Bob draws a rectangle
      studentBob.drawElement({
        type: "rectangle",
        x: 200,
        y: 200,
        width: 80,
        height: 60,
        strokeColor: "#0000ff",
      });

      // Verify Alice has template + circle (2 elements), Bob's rectangle is NOT present
      const aliceElements = studentAlice.getCanvasElements();
      expect(aliceElements.length).toBe(2);
      expect(aliceElements.some((el) => el.type === "ellipse")).toBe(true);
      expect(aliceElements.some((el) => el.type === "rectangle")).toBe(false);

      // Verify Bob has template + rectangle (2 elements), Alice's circle is NOT present
      const bobElements = studentBob.getCanvasElements();
      expect(bobElements.length).toBe(2);
      expect(bobElements.some((el) => el.type === "rectangle")).toBe(true);
      expect(bobElements.some((el) => el.type === "ellipse")).toBe(false);

      // Verify Teacher monitoring grid can inspect each student's isolated board
      const aliceWorkspace = teacher.getStudentWorkspace(studentAlice.id);
      expect(aliceWorkspace.elementCount).toBe(2);
      expect(aliceWorkspace.elements.some((el) => el.type === "ellipse")).toBe(true);

      const bobWorkspace = teacher.getStudentWorkspace(studentBob.id);
      expect(bobWorkspace.elementCount).toBe(2);
      expect(bobWorkspace.elements.some((el) => el.type === "rectangle")).toBe(true);
    });
  });

  describe("3. Collaborative Multi-User Synchronization", () => {
    it("should synchronize elements in real-time across peers in collaborative mode", () => {
      const lesson = teacher.createLesson({ title: "Group Mind Map" });
      const session = teacher.launchSession(lesson.id, { mode: "collaborative" });

      studentAlice.joinSession(session.code);
      studentBob.joinSession(session.code);

      // Alice adds a topic node
      studentAlice.drawElement({
        type: "rectangle",
        x: 100,
        y: 100,
        width: 120,
        height: 60,
        strokeColor: "#10b981",
      });

      // Bob's canvas should immediately include Alice's node
      expect(studentBob.getCanvasElements().length).toBe(1);
      expect(studentBob.getCanvasElements()[0].authorId).toBe(studentAlice.id);

      // Bob connects an arrow
      studentBob.drawElement({
        type: "arrow",
        x: 220,
        y: 130,
        width: 80,
        height: 0,
        strokeColor: "#3b82f6",
      });

      // Both students now have both elements
      expect(studentAlice.getCanvasElements().length).toBe(2);
      expect(studentBob.getCanvasElements().length).toBe(2);
    });
  });

  describe("4. Dynamic Pedagogical Alerts & Spotlight", () => {
    it("should alert teacher upon student help request or confusion flag and support spotlighting", () => {
      const lesson = teacher.createLesson({ title: "Complex Analysis" });
      const session = teacher.launchSession(lesson.id);

      studentAlice.joinSession(session.code);
      studentBob.joinSession(session.code);

      let roster = teacher.getRoster();
      expect(roster.find((p) => p.name === "Alice")?.helpRequested).toBe(false);
      expect(roster.find((p) => p.name === "Bob")?.confusionFlag).toBe(false);

      // Alice requests help
      studentAlice.requestHelp();
      roster = teacher.getRoster();
      expect(roster.find((p) => p.name === "Alice")?.helpRequested).toBe(true);

      // Bob signals confusion
      studentBob.signalConfusion();
      roster = teacher.getRoster();
      expect(roster.find((p) => p.name === "Bob")?.confusionFlag).toBe(true);

      // Teacher spotlights Alice's workspace for class discussion
      expect(() => {
        teacher.spotlightStudent(studentAlice.id);
      }).not.toThrow();
    });
  });

  describe("5. End-to-End Mode Switching & Review Transition", () => {
    it("should smoothly transition from independent work to review mode and grading", () => {
      const lesson = teacher.createLesson({ title: "Data Structures Test" });
      const session = teacher.launchSession(lesson.id, { mode: "independent" });

      studentAlice.joinSession(session.code);
      studentBob.joinSession(session.code);

      // Students draw answers
      studentAlice.drawElement({ type: "rectangle", x: 10, y: 10, width: 40, height: 40 });
      studentBob.drawElement({ type: "rectangle", x: 20, y: 20, width: 40, height: 40 });

      // Teacher switches to review mode
      teacher.setMode("review");
      expect(studentAlice.getPermissions().canDraw).toBe(false);
      expect(studentBob.getPermissions().canDraw).toBe(false);

      // Both submit
      const subAlice = studentAlice.submitWork({ reflectionText: "Completed Part 1" });
      const subBob = studentBob.submitWork({ reflectionText: "Completed Part 1 and 2" });

      expect(teacher.getSubmissions().length).toBe(2);

      // Teacher grades Alice
      teacher.gradeSubmission(studentAlice.id, {
        score: 98,
        comment: "Great solution!",
        feedbackElements: [
          { id: "tick_1", type: "arrow", x: 50, y: 50, width: 20, height: 20, strokeColor: "#16a34a" },
        ],
      });

      // Teacher grades Bob
      teacher.gradeSubmission(studentBob.id, {
        score: 92,
        comment: "Good work, minor spacing error.",
      });

      // Verify feedback received by students
      expect(studentAlice.getGradedFeedback().score).toBe(98);
      expect(studentAlice.getGradedFeedback().visualAnnotations.length).toBe(1);

      expect(studentBob.getGradedFeedback().score).toBe(92);
      expect(studentBob.getGradedFeedback().feedback?.comment).toBe("Good work, minor spacing error.");
    });
  });
});
