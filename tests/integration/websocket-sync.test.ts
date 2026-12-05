import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";

import { createStandaloneServer } from "../../server/index";

describe("WebSocket SessionHub Integration", () => {
  let serverInstance: any;
  let wsUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let sessionId: string;
  let baseUrl: string;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;

    // 1. Create Teacher
    const teacher = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "t@s.edu",
        password: "secure_password_123",
        name: "Teacher",
        role: "teacher",
      }),
    }).then((r) => r.json());
    teacherToken = teacher.data.token;

    // 2. Launch Session
    const sess = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ title: "WS Session", initialMode: "lecture" }),
    }).then((r) => r.json());
    sessionId = sess.data.id;

    // 3. Guest Student Join
    const student = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Student", sessionCode: sess.data.code }),
    }).then((r) => r.json());
    studentToken = student.data.token;
  });

  afterAll(async () => {
    if (serverInstance?.close) {
      await serverInstance.close();
    }
  });

  it("connects teacher and receives authoritative SCENE_INIT", async () => {
    const ws = new WebSocket(
      `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
    );

    const initMsg: any = await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timeout waiting for SCENE_INIT")),
        3000,
      );
      ws.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "SCENE_INIT") {
          clearTimeout(timeout);
          resolve(msg);
        }
      });
      ws.on("error", reject);
    });

    expect(initMsg.type).toBe("SCENE_INIT");
    expect(initMsg.payload.sessionId).toBe(sessionId);
    ws.close();
  });

  it("broadcasts teacher SCENE_UPDATE to connected students", async () => {
    const teacherWs = new WebSocket(
      `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
    );
    const studentWs = new WebSocket(
      `${wsUrl}?token=${studentToken}&sessionId=${sessionId}`,
    );

    await Promise.all([
      new Promise((res) => teacherWs.on("open", res)),
      new Promise((res) => studentWs.on("open", res)),
    ]);

    const updatePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timeout waiting for SCENE_UPDATE")),
        3000,
      );
      studentWs.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "SCENE_UPDATE") {
          clearTimeout(timeout);
          resolve(msg);
        }
      });
    });

    // Teacher sends element update
    teacherWs.send(
      JSON.stringify({
        type: "SCENE_UPDATE",
        payload: {
          elements: [
            {
              id: "elem-1",
              type: "rectangle",
              version: 1,
              versionNonce: 101,
              x: 100,
              y: 200,
            },
          ],
        },
      }),
    );

    const received: any = await updatePromise;
    expect(received.payload.elements[0].id).toBe("elem-1");
    expect(received.payload.elements[0].x).toBe(100);

    teacherWs.close();
    studentWs.close();
  });

  it("rejects student drawing updates while in lecture mode", async () => {
    const studentWs = new WebSocket(
      `${wsUrl}?token=${studentToken}&sessionId=${sessionId}`,
    );
    await new Promise((res) => studentWs.on("open", res));

    // Student tries to push element update during lecture mode
    studentWs.send(
      JSON.stringify({
        type: "SCENE_UPDATE",
        payload: {
          elements: [{ id: "hacked-elem", type: "text", version: 1 }],
        },
      }),
    );

    // Wait short delay to allow processing
    await new Promise((r) => setTimeout(r, 200));

    const snapRes = await fetch(
      `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
      {
        headers: { Authorization: `Bearer ${teacherToken}` },
      },
    ).then((r) => r.json());

    const hasHackedElement = (snapRes.data?.elements || []).some(
      (e: any) => e.id === "hacked-elem",
    );
    expect(hasHackedElement).toBe(false);

    studentWs.close();
  });

  it("broadcasts mode change and pause session controls", async () => {
    const teacherWs = new WebSocket(
      `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
    );
    const studentWs = new WebSocket(
      `${wsUrl}?token=${studentToken}&sessionId=${sessionId}`,
    );

    await Promise.all([
      new Promise((res) => teacherWs.on("open", res)),
      new Promise((res) => studentWs.on("open", res)),
    ]);

    const modePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timeout waiting for MODE_CHANGED")),
        3000,
      );
      studentWs.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "MODE_CHANGED") {
          clearTimeout(timeout);
          resolve(msg);
        }
      });
    });

    teacherWs.send(
      JSON.stringify({
        type: "MODE_CHANGE",
        payload: { mode: "collaborative" },
      }),
    );

    const modeMsg: any = await modePromise;
    expect(modeMsg.payload.mode).toBe("collaborative");

    const pausePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timeout waiting for PAUSE_SESSION")),
        3000,
      );
      studentWs.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "PAUSE_SESSION") {
          clearTimeout(timeout);
          resolve(msg);
        }
      });
    });

    teacherWs.send(
      JSON.stringify({
        type: "PAUSE_SESSION",
        payload: {},
      }),
    );

    const pauseMsg: any = await pausePromise;
    expect(pauseMsg.payload.isPaused).toBe(true);

    teacherWs.close();
    studentWs.close();
  });
});
