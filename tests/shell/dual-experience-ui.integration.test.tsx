/**
 * SMART ZERO Platform — Simultaneous Dual-Experience UI Mounting & Interaction Integration Test
 * Feature F-20 & Feature F-29: Dual RTL Mounting & Real-Time Sync
 */

import React from "react";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { TeacherStudio } from "../../codenora-app/src/teacher/TeacherStudio";
import { StudentSpace } from "../../codenora-app/src/student/StudentSpace";
import { createStandaloneServer } from "../../server/index";
import WebSocket from "ws";

(globalThis as any).WebSocket = WebSocket;
(window as any).WebSocket = WebSocket;

describe("Simultaneous Dual-Experience UI Mounting & Interaction", () => {
  let serverInstance: any;
  let apiBaseUrl: string;
  let wsBaseUrl: string;
  let teacherToken: string;
  let teacherId: string;
  let sessionId: string;
  let roomCode: string;
  let lessonId: string;

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    apiBaseUrl = `http://localhost:${serverInstance.port}`;
    wsBaseUrl = `ws://localhost:${serverInstance.port}/ws`;

    // 1. Seed Teacher
    const tRes = await fetch(`${apiBaseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "prof.hopper@usnavy.mil",
        password: "CompilerPioneer123!",
        name: "Grace Hopper",
        role: "teacher",
      }),
    }).then((r) => r.json());
    teacherToken = tRes.data.token;
    teacherId = tRes.data.user.id;

    // 2. Seed Lesson
    const lRes = await fetch(`${apiBaseUrl}/api/lessons`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: "Compiler Optimizations",
        subject: "Computer Science",
      }),
    }).then((r) => r.json());
    lessonId = lRes.data.id;

    // 3. Create Session
    const sRes = await fetch(`${apiBaseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        lessonId,
        title: "Compiler Class",
        initialMode: "lecture",
        allowStudentDraw: true,
      }),
    }).then((r) => r.json());
    sessionId = sRes.data.id;
    roomCode = sRes.data.code;
  });

  afterAll(async () => {
    if (serverInstance?.close) await serverInstance.close();
  });

  it("mounts Teacher Studio and Student Space simultaneously and propagates Pause All to student UI", async () => {
    // 1. Create dual container layout
    const container = document.createElement("div");
    container.innerHTML = `
      <div id="dual-stage-layout" style="display: flex;">
        <div id="teacher-view-pane" style="flex: 1;"></div>
        <div id="student-view-pane" style="flex: 1;"></div>
      </div>
    `;
    document.body.appendChild(container);

    const teacherRoot = container.querySelector("#teacher-view-pane")!;
    const studentRoot = container.querySelector("#student-view-pane")!;

    // 2. Render Teacher Studio with active session
    render(
      <TeacherStudio
        teacherId={teacherId}
        teacherName="Grace Hopper"
        token={teacherToken}
        initialTab="canvas"
        initialSessionId={sessionId}
        apiBaseUrl={apiBaseUrl}
        wsBaseUrl={wsBaseUrl}
      />,
      { container: teacherRoot as HTMLElement },
    );

    await waitFor(() => {
      expect(screen.getByTestId("session-control-hud")).toBeInTheDocument();
    });

    // 3. Render Student Space with active room code
    render(
      <StudentSpace
        initialRoomCode={roomCode}
        apiBaseUrl={apiBaseUrl}
        wsBaseUrl={wsBaseUrl}
      />,
      { container: studentRoot as HTMLElement },
    );

    // Fill student name & submit join
    const nameInput = screen.getByTestId("student-name-input");
    act(() => {
      fireEvent.change(nameInput, { target: { value: "Student Alice" } });
    });
    const joinBtn = screen.getByTestId("student-join-submit-btn");
    act(() => {
      fireEvent.click(joinBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId("student-activity-workspace")).toBeInTheDocument();
    });

    // Wait for WebSocket handshake to complete
    await new Promise((r) => setTimeout(r, 400));

    // 4. Teacher clicks "Pause All" in SessionControlHUD
    const pauseBtn = screen.getByTestId("btn-freeze-session");
    act(() => {
      fireEvent.click(pauseBtn);
    });

    // 5. Verify Student Space displays freeze overlay & banner
    await waitFor(
      () => {
        expect(screen.getByTestId("canvas-freeze-overlay")).toBeInTheDocument();
        expect(screen.getByText(/Session Paused by Teacher/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // 6. Teacher unpauses
    act(() => {
      fireEvent.click(pauseBtn);
    });

    // 7. Verify freeze overlay disappears from Student Space
    await waitFor(
      () => {
        expect(screen.queryByTestId("canvas-freeze-overlay")).not.toBeInTheDocument();
      },
      { timeout: 4000 },
    );
  });
});
