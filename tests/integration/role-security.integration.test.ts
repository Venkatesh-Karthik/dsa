/**
 * SMART ZERO Platform — Role Security & Authorization Integration Suite
 * Feature F-20 & Feature F-29: Negative RBAC verification and horizontal isolation
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";
import { createStandaloneServer } from "../../server/index";

describe("Role Security & Authorization Integration Suite", () => {
  let serverInstance: any;
  let baseUrl: string;
  let wsUrl: string;

  let teacherToken: string;
  let studentToken: string;
  let otherStudentToken: string;
  let otherStudentId: string;
  let sessionId: string;
  let lessonId: string;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;

    // 1. Create Teacher
    const tRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "t_sec@school.edu",
        password: "Password123!",
        name: "Security Teacher",
        role: "teacher",
      }),
    }).then((r) => r.json());
    teacherToken = tRes.data.token;

    // 2. Create Lesson & Session
    const lRes = await fetch(`${baseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ title: "Sec Lesson", subject: "Cybersecurity" }),
    }).then((r) => r.json());
    lessonId = lRes.data.id;

    const sRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ lessonId, title: "Sec Class" }),
    }).then((r) => r.json());
    sessionId = sRes.data.id;

    // 3. Create Student 1
    const st1 = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Student 1", sessionCode: sRes.data.code }),
    }).then((r) => r.json());
    studentToken = st1.data.token;

    // 4. Create Student 2
    const st2 = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Student 2", sessionCode: sRes.data.code }),
    }).then((r) => r.json());
    otherStudentToken = st2.data.token;
    otherStudentId = st2.data.user.id;
  });

  afterAll(async () => {
    if (serverInstance?.close) await serverInstance.close();
  });

  describe("1. Student Privilege Escalation Prevention (403 Forbidden)", () => {
    it("rejects student attempting to create a lesson", async () => {
      const res = await fetch(`${baseUrl}/api/lessons`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ title: "Hack Lesson", subject: "Exploit" }),
      });
      expect(res.status).toBe(403);
    });

    it("rejects student attempting to launch a classroom session", async () => {
      const res = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ lessonId, title: "Rogue Session" }),
      });
      expect(res.status).toBe(403);
    });

    it("rejects student attempting to change classroom mode", async () => {
      const res = await fetch(`${baseUrl}/api/sessions/${sessionId}/mode`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ mode: "collaborative" }),
      });
      expect(res.status).toBe(403);
    });

    it("rejects student attempting to pause classroom session", async () => {
      const res = await fetch(`${baseUrl}/api/sessions/${sessionId}/pause`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
      });
      expect(res.status).toBe(403);
    });

    it("rejects student attempting to resume classroom session", async () => {
      const res = await fetch(`${baseUrl}/api/sessions/${sessionId}/resume`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
      });
      expect(res.status).toBe(403);
    });

    it("rejects student attempting to grade a submission", async () => {
      const res = await fetch(`${baseUrl}/api/submissions/sub_mock_1/grade`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ grade: 100, teacherFeedback: "Self graded" }),
      });
      expect(res.status).toBe(403);
    });

    it("rejects student attempting to inspect all session submissions", async () => {
      const res = await fetch(`${baseUrl}/api/submissions/session/${sessionId}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect(res.status).toBe(403);
    });
  });

  describe("2. Unauthenticated Access Rejection (401 Unauthorized)", () => {
    it("rejects requests missing Authorization header", async () => {
      const res = await fetch(`${baseUrl}/api/lessons`);
      expect(res.status).toBe(401);
    });

    it("rejects requests with malformed or invalid token", async () => {
      const res = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
        headers: { Authorization: "Bearer bogus_token_payload" },
      });
      expect(res.status).toBe(401);
    });

    it("rejects WebSocket connection with missing or invalid token", async () => {
      const ws = new WebSocket(`${wsUrl}?token=invalid_token&sessionId=${sessionId}`);
      const errPromise = new Promise((resolve) => {
        ws.on("error", resolve);
        ws.on("close", resolve);
      });
      await errPromise;
      expect(ws.readyState).not.toBe(WebSocket.OPEN);
    });
  });

  describe("3. Horizontal Information Disclosure Prevention", () => {
    it("rejects Student 1 attempting to view Student 2's private submissions", async () => {
      const res = await fetch(`${baseUrl}/api/submissions/student/${otherStudentId}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect(res.status).toBe(403);
    });
  });

  describe("4. Room Code Boundary Validation", () => {
    it("returns 404 for non-existent room code lookup", async () => {
      const res = await fetch(`${baseUrl}/api/sessions/code/NON-EXT`);
      expect(res.status).toBe(404);
    });

    it("returns 404 when student attempts to guest-join non-existent session", async () => {
      const res = await fetch(`${baseUrl}/api/auth/guest-join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Lost Student", sessionCode: "999-999" }),
      });
      expect(res.status).toBe(404);
    });
  });
});
