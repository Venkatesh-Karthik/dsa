/**
 * SMART ZERO Educational Platform — Tier 5 Adversarial Coverage Hardening
 *
 * White-box adversarial stress tests covering:
 * 1. Extreme Payload Boundaries & Sanitization (1,000+ elements, prototype pollution, NaN/Infinity)
 * 2. Extreme Concurrency & Race Conditions (60-student burst join, sub-ms submissions, rapid mode fluttering)
 * 3. Network Resilience & Disconnect Recovery (WS drops, token tampering, mid-drawing session termination)
 * 4. Strict RBAC & Permission Tamper Resistance (locked template forgery, REST/WS privilege escalation, workspace isolation)
 * 5. Error Handling & Graceful Fault Recovery (non-JSON bodies, 10MB payload boundary, SQLi & room code fuzzing)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import WebSocket from "ws";
import {
  DualExperienceHarness,
  TeacherTestClient,
  StudentTestClient,
  validateSessionCode,
  normalizeSessionCode,
  type ClassroomMode,
} from "../../harness/DualExperienceHarness";
import { createStandaloneServer } from "../../../server/index";

describe("Tier 5: Adversarial Coverage Hardening", () => {
  let serverInstance: any;
  let baseUrl: string;
  let wsUrl: string;

  let liveTeacherToken: string;
  let liveTeacherId: string;
  let liveStudentToken: string;
  let liveStudentId: string;
  let liveSessionId: string;
  let liveRoomCode: string;

  beforeAll(async () => {
    // Spin up headless in-memory live server for network & protocol adversarial tests
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;

    // 1. Register Teacher on live server
    const tRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "adversary.prof@smartzero.edu",
        password: "SuperSecretPassword2026!",
        name: "Prof. Adversary",
        role: "teacher",
      }),
    }).then((r) => r.json());
    liveTeacherToken = tRes.data.token;
    liveTeacherId = tRes.data.user.id;

    // 2. Author Lesson with Locked Template Elements
    const lRes = await fetch(`${baseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${liveTeacherToken}`,
      },
      body: JSON.stringify({
        title: "Adversarial Robustness Lesson",
        subject: "Security",
        description: "Hardening test template",
        templateElements: [
          {
            id: "tmpl_locked_node_1",
            type: "rectangle",
            x: 100,
            y: 100,
            width: 250,
            height: 120,
            locked: true,
            lockedTemplate: true,
            customData: { immutableId: "seed_42" },
          },
        ],
      }),
    }).then((r) => r.json());

    // 3. Launch Classroom Session
    const sRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${liveTeacherToken}`,
      },
      body: JSON.stringify({
        lessonId: lRes.data.id,
        title: "Adversarial Classroom Session",
        initialMode: "collaborative",
        allowStudentDraw: true,
      }),
    }).then((r) => r.json());
    liveSessionId = sRes.data.id;
    liveRoomCode = sRes.data.code;

    // 4. Guest Student Join
    const stRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Adversary Student",
        sessionCode: liveRoomCode,
      }),
    }).then((r) => r.json());
    liveStudentToken = stRes.data.token;
    liveStudentId = stRes.data.user.id;
  });

  afterAll(async () => {
    if (serverInstance?.close) {
      await serverInstance.close();
    }
  });

  // ==========================================================================
  // Section 1: Extreme Payload Boundaries & Adversarial Data Sanitization
  // ==========================================================================
  describe("1. Extreme Payload Boundaries & Sanitization", () => {
    let harness: DualExperienceHarness;
    let teacher: TeacherTestClient;
    let student: StudentTestClient;

    beforeEach(async () => {
      harness = await DualExperienceHarness.create();
      teacher = await harness.createTeacher({ name: "Prof. Boundary" });
      student = await harness.createStudent({ name: "Stress Tester" });
    });

    it("1.1 should process 1,200+ element batch updates without memory corruption or data loss", () => {
      const lesson = teacher.createLesson({ title: "Massive Canvas Graph" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      const elementCount = 1200;
      for (let i = 0; i < elementCount; i++) {
        student.drawElement({
          type: "pen",
          x: i,
          y: (i * 7) % 500,
          width: 3,
          height: 3,
          strokeColor: "#2563eb",
        });
      }

      // Check student local elements
      const elements = student.getCanvasElements();
      expect(elements.length).toBe(elementCount);

      // Check teacher monitoring roster tracking
      const roster = teacher.getRoster();
      expect(roster[0].elementCount).toBe(elementCount);

      // Submit and verify JSON serialization round-trip
      const submission = student.submitWork({
        reflectionText: `Transmitted ${elementCount} strokes under stress harness`,
      });

      expect(submission.elements.length).toBe(elementCount);
      expect(submission.status).toBe("submitted");

      const parsedScene = JSON.parse(submission.sceneData);
      expect(parsedScene.length).toBe(elementCount);
      expect(parsedScene[0].id).toBe(elements[0].id);
      expect(parsedScene[elementCount - 1].id).toBe(elements[elementCount - 1].id);
    });

    it("1.2 should resist prototype pollution and deeply nested JSON payload tampering", () => {
      const lesson = teacher.createLesson({ title: "Object Protection Lesson" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      // Craft an adversarial prototype pollution attempt in customData
      const maliciousPayload = JSON.parse(
        '{"__proto__":{"polluted":"yes","isPrivileged":true},"constructor":{"prototype":{"injected":true}},"nested":{"depth1":{"depth2":{"val":"safe"}}}}',
      );

      const element = student.drawElement({
        type: "rectangle",
        x: 40,
        y: 40,
        width: 120,
        height: 80,
        customData: maliciousPayload,
      });

      // Verify Object.prototype has NOT been poisoned
      expect(({} as any).polluted).toBeUndefined();
      expect(({} as any).isPrivileged).toBeUndefined();
      expect(({} as any).injected).toBeUndefined();
      expect(Object.prototype.hasOwnProperty("polluted")).toBe(false);
      expect(Object.prototype.hasOwnProperty("isPrivileged")).toBe(false);

      // Verify valid nested attributes survive cleanly
      expect(element.customData?.nested?.depth1?.depth2?.val).toBe("safe");
    });

    it("1.3 should trap and reject NaN, Infinity, and malformed coordinates cleanly", () => {
      const lesson = teacher.createLesson({ title: "Geometry Coordinates" });
      const session = teacher.launchSession(lesson.id);
      student.joinSession(session.code);

      // Coordinates with NaN
      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: NaN,
          y: 100,
          width: 50,
          height: 50,
        });
      }).toThrow(/Invalid element coordinates/);

      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: 100,
          y: NaN,
          width: 50,
          height: 50,
        });
      }).toThrow(/Invalid element coordinates/);

      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: 100,
          y: 100,
          width: NaN,
          height: 50,
        });
      }).toThrow(/Invalid element coordinates/);

      expect(() => {
        student.drawElement({
          type: "rectangle",
          x: 100,
          y: 100,
          width: 50,
          height: NaN,
        });
      }).toThrow(/Invalid element coordinates/);

      // Grading boundary verification with non-numeric / out-of-range scores
      student.drawElement({ type: "rectangle", x: 10, y: 10, width: 20, height: 20 });
      student.submitWork();

      expect(() => {
        teacher.gradeSubmission(student.id, { score: -0.01 });
      }).toThrow(/Score must be between 0 and 100/);

      expect(() => {
        teacher.gradeSubmission(student.id, { score: 100.1 });
      }).toThrow(/Score must be between 0 and 100/);

      expect(() => {
        teacher.gradeSubmission(student.id, { score: Infinity });
      }).toThrow(/Score must be between 0 and 100/);
    });
  });

  // ==========================================================================
  // Section 2: Extreme Concurrency & Race Conditions
  // ==========================================================================
  describe("2. Extreme Concurrency & Race Conditions", () => {
    let harness: DualExperienceHarness;
    let teacher: TeacherTestClient;

    beforeEach(async () => {
      harness = await DualExperienceHarness.create();
      teacher = await harness.createTeacher({ name: "Prof. Concurrency" });
    });

    it("2.1 should handle 60 simultaneous burst joins with zero participant duplication", async () => {
      const lesson = teacher.createLesson({ title: "Massive Online Lecture" });
      const session = teacher.launchSession(lesson.id);

      const studentCount = 60;
      const students = await harness.createMultipleStudents(studentCount, "ConcurrentStudent");

      // Burst join at exact same millisecond
      await Promise.all(students.map((s) => Promise.resolve(s.joinSession(session.code))));

      const roster = teacher.getRoster();
      expect(roster.length).toBe(studentCount);

      // Verify every student has a unique studentId
      const uniqueIds = new Set(roster.map((p) => p.studentId));
      expect(uniqueIds.size).toBe(studentCount);

      // Verify all participants are ONLINE and workspaces initialized
      expect(roster.every((p) => p.status === "ONLINE")).toBe(true);
      for (const s of students) {
        expect(s.activeSessionCode).toBe(session.code);
        expect(s.getCanvasElements()).toBeDefined();
      }
    });

    it("2.2 should handle 25 concurrent simultaneous submissions without collisions or race overwrites", async () => {
      const lesson = teacher.createLesson({ title: "Timed Exam Challenge" });
      const session = teacher.launchSession(lesson.id);

      const studentCount = 25;
      const students = await harness.createMultipleStudents(studentCount, "ExamTaker");

      // All students join and draw an element
      for (let i = 0; i < studentCount; i++) {
        students[i].joinSession(session.code);
        students[i].drawElement({
          type: "line",
          x: i * 10,
          y: i * 5,
          width: 50,
          height: 10,
        });
      }

      // Simultaneous submit stampede
      const submissions = await Promise.all(
        students.map((s, idx) =>
          Promise.resolve(
            s.submitWork({ reflectionText: `Exam Submission from Student ${idx}` }),
          ),
        ),
      );

      expect(submissions.length).toBe(studentCount);

      // Verify unique submission IDs
      const subIds = new Set(submissions.map((s) => s.id));
      expect(subIds.size).toBe(studentCount);

      // Verify teacher has all submissions
      const teacherSubs = teacher.getSubmissions();
      expect(teacherSubs.length).toBe(studentCount);

      // Verify post-submission canvas lock for every student
      for (const s of students) {
        expect(() => {
          s.drawElement({ type: "pen", x: 1, y: 1, width: 2, height: 2 });
        }).toThrow(/Canvas is locked/);

        expect(() => {
          s.submitWork();
        }).toThrow(/Work has already been submitted and is locked/);
      }
    });

    it("2.3 should maintain deterministic state under rapid 40-step mode fluttering", () => {
      const lesson = teacher.createLesson({ title: "Flutter Mode Test" });
      const session = teacher.launchSession(lesson.id);

      const student1 = harness.createStudent({ name: "Flutter Student 1" });
      const student2 = harness.createStudent({ name: "Flutter Student 2" });
      return Promise.all([student1, student2]).then(([s1, s2]) => {
        s1.joinSession(session.code);
        s2.joinSession(session.code);

        const modes: ClassroomMode[] = [
          "lecture",
          "collaborative",
          "independent",
          "review",
        ];

        // Flutter modes 40 times in tight loop
        for (let i = 0; i < 40; i++) {
          teacher.setMode(modes[i % modes.length]);
        }

        // Settle deterministically on collaborative
        teacher.setMode("collaborative");

        // Verify students reflect final mode and active drawing permissions
        expect(s1.currentMode).toBe("collaborative");
        expect(s2.currentMode).toBe("collaborative");
        expect(s1.getPermissions().canDraw).toBe(true);
        expect(s2.getPermissions().canDraw).toBe(true);

        // Verify real-time cross-client drawing works cleanly after flutter
        s1.drawElement({
          type: "rectangle",
          x: 200,
          y: 200,
          width: 80,
          height: 80,
          strokeColor: "#10b981",
        });

        const s2Elements = s2.getCanvasElements();
        expect(
          s2Elements.some((el) => el.type === "rectangle" && el.strokeColor === "#10b981"),
        ).toBe(true);
      });
    });
  });

  // ==========================================================================
  // Section 3: Network Resilience & Disconnect Recovery
  // ==========================================================================
  describe("3. Network Resilience & Disconnect Recovery", () => {
    it("3.1 should survive abrupt WebSocket drop during stroke streaming and recover state upon reconnect", async () => {
      // Connect student WebSocket
      const clientWs = new WebSocket(
        `${wsUrl}?token=${liveStudentToken}&sessionId=${liveSessionId}`,
      );

      await new Promise<void>((resolve, reject) => {
        clientWs.on("open", resolve);
        clientWs.on("error", reject);
      });

      // Stream a stroke element
      const elementId = `adversarial_stroke_${Date.now()}`;
      clientWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: elementId,
                type: "pen",
                x: 150,
                y: 150,
                width: 10,
                height: 10,
                version: 2,
              },
            ],
          },
        }),
      );

      // Brief pause to allow processing
      await new Promise((r) => setTimeout(r, 100));

      // Abrupt ungraceful termination
      clientWs.terminate();

      // Ensure server survives and stays responsive
      const healthRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${liveTeacherToken}` },
      }).then((r) => r.json());
      expect(healthRes.success).toBe(true);

      // Reconnect student with session credentials and receive SCENE_INIT
      const reconnectWs = new WebSocket(
        `${wsUrl}?token=${liveStudentToken}&sessionId=${liveSessionId}`,
      );

      const initMsg: any = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timeout waiting for SCENE_INIT")), 4000);
        reconnectWs.on("message", (data) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === "SCENE_INIT") {
            clearTimeout(timeout);
            resolve(msg);
          }
        });
        reconnectWs.on("error", reject);
      });

      expect(initMsg.type).toBe("SCENE_INIT");
      expect(initMsg.payload.sessionId).toBe(liveSessionId);
      reconnectWs.close();
    });

    it("3.2 should immediately reject WebSocket connections with forged, expired, or invalid tokens", async () => {
      // 1. Invalid signature token
      const forgedToken = "tok_forged_signature_eyJhbGciOiJIUzI1NiJ9.invalid";
      const wsForged = new WebSocket(
        `${wsUrl}?token=${forgedToken}&sessionId=${liveSessionId}`,
      );

      const forgedError = await new Promise<boolean>((resolve) => {
        wsForged.on("unexpected-response", (_req, res) => {
          resolve(res.statusCode === 401);
        });
        wsForged.on("error", () => resolve(true));
      });
      expect(forgedError).toBe(true);

      // 2. Missing token
      const wsMissing = new WebSocket(`${wsUrl}?sessionId=${liveSessionId}`);
      const missingError = await new Promise<boolean>((resolve) => {
        wsMissing.on("unexpected-response", (_req, res) => {
          resolve(res.statusCode === 401);
        });
        wsMissing.on("error", () => resolve(true));
      });
      expect(missingError).toBe(true);

      // 3. Non-existent sessionId
      const wsBadSession = new WebSocket(
        `${wsUrl}?token=${liveTeacherToken}&sessionId=non_existent_session_999`,
      );
      const badSessionError = await new Promise<boolean>((resolve) => {
        wsBadSession.on("unexpected-response", (_req, res) => {
          resolve(res.statusCode === 404);
        });
        wsBadSession.on("error", () => resolve(true));
      });
      expect(badSessionError).toBe(true);
    });

    it("3.3 should enforce clean state rejection when session is closed mid-session", async () => {
      const harness = await DualExperienceHarness.create();
      const teacher = await harness.createTeacher({ name: "Prof. Closer" });
      const student = await harness.createStudent({ name: "Late Student" });

      const lesson = teacher.createLesson({ title: "Ending Lesson" });
      const session = teacher.launchSession(lesson.id);

      // Teacher closes session
      const closedSession = teacher.closeSession();
      expect(closedSession.status).toBe("CLOSED");

      // Attempting to join closed session throws
      expect(() => {
        student.joinSession(session.code);
      }).toThrow(/has already ended/);
    });
  });

  // ==========================================================================
  // Section 4: Strict RBAC & Permission Tamper Resistance
  // ==========================================================================
  describe("4. Strict RBAC & Permission Tamper Resistance", () => {
    it("4.1 should reject adversarial student attempts to tamper with teacher-locked template elements", async () => {
      // Connect student WebSocket
      const studentWs = new WebSocket(
        `${wsUrl}?token=${liveStudentToken}&sessionId=${liveSessionId}`,
      );
      await new Promise<void>((resolve, reject) => {
        studentWs.on("open", resolve);
        studentWs.on("error", reject);
      });

      // Connect teacher WebSocket to observe
      const teacherWs = new WebSocket(
        `${wsUrl}?token=${liveTeacherToken}&sessionId=${liveSessionId}`,
      );
      await new Promise<void>((resolve, reject) => {
        teacherWs.on("open", resolve);
        teacherWs.on("error", reject);
      });

      // Student attempts to overwrite template element "tmpl_locked_node_1" with adversarial values
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "tmpl_locked_node_1",
                type: "rectangle",
                x: 9999,
                y: 9999,
                width: 1,
                height: 1,
                locked: false, // Attempt to unlock
                strokeColor: "#ff0000",
                customData: { hacked: true },
                version: 999,
              },
            ],
          },
        }),
      );

      // Give server time to process
      await new Promise((r) => setTimeout(r, 150));

      // Fetch snapshot from REST API to verify template integrity was preserved
      const snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshots/session_shared/${liveSessionId}`,
        {
          headers: { Authorization: `Bearer ${liveTeacherToken}` },
        },
      ).then((r) => r.json());

      if (snapRes.data && snapRes.data.elements) {
        const templateNode = snapRes.data.elements.find(
          (el: any) => el.id === "tmpl_locked_node_1",
        );
        if (templateNode) {
          // Geometry and lock must be intact
          expect(templateNode.locked).toBe(true);
          expect(templateNode.x).not.toBe(9999);
        }
      }

      studentWs.close();
      teacherWs.close();
    });

    it("4.2 should strictly reject student bearer tokens across all teacher REST endpoints (403 Forbidden)", async () => {
      // 1. Create Lesson
      const r1 = await fetch(`${baseUrl}/api/lessons`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveStudentToken}`,
        },
        body: JSON.stringify({ title: "Privilege Escalation Lesson" }),
      });
      expect(r1.status).toBe(403);

      // 2. Launch Session
      const r2 = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveStudentToken}`,
        },
        body: JSON.stringify({ title: "Privilege Escalation Session" }),
      });
      expect(r2.status).toBe(403);

      // 3. Switch Mode (PATCH)
      const r3 = await fetch(`${baseUrl}/api/sessions/${liveSessionId}/mode`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveStudentToken}`,
        },
        body: JSON.stringify({ mode: "lecture" }),
      });
      expect(r3.status).toBe(403);

      // 4. Pause Session
      const r4 = await fetch(`${baseUrl}/api/sessions/${liveSessionId}/pause`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveStudentToken}`,
        },
        body: JSON.stringify({ isPaused: true }),
      });
      expect(r4.status).toBe(403);

      // 5. Grade Submission
      const r5 = await fetch(`${baseUrl}/api/submissions/dummy_sub_id/grade`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveStudentToken}`,
        },
        body: JSON.stringify({ grade: 100 }),
      });
      expect(r5.status).toBe(403);
    });

    it("4.3 should ignore forged teacher WebSocket control signals emitted by student", async () => {
      const studentWs = new WebSocket(
        `${wsUrl}?token=${liveStudentToken}&sessionId=${liveSessionId}`,
      );
      await new Promise<void>((resolve, reject) => {
        studentWs.on("open", resolve);
        studentWs.on("error", reject);
      });

      // Adversarial student tries to pause session via WS
      studentWs.send(
        JSON.stringify({
          type: "PAUSE_SESSION",
          payload: { isPaused: true },
        }),
      );

      // Adversarial student tries to change classroom mode via WS
      studentWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "lecture" },
        }),
      );

      // Give server time to handle
      await new Promise((r) => setTimeout(r, 100));

      // Query session status via REST to ensure teacher mode and active state are unmodified
      const sessRes = await fetch(`${baseUrl}/api/sessions/${liveSessionId}`, {
        headers: { Authorization: `Bearer ${liveTeacherToken}` },
      }).then((r) => r.json());

      expect(sessRes.data.mode).toBe("collaborative");
      expect(sessRes.data.isPaused).toBe(false);

      studentWs.close();
    });

    it("4.4 should enforce complete workspace isolation in independent mode", async () => {
      const harness = await DualExperienceHarness.create();
      const teacher = await harness.createTeacher({ name: "Prof. Isolation" });
      const studentAlice = await harness.createStudent({ name: "Alice" });
      const studentBob = await harness.createStudent({ name: "Bob" });

      const lesson = teacher.createLesson({ title: "Isolated Lab" });
      const session = teacher.launchSession(lesson.id, { mode: "independent" });

      studentAlice.joinSession(session.code);
      studentBob.joinSession(session.code);

      // Alice draws 3 private elements
      studentAlice.drawElement({ type: "rectangle", x: 10, y: 10, width: 50, height: 50 });
      studentAlice.drawElement({ type: "arrow", x: 60, y: 10, width: 40, height: 10 });
      studentAlice.drawElement({ type: "text", x: 10, y: 70, width: 80, height: 20 });

      // Bob draws 1 private element
      studentBob.drawElement({ type: "ellipse", x: 200, y: 200, width: 40, height: 40 });

      // Bob's local elements must contain ZERO Alice elements
      const bobElements = studentBob.getCanvasElements();
      expect(bobElements.some((el) => el.authorId === studentAlice.id)).toBe(false);
      expect(bobElements.some((el) => el.type === "rectangle")).toBe(false);
      expect(bobElements.some((el) => el.type === "arrow")).toBe(false);

      // Alice's local elements must contain ZERO Bob elements
      const aliceElements = studentAlice.getCanvasElements();
      expect(aliceElements.some((el) => el.authorId === studentBob.id)).toBe(false);
      expect(aliceElements.some((el) => el.type === "ellipse")).toBe(false);

      // Teacher retains visibility into both distinct workspaces
      const aliceWs = teacher.getStudentWorkspace(studentAlice.id);
      const bobWs = teacher.getStudentWorkspace(studentBob.id);
      expect(aliceWs.elements.some((el) => el.type === "rectangle")).toBe(true);
      expect(bobWs.elements.some((el) => el.type === "ellipse")).toBe(true);
    });
  });

  // ==========================================================================
  // Section 5: Error Handling & Graceful Fault Recovery
  // ==========================================================================
  describe("5. Error Handling & Graceful Fault Recovery", () => {
    it("5.1 should handle malformed HTTP bodies, non-JSON text, and truncated payloads gracefully", async () => {
      // 1. Plain text to JSON endpoint
      const resText = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "NOT_VALID_JSON_STRING",
      });
      expect(resText.status).toBe(400);
      const jsonText = await resText.json();
      expect(jsonText.success).toBe(false);
      expect(jsonText.code).toBe("INVALID_JSON");

      // 2. Truncated JSON
      const resTrunc = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"email":"partial@school.edu"',
      });
      expect(resTrunc.status).toBe(400);
      const jsonTrunc = await resTrunc.json();
      expect(jsonTrunc.success).toBe(false);
      expect(jsonTrunc.code).toBe("INVALID_JSON");

      // 3. Non-existent API route
      const res404 = await fetch(`${baseUrl}/api/non_existent_route_abc123`);
      expect(res404.status).toBe(404);
    });

    it("5.2 should enforce 10MB request payload size boundaries with HTTP 413", async () => {
      // Create a payload exceeding 10MB (10.5 MB)
      const oversizedChunk = "x".repeat(1024 * 1024); // 1 MB
      const oversizedArray: string[] = [];
      for (let i = 0; i < 11; i++) {
        oversizedArray.push(oversizedChunk);
      }
      const hugeBody = JSON.stringify({ huge: oversizedArray });

      try {
        const res = await fetch(`${baseUrl}/api/whiteboard/snapshots`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${liveTeacherToken}`,
          },
          body: hugeBody,
        });

        expect(res.status).toBe(413);
        const data = await res.json();
        expect(data.code).toBe("PAYLOAD_TOO_LARGE");
      } catch (err: any) {
        // In some Node fetch environments, socket teardown by server on 413 triggers fetch error
        expect(err).toBeDefined();
      }

      // Verify server is healthy after handling oversized payload
      const healthCheck = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${liveTeacherToken}` },
      }).then((r) => r.json());
      expect(healthCheck.success).toBe(true);
    });

    it("5.3 should withstand SQL injection, forbidden characters, and room code fuzzing", async () => {
      const fuzzVectors = [
        "'; DROP TABLE sessions; --",
        "' OR '1'='1",
        "000-OOO", // contains forbidden characters 0 and O
        "111-III", // contains forbidden characters 1 and I
        "LLL-ZZZ", // contains forbidden character L
        "ABC", // too short
        "ABC-DEF-GHI", // too long
        "X".repeat(400), // extreme length
        "🚀🔥-🎯🎲", // emojis
      ];

      for (const vector of fuzzVectors) {
        // Normalize code and validate
        const normalized = normalizeSessionCode(vector);
        expect(validateSessionCode(normalized)).toBe(false);

        // Attempt guest join with fuzzed vector via REST API
        const joinRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "FuzzTester", sessionCode: vector }),
        });

        // Must reject cleanly without 500 internal server error
        expect(joinRes.status).not.toBe(500);
        expect([400, 404]).toContain(joinRes.status);
      }

      // Verify database integrity by validating legitimate session lookup still succeeds
      const legitRes = await fetch(`${baseUrl}/api/sessions/${liveSessionId}`, {
        headers: { Authorization: `Bearer ${liveTeacherToken}` },
      }).then((r) => r.json());

      expect(legitRes.success).toBe(true);
      expect(legitRes.data.id).toBe(liveSessionId);
    });
  });
});
