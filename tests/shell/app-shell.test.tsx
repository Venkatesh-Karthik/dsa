/**
 * SMART ZERO Platform — Master App Shell & Router Test Suite
 * Validates Feature F-20 and F-29.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AppShell } from "../../codenora-app/src/shell/AppShell";
import { Router } from "../../codenora-app/src/platform/router";
import { authApi } from "../../codenora-app/src/platform/api/authApi";

// Mock child experiences to isolate AppShell tests
vi.mock("../../codenora-app/src/teacher/TeacherStudio", () => ({
  TeacherStudio: ({ teacherName }: any) => (
    <div data-testid="mock-teacher-studio">Teacher Studio Mounted for {teacherName}</div>
  ),
}));

vi.mock("../../codenora-app/src/student/StudentSpace", () => ({
  StudentSpace: ({ initialRoomCode, onExit }: any) => (
    <div data-testid="mock-student-space">
      Student Space (Room: {initialRoomCode || "none"})
      <button data-testid="student-exit-btn" onClick={onExit}>Exit</button>
    </div>
  ),
}));

vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: () => <div data-testid="mock-standalone-canvas">Standalone Canvas</div>,
}));

describe("SMART ZERO AppShell Experience Router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("renders SMART ZERO homepage as central notebook library without global mode tabs or duplicate branding", () => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");

    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <AppShell currentUser={null} />
      </Router>,
    );

    expect(screen.getByTestId("smart-zero-homepage")).toBeInTheDocument();
    expect(screen.queryByTestId("experience-mode-nav")).not.toBeInTheDocument();
    expect(screen.getByTestId("home-notebook-empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("home-create-notebook-btn")).toBeInTheDocument();
    expect(screen.getByTestId("home-teacher-entry-btn")).toBeInTheDocument();
    expect(screen.getByTestId("home-student-entry-btn")).toBeInTheDocument();
    expect(screen.getByTestId("home-personal-entry-btn")).toBeInTheDocument();

    // Guest clicks Create a Notebook -> enters whiteboard immediately without login
    fireEvent.click(screen.getByTestId("home-create-notebook-btn"));
    expect(screen.getByTestId("mock-standalone-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-workspace-bar")).toBeInTheDocument();

    // Returning to Notebooks shows the newly created Notebook 1 in the homepage library
    fireEvent.click(screen.getByTestId("switch-mode-home-btn"));
    expect(screen.getByTestId("home-notebook-grid")).toBeInTheDocument();
    expect(screen.getByText("Notebook 1")).toBeInTheDocument();
  });

  it("renders global navbar with brand, role-scoped mode switcher, and user badge for teachers", () => {
    render(
      <AppShell
        initialMode="teacher"
        currentUser={{
          id: "t1",
          name: "Prof. Ada",
          role: "teacher",
        }}
      />,
    );

    expect(screen.getByTestId("app-shell-navbar")).toBeInTheDocument();
    expect(screen.getByText("SMART ZERO")).toBeInTheDocument();
    expect(screen.getByTestId("switch-mode-teacher-btn")).toBeInTheDocument();
    expect(screen.getByTestId("switch-mode-whiteboard-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("switch-mode-student-btn")).not.toBeInTheDocument();
    expect(screen.getByTestId("app-shell-user-badge")).toHaveTextContent("Prof. Ada");
    expect(screen.getByTestId("app-shell-user-badge")).toHaveTextContent("teacher");
    expect(screen.getByTestId("mock-teacher-studio")).toBeInTheDocument();
  });

  it("allows teacher to switch between Teacher Studio, Whiteboard, and Notebooks", () => {
    render(
      <AppShell
        initialMode="teacher"
        currentUser={{
          id: "t1",
          name: "Prof. Ada",
          role: "teacher",
        }}
      />,
    );

    // Switch to Whiteboard
    const whiteboardBtn = screen.getByTestId("switch-mode-whiteboard-btn");
    fireEvent.click(whiteboardBtn);
    expect(screen.getByTestId("mock-standalone-canvas")).toBeInTheDocument();

    // Switch back to Teacher Studio
    const teacherBtn = screen.getByTestId("switch-mode-teacher-btn");
    fireEvent.click(teacherBtn);
    expect(screen.getByTestId("mock-teacher-studio")).toBeInTheDocument();
  });

  it("enforces role guards for personal users and students", () => {
    window.history.replaceState({}, "", "/teacher");
    const { unmount } = render(
      <Router ownerWindow={window} ownerDocument={document}>
        <AppShell
          currentUser={{
            id: "pers_1",
            name: "Personal User",
            role: "personal",
            isGuest: false,
          }}
        />
      </Router>,
    );

    expect(screen.getByTestId("teacher-role-restricted")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-teacher-studio")).not.toBeInTheDocument();
    unmount();

    window.history.replaceState({}, "", "/");
    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <AppShell
          currentUser={{
            id: "stud_1",
            name: "Student User",
            role: "student",
            isGuest: false,
          }}
        />
      </Router>,
    );

    expect(screen.queryByTestId("switch-mode-teacher-btn")).not.toBeInTheDocument();
    expect(screen.getByTestId("mock-student-space")).toBeInTheDocument();
  });

  it("opens quick join modal and transitions into Student Space with pre-filled room code", () => {
    render(<AppShell initialMode="teacher" />);

    // Click "Join Class" button in header
    const quickJoinBtn = screen.getByTestId("quick-join-class-btn");
    fireEvent.click(quickJoinBtn);

    expect(screen.getByTestId("quick-join-modal-overlay")).toBeInTheDocument();

    // Enter room code and submit
    const input = screen.getByTestId("quick-join-input");
    fireEvent.change(input, { target: { value: "456-789" } });

    const submitBtn = screen.getByTestId("quick-join-submit-btn");
    fireEvent.click(submitBtn);

    // Transitions to Student Space with prefilled room code
    expect(screen.getByTestId("mock-student-space")).toHaveTextContent("Room: 456-789");
  });

  it("defaults to student space when current user has student role", () => {
    render(
      <AppShell
        currentUser={{
          id: "stud_1",
          name: "Ada",
          role: "student",
          isGuest: false,
        }}
      />,
    );

    expect(screen.getByTestId("mock-student-space")).toBeInTheDocument();
  });

  it("supports typed authApi client methods for login, registration, and profile", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
      const urlStr = String(url);
      if (urlStr.includes("/api/auth/login")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              token: "tok_test_123",
              user: { id: "u1", name: "Ada", role: "student" },
              expiresAt: Date.now() + 3600000,
            },
          }),
        } as Response;
      }
      if (urlStr.includes("/api/auth/me")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: "u1", name: "Ada", role: "student", isGuest: false },
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      } as Response;
    });

    const loginRes = await authApi.login({ email: "ada@example.com", password: "password123" });
    expect(loginRes.token).toBe("tok_test_123");
    expect(loginRes.user.name).toBe("Ada");

    const meRes = await authApi.getMe("tok_test_123");
    expect(meRes.id).toBe("u1");

    fetchSpy.mockRestore();
  });

  it("navigates to direct join route /join/:code and pre-fills normalized room code into StudentSpace", async () => {
    window.history.replaceState({}, "", "/join/abc234");

    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <AppShell />
      </Router>,
    );

    // Should mount Student Space with normalized code ABC-234
    await waitFor(() => {
      expect(screen.getByTestId("mock-student-space")).toHaveTextContent("Room: ABC-234");
    });
  });

  it("enforces role protection and renders AuthPortal when unauthenticated user attempts to access /teacher", async () => {
    window.history.replaceState({}, "", "/teacher");

    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <AppShell currentUser={null} />
      </Router>,
    );

    await waitFor(() => {
      expect(screen.queryByTestId("mock-teacher-studio")).not.toBeInTheDocument();
      expect(screen.getByTestId("auth-portal")).toBeInTheDocument();
    });
  });
});
