/**
 * SMART ZERO Platform — Complete Cross-Experience Educational Workflow Integration Suite
 * Feature F-20 & Feature F-29: 12-Stage Pedagogical Lifecycle across REST and WebSocket
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";
import { createStandaloneServer } from "../../server/index";

describe("Complete Cross-Experience Educational Workflow Integration", () => {
  let serverInstance: any;
  let baseUrl: string;
  let wsUrl: string;

  let teacherToken: string;
  let teacherId: string;
  let lessonId: string;
  let sessionId: string;
  let roomCode: string;

  let studentToken: string;
  let studentId: string;
  let submissionId: string;

  let teacherWs: WebSocket;
  let studentWs: WebSocket;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;
  });

  afterAll(async () => {
    if (teacherWs?.readyState === WebSocket.OPEN) teacherWs.close();
    if (studentWs?.readyState === WebSocket.OPEN) studentWs.close();
    if (serverInstance?.close) await serverInstance.close();
  });

  it("Stage 1 & 2: Teacher registers, authors lesson with locked template, and launches session", async () => {
    // 1. Teacher registration
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "knuth@stanford.edu",
        password: "AlgorithmMaster123!",
        name: "Prof. Donald Knuth",
        role: "teacher",
      }),
    }).then((r) => r.json());

    expect(regRes.success).toBe(true);
    teacherToken = regRes.data.token;
    teacherId = regRes.data.user.id;
    expect(teacherId).toBeDefined();

    // 2. Lesson authoring with locked template elements
    const lessonRes = await fetch(`${baseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: "Binary Search Tree Balancing",
        subject: "Computer Science",
        description: "Insert keys into AVL tree",
        metadata: { domain: "cs", difficulty: "intermediate" },
      }),
    }).then((r) => r.json());

    expect(lessonRes.success).toBe(true);
    lessonId = lessonRes.data.id;
    expect(lessonId).toBeDefined();

    // 3. Launch live session
    const sessionRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        lessonId,
        title: "Live BST Workshop",
        initialMode: "lecture",
        allowStudentDraw: true,
      }),
    }).then((r) => r.json());

    expect(sessionRes.success).toBe(true);
    sessionId = sessionRes.data.id;
    roomCode = sessionRes.data.code;
    expect(roomCode).toMatch(
      /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/,
    );
  });

  it("Stage 3: Student guest-joins via 6-character room code", async () => {
    const joinRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Ada Lovelace",
        sessionCode: roomCode,
      }),
    }).then((r) => r.json());

    expect(joinRes.success).toBe(true);
    expect(joinRes.data.user.isGuest).toBe(true);
    expect(joinRes.data.user.role).toBe("student");
    studentToken = joinRes.data.token;
    studentId = joinRes.data.user.id;
    expect(studentToken).toBeDefined();
    expect(studentId).toBeDefined();
  });

  it("Stage 4: Both connect to WebSocket and establish real-time session room", async () => {
    teacherWs = new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`);
    studentWs = new WebSocket(`${wsUrl}?token=${studentToken}&sessionId=${sessionId}`);

    await Promise.all([
      new Promise((res) => teacherWs.on("open", res)),
      new Promise((res) => studentWs.on("open", res)),
    ]);

    expect(teacherWs.readyState).toBe(WebSocket.OPEN);
    expect(studentWs.readyState).toBe(WebSocket.OPEN);
  });

  it("Stage 5: Teacher switches mode to collaborative; Student receives MODE_CHANGED", async () => {
    const modePromise = new Promise((resolve) => {
      const listener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "MODE_CHANGED") {
          studentWs.off("message", listener);
          resolve(msg);
        }
      };
      studentWs.on("message", listener);
    });

    // Teacher PATCH /api/sessions/:id/mode and broadcasts over WS
    const patchRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/mode`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ mode: "collaborative" }),
    }).then((r) => r.json());

    expect(patchRes.success).toBe(true);
    expect(patchRes.data.mode).toBe("collaborative");

    teacherWs.send(
      JSON.stringify({
        type: "MODE_CHANGE",
        payload: { mode: "collaborative" },
      }),
    );

    const modeMsg: any = await modePromise;
    expect(modeMsg.payload.mode).toBe("collaborative");
  });

  it("Stage 6: Student draws element; Teacher receives real-time SCENE_UPDATE", async () => {
    const scenePromise = new Promise((resolve) => {
      const listener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") {
          teacherWs.off("message", listener);
          resolve(msg);
        }
      };
      teacherWs.on("message", listener);
    });

    const drawnElement = {
      id: "elem_bst_root",
      type: "ellipse",
      x: 250,
      y: 100,
      width: 50,
      height: 50,
      version: 1,
      strokeColor: "#2563eb",
    };

    studentWs.send(
      JSON.stringify({
        type: "SCENE_UPDATE",
        payload: { elements: [drawnElement] },
      }),
    );

    const received: any = await scenePromise;
    expect(received.payload.elements[0].id).toBe("elem_bst_root");
  });

  it("Stage 7 & 8: Teacher pauses session; Student drawing is rejected by server", async () => {
    // Teacher pauses session
    const pauseRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/pause`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
    }).then((r) => r.json());

    expect(pauseRes.success).toBe(true);
    expect(pauseRes.data.isPaused).toBe(true);

    teacherWs.send(
      JSON.stringify({
        type: "PAUSE_SESSION",
        payload: {},
      }),
    );

    // Student attempts to send stroke during pause
    let teacherGotUpdate = false;
    const tempListener = (raw: any) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "SCENE_UPDATE") teacherGotUpdate = true;
    };
    teacherWs.on("message", tempListener);

    studentWs.send(
      JSON.stringify({
        type: "SCENE_UPDATE",
        payload: {
          elements: [
            { id: "elem_illegal_stroke", type: "line", x: 10, y: 10, width: 20, height: 20 },
          ],
        },
      }),
    );

    // Wait 250ms to verify update was suppressed
    await new Promise((r) => setTimeout(r, 250));
    teacherWs.off("message", tempListener);
    expect(teacherGotUpdate).toBe(false);
  });

  it("Stage 9: Teacher unpauses session; interaction resumes", async () => {
    const resumeRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/resume`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
    }).then((r) => r.json());

    expect(resumeRes.success).toBe(true);
    expect(resumeRes.data.isPaused).toBe(false);

    teacherWs.send(
      JSON.stringify({
        type: "RESUME_SESSION",
        payload: {},
      }),
    );
  });

  it("Stage 10: Student submits assignment snapshot", async () => {
    const submitRes = await fetch(`${baseUrl}/api/submissions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        sessionId,
        contentElements: [
          { id: "elem_bst_root", type: "ellipse", x: 250, y: 100, width: 50, height: 50 },
          { id: "elem_bst_left", type: "ellipse", x: 150, y: 200, width: 50, height: 50 },
        ],
        studentNotes: "Balanced with root at 250, 100",
      }),
    }).then((r) => r.json());

    expect(submitRes.success).toBe(true);
    expect(submitRes.data.status).toBe("submitted");
    submissionId = submitRes.data.id;
    expect(submissionId).toBeDefined();
  });

  it("Stage 11: Teacher inspects submission and grades with rubric & visual markup", async () => {
    // Teacher lists submissions
    const listRes = await fetch(`${baseUrl}/api/submissions/session/${sessionId}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    }).then((r) => r.json());

    expect(listRes.success).toBe(true);
    expect(listRes.data.length).toBe(1);
    expect(listRes.data[0].id).toBe(submissionId);

    // Teacher grades submission
    const gradeRes = await fetch(`${baseUrl}/api/submissions/${submissionId}/grade`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        grade: 98,
        teacherFeedback: "Excellent AVL balance! Minor arrow label alignment note.",
        teacherAnnotationElements: [
          { id: "fb_check_1", type: "arrow", x: 260, y: 90, width: 20, height: 20, strokeColor: "#16a34a" },
        ],
      }),
    }).then((r) => r.json());

    expect(gradeRes.success).toBe(true);
    expect(gradeRes.data.status).toBe("graded");
    expect(gradeRes.data.grade).toBe(98);
  });

  it("Stage 12: Student queries graded feedback and inspects teacher visual markup", async () => {
    const feedbackRes = await fetch(`${baseUrl}/api/submissions/${submissionId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    }).then((r) => r.json());

    expect(feedbackRes.success).toBe(true);
    expect(feedbackRes.data.status).toBe("graded");
    expect(feedbackRes.data.grade).toBe(98);
    expect(feedbackRes.data.teacherFeedback).toContain("Excellent AVL balance");
    expect(feedbackRes.data.teacherAnnotationElements).toHaveLength(1);
    expect(feedbackRes.data.teacherAnnotationElements[0].strokeColor).toBe("#16a34a");
  });
});
