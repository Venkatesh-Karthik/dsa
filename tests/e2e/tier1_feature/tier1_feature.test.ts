import { describe, it, expect, beforeEach } from "vitest";
import {
  DualExperienceHarness,
  generateSessionCode,
  normalizeSessionCode,
  validateSessionCode,
  TeacherTestClient,
  StudentTestClient,
} from "../../harness/DualExperienceHarness";

describe("Tier 1: Feature Coverage (Happy-Path Tests)", () => {
  let harness: DualExperienceHarness;
  let teacher: TeacherTestClient;
  let student: StudentTestClient;

  beforeEach(async () => {
    harness = await DualExperienceHarness.create();
    teacher = await harness.createTeacher({
      name: "Dr. Turing",
      email: "turing@cambridge.edu",
    });
    student = await harness.createStudent({
      name: "Ada",
      isGuest: true,
    });
  });

  describe("1. Identity & Unified Auth (F-01)", () => {
    it("should issue valid bearer tokens and assign strictly typed roles", () => {
      expect(teacher.role).toBe("teacher");
      expect(teacher.token).toMatch(/^tok_teacher_/);
      expect(teacher.name).toBe("Dr. Turing");

      expect(student.role).toBe("student");
      expect(student.token).toMatch(/^tok_student_/);
      expect(student.isGuest).toBe(true);
    });

    it("should authenticate registered students and guest students under unified model", async () => {
      const registeredStudent = await harness.createStudent({
        name: "Katherine Johnson",
        email: "katherine@nasa.gov",
        isGuest: false,
      });

      expect(registeredStudent.role).toBe("student");
      expect(registeredStudent.isGuest).toBe(false);
      expect(registeredStudent.name).toBe("Katherine Johnson");
    });
  });

  describe("2. Session Lifecycle & Code Generation (F-02, F-03, F-06)", () => {
    it("should generate collision-resistant 6-character room codes in XXX-XXX format", () => {
      const generatedCodes = new Set<string>();
      for (let i = 0; i < 500; i++) {
        const code = generateSessionCode();
        expect(validateSessionCode(code)).toBe(true);
        expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/);
        // Exclude ambiguous visual characters 0, O, 1, I, L
        expect(code).not.toMatch(/[01OIL]/);
        generatedCodes.add(code);
      }
      expect(generatedCodes.size).toBe(500);
    });

    it("should normalize lowercase and hyphenless student join inputs", () => {
      expect(normalizeSessionCode("abc234")).toBe("ABC-234");
      expect(normalizeSessionCode("  xy9-7zt  ")).toBe("XY9-7ZT");
      expect(normalizeSessionCode("m3n4p5")).toBe("M3N-4P5");
    });

    it("should launch a live session and register joined students in the roster", () => {
      const lesson = teacher.createLesson({
        title: "Introduction to Recursion",
        subject: "Computer Science",
      });

      const session = teacher.launchSession(lesson.id, { mode: "independent" });
      expect(session.status).toBe("ACTIVE");
      expect(validateSessionCode(session.code)).toBe(true);

      const sessionJoined = student.joinSession(session.code);
      expect(sessionJoined.id).toBe(session.id);
      expect(sessionJoined.title).toBe("Introduction to Recursion");

      const roster = teacher.getRoster();
      expect(roster.length).toBe(1);
      expect(roster[0].name).toBe("Ada");
      expect(roster[0].status).toBe("ONLINE");
      expect(roster[0].elementCount).toBe(0);
    });

    it("should manage session state transitions (ACTIVE -> PAUSED -> ACTIVE -> CLOSED)", () => {
      const lesson = teacher.createLesson({ title: "Binary Search Trees" });
      const session = teacher.launchSession(lesson.id);

      const paused = teacher.pauseSession(true);
      expect(paused.isPaused).toBe(true);
      expect(paused.status).toBe("PAUSED");

      const resumed = teacher.pauseSession(false);
      expect(resumed.isPaused).toBe(false);
      expect(resumed.status).toBe("ACTIVE");

      const closed = teacher.closeSession();
      expect(closed.status).toBe("CLOSED");
      expect(closed.endedAt).toBeGreaterThan(0);
    });
  });

  describe("3. Whiteboard Controls & Educational Templates (F-04, F-05, F-13, F-09)", () => {
    it("should enforce template element locking (locked: true)", () => {
      const lesson = teacher.createLesson({
        title: "Cartesian Graph Exercise",
        templateElements: [
          {
            id: "grid_axis_x",
            type: "line",
            x: 0,
            y: 200,
            width: 400,
            height: 0,
            strokeColor: "#999999",
          },
          {
            id: "grid_axis_y",
            type: "line",
            x: 200,
            y: 0,
            width: 0,
            height: 400,
            strokeColor: "#999999",
          },
        ],
      });

      expect(lesson.templateElements.length).toBe(2);
      expect(lesson.templateElements[0].locked).toBe(true);
      expect(lesson.templateElements[0].lockedTemplate).toBe(true);

      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      const studentElements = student.getCanvasElements();
      expect(studentElements.length).toBe(2);
      expect(studentElements[0].id).toBe("grid_axis_x");
      expect(studentElements[0].locked).toBe(true);
    });

    it("should preserve educational metadata in customData", () => {
      const element = teacher.createLesson({
        title: "Data Structures",
        templateElements: [
          {
            id: "node_root",
            type: "ellipse",
            x: 100,
            y: 100,
            width: 60,
            height: 60,
            customData: {
              pedagogicalRole: "root_node",
              expectedValue: 42,
              stepIndex: 1,
            },
          },
        ],
      });

      expect(element.templateElements[0].customData).toEqual({
        pedagogicalRole: "root_node",
        expectedValue: 42,
        stepIndex: 1,
      });
    });

    it("should enforce toolset whitelist permissions", () => {
      const lesson = teacher.createLesson({ title: "Geometry Proofs" });
      const session = teacher.launchSession(lesson.id, {
        toolWhitelist: ["pen", "rectangle"], // Only pen and rectangle allowed
      });

      student.joinSession(session.code);

      // Permitted tool succeeds
      const rect = student.drawElement({
        type: "rectangle",
        x: 50,
        y: 50,
        width: 100,
        height: 80,
      });
      expect(rect.id).toBeDefined();

      // Prohibited tool throws error
      expect(() => {
        student.drawElement({
          type: "ellipse",
          x: 200,
          y: 200,
          width: 50,
          height: 50,
        });
      }).toThrow("Tool 'ellipse' is not permitted by teacher");
    });

    it("should synchronize viewport broadcast from teacher to student", () => {
      const lesson = teacher.createLesson({ title: "Cell Biology" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      teacher.broadcastViewport({ x: 350, y: 520, zoom: 1.75 });

      expect(student.currentViewport).toEqual({ x: 350, y: 520, zoom: 1.75 });
    });
  });

  describe("4. Student Submission & Teacher Grading HUD (F-16, F-17, F-18, F-19, F-20, F-21)", () => {
    it("should capture work snapshot, lock canvas post-submission, and notify teacher", () => {
      const lesson = teacher.createLesson({
        title: "Stack Implementation",
        templateElements: [
          { id: "box_base", type: "rectangle", x: 100, y: 300, width: 120, height: 20 },
        ],
      });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      // Student adds elements
      student.drawElement({
        type: "rectangle",
        x: 100,
        y: 260,
        width: 120,
        height: 30,
        backgroundColor: "#e0f2fe",
      });

      expect(student.getCanvasElements().length).toBe(2);

      // Student submits
      const submission = student.submitWork({
        reflectionText: "Pushed item A onto the stack top",
      });

      expect(submission.status).toBe("submitted");
      expect(submission.studentName).toBe("Ada");
      expect(submission.reflectionText).toBe("Pushed item A onto the stack top");
      expect(submission.elements.length).toBe(2);

      // Post-submission canvas lock
      expect(student.submissionStatus).toBe("submitted");
      expect(student.getPermissions().isLocked).toBe(true);
      expect(student.getPermissions().canDraw).toBe(false);

      // Attempting to draw after submission throws
      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: 100,
          y: 220,
          width: 120,
          height: 30,
        });
      }).toThrow("Canvas is locked: drawing prohibited in current mode or state");

      // Teacher receives submission
      const submissions = teacher.getSubmissions();
      expect(submissions.length).toBe(1);
      expect(submissions[0].studentId).toBe(student.id);
    });

    it("should allow teacher to grade, attach visual feedback annotations, and notify student", () => {
      const lesson = teacher.createLesson({ title: "Circuit Diagram" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      student.drawElement({ type: "rectangle", x: 10, y: 10, width: 50, height: 50 });
      student.submitWork();

      // Teacher grades
      const graded = teacher.gradeSubmission(student.id, {
        score: 95,
        comment: "Excellent circuit layout! Notice the resistor orientation.",
        rubricScores: { accuracy: 50, neatness: 45 },
        feedbackElements: [
          {
            id: "fb_checkmark_1",
            type: "arrow",
            x: 65,
            y: 35,
            width: 30,
            height: 30,
            strokeColor: "#16a34a", // Green feedback
          },
        ],
      });

      expect(graded.status).toBe("graded");
      expect(graded.score).toBe(95);
      expect(graded.feedback?.feedbackElements?.[0].feedbackElement).toBe(true);

      // Student inspects feedback
      const feedback = student.getGradedFeedback();
      expect(feedback.score).toBe(95);
      expect(feedback.feedback?.comment).toBe("Excellent circuit layout! Notice the resistor orientation.");
      expect(feedback.visualAnnotations.length).toBe(1);
      expect(feedback.visualAnnotations[0].strokeColor).toBe("#16a34a");
    });
  });
});
