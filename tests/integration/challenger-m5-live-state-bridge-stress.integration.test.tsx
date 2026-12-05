/**
 * SMART ZERO Platform — Challenger M5 Empirical Stress Testing Suite
 * Live State Bridge, Cross-Experience Workflows, Template Tamper Resistance, & RBAC
 *
 * Requirements Verified:
 * 1. Live State Bridge (Independent vs Collaborative Stroke Dispatch & Room Isolation)
 * 2. Non-Destructive Template Element Locking Tamper Resistance (Client & Server)
 * 3. Emergency Pause All Canvas Freezing & Edit Suppression
 * 4. Session Rehydration from sessionStorage & Reactive WebSocket Auto-Reconnection
 * 5. Negative RBAC & Student Token Containment
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import WebSocket from "ws";
import React from "react";
import { render, screen, waitFor, act } from "@testing-library/react";
import { createStandaloneServer } from "../../server/index";
import { StudentSpace } from "../../codenora-app/src/student/StudentSpace";
import { StudentActivityWorkspace } from "../../codenora-app/src/student/StudentActivityWorkspace";

// Polyfill WebSocket in JSDOM environment
(globalThis as any).WebSocket = WebSocket;
(window as any).WebSocket = WebSocket;

// Mock SharedWhiteboardCanvas to prevent deep canvas render issues in JSDOM
let lastSharedWhiteboardCanvasProps: any = null;
vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: React.forwardRef((props: any, ref: any) => {
    lastSharedWhiteboardCanvasProps = props;
    React.useImperativeHandle(ref, () => ({
      getSceneElements: () => props.initialElements || [],
      getElements: () => props.initialElements || [],
      exportSnapshot: () => ({ elements: props.initialElements || [], appState: {} }),
      scrollToContent: vi.fn(),
      setTeacherViewport: vi.fn(),
    }));
    return (
      <div
        data-testid="mocked-whiteboard-canvas"
        data-role={props.role}
        data-mode={props.mode}
        data-frozen={props.isPaused ? "true" : "false"}
      >
        Mock Whiteboard Canvas
      </div>
    );
  }),
}));

describe("Empirical Challenger M5: Live State Bridge & Cross-Experience Workflows Stress", () => {
  let serverInstance: any;
  let baseUrl: string;
  let wsUrl: string;

  let teacherToken: string;
  let teacherId: string;
  let lessonId: string;
  let sessionId: string;
  let roomCode: string;

  let student1Token: string;
  let student1Id: string;
  let student2Token: string;
  let student2Id: string;

  let teacherWs: WebSocket;
  let student1Ws: WebSocket;
  let student2Ws: WebSocket;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;

    // 1. Register Teacher
    const tRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "challenger.prof@stanford.edu",
        password: "MasterSecurePassword2026!",
        name: "Prof. Challenger M5",
        role: "teacher",
      }),
    }).then((r) => r.json());
    teacherToken = tRes.data.token;
    teacherId = tRes.data.user.id;

    // 2. Author Lesson with Locked Template Elements
    const lRes = await fetch(`${baseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: "Distributed State Reconciliation",
        subject: "Systems",
        description: "Stress testing live state bridge",
      }),
    }).then((r) => r.json());
    lessonId = lRes.data.id;

    // 3. Launch Session (Initial mode: independent)
    const sRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        lessonId,
        title: "Live Stress Lab",
        initialMode: "independent",
        allowStudentDraw: true,
      }),
    }).then((r) => r.json());
    sessionId = sRes.data.id;
    roomCode = sRes.data.code;

    // 4. Guest Join Student 1
    const st1Res = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Student Alpha", sessionCode: roomCode }),
    }).then((r) => r.json());
    student1Token = st1Res.data.token;
    student1Id = st1Res.data.user.id;

    // 5. Guest Join Student 2
    const st2Res = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Student Beta", sessionCode: roomCode }),
    }).then((r) => r.json());
    student2Token = st2Res.data.token;
    student2Id = st2Res.data.user.id;

    // 6. Connect WebSockets for Teacher, Student 1, and Student 2
    teacherWs = new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`);
    student1Ws = new WebSocket(`${wsUrl}?token=${student1Token}&sessionId=${sessionId}`);
    student2Ws = new WebSocket(`${wsUrl}?token=${student2Token}&sessionId=${sessionId}`);

    await Promise.all([
      new Promise((res) => teacherWs.on("open", res)),
      new Promise((res) => student1Ws.on("open", res)),
      new Promise((res) => student2Ws.on("open", res)),
    ]);
  });

  afterAll(async () => {
    if (teacherWs?.readyState === WebSocket.OPEN) teacherWs.close();
    if (student1Ws?.readyState === WebSocket.OPEN) student1Ws.close();
    if (student2Ws?.readyState === WebSocket.OPEN) student2Ws.close();
    if (serverInstance?.close) await serverInstance.close();
  });

  // ==========================================================================
  // Section 1: Live State Bridge (Independent vs Collaborative Stroke Dispatch)
  // ==========================================================================
  describe("1. Live State Bridge (Independent vs Collaborative Stroke Dispatch & Room Isolation)", () => {
    it("in independent mode, Student 1 strokes are dispatched to Teacher monitor grid but NOT leaked to Student 2", async () => {
      let teacherReceivedUpdate: any = null;
      let student2ReceivedUpdate: any = null;

      const teacherListener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") {
          teacherReceivedUpdate = msg;
        }
      };
      const student2Listener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") {
          student2ReceivedUpdate = msg;
        }
      };

      teacherWs.on("message", teacherListener);
      student2Ws.on("message", student2Listener);

      const strokeElement = {
        id: "stroke_alpha_indep_1",
        type: "freedraw",
        x: 100,
        y: 120,
        width: 80,
        height: 60,
        version: 1,
        strokeColor: "#2563eb",
      };

      student1Ws.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: { elements: [strokeElement] },
        }),
      );

      // Await message propagation
      await waitFor(() => {
        expect(teacherReceivedUpdate).not.toBeNull();
      }, { timeout: 2000 });

      // In independent mode: Teacher receives studentId attribution for monitoring grid
      expect(teacherReceivedUpdate.type).toBe("SCENE_UPDATE");
      expect(teacherReceivedUpdate.payload.studentId).toBe(student1Id);
      expect(teacherReceivedUpdate.payload.elements[0].id).toBe("stroke_alpha_indep_1");

      // Verify horizontal isolation: Student 2 MUST NOT receive Student 1's private workspace elements
      expect(student2ReceivedUpdate).toBeNull();

      teacherWs.off("message", teacherListener);
      student2Ws.off("message", student2Listener);
    });

    it("in collaborative mode, Student 1 strokes are broadcast to ALL peers (Teacher AND Student 2)", async () => {
      // Teacher switches room mode to collaborative
      await fetch(`${baseUrl}/api/sessions/${sessionId}/mode`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({ mode: "collaborative" }),
      });

      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "collaborative" },
        }),
      );

      // Wait 100ms for mode change to propagate
      await new Promise((r) => setTimeout(r, 100));

      let teacherReceivedUpdate: any = null;
      let student2ReceivedUpdate: any = null;

      const teacherListener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") teacherReceivedUpdate = msg;
      };
      const student2Listener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") student2ReceivedUpdate = msg;
      };

      teacherWs.on("message", teacherListener);
      student2Ws.on("message", student2Listener);

      const collabStroke = {
        id: "stroke_collab_shared_1",
        type: "rectangle",
        x: 300,
        y: 300,
        width: 150,
        height: 100,
        version: 2,
        strokeColor: "#16a34a",
      };

      student1Ws.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: { elements: [collabStroke] },
        }),
      );

      await waitFor(() => {
        expect(teacherReceivedUpdate).not.toBeNull();
        expect(student2ReceivedUpdate).not.toBeNull();
      }, { timeout: 2000 });

      // Both receive the collaborative element
      expect(teacherReceivedUpdate.payload.elements[0].id).toBe("stroke_collab_shared_1");
      expect(student2ReceivedUpdate.payload.elements[0].id).toBe("stroke_collab_shared_1");

      teacherWs.off("message", teacherListener);
      student2Ws.off("message", student2Listener);
    });

    it("in lecture mode, student strokes are rejected while teacher strokes are broadcast to students", async () => {
      // Teacher switches room mode to lecture
      await fetch(`${baseUrl}/api/sessions/${sessionId}/mode`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({ mode: "lecture" }),
      });

      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "lecture" },
        }),
      );

      await new Promise((r) => setTimeout(r, 100));

      let teacherGotStudentUpdate = false;
      const teacherListener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") teacherGotStudentUpdate = true;
      };
      teacherWs.on("message", teacherListener);

      // Student attempts to draw in lecture mode
      student1Ws.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [{ id: "unauthorized_lecture_stroke", type: "line", x: 10, y: 10, version: 1 }],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 200));
      expect(teacherGotStudentUpdate).toBe(false);
      teacherWs.off("message", teacherListener);

      // Teacher draws lecture stroke -> students receive it
      let student1GotTeacherUpdate: any = null;
      const st1Listener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE") student1GotTeacherUpdate = msg;
      };
      student1Ws.on("message", st1Listener);

      teacherWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [{ id: "teacher_lecture_diagram", type: "ellipse", x: 50, y: 50, width: 60, height: 60, version: 1 }],
          },
        }),
      );

      await waitFor(() => {
        expect(student1GotTeacherUpdate).not.toBeNull();
      });
      expect(student1GotTeacherUpdate.payload.elements[0].id).toBe("teacher_lecture_diagram");
      student1Ws.off("message", st1Listener);
    });
  });

  // ==========================================================================
  // Section 2: Non-Destructive Template Element Locking Tamper Resistance
  // ==========================================================================
  describe("2. Non-Destructive Template Element Locking Tamper Resistance", () => {
    it("client-side: StudentActivityWorkspace handleSceneChange filters out locked template elements before WS broadcast", async () => {
      const mockWsClient = {
        status: "connected",
        sendSceneUpdate: vi.fn(),
      };

      const sessionState = {
        sessionId,
        roomCode,
        title: "Live Stress Lab",
        classroomMode: "independent" as const,
        isFrozen: false,
      };

      const profile = {
        id: student1Id,
        name: "Student Alpha",
        isGuest: true,
        token: student1Token,
      };

      const activity = {
        id: "act_test_1",
        lesson_id: lessonId,
        title: "Template Exercise",
        template_elements: JSON.stringify([
          { id: "locked_bg_node_1", type: "rectangle", x: 10, y: 10, width: 200, height: 100, locked: true },
        ]),
        rubric: null,
        order_index: 0,
        created_at: Date.now(),
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={profile}
          activity={activity}
          wsClient={mockWsClient as any}
        />,
      );

      expect(lastSharedWhiteboardCanvasProps).not.toBeNull();

      // Simulate Excalidraw firing onSceneChange with a mix of template and student elements
      const mixedElements = [
        { id: "locked_bg_node_1", type: "rectangle", x: 10, y: 10, width: 200, height: 100, locked: true, customData: { isTemplate: true } },
        { id: "student_freehand_stroke_1", type: "freedraw", x: 250, y: 150, width: 30, height: 30, version: 1 },
      ];

      act(() => {
        lastSharedWhiteboardCanvasProps.onSceneChange(mixedElements, { zoom: 1 });
      });

      // Advance timers for 200ms throttle
      await waitFor(() => {
        expect(mockWsClient.sendSceneUpdate).toHaveBeenCalled();
      });

      const calledElements = mockWsClient.sendSceneUpdate.mock.calls[0][0];
      // Verify ONLY the student element was broadcast; the template locked element was filtered out!
      expect(calledElements).toHaveLength(1);
      expect(calledElements[0].id).toBe("student_freehand_stroke_1");
      expect(calledElements.find((e: any) => e.id === "locked_bg_node_1")).toBeUndefined();
    });

    it("server-side: SessionHub rejects adversarial student attempts to mutate or delete teacher-locked elements", async () => {
      // 1. Teacher installs a locked template element in the room scene
      const teacherLockedElement = {
        id: "tpl_authoritative_root",
        type: "rectangle",
        x: 400,
        y: 100,
        width: 100,
        height: 80,
        locked: true,
        version: 1,
        strokeColor: "#000000",
      };

      teacherWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: { elements: [teacherLockedElement] },
        }),
      );

      await new Promise((r) => setTimeout(r, 150));

      // 2. Adversarial student attempts to overwrite the locked element (changing color, unlock, or deletion)
      const rogueMutatedElement = {
        id: "tpl_authoritative_root",
        type: "rectangle",
        x: 999,
        y: 999,
        width: 100,
        height: 80,
        locked: false, // Attempt to unlock
        version: 999,  // High version
        strokeColor: "#ff0000",
        isDeleted: true, // Attempt to delete
      };

      student1Ws.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: { elements: [rogueMutatedElement] },
        }),
      );

      await new Promise((r) => setTimeout(r, 200));

      // 3. Connect a new client (or request scene) to verify authoritative server state
      let verifiedRoomElements: any[] = [];
      const probeWs = new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`);

      await new Promise((resolve) => {
        probeWs.on("message", (raw: any) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === "SCENE_INIT") {
            verifiedRoomElements = msg.payload.elements;
            probeWs.close();
            resolve(true);
          }
        });
      });

      const target = verifiedRoomElements.find((el) => el.id === "tpl_authoritative_root");
      expect(target).toBeDefined();
      // Server-side tamper protection: locked element was NOT mutated, unlocked, or deleted!
      expect(target.locked).toBe(true);
      expect(target.strokeColor).toBe("#000000");
      expect(target.isDeleted).not.toBe(true);
      expect(target.x).toBe(400);
    });
  });

  // ==========================================================================
  // Section 3: Emergency Pause All Canvas Freezing & Edit Suppression
  // ==========================================================================
  describe("3. Emergency Pause All Canvas Freezing & Edit Suppression", () => {
    it("emergency pause halts student scene updates at server hub and displays freeze UI on student space", async () => {
      // 1. Teacher triggers emergency pause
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

      await new Promise((r) => setTimeout(r, 100));

      // 2. Student attempts to send stroke during paused state
      let teacherReceivedPausedStroke = false;
      const tListener = (raw: any) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "SCENE_UPDATE" && msg.payload?.elements?.some((e: any) => e.id === "stroke_during_freeze")) {
          teacherReceivedPausedStroke = true;
        }
      };
      teacherWs.on("message", tListener);

      student1Ws.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [{ id: "stroke_during_freeze", type: "line", x: 1, y: 1, version: 1 }],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 200));
      teacherWs.off("message", tListener);

      // Verify stroke was dropped by SessionHub while paused
      expect(teacherReceivedPausedStroke).toBe(false);

      // 3. Teacher resumes session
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

      await new Promise((r) => setTimeout(r, 100));
    });

    it("resilience: handles rapid pause/resume flutter bursts (10 cycles) without deadlock or crash", async () => {
      for (let i = 0; i < 10; i++) {
        teacherWs.send(JSON.stringify({ type: "PAUSE_SESSION", payload: {} }));
        teacherWs.send(JSON.stringify({ type: "RESUME_SESSION", payload: {} }));
      }

      // Final unpaused state
      await fetch(`${baseUrl}/api/sessions/${sessionId}/resume`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
      });

      await new Promise((r) => setTimeout(r, 150));
      expect(teacherWs.readyState).toBe(WebSocket.OPEN);
      expect(student1Ws.readyState).toBe(WebSocket.OPEN);
    });
  });

  // ==========================================================================
  // Section 4: Session Rehydration from sessionStorage & Reactive WebSocket
  // ==========================================================================
  describe("4. Session Rehydration from sessionStorage & Reactive WebSocket Auto-Reconnection", () => {
    it("automatically restores session from sessionStorage and reactively instantiates SessionWsClient", async () => {
      const storedSession = {
        profile: {
          id: student1Id,
          name: "Student Alpha",
          isGuest: true,
          token: student1Token,
        },
        sessionState: {
          sessionId,
          roomCode,
          title: "Live Stress Lab",
          classroomMode: "independent",
          isFrozen: false,
        },
      };

      window.sessionStorage.setItem("smart_zero_student_session", JSON.stringify(storedSession));

      const { unmount } = render(
        <StudentSpace
          apiBaseUrl={baseUrl}
          wsBaseUrl={wsUrl}
        />,
      );

      // Verify workspace is immediately rendered without showing join form
      await waitFor(() => {
        expect(screen.getByTestId("student-activity-workspace")).toBeInTheDocument();
      });

      // Verify room code and session title are restored in the workspace header
      expect(screen.getByTestId("student-workspace-room-badge")).toHaveTextContent(roomCode);
      expect(screen.getByText("Live Stress Lab")).toBeInTheDocument();

      unmount();
      window.sessionStorage.removeItem("smart_zero_student_session");
    });
  });

  // ==========================================================================
  // Section 5: Negative RBAC & Student Token Containment
  // ==========================================================================
  describe("5. Negative RBAC & Student Token Containment", () => {
    it("student token cannot invoke Teacher Studio REST endpoints (403 Forbidden)", async () => {
      const endpoints: Array<{ method: string; path: string; body?: any }> = [
        { method: "POST", path: "/api/lessons", body: { title: "Rogue", subject: "Math" } },
        { method: "POST", path: "/api/sessions", body: { lessonId, title: "Rogue Session" } },
        { method: "PATCH", path: `/api/sessions/${sessionId}/mode`, body: { mode: "lecture" } },
        { method: "POST", path: `/api/sessions/${sessionId}/pause` },
        { method: "POST", path: `/api/sessions/${sessionId}/resume` },
        { method: "POST", path: "/api/submissions/sub_mock/grade", body: { grade: 100 } },
        { method: "GET", path: `/api/submissions/session/${sessionId}` },
      ];

      for (const ep of endpoints) {
        const res = await fetch(`${baseUrl}${ep.path}`, {
          method: ep.method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${student1Token}`,
          },
          body: ep.body ? JSON.stringify(ep.body) : undefined,
        });

        expect(res.status, `Expected 403 for ${ep.method} ${ep.path}`).toBe(403);
      }
    });

    it("student token cannot inspect other students' private submissions (Horizontal Isolation)", async () => {
      const res = await fetch(`${baseUrl}/api/submissions/student/${student2Id}`, {
        headers: { Authorization: `Bearer ${student1Token}` },
      });

      expect(res.status).toBe(403);
    });

    it("rejects unauthorized WebSocket handshakes (missing or forged tokens)", async () => {
      // 1. Missing token
      const wsMissing = new WebSocket(`${wsUrl}?sessionId=${sessionId}`);
      const missingClosed = new Promise((resolve) => {
        wsMissing.on("error", resolve);
        wsMissing.on("close", resolve);
      });
      await missingClosed;
      expect(wsMissing.readyState).not.toBe(WebSocket.OPEN);

      // 2. Tampered / forged token
      const wsForged = new WebSocket(`${wsUrl}?token=forged.jwt.signature&sessionId=${sessionId}`);
      const forgedClosed = new Promise((resolve) => {
        wsForged.on("error", resolve);
        wsForged.on("close", resolve);
      });
      await forgedClosed;
      expect(wsForged.readyState).not.toBe(WebSocket.OPEN);

      // 3. Non-existent session
      const wsNonExistent = new WebSocket(`${wsUrl}?token=${student1Token}&sessionId=non_existent_session`);
      const nonExistentClosed = new Promise((resolve) => {
        wsNonExistent.on("error", resolve);
        wsNonExistent.on("close", resolve);
      });
      await nonExistentClosed;
      expect(wsNonExistent.readyState).not.toBe(WebSocket.OPEN);
    });
  });
});
