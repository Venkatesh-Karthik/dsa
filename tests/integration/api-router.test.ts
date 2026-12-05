import { describe, it, expect, beforeAll, afterAll } from "vitest";

import { createStandaloneServer } from "../../server/index";

describe("API Router Integration", () => {
  let serverInstance: any;
  let baseUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let lessonId: string;
  let sessionId: string;
  let joinCode: string;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
  });

  afterAll(async () => {
    if (serverInstance?.close) {
      await serverInstance.close();
    }
  });

  it("registers teacher and student accounts", async () => {
    const teacherRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "prof@smartzero.edu",
        password: "secure_password_123",
        name: "Professor Smith",
        role: "teacher",
      }),
    }).then((r) => r.json());

    expect(teacherRes.success).toBe(true);
    expect(teacherRes.data.user.role).toBe("teacher");
    teacherToken = teacherRes.data.token;

    const studentRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "student@smartzero.edu",
        password: "student_password_123",
        name: "Alice Walker",
        role: "student",
      }),
    }).then((r) => r.json());

    expect(studentRes.success).toBe(true);
    studentToken = studentRes.data.token;
  });

  it("authenticates via /api/auth/me", async () => {
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    }).then((r) => r.json());

    expect(meRes.success).toBe(true);
    expect(meRes.data.email).toBe("prof@smartzero.edu");
  });

  it("enforces role-based permissions on lesson creation", async () => {
    // Student attempting to create lesson -> 403 Forbidden
    const forbiddenRes = await fetch(`${baseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ title: "Hack", subject: "None" }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Teacher creates lesson -> 200 OK
    const okRes = await fetch(`${baseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: "Introduction to Algorithms",
        subject: "Computer Science",
      }),
    }).then((r) => r.json());

    expect(okRes.success).toBe(true);
    expect(okRes.data.id).toBeDefined();
    lessonId = okRes.data.id;
  });

  it("adds and retrieves lesson activities", async () => {
    const actRes = await fetch(
      `${baseUrl}/api/lessons/${lessonId}/activities`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({
          title: "Binary Search Tree Construction",
          activityType: "whiteboard_prompt",
          instructions: "Draw a balanced BST with keys 10, 20, 30",
          templateElements: [{ id: "tmpl-1", type: "rectangle", x: 10, y: 10 }],
        }),
      },
    ).then((r) => r.json());

    expect(actRes.success).toBe(true);
    expect(actRes.data.id).toBeDefined();

    const lessonDetail = await fetch(`${baseUrl}/api/lessons/${lessonId}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    }).then((r) => r.json());

    expect(lessonDetail.success).toBe(true);
    expect(lessonDetail.data.activities).toHaveLength(1);
    expect(lessonDetail.data.activities[0].title).toBe(
      "Binary Search Tree Construction",
    );
  });

  it("launches a live teaching session with join code", async () => {
    const sessionRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        lessonId,
        title: "Live Class: Binary Search Trees",
      }),
    }).then((r) => r.json());

    expect(sessionRes.success).toBe(true);
    expect(sessionRes.data.code).toMatch(
      /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/,
    );
    sessionId = sessionRes.data.id;
    joinCode = sessionRes.data.code;
  });

  it("supports guest student join via room code", async () => {
    const guestRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Guest Student Bob",
        sessionCode: joinCode,
      }),
    }).then((r) => r.json());

    expect(guestRes.success).toBe(true);
    expect(guestRes.data.user.isGuest).toBe(true);
    expect(guestRes.data.token).toBeDefined();
  });

  it("saves and retrieves whiteboard snapshots", async () => {
    const saveRes = await fetch(
      `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({
          elements: [
            { id: "el-1", type: "text", text: "Hello Class", x: 50, y: 50 },
          ],
          appState: { zoom: 1 },
        }),
      },
    ).then((r) => r.json());

    expect(saveRes.success).toBe(true);
    expect(saveRes.data.version).toBe(1);

    const getRes = await fetch(
      `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
      {
        headers: { Authorization: `Bearer ${teacherToken}` },
      },
    ).then((r) => r.json());

    expect(getRes.success).toBe(true);
    expect(getRes.data.elements).toHaveLength(1);
    expect(getRes.data.elements[0].id).toBe("el-1");
  });

  it("creates student submission and allows teacher to grade", async () => {
    const submitRes = await fetch(`${baseUrl}/api/submissions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        sessionId,
        contentElements: [
          {
            id: "sol-1",
            type: "arrow",
            points: [
              [0, 0],
              [10, 10],
            ],
          },
        ],
        studentNotes: "Completed balanced tree",
      }),
    }).then((r) => r.json());

    expect(submitRes.success).toBe(true);
    expect(submitRes.data.id).toBeDefined();
    const submissionId = submitRes.data.id;

    // Teacher grades submission
    const gradeRes = await fetch(
      `${baseUrl}/api/submissions/${submissionId}/grade`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({
          grade: 95,
          teacherFeedback: "Excellent balance and clarity!",
          teacherAnnotationElements: [
            { id: "mark-1", type: "check", x: 10, y: 10 },
          ],
        }),
      },
    ).then((r) => r.json());

    expect(gradeRes.success).toBe(true);
    expect(gradeRes.data.status).toBe("graded");
    expect(gradeRes.data.grade).toBe(95);
    expect(gradeRes.data.teacherFeedback).toBe(
      "Excellent balance and clarity!",
    );
  });
});
