/**
 * SMART ZERO Platform — Client Router Unit & Navigation Test Suite
 * Validates Feature F-20: Zero-dependency history-based client router
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  Router,
  Route,
  Link,
  useRouter,
  useParams,
  RoleGuard,
  matchPath,
} from "../../codenora-app/src/platform/router";
import { PlatformAuthProvider } from "../../codenora-app/src/platform/context";

describe("Client Router Primitives", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
  });

  describe("matchPath pattern matcher", () => {
    it("matches exact paths", () => {
      expect(matchPath("/", "/").matched).toBe(true);
      expect(matchPath("/teacher", "/teacher").matched).toBe(true);
      expect(matchPath("/teacher", "/student").matched).toBe(false);
    });

    it("extracts named parameters", () => {
      const match = matchPath("/join/:code", "/join/ABC-123");
      expect(match.matched).toBe(true);
      expect(match.params.code).toBe("ABC-123");
    });

    it("handles wildcard prefix matching", () => {
      expect(matchPath("/teacher/*", "/teacher").matched).toBe(true);
      expect(matchPath("/teacher/*", "/teacher/builder").matched).toBe(true);
      expect(matchPath("/teacher/*", "/teacher/monitor/grid").matched).toBe(true);
      expect(matchPath("/teacher/*", "/student").matched).toBe(false);
    });

    it("matches global wildcard * to any route", () => {
      expect(matchPath("*", "/anything/here").matched).toBe(true);
    });
  });

  describe("Router & Route Component Lifecycle", () => {
    const TestApp = () => {
      const { pathname, navigate } = useRouter();
      return (
        <div>
          <span data-testid="current-path">{pathname}</span>
          <button data-testid="nav-teacher-btn" onClick={() => navigate("/teacher")}>
            Go to Teacher
          </button>
          <button data-testid="nav-student-btn" onClick={() => navigate("/student")}>
            Go to Student
          </button>
          <button data-testid="nav-join-btn" onClick={() => navigate("/join/XYZ-789")}>
            Go to Join
          </button>

          <Route path="/" exact element={<div data-testid="home-view">Home View</div>} />
          <Route path="/teacher/*" element={<div data-testid="teacher-view">Teacher View</div>} />
          <Route path="/student" element={<div data-testid="student-view">Student View</div>} />
          <Route
            path="/join/:code"
            element={
              <div data-testid="join-view">
                <JoinParamsDisplay />
              </div>
            }
          />
        </div>
      );
    };

    const JoinParamsDisplay = () => {
      const params = useParams();
      return <span data-testid="resolved-code">{params.code}</span>;
    };

    it("renders initial route and transitions via navigate()", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/">
          <TestApp />
        </Router>,
      );

      expect(screen.getByTestId("home-view")).toBeInTheDocument();
      expect(screen.getByTestId("current-path")).toHaveTextContent("/");

      // Navigate to /teacher
      fireEvent.click(screen.getByTestId("nav-teacher-btn"));
      expect(screen.getByTestId("teacher-view")).toBeInTheDocument();
      expect(screen.getByTestId("current-path")).toHaveTextContent("/teacher");

      // Navigate to /join/XYZ-789
      fireEvent.click(screen.getByTestId("nav-join-btn"));
      expect(screen.getByTestId("join-view")).toBeInTheDocument();
      expect(screen.getByTestId("resolved-code")).toHaveTextContent("XYZ-789");
    });

    it("supports Link component with accessible navigation", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/">
          <Link to="/whiteboard" data-testid="test-whiteboard-link">
            Whiteboard
          </Link>
          <Route path="/whiteboard" element={<div data-testid="whiteboard-view">Canvas View</div>} />
        </Router>,
      );

      const link = screen.getByTestId("test-whiteboard-link");
      expect(link).toHaveAttribute("href", "/whiteboard");

      fireEvent.click(link);
      expect(screen.getByTestId("whiteboard-view")).toBeInTheDocument();
    });

    it("handles popstate event on browser back navigation", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher">
          <TestApp />
        </Router>,
      );

      expect(screen.getByTestId("teacher-view")).toBeInTheDocument();

      // Simulate popstate back to home
      window.history.replaceState({}, "", "/student");
      await waitFor(() => {
        window.dispatchEvent(new PopStateEvent("popstate"));
        expect(screen.getByTestId("student-view")).toBeInTheDocument();
      });
    });
  });

  describe("RoleGuard Protection", () => {
    it("renders fallback or redirect when user does not have allowed role", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher">
          <PlatformAuthProvider
            initialUser={{ id: "s1", name: "Student Bob", role: "student", isGuest: true }}
            initialToken="tok_student"
          >
            <RoleGuard
              allowedRoles={["teacher", "admin"]}
              fallback={<div data-testid="custom-denied">Teacher Access Only</div>}
            >
              <div data-testid="secret-teacher-content">Sensitive Teacher Tools</div>
            </RoleGuard>
          </PlatformAuthProvider>
        </Router>,
      );

      expect(screen.queryByTestId("secret-teacher-content")).not.toBeInTheDocument();
      expect(screen.getByTestId("custom-denied")).toHaveTextContent("Teacher Access Only");
    });

    it("allows access when user role matches allowed roles", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher">
          <PlatformAuthProvider
            initialUser={{ id: "t1", name: "Prof. Dijkstra", role: "teacher", isGuest: false }}
            initialToken="tok_teacher"
          >
            <RoleGuard allowedRoles={["teacher", "admin"]}>
              <div data-testid="secret-teacher-content">Sensitive Teacher Tools</div>
            </RoleGuard>
          </PlatformAuthProvider>
        </Router>,
      );

      expect(screen.getByTestId("secret-teacher-content")).toBeInTheDocument();
    });
  });
});
