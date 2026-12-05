import http from "node:http";

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";

import { createStandaloneServer } from "../../server/index";

describe("Challenger M1-2: API & WebSocket Sync Stress Suite", () => {
  let serverInstance: any;
  let baseUrl: string;
  let wsUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let guestToken: string;
  let teacherId: string;
  let studentId: string;
  let sessionId: string;
  let joinCode: string;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;

    // Setup Teacher
    const teacherRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "challenger_teacher@smartzero.edu",
        password: "Teacher_Password_123!",
        name: "Professor Stress",
        role: "teacher",
      }),
    }).then((r) => r.json());
    teacherToken = teacherRes.data.token;
    teacherId = teacherRes.data.user.id;

    // Setup Registered Student
    const studentRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "challenger_student@smartzero.edu",
        password: "Student_Password_123!",
        name: "Student Challenger",
        role: "student",
      }),
    }).then((r) => r.json());
    studentToken = studentRes.data.token;
    studentId = studentRes.data.user.id;

    // Create a live session
    const sessionRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: "Stress Testing Live Session",
        initialMode: "lecture",
        allowStudentDraw: true,
      }),
    }).then((r) => r.json());
    sessionId = sessionRes.data.id;
    joinCode = sessionRes.data.code;

    // Setup Guest Student
    const guestRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Guest Stresser",
        sessionCode: joinCode,
      }),
    }).then((r) => r.json());
    guestToken = guestRes.data.token;
  });

  afterAll(async () => {
    if (serverInstance?.close) {
      await serverInstance.close();
    }
  });

  // =========================================================================
  // CATEGORY 1: API Router Stress, Payload Validation & Size Limits
  // =========================================================================
  describe("Category 1: API Router Malformed Payloads, Invalid Routes & Size Limits", () => {
    it("rejects malformed syntax JSON payloads with 400 INVALID_JSON", async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"email": "broken@test.com", "password": ',
      });

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("INVALID_JSON");
    });

    it("rejects non-JSON string payloads with 400 INVALID_JSON", async () => {
      const res = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: "<<<NOT_A_JSON_OBJECT>>>",
      });

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("INVALID_JSON");
    });

    it("returns 404 NOT_FOUND for non-existent API routes", async () => {
      const res = await fetch(`${baseUrl}/api/non_existent_resource_endpoint`);
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("NOT_FOUND");
    });

    it("returns 404 NOT_FOUND when invoking unsupported HTTP method on existing route", async () => {
      // /api/sessions/code/:joinCode only supports GET
      const res = await fetch(`${baseUrl}/api/sessions/code/${joinCode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fake: "data" }),
      });

      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("NOT_FOUND");
    });

    it("validates missing parameters across auth, session, and permission endpoints", async () => {
      // 1. Register missing email
      const regMissingEmail = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "123", name: "Bob", role: "student" }),
      });
      expect(regMissingEmail.status).toBe(400);

      // 2. Register invalid role
      const regInvalidRole = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "hacker@test.com",
          password: "123",
          name: "Hacker",
          role: "superadmin",
        }),
      });
      expect(regInvalidRole.status).toBe(400);
      const roleJson = await regInvalidRole.json();
      expect(roleJson.code).toBe("INVALID_ROLE");

      // 3. Login missing password
      const loginMissingPw = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "prof@smartzero.edu" }),
      });
      expect(loginMissingPw.status).toBe(400);

      // 4. Session creation missing title
      const sessMissingTitle = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({ lessonId: "some-lesson" }),
      });
      expect(sessMissingTitle.status).toBe(400);

      // 5. Session mode invalid enum
      const invalidModeRes = await fetch(
        `${baseUrl}/api/sessions/${sessionId}/mode`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ mode: "chaos_mode" }),
        },
      );
      expect(invalidModeRes.status).toBe(400);
      const modeJson = await invalidModeRes.json();
      expect(modeJson.code).toBe("INVALID_MODE");

      // 6. Permissions missing studentId
      const permMissingStudent = await fetch(
        `${baseUrl}/api/sessions/${sessionId}/permissions`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ canDraw: true }),
        },
      );
      expect(permMissingStudent.status).toBe(400);
    });

    it("verifies payload size limit behavior for requests exceeding 10MB", async () => {
      // Node's HTTP client or raw socket test for > 10MB payload:
      // Router has MAX_BODY_SIZE = 10 * 1024 * 1024.
      // We send 10.5 MB of data via raw http.request to verify rejection.
      const port = serverInstance.port;
      const oversizedChunkSize = 10.5 * 1024 * 1024;
      const oversizedBuffer = Buffer.alloc(oversizedChunkSize, 65); // 'A's

      const result = await new Promise<{
        statusCode: number | null;
        errorOccurred: boolean;
      }>((resolve) => {
        const req = http.request(
          {
            hostname: "localhost",
            port,
            path: "/api/sessions",
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${teacherToken}`,
              "Content-Length": oversizedBuffer.length,
            },
          },
          (res) => {
            resolve({
              statusCode: res.statusCode || null,
              errorOccurred: false,
            });
          },
        );

        req.on("error", () => {
          // req.destroy() on server may trigger ECONNRESET on client
          resolve({ statusCode: null, errorOccurred: true });
        });

        // Write oversized buffer
        req.write(oversizedBuffer);
        req.end();
      });

      // Server either successfully responds with 413 PAYLOAD_TOO_LARGE or closes socket cleanly
      if (result.statusCode !== null) {
        expect(result.statusCode).toBe(413);
      } else {
        expect(result.errorOccurred).toBe(true);
      }
    });

    it("successfully accepts normal payloads within size limit (< 10MB)", async () => {
      // 500 KB scene data
      const elements: any[] = [];
      for (let i = 0; i < 500; i++) {
        elements.push({
          id: `elem-stress-${i}`,
          type: "rectangle",
          x: i * 2,
          y: i * 2,
          width: 100,
          height: 100,
          customData: { note: "x".repeat(500) },
        });
      }

      const res = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ elements }),
        },
      );

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.elements.length).toBe(500);
    });
  });

  // =========================================================================
  // CATEGORY 2: Security & Unauthorized API Access Rejection
  // =========================================================================
  describe("Category 2: Unauthorized API Access Rejection & RBAC", () => {
    it("rejects unauthenticated requests to protected endpoints with 401 UNAUTHORIZED", async () => {
      // Protected endpoint /api/auth/me without header
      const meRes = await fetch(`${baseUrl}/api/auth/me`);
      expect(meRes.status).toBe(401);
      const meJson = await meRes.json();
      expect(meJson.code).toBe("UNAUTHORIZED");

      // Protected endpoint /api/sessions without header
      const sessRes = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauth Class" }),
      });
      expect(sessRes.status).toBe(401);

      // Protected endpoint /api/whiteboard/snapshot
      const wbRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
      );
      expect(wbRes.status).toBe(401);
    });

    it("rejects malformed token formats with 401 UNAUTHORIZED", async () => {
      const nonBearer = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      });
      expect(nonBearer.status).toBe(401);

      const emptyBearer = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: "Bearer " },
      });
      expect(emptyBearer.status).toBe(401);

      const garbageToken = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: "Bearer this.is.garbage" },
      });
      expect(garbageToken.status).toBe(401);
    });

    it("rejects tokens with forged/tampered HMAC signatures with 401 UNAUTHORIZED", async () => {
      // Split teacherToken into [header, payload, signature]
      const parts = teacherToken.split(".");
      expect(parts.length).toBe(3);

      // 1. Mutate signature
      const tamperedSignature = `${parts[0]}.${parts[1]}.${
        parts[2].endsWith("A")
          ? `${parts[2].slice(0, -1)}B`
          : `${parts[2].slice(0, -1)}A`
      }`;

      const resSig = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${tamperedSignature}` },
      });
      expect(resSig.status).toBe(401);

      // 2. Mutate payload to elevate role from student to teacher
      const studentParts = studentToken.split(".");
      const decodedPayload = JSON.parse(
        Buffer.from(studentParts[1], "base64url").toString("utf-8"),
      );
      decodedPayload.role = "teacher";
      const forgedPayloadB64 = Buffer.from(
        JSON.stringify(decodedPayload),
      ).toString("base64url");
      const forgedToken = `${studentParts[0]}.${forgedPayloadB64}.${studentParts[2]}`;

      const resForge = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${forgedToken}` },
      });
      expect(resForge.status).toBe(401);
    });

    it("enforces strict role-based access control (403 FORBIDDEN for student)", async () => {
      // Student attempting teacher endpoints
      const endpoints = [
        {
          method: "POST",
          path: "/api/lessons",
          body: { title: "Illegal Lesson" },
        },
        {
          method: "POST",
          path: "/api/sessions",
          body: { title: "Illegal Session" },
        },
        {
          method: "PATCH",
          path: `/api/sessions/${sessionId}/mode`,
          body: { mode: "collaborative" },
        },
        {
          method: "POST",
          path: `/api/sessions/${sessionId}/pause`,
          body: {},
        },
        {
          method: "POST",
          path: `/api/sessions/${sessionId}/resume`,
          body: {},
        },
        {
          method: "PATCH",
          path: `/api/sessions/${sessionId}/permissions`,
          body: { studentId, canDraw: true },
        },
        {
          method: "POST",
          path: `/api/sessions/${sessionId}/end`,
          body: {},
        },
      ];

      for (const ep of endpoints) {
        const res = await fetch(`${baseUrl}${ep.path}`, {
          method: ep.method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify(ep.body),
        });

        expect(
          res.status,
          `Expected 403 on ${ep.method} ${ep.path} for student`,
        ).toBe(403);
        const json = await res.json();
        expect(json.code).toBe("FORBIDDEN");
      }
    });

    it("rejects guest students from teacher endpoints with 403 FORBIDDEN", async () => {
      const res = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${guestToken}`,
        },
        body: JSON.stringify({ title: "Guest Classroom" }),
      });
      expect(res.status).toBe(403);
    });
  });

  // =========================================================================
  // CATEGORY 3: WebSocket Connection Auth, Rapid Bursts & Concurrency
  // =========================================================================
  describe("Category 3: WebSocket Connection Auth, Rapid Bursts & Concurrency", () => {
    it("rejects unauthenticated or invalid WebSocket handshakes", async () => {
      // 1. Missing token
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(`${wsUrl}?sessionId=${sessionId}`);
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(401);
            reject(new Error("HTTP 401"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 401");

      // 2. Missing sessionId
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(`${wsUrl}?token=${studentToken}`);
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(401);
            reject(new Error("HTTP 401"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 401");

      // 3. Invalid token signature
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=invalid.signature.token&sessionId=${sessionId}`,
          );
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(401);
            reject(new Error("HTTP 401"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 401");

      // 4. Non-existent sessionId
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=${studentToken}&sessionId=non-existent-session-id`,
          );
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(404);
            reject(new Error("HTTP 404"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 404");
    });

    it("survives rapid join and leave bursts without resource exhaustion or server crash", async () => {
      const burstSize = 25;
      const connections: WebSocket[] = [];

      // Open 25 sockets simultaneously
      const openPromises = Array.from({ length: burstSize }).map((_, i) => {
        return new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=${guestToken}&sessionId=${sessionId}`,
          );
          connections.push(ws);
          ws.on("open", () => resolve());
          ws.on("error", reject);
        });
      });

      await Promise.all(openPromises);
      expect(connections.length).toBe(burstSize);

      // Immediately terminate half, and cleanly close the other half in rapid succession
      for (let i = 0; i < connections.length; i++) {
        if (i % 2 === 0) {
          connections[i].terminate(); // Abrupt drop
        } else {
          connections[i].close(); // Graceful close
        }
      }

      // Small pause to allow disconnect event loop to drain
      await new Promise((r) => setTimeout(r, 200));

      // Verify server is healthy by establishing a clean connection
      const healthCheckWs = new WebSocket(
        `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
      );
      const isHealthy = await new Promise<boolean>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timeout")), 3000);
        healthCheckWs.on("message", (data) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === "SCENE_INIT") {
            clearTimeout(timeout);
            resolve(true);
          }
        });
        healthCheckWs.on("error", reject);
      });

      expect(isHealthy).toBe(true);
      healthCheckWs.close();
    });

    it("handles 30 concurrent connected clients with real-time broadcast fanout", async () => {
      const studentCount = 30;
      const studentSockets: WebSocket[] = [];
      const teacherWs = new WebSocket(
        `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
      );

      await new Promise((res) => teacherWs.on("open", res));

      // Connect 30 student sockets concurrently
      const connectPromises = Array.from({ length: studentCount }).map(() => {
        return new Promise<WebSocket>((resolve, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=${guestToken}&sessionId=${sessionId}`,
          );
          ws.on("open", () => resolve(ws));
          ws.on("error", reject);
        });
      });

      const connected = await Promise.all(connectPromises);
      studentSockets.push(...connected);

      // Verify each student receives teacher's pointer update broadcast
      const receivedMessages = new Array(studentCount).fill(false);
      const receivePromises = studentSockets.map((ws, index) => {
        return new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(
            () => reject(new Error(`Timeout on client ${index}`)),
            5000,
          );
          ws.on("message", (data) => {
            const msg = JSON.parse(data.toString());
            if (
              msg.type === "POINTER_UPDATE" &&
              msg.payload.userId === teacherId &&
              msg.payload.x === 350
            ) {
              clearTimeout(timeout);
              receivedMessages[index] = true;
              resolve();
            }
          });
        });
      });

      // Teacher sends POINTER_UPDATE
      teacherWs.send(
        JSON.stringify({
          type: "POINTER_UPDATE",
          payload: { x: 350, y: 450, laserPointer: true },
        }),
      );

      await Promise.all(receivePromises);
      expect(receivedMessages.every((r) => r === true)).toBe(true);

      // Clean up sockets
      teacherWs.close();
      for (const s of studentSockets) {
        s.close();
      }
    });
  });

  // =========================================================================
  // CATEGORY 4: Authoritative Mode Enforcement (Student SCENE_UPDATE Rejection)
  // =========================================================================
  describe("Category 4: Authoritative Mode Enforcement", () => {
    let teacherWs: WebSocket;
    let studentWs: WebSocket;

    beforeAll(async () => {
      teacherWs = new WebSocket(
        `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
      );
      studentWs = new WebSocket(
        `${wsUrl}?token=${studentToken}&sessionId=${sessionId}`,
      );
      await Promise.all([
        new Promise((res) => teacherWs.on("open", res)),
        new Promise((res) => studentWs.on("open", res)),
      ]);
    });

    afterAll(() => {
      teacherWs?.close();
      studentWs?.close();
    });

    it("strictly rejects student SCENE_UPDATE when session mode is 'lecture'", async () => {
      // 1. Ensure mode is 'lecture'
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "lecture" },
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      let teacherReceivedStudentUpdate = false;
      const messageListener = (data: any) => {
        const msg = JSON.parse(data.toString());
        if (
          msg.type === "SCENE_UPDATE" &&
          msg.payload?.elements?.some(
            (e: any) => e.id === "lecture-student-leak",
          )
        ) {
          teacherReceivedStudentUpdate = true;
        }
      };
      teacherWs.on("message", messageListener);

      // Student attempts to push SCENE_UPDATE in lecture mode
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "lecture-student-leak",
                type: "rectangle",
                version: 10,
                x: 99,
                y: 99,
              },
            ],
          },
        }),
      );

      // Wait 300ms to observe any leak
      await new Promise((r) => setTimeout(r, 300));
      teacherWs.off("message", messageListener);

      // Verify teacher never received the student update
      expect(teacherReceivedStudentUpdate).toBe(false);

      // Verify authoritative snapshot from REST API does not contain this element
      const snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      const leaked = (snapRes.data?.elements || []).some(
        (e: any) => e.id === "lecture-student-leak",
      );
      expect(leaked).toBe(false);
    });

    it("permits student SCENE_UPDATE in 'collaborative' mode, but strictly rejects when paused", async () => {
      // 1. Teacher switches to collaborative mode
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "collaborative" },
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // 2. Student sends update in collaborative mode -> Teacher MUST receive it
      const collabReceivePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timeout waiting for collab update")),
          3000,
        );
        const onMsg = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "student-collab-valid",
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onMsg);
            resolve();
          }
        };
        teacherWs.on("message", onMsg);
      });

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-collab-valid",
                type: "rectangle",
                version: 20,
                x: 100,
                y: 100,
              },
            ],
          },
        }),
      );

      await collabReceivePromise;

      // 3. Teacher PAUSES session
      teacherWs.send(
        JSON.stringify({
          type: "PAUSE_SESSION",
          payload: {},
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // 4. Student attempts to send SCENE_UPDATE while session is paused
      let pausedLeakReceived = false;
      const pauseListener = (data: any) => {
        const msg = JSON.parse(data.toString());
        if (
          msg.type === "SCENE_UPDATE" &&
          msg.payload?.elements?.some(
            (e: any) => e.id === "student-paused-leak",
          )
        ) {
          pausedLeakReceived = true;
        }
      };
      teacherWs.on("message", pauseListener);

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-paused-leak",
                type: "text",
                version: 30,
                text: "Unauthorized Draw While Paused",
              },
            ],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 300));
      teacherWs.off("message", pauseListener);

      expect(pausedLeakReceived).toBe(false);

      // 5. Teacher RESUMES session
      teacherWs.send(
        JSON.stringify({
          type: "RESUME_SESSION",
          payload: {},
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // 6. Student sends update after resume -> Must succeed
      const resumePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timeout waiting for resume update")),
          3000,
        );
        const onResume = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "student-resumed-valid",
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onResume);
            resolve();
          }
        };
        teacherWs.on("message", onResume);
      });

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-resumed-valid",
                type: "rectangle",
                version: 40,
                x: 150,
                y: 150,
              },
            ],
          },
        }),
      );

      await resumePromise;
    });

    it("protects locked template elements from student modification even in collaborative mode", async () => {
      // 1. Teacher starts an activity with a locked template element
      teacherWs.send(
        JSON.stringify({
          type: "ACTIVITY_START",
          payload: {
            activityId: "act-template-protection",
            title: "Protected Template",
            templateElements: [
              {
                id: "locked-template-exercise",
                type: "text",
                text: "Do NOT edit this prompt",
                locked: true,
                version: 1,
                x: 50,
                y: 50,
              },
            ],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 200));

      // 2. Student attempts to overwrite/tamper with the locked template element
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "locked-template-exercise",
                type: "text",
                text: "HACKED PROMPT CONTENT",
                version: 999,
                x: 0,
                y: 0,
              },
            ],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 300));

      // 3. Teacher checks snapshot -> text must still be original
      const snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      const templateEl = (snapRes.data?.elements || []).find(
        (e: any) => e.id === "locked-template-exercise",
      );
      expect(templateEl).toBeDefined();
      expect(templateEl.text).toBe("Do NOT edit this prompt");
      expect(templateEl.locked).toBe(true);
    });

    it("isolates student canvases in 'independent' mode (teacher receives work, peers do not)", async () => {
      // 1. Connect a second student (Student B)
      const studentBWs = new WebSocket(
        `${wsUrl}?token=${guestToken}&sessionId=${sessionId}`,
      );
      await new Promise((res) => studentBWs.on("open", res));

      // 2. Teacher switches to independent mode
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "independent" },
        }),
      );
      await new Promise((r) => setTimeout(r, 150));

      let studentBReceivedStudentA = false;
      const studentBListener = (data: any) => {
        const msg = JSON.parse(data.toString());
        if (
          msg.type === "SCENE_UPDATE" &&
          msg.payload?.elements?.some(
            (e: any) => e.id === "student-a-private-work",
          )
        ) {
          studentBReceivedStudentA = true;
        }
      };
      studentBWs.on("message", studentBListener);

      const teacherReceivePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () =>
            reject(
              new Error("Teacher did not receive independent student work"),
            ),
          3000,
        );
        const onTeacherMsg = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "student-a-private-work",
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onTeacherMsg);
            resolve();
          }
        };
        teacherWs.on("message", onTeacherMsg);
      });

      // Student A sends work
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-a-private-work",
                type: "rectangle",
                version: 50,
                x: 200,
                y: 200,
              },
            ],
          },
        }),
      );

      // Teacher MUST receive student work in independent mode
      await teacherReceivePromise;

      // Small pause to confirm Student B received nothing
      await new Promise((r) => setTimeout(r, 200));
      studentBWs.off("message", studentBListener);
      expect(studentBReceivedStudentA).toBe(false);

      studentBWs.close();
    });

    it("survives malformed, garbage, or missing-payload WebSocket messages without crashing", async () => {
      // Send raw non-JSON text
      studentWs.send("THIS IS NOT JSON AT ALL");

      // Send JSON without payload
      studentWs.send(JSON.stringify({ type: "SCENE_UPDATE" }));
      studentWs.send(JSON.stringify({ type: "MODE_CHANGE" }));
      studentWs.send(JSON.stringify({ type: "POINTER_UPDATE" }));

      // Send completely unknown message type
      studentWs.send(
        JSON.stringify({
          type: "UNKNOWN_EXPLOIT_PACKET",
          payload: { hack: true },
        }),
      );

      // Send empty JSON
      studentWs.send("{}");

      // Small delay to ensure event loop processes all messages
      await new Promise((r) => setTimeout(r, 150));

      // Verify connection is still responsive by sending ping/pong
      const pongPromise = new Promise<boolean>((resolve) => {
        const onMsg = (data: any) => {
          // If we receive any response or stay open, server survived
          resolve(true);
        };
        studentWs.once("message", onMsg);
        studentWs.send(JSON.stringify({ type: "PONG" }));
        setTimeout(() => resolve(true), 200);
      });

      expect(await pongPromise).toBe(true);
      expect(studentWs.readyState).toBe(WebSocket.OPEN);
      expect(teacherWs.readyState).toBe(WebSocket.OPEN);
    });

    it("correctly reconciles concurrent element updates via versioning (last-write-wins by version)", async () => {
      // Switch to collaborative
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "collaborative" },
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // Teacher establishes element version 10
      teacherWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "contested-element",
                type: "text",
                text: "Version 10 by Teacher",
                version: 10,
              },
            ],
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 150));

      // Student tries to send an OLDER version (version 5) -> Must be rejected by reconciliation
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "contested-element",
                type: "text",
                text: "Version 5 by Student (Stale)",
                version: 5,
              },
            ],
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 200));

      // Snapshot must retain Version 10
      let snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      let el = snapRes.data.elements.find(
        (e: any) => e.id === "contested-element",
      );
      expect(el.text).toBe("Version 10 by Teacher");
      expect(el.version).toBe(10);

      // Student sends a NEWER version (version 15) -> Must be accepted and broadcast
      const version15Promise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timeout waiting for version 15 broadcast")),
          3000,
        );
        const onMsg = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "contested-element" && e.version === 15,
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onMsg);
            resolve();
          }
        };
        teacherWs.on("message", onMsg);
      });

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "contested-element",
                type: "text",
                text: "Version 15 by Student (Newer)",
                version: 15,
              },
            ],
          },
        }),
      );

      // Verify real-time broadcast arrives immediately
      await version15Promise;

      // Wait 1100ms for debounced SQLite flush (1000ms debounce in sessionHub)
      await new Promise((r) => setTimeout(r, 1100));

      snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      el = snapRes.data.elements.find((e: any) => e.id === "contested-element");
      expect(el.text).toBe("Version 15 by Student (Newer)");
      expect(el.version).toBe(15);
      expect(el.customData?.lastAuthorRole).toBe("student");
    });
  });
});
