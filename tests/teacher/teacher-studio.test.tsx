import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TeacherStudio } from "../../codenora-app/src/teacher/TeacherStudio";

describe("Integrated Teacher Studio Workspace Test Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("mounts Teacher Studio with navigation header and defaults to Curriculum Builder tab", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: [] }),
    } as Response);

    render(
      <TeacherStudio
        teacherName="Professor Turing"
        initialTab="builder"
      />,
    );

    expect(screen.getByTestId("teacher-studio")).toBeTruthy();
    expect(screen.getByTestId("teacher-studio-navbar")).toBeTruthy();
    expect(screen.getByText("Curriculum Builder")).toBeTruthy();
    expect(screen.getByText("Professor Turing")).toBeTruthy();

    // Verify Builder list view is mounted
    await waitFor(() => {
      expect(screen.getByTestId("lesson-list")).toBeTruthy();
    });
  });

  it("handles quick launch live session and switches to live classroom tab", async () => {
    // 1. Initial list lessons fetch
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response)
      // 2. Create session call
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            id: "sess_quick",
            code: "3AB-9XY",
            teacherId: "teacher_default",
            title: "Live Classroom Session",
            status: "active",
            mode: "lecture",
            isPaused: false,
            allowStudentDraw: true,
            allowStudentChat: true,
            settings: {},
            startedAt: Date.now(),
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        }),
      } as Response)
      // 3. Participant list call
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response);

    render(
      <TeacherStudio
        teacherName="Professor Turing"
        initialTab="builder"
      />,
    );

    const quickLaunchBtn = screen.getByTestId("btn-quick-launch-session");
    fireEvent.click(quickLaunchBtn);

    await waitFor(() => {
      expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      expect(screen.getByTestId("studio-active-session-pill")).toBeTruthy();
      expect(screen.getAllByText(/3AB-9XY/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("allows switching between Live Classroom, Student Monitor, and Visual Grading when session is active", async () => {
    const dummyActiveSession = {
      id: "sess_active_1",
      code: "7KY-9MP",
      teacherId: "teacher_1",
      title: "Interactive Class",
      status: "active" as const,
      mode: "collaborative" as const,
      isPaused: false,
      allowStudentDraw: true,
      allowStudentChat: true,
      settings: {},
      startedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
      const urlStr = String(url);
      if (urlStr.includes("/participants") || urlStr.includes("/submissions")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        } as Response;
      }
      if (urlStr.includes("/sessions/sess_active_1")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummyActiveSession }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response;
    });

    render(
      <TeacherStudio
        initialSessionId="sess_active_1"
        initialTab="canvas"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("session-control-hud")).toBeTruthy();
    });

    // Switch to Student Monitor tab
    fireEvent.click(screen.getByTestId("tab-nav-monitor"));
    await waitFor(() => {
      expect(screen.getByTestId("student-monitoring-grid")).toBeTruthy();
    });

    // Switch to Visual Grading tab
    fireEvent.click(screen.getByTestId("tab-nav-grading"));
    await waitFor(() => {
      expect(screen.getByTestId("submission-grading-review")).toBeTruthy();
    });
  });
});
