import { describe, it, expect, beforeEach } from "vitest";
import {
  DualExperienceHarness,
  validateSessionCode,
  TeacherTestClient,
  StudentTestClient,
} from "../../harness/DualExperienceHarness";

describe("Tier 2: Boundary & Corner Cases", () => {
  let harness: DualExperienceHarness;
  let teacher: TeacherTestClient;
  let student: StudentTestClient;

  beforeEach(async () => {
    harness = await DualExperienceHarness.create();
    teacher = await harness.createTeacher({ name: "Prof. Euler" });
    student = await harness.createStudent({ name: "Bernoulli" });
  });

  describe("1. Empty & Blank Inputs Handling", () => {
    it("should reject empty or whitespace-only lesson titles", () => {
      expect(() => {
        teacher.createLesson({ title: "" });
      }).toThrow("Lesson title is required");

      expect(() => {
        teacher.createLesson({ title: "   " });
      }).toThrow("Lesson title is required");
    });

    it("should reject empty or blank session codes on join", () => {
      expect(() => {
        student.joinSession("");
      }).toThrow("Session code cannot be empty");

      expect(() => {
        student.joinSession("   ");
      }).toThrow("Session code cannot be empty");
    });

    it("should reject empty or blank student names on join", () => {
      const lesson = teacher.createLesson({ title: "Euler Totient" });
      const session = teacher.launchSession(lesson.id);

      expect(() => {
        student.joinSession(session.code, "");
      }).toThrow("Student name cannot be empty");

      expect(() => {
        student.joinSession(session.code, "   ");
      }).toThrow("Student name cannot be empty");
    });

    it("should handle empty canvas and optional reflection submission cleanly", () => {
      const lesson = teacher.createLesson({ title: "Topology Basics" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      // Submit with 0 student-drawn elements and undefined reflection
      const sub = student.submitWork();
      expect(sub.elements.length).toBe(0);
      expect(sub.reflectionText).toBe("");
      expect(sub.status).toBe("submitted");
    });
  });

  describe("2. Invalid & Expired Room Codes", () => {
    it("should reject malformed session codes", () => {
      const invalidCodes = [
        "123",
        "TOO-LONG-CODE",
        "ABCDEFG",
        "@@@-!!!",
        "111-OOO", // contains forbidden characters 1 and O
        "LLL-III", // contains forbidden characters L and I
      ];

      for (const code of invalidCodes) {
        expect(validateSessionCode(code)).toBe(false);
        expect(() => student.joinSession(code)).toThrow(/Invalid session code format/);
      }
    });

    it("should reject join requests for non-existent session codes", () => {
      const validFormatNonExistent = "XYZ-888";
      expect(validateSessionCode(validFormatNonExistent)).toBe(true);

      expect(() => {
        student.joinSession(validFormatNonExistent);
      }).toThrow("Session with code XYZ-888 not found");
    });

    it("should reject join requests for closed/ended sessions", () => {
      const lesson = teacher.createLesson({ title: "Graph Theory" });
      const session = teacher.launchSession(lesson.id);

      teacher.closeSession();

      expect(() => {
        student.joinSession(session.code);
      }).toThrow(/has already ended/);
    });
  });

  describe("3. Unauthorized Actions & Boundary Enforcements (RBAC)", () => {
    it("should reject multiple submissions from the same student", () => {
      const lesson = teacher.createLesson({ title: "Sorting Algorithms" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      student.drawElement({ type: "rectangle", x: 0, y: 0, width: 20, height: 20 });
      student.submitWork();

      expect(() => {
        student.submitWork();
      }).toThrow("Work has already been submitted and is locked");
    });

    it("should reject teacher grading scores outside boundary 0-100", () => {
      const lesson = teacher.createLesson({ title: "Calculus Limits" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);
      student.submitWork();

      expect(() => {
        teacher.gradeSubmission(student.id, { score: -5 });
      }).toThrow("Score must be between 0 and 100, got -5");

      expect(() => {
        teacher.gradeSubmission(student.id, { score: 105 });
      }).toThrow("Score must be between 0 and 100, got 105");

      // Boundary values 0 and 100 must succeed
      const gradeZero = teacher.gradeSubmission(student.id, { score: 0 });
      expect(gradeZero.score).toBe(0);

      const gradeHundred = teacher.gradeSubmission(student.id, { score: 100 });
      expect(gradeHundred.score).toBe(100);
    });

    it("should reject grading for non-existent submissions", () => {
      const lesson = teacher.createLesson({ title: "Physics" });
      teacher.launchSession(lesson.id);

      expect(() => {
        teacher.gradeSubmission("unknown_student_id", { score: 85 });
      }).toThrow("Submission for student unknown_student_id not found");
    });
  });

  describe("4. Rapid Disconnect & Reconnect Resiliency (F-25)", () => {
    it("should recover participant state on reconnect without duplicating roster entries", () => {
      const lesson = teacher.createLesson({ title: "State Machines" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      // Student creates some work
      student.drawElement({ type: "ellipse", x: 10, y: 10, width: 40, height: 40 });
      expect(student.getCanvasElements().length).toBe(1);

      // Disconnect
      student.disconnect();
      let roster = teacher.getRoster();
      expect(roster.length).toBe(1);
      expect(roster[0].status).toBe("DISCONNECTED");

      // Reconnect
      student.reconnect();
      roster = teacher.getRoster();
      expect(roster.length).toBe(1); // Crucial: Still exactly 1 participant!
      expect(roster[0].status).toBe("ONLINE");
      expect(roster[0].elementCount).toBe(1);

      // Student elements preserved
      expect(student.getCanvasElements().length).toBe(1);
    });

    it("should handle multiple rapid disconnect/reconnect cycles cleanly", () => {
      const lesson = teacher.createLesson({ title: "Network Protocols" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      for (let i = 0; i < 5; i++) {
        student.disconnect();
        expect(teacher.getRoster()[0].status).toBe("DISCONNECTED");
        student.reconnect();
        expect(teacher.getRoster()[0].status).toBe("ONLINE");
      }

      expect(teacher.getRoster().length).toBe(1);
    });
  });

  describe("5. Extreme Payloads & Corrupted Data Sanitization (F-26)", () => {
    it("should reject malformed elements with NaN coordinates or non-numeric values", () => {
      const lesson = teacher.createLesson({ title: "Matrix Algebra" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: NaN,
          y: 50,
          width: 100,
          height: 100,
        });
      }).toThrow(/Invalid element coordinates/);

      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: 50,
          y: 50,
          width: NaN,
          height: 100,
        });
      }).toThrow(/Invalid element coordinates/);
    });

    it("should process high-volume canvas payloads (500+ elements) reliably", () => {
      const lesson = teacher.createLesson({ title: "Big Data Visualization" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      const elementCount = 500;
      for (let i = 0; i < elementCount; i++) {
        student.drawElement({
          type: "pen",
          x: i,
          y: i % 100,
          width: 2,
          height: 2,
        });
      }

      expect(student.getCanvasElements().length).toBe(elementCount);
      expect(teacher.getRoster()[0].elementCount).toBe(elementCount);

      const submission = student.submitWork({
        reflectionText: `Rendered ${elementCount} points successfully`,
      });
      expect(submission.elements.length).toBe(elementCount);
      expect(JSON.parse(submission.sceneData).length).toBe(elementCount);
    });
  });
});
