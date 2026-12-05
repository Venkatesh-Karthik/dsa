/**
 * SMART ZERO Platform — AuthPortal & Identity Context Test Suite
 * Validates Feature F-20: Unified identity, dual-storage isolation, demo profiles
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuthPortal } from "../../codenora-app/src/platform/auth/AuthPortal";
import {
  PlatformAuthProvider,
  TEACHER_STORAGE_KEY,
  STUDENT_STORAGE_KEY,
  usePlatformAuth,
} from "../../codenora-app/src/platform/context/PlatformAuthContext";
import { Router } from "../../codenora-app/src/platform/router";
import { authApi } from "../../codenora-app/src/platform/api/authApi";

describe("AuthPortal & PlatformAuthContext Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("renders with Sign In tab default and allows tab switching", () => {
    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <PlatformAuthProvider>
          <AuthPortal />
        </PlatformAuthProvider>
      </Router>,
    );

    expect(screen.getByTestId("auth-portal")).toBeInTheDocument();
    expect(screen.getByTestId("auth-login-form")).toBeInTheDocument();

    // Switch to Register tab
    fireEvent.click(screen.getByTestId("auth-tab-register"));
    expect(screen.getByTestId("auth-register-form")).toBeInTheDocument();

    // Switch to Guest Student tab
    fireEvent.click(screen.getByTestId("auth-tab-guest"));
    expect(screen.getByTestId("auth-guest-form")).toBeInTheDocument();
  });

  it("executes login and saves teacher credentials to localStorage", async () => {
    vi.spyOn(authApi, "login").mockResolvedValueOnce({
      token: "tok_teacher_live",
      user: {
        id: "t_live_1",
        email: "prof.turing@cambridge.edu",
        name: "Alan Turing",
        role: "teacher",
        isGuest: false,
        createdAt: Date.now(),
      },
      expiresAt: Date.now() + 86400000,
    });

    const successSpy = vi.fn();

    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <PlatformAuthProvider>
          <AuthPortal onSuccess={successSpy} />
        </PlatformAuthProvider>
      </Router>,
    );

    fireEvent.change(screen.getByTestId("auth-login-email-input"), {
      target: { value: "prof.turing@cambridge.edu" },
    });
    fireEvent.change(screen.getByTestId("auth-login-password-input"), {
      target: { value: "EnigmaCracker1940!" },
    });
    fireEvent.click(screen.getByTestId("auth-login-submit-btn"));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith(
        { email: "prof.turing@cambridge.edu", password: "EnigmaCracker1940!" },
        "",
      );
      expect(successSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Alan Turing", role: "teacher" }),
        "tok_teacher_live",
      );
      // Verify storage
      const stored = window.localStorage.getItem(TEACHER_STORAGE_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!).user.name).toBe("Alan Turing");
    });
  });

  it("executes guest instant join and saves student session to sessionStorage", async () => {
    vi.spyOn(authApi, "guestJoin").mockResolvedValueOnce({
      token: "tok_guest_student",
      user: {
        id: "guest_s1",
        name: "Ada Lovelace",
        role: "student",
        isGuest: true,
        createdAt: Date.now(),
      },
      session: { id: "sess_1", code: "ABC-123", mode: "lecture" },
      expiresAt: Date.now() + 86400000,
    });

    const successSpy = vi.fn();

    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <PlatformAuthProvider>
          <AuthPortal initialTab="guest" onSuccess={successSpy} />
        </PlatformAuthProvider>
      </Router>,
    );

    fireEvent.change(screen.getByTestId("auth-guest-name-input"), {
      target: { value: "Ada Lovelace" },
    });
    fireEvent.change(screen.getByTestId("auth-guest-code-input"), {
      target: { value: "abc234" },
    });

    // Code input should automatically format to ABC-234
    const codeInput = screen.getByTestId("auth-guest-code-input") as HTMLInputElement;
    expect(codeInput.value).toBe("ABC-234");

    fireEvent.click(screen.getByTestId("auth-guest-submit-btn"));

    await waitFor(() => {
      expect(authApi.guestJoin).toHaveBeenCalledWith(
        { name: "Ada Lovelace", sessionCode: "ABC-234" },
        "",
      );
      expect(successSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Ada Lovelace", isGuest: true }),
        "tok_guest_student",
      );
      // Student session saved to sessionStorage (isolated from localStorage!)
      const stored = window.sessionStorage.getItem(STUDENT_STORAGE_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!).profile.name).toBe("Ada Lovelace");
      expect(window.localStorage.getItem(TEACHER_STORAGE_KEY)).toBeNull();
    });
  });

  it("supports role-tailored Teacher and Student portals without hardcoded demo profiles", () => {
    const { rerender } = render(
      <Router ownerWindow={window} ownerDocument={document}>
        <PlatformAuthProvider>
          <AuthPortal portalRole="teacher" />
        </PlatformAuthProvider>
      </Router>,
    );

    expect(screen.getByText("Teacher Portal")).toBeInTheDocument();
    expect(screen.queryByTestId("auth-tab-guest")).toBeNull();
    expect(screen.queryByTestId("auth-demo-teacher-btn")).toBeNull();

    rerender(
      <Router ownerWindow={window} ownerDocument={document}>
        <PlatformAuthProvider>
          <AuthPortal portalRole="student" />
        </PlatformAuthProvider>
      </Router>,
    );

    expect(screen.getByText("Student Portal")).toBeInTheDocument();
    expect(screen.getByTestId("auth-tab-guest")).toBeInTheDocument();
    expect(screen.queryByTestId("auth-demo-student-btn")).toBeNull();
  });

  it("displays error banner when authentication fails", async () => {
    vi.spyOn(authApi, "login").mockRejectedValueOnce(
      new Error("Invalid email or password"),
    );

    render(
      <Router ownerWindow={window} ownerDocument={document}>
        <PlatformAuthProvider>
          <AuthPortal />
        </PlatformAuthProvider>
      </Router>,
    );

    fireEvent.change(screen.getByTestId("auth-login-email-input"), {
      target: { value: "wrong@test.com" },
    });
    fireEvent.change(screen.getByTestId("auth-login-password-input"), {
      target: { value: "wrongpass" },
    });
    fireEvent.click(screen.getByTestId("auth-login-submit-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("auth-error-banner")).toHaveTextContent(
        "Invalid email or password",
      );
    });
  });
});
