import { describe, it, expect, beforeEach } from "vitest";
import {
  DualExperienceHarness,
  TeacherTestClient,
  StudentTestClient,
} from "../../harness/DualExperienceHarness";

describe("Tier 4: Real-World Application Scenarios (DualExperienceHarness)", () => {
  let harness: DualExperienceHarness;
  let teacher: TeacherTestClient;

  beforeEach(async () => {
    harness = await DualExperienceHarness.create();
    teacher = await harness.createTeacher({
      name: "Prof. Donald Knuth",
      email: "knuth@stanford.edu",
    });
  });

  describe("Scenario 1: Complete Classroom Lifecycle - 'Binary Tree Inversion'", () => {
    it("should execute the full lesson authoring, join, independent work, help alert, submission, and visual grading lifecycle", async () => {
      // 1. Teacher authors lesson with 4 locked template nodes
      const lesson = teacher.createLesson({
        title: "Binary Tree Inversion Challenge",
        subject: "Computer Science - Algorithms",
        templateElements: [
          { id: "node_root", type: "ellipse", x: 200, y: 50, width: 40, height: 40, customData: { val: 4 } },
          { id: "node_left", type: "ellipse", x: 100, y: 150, width: 40, height: 40, customData: { val: 2 } },
          { id: "node_right", type: "ellipse", x: 300, y: 150, width: 40, height: 40, customData: { val: 7 } },
          { id: "node_subleft", type: "ellipse", x: 50, y: 250, width: 40, height: 40, customData: { val: 1 } },
        ],
        steps: [
          { id: "s1", title: "Concept Overview", prompt: "Observe the initial binary search tree structure" },
          { id: "s2", title: "Invert Children", prompt: "Swap the left and right pointers using arrows" },
        ],
      });

      expect(lesson.templateElements.length).toBe(4);
      expect(lesson.templateElements.every((el) => el.locked && el.lockedTemplate)).toBe(true);

      // 2. Teacher launches live session
      const session = teacher.launchSession(lesson.id, { mode: "independent" });
      const roomCode = session.code;

      // 3. Three students join (Alice, Bob, Charlie)
      const alice = await harness.createStudent({ name: "Alice" });
      const bob = await harness.createStudent({ name: "Bob" });
      const charlie = await harness.createStudent({ name: "Charlie" });

      alice.joinSession(roomCode);
      bob.joinSession(roomCode);
      charlie.joinSession(roomCode);

      // 4. Teacher monitors live roster
      const initialRoster = teacher.getRoster();
      expect(initialRoster.length).toBe(3);
      expect(initialRoster.every((p) => p.status === "ONLINE")).toBe(true);
      expect(initialRoster.every((p) => p.elementCount === 0)).toBe(true);

      // 5. Teacher broadcasts intro viewport
      teacher.broadcastViewport({ x: 200, y: 150, zoom: 1.5 });
      expect(alice.currentViewport).toEqual({ x: 200, y: 150, zoom: 1.5 });
      expect(bob.currentViewport).toEqual({ x: 200, y: 150, zoom: 1.5 });
      expect(charlie.currentViewport).toEqual({ x: 200, y: 150, zoom: 1.5 });

      // 6. Alice & Bob solve the problem by drawing arrows
      alice.drawElement({
        type: "arrow",
        x: 200,
        y: 90,
        width: 100,
        height: 60,
        strokeColor: "#2563eb",
      });
      alice.drawElement({
        type: "arrow",
        x: 200,
        y: 90,
        width: -100,
        height: 60,
        strokeColor: "#2563eb",
      });

      bob.drawElement({
        type: "arrow",
        x: 200,
        y: 90,
        width: 100,
        height: 60,
        strokeColor: "#16a34a",
      });

      // 7. Charlie gets stuck and raises hand
      charlie.requestHelp();
      const updatedRoster = teacher.getRoster();
      const charlieStatus = updatedRoster.find((p) => p.name === "Charlie");
      expect(charlieStatus?.helpRequested).toBe(true);

      // Teacher inspects Charlie's workspace (only has 4 template nodes)
      const charlieWs = teacher.getStudentWorkspace(charlie.id);
      expect(charlieWs.elements.length).toBe(4);

      // Teacher helps Charlie, Charlie draws an arrow
      charlie.drawElement({
        type: "arrow",
        x: 200,
        y: 90,
        width: 100,
        height: 60,
      });

      // 8. Students submit their work
      const aliceSub = alice.submitWork({
        reflectionText: "Swapped node 2 and node 7 pointers from the root.",
      });
      const bobSub = bob.submitWork({
        reflectionText: "Inverted subtrees recursively.",
      });
      const charlieSub = charlie.submitWork();

      expect(teacher.getSubmissions().length).toBe(3);

      // 9. Teacher reviews and grades submissions with visual markup
      const gradedAlice = teacher.gradeSubmission(alice.id, {
        score: 100,
        comment: "Flawless inversion logic and clear arrow notation!",
        rubricScores: { correctness: 50, explanation: 50 },
        feedbackElements: [
          {
            id: "fb_star_1",
            type: "arrow",
            x: 220,
            y: 40,
            width: 30,
            height: 30,
            strokeColor: "#16a34a",
          },
        ],
      });

      const gradedBob = teacher.gradeSubmission(bob.id, {
        score: 95,
        comment: "Great recursive approach.",
        rubricScores: { correctness: 50, explanation: 45 },
      });

      expect(gradedAlice.score).toBe(100);
      expect(gradedBob.score).toBe(95);

      // 10. Students review feedback
      const aliceFeedback = alice.getGradedFeedback();
      expect(aliceFeedback.score).toBe(100);
      expect(aliceFeedback.visualAnnotations.length).toBe(1);
      expect(aliceFeedback.visualAnnotations[0].strokeColor).toBe("#16a34a");

      const bobFeedback = bob.getGradedFeedback();
      expect(bobFeedback.score).toBe(95);
      expect(bobFeedback.feedback?.comment).toBe("Great recursive approach.");
    });
  });

  describe("Scenario 2: Mass Concurrency Join & Submission Burst (Scale Stress)", () => {
    it("should handle 50 concurrent students joining and submitting simultaneously with zero dropped connections or corruptions", async () => {
      const lesson = teacher.createLesson({ title: "Large Scale Math Olympiad" });
      const session = teacher.launchSession(lesson.id);
      const studentCount = 50;

      // Create 50 students
      const students = await harness.createMultipleStudents(studentCount, "Participant");

      // Simultaneous join burst (Promise.all)
      await Promise.all(
        students.map(async (st) => {
          st.joinSession(session.code);
        }),
      );

      // Verify all 50 participants appear in teacher's roster with unique IDs
      const roster = teacher.getRoster();
      expect(roster.length).toBe(studentCount);
      const uniqueIds = new Set(roster.map((p) => p.studentId));
      expect(uniqueIds.size).toBe(studentCount);
      expect(roster.every((p) => p.status === "ONLINE")).toBe(true);

      // Simultaneous drawing and submission burst
      await Promise.all(
        students.map(async (st, idx) => {
          st.drawElement({
            type: "rectangle",
            x: idx * 10,
            y: idx * 10,
            width: 30,
            height: 20,
          });
          st.submitWork({ reflectionText: `Answer from student #${idx + 1}` });
        }),
      );

      // Verify all 50 submissions persisted with 100% integrity
      const submissions = teacher.getSubmissions();
      expect(submissions.length).toBe(studentCount);

      const submissionStudentIds = new Set(submissions.map((s) => s.studentId));
      expect(submissionStudentIds.size).toBe(studentCount);

      for (const sub of submissions) {
        expect(sub.status).toBe("submitted");
        expect(sub.elements.length).toBe(1);
        expect(sub.reflectionText).toMatch(/^Answer from student #\d+$/);
      }
    });
  });

  describe("Scenario 3: Mid-Exam Network Disconnect & Seamless Recovery", () => {
    it("should allow a student who suffers a connection drop to reconnect, recover elements, and submit without duplicate records", async () => {
      const lesson = teacher.createLesson({
        title: "Timed Geometry Exam",
        templateElements: [
          { id: "tri_base", type: "line", x: 100, y: 300, width: 200, height: 0 },
        ],
      });
      const session = teacher.launchSession(lesson.id);
      const student = await harness.createStudent({ name: "David" });

      student.joinSession(session.code);

      // Student completes part 1
      student.drawElement({ type: "line", x: 100, y: 300, width: 100, height: -150 });
      student.drawElement({ type: "line", x: 200, y: 150, width: 100, height: 150 });
      expect(student.getCanvasElements().length).toBe(3); // 1 template + 2 drawn

      // Network drops!
      student.disconnect();
      expect(teacher.getRoster()[0].status).toBe("DISCONNECTED");

      // Student reconnects
      student.reconnect();
      expect(teacher.getRoster().length).toBe(1);
      expect(teacher.getRoster()[0].status).toBe("ONLINE");

      // Elements are fully preserved
      expect(student.getCanvasElements().length).toBe(3);

      // Student finishes the last element
      student.drawElement({ type: "text", x: 190, y: 130, width: 30, height: 20 });
      expect(student.getCanvasElements().length).toBe(4);

      // Student submits
      const sub = student.submitWork({ reflectionText: "Constructed equilateral triangle" });
      expect(sub.elements.length).toBe(4);

      // Teacher verifies submission
      const submissions = teacher.getSubmissions();
      expect(submissions.length).toBe(1);
      expect(submissions[0].elements.length).toBe(4);
      expect(submissions[0].studentName).toBe("David");
    });
  });

  describe("Scenario 4: High-Stress Mode Fluttering & Emergency Freeze", () => {
    it("should handle rapid toggle between Pause and Resume across 10 concurrent students and settle into clean commanded state", async () => {
      const lesson = teacher.createLesson({ title: "Physics Lab Experiment" });
      const session = teacher.launchSession(lesson.id, { mode: "collaborative" });
      const students = await harness.createMultipleStudents(10, "LabStudent");

      for (const st of students) {
        st.joinSession(session.code);
      }

      // Rapidly toggle pause 20 times
      for (let i = 0; i < 20; i++) {
        teacher.pauseSession(i % 2 === 0);
      }

      // Final commanded state: Paused = false (Resumed)
      teacher.pauseSession(false);

      // All students should now be unpaused and able to draw
      for (const st of students) {
        expect(st.isPaused).toBe(false);
        expect(st.getPermissions().canDraw).toBe(true);
        expect(() => {
          st.drawElement({ type: "pen", x: 5, y: 5, width: 2, height: 2 });
        }).not.toThrow();
      }

      // Now emergency freeze: Paused = true
      teacher.pauseSession(true);
      for (const st of students) {
        expect(st.isPaused).toBe(true);
        expect(st.getPermissions().canDraw).toBe(false);
        expect(() => {
          st.drawElement({ type: "pen", x: 5, y: 5, width: 2, height: 2 });
        }).toThrow("Canvas is locked: drawing prohibited in current mode or state");
      }
    });
  });
});
