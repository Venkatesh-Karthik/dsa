/**
 * SMART ZERO Platform — Milestone M5 Empirical Stress & Adversarial Challenge Suite
 * Author: challenger_m5_1 (teamwork_challenger)
 * 
 * Verifies:
 * 1. Router pattern matcher boundary & parameter extraction stress (empty, slashes, unicode, lookalikes)
 * 2. Rapid navigation sequences & browser history push/replace/popstate integrity
 * 3. Dual-storage concurrency & persona isolation (localStorage teacher vs sessionStorage student)
 * 4. Storage corruption fault tolerance (malformed JSON in storage)
 * 5. Strict RoleGuard security gates & AppShell route protection
 * 6. Room code sanitization and URL injection protection
 */

import React, { useEffect, useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import {
  Router,
  Route,
  Link,
  useRouter,
  useParams,
  RoleGuard,
  matchPath,
} from "../../codenora-app/src/platform/router";
import {
  PlatformAuthProvider,
  TEACHER_STORAGE_KEY,
  STUDENT_STORAGE_KEY,
  usePlatformAuth,
} from "../../codenora-app/src/platform/context";
import { AppShell } from "../../codenora-app/src/shell/AppShell";
import { authApi } from "../../codenora-app/src/platform/api/authApi";

// Mocks for AppShell sub-experiences to isolate shell & routing logic
vi.mock("../../codenora-app/src/teacher/TeacherStudio", () => ({
  TeacherStudio: ({ teacherName, teacherId }: any) => (
    <div data-testid="mock-teacher-studio">
      Teacher Studio Active: {teacherName || teacherId}
    </div>
  ),
}));

vi.mock("../../codenora-app/src/student/StudentSpace", () => ({
  StudentSpace: ({ initialRoomCode, onExit }: any) => (
    <div data-testid="mock-student-space">
      Student Space Active: Room={initialRoomCode || "none"}
      <button data-testid="student-exit-btn" onClick={onExit}>Exit</button>
    </div>
  ),
}));

vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: () => <div data-testid="mock-standalone-canvas">Mock Whiteboard</div>,
}));

describe("Challenger M5 Adversarial Stress & Verification Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  // =========================================================================
  // SECTION 1: Router Pattern Matcher & Parameter Extraction Stress
  // =========================================================================
  describe("1. Route Matcher Boundary & Stress Tests", () => {
    it("handles root and empty pattern / pathname boundaries", () => {
      expect(matchPath("/", "/").matched).toBe(true);
      expect(matchPath("", "").matched).toBe(true);
      expect(matchPath("/", "").matched).toBe(true); // empty pathname defaults to "/"
      expect(matchPath("/teacher", "").matched).toBe(false);
      expect(matchPath("", "/teacher").matched).toBe(false);
    });

    it("resists redundant, leading, trailing, and duplicate slashes", () => {
      expect(matchPath("/teacher", "///teacher///").matched).toBe(true);
      expect(matchPath("///teacher///", "/teacher").matched).toBe(true);
      expect(matchPath("/join/:code", "///join///ABC-123///").matched).toBe(true);
      expect(matchPath("/join/:code", "///join///ABC-123///").params.code).toBe("ABC-123");
    });

    it("extracts multiple parameterized segments cleanly", () => {
      const match = matchPath(
        "/session/:sessionId/activity/:activityId",
        "/session/sess_999/activity/act_42",
      );
      expect(match.matched).toBe(true);
      expect(match.params.sessionId).toBe("sess_999");
      expect(match.params.activityId).toBe("act_42");
    });

    it("handles URI-encoded characters, unicode, and emojis in route parameters", () => {
      const matchSpecial = matchPath("/join/:code", "/join/Hello%20World");
      expect(matchSpecial.matched).toBe(true);
      expect(matchSpecial.params.code).toBe("Hello World");

      const matchUnicode = matchPath("/join/:code", "/join/Room%F0%9F%9A%80");
      expect(matchUnicode.matched).toBe(true);
      expect(matchUnicode.params.code).toBe("Room🚀");
    });

    it("strictly rejects path segments with wrong count when exact matching", () => {
      // Missing code param
      expect(matchPath("/join/:code", "/join").matched).toBe(false);
      expect(matchPath("/join/:code", "/join/").matched).toBe(false);

      // Too many segments on exact route
      expect(matchPath("/join/:code", "/join/ABC-123/extra").matched).toBe(false);

      // Partial name prefix should NOT match without slash
      expect(matchPath("/teacher", "/teacher-studio").matched).toBe(false);
      expect(matchPath("/teacher", "/teachers").matched).toBe(false);
    });

    it("handles wildcard prefix matching and rejects prefix collisions", () => {
      // Correct wildcard prefix
      expect(matchPath("/teacher/*", "/teacher").matched).toBe(true);
      expect(matchPath("/teacher/*", "/teacher/").matched).toBe(true);
      expect(matchPath("/teacher/*", "/teacher/builder/new").matched).toBe(true);

      // Sibling paths starting with similar letters must NOT match
      expect(matchPath("/teacher/*", "/teachers").matched).toBe(false);
      expect(matchPath("/teacher/*", "/teacher-studio").matched).toBe(false);
      expect(matchPath("/teacher/*", "/student").matched).toBe(false);
    });

    it("matches universal wildcard '*' to all routes", () => {
      expect(matchPath("*", "/").matched).toBe(true);
      expect(matchPath("*", "/some/deep/nested/path/404").matched).toBe(true);
      expect(matchPath("*", "").matched).toBe(true);
    });
  });

  // =========================================================================
  // SECTION 2: Navigation Engine & History Rapid Sequences
  // =========================================================================
  describe("2. Navigation Engine Rapid Stress Tests", () => {
    const NavigationStressTester = ({ onCountChange }: { onCountChange?: (c: number) => void }) => {
      const { pathname, search, hash, query, navigate, back, forward } = useRouter();
      const params = useParams();

      return (
        <div>
          <span data-testid="nav-pathname">{pathname}</span>
          <span data-testid="nav-search">{search}</span>
          <span data-testid="nav-hash">{hash}</span>
          <span data-testid="nav-query-code">{query.get("code") || ""}</span>
          <span data-testid="nav-param-code">{params.code || ""}</span>

          <button data-testid="btn-push-teacher" onClick={() => navigate("/teacher")}>
            Push Teacher
          </button>
          <button data-testid="btn-replace-student" onClick={() => navigate("/student", { replace: true })}>
            Replace Student
          </button>
          <button data-testid="btn-push-query" onClick={() => navigate("/join?code=XYZ-999#preview")}>
            Push Query
          </button>
          <button data-testid="btn-history-back" onClick={() => back()}>
            Back
          </button>
          <button data-testid="btn-history-forward" onClick={() => forward()}>
            Forward
          </button>

          <Route path="/" exact element={<div data-testid="route-home">Home</div>} />
          <Route path="/teacher" element={<div data-testid="route-teacher">Teacher</div>} />
          <Route path="/student" element={<div data-testid="route-student">Student</div>} />
          <Route path="/join/:code" element={<div data-testid="route-join-param">JoinParam</div>} />
        </div>
      );
    };

    it("survives 100 rapid consecutive programmatic navigation calls", () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/">
          <NavigationStressTester />
        </Router>,
      );

      expect(screen.getByTestId("nav-pathname")).toHaveTextContent("/");

      // Rapidly toggle 100 times between /teacher and /student
      act(() => {
        for (let i = 0; i < 100; i++) {
          const target = i % 2 === 0 ? "/teacher" : "/student";
          const btn = screen.getByTestId(i % 2 === 0 ? "btn-push-teacher" : "btn-replace-student");
          fireEvent.click(btn);
        }
      });

      // Final state must reflect the 99th iteration (/student)
      expect(screen.getByTestId("nav-pathname")).toHaveTextContent("/student");
      expect(screen.getByTestId("route-student")).toBeInTheDocument();
      expect(screen.queryByTestId("route-teacher")).not.toBeInTheDocument();
    });

    it("parses query strings and hashes accurately under rapid transitions", () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/">
          <NavigationStressTester />
        </Router>,
      );

      fireEvent.click(screen.getByTestId("btn-push-query"));

      expect(screen.getByTestId("nav-pathname")).toHaveTextContent("/join");
      expect(screen.getByTestId("nav-search")).toHaveTextContent("?code=XYZ-999");
      expect(screen.getByTestId("nav-hash")).toHaveTextContent("#preview");
      expect(screen.getByTestId("nav-query-code")).toHaveTextContent("XYZ-999");
    });

    it("synchronizes popstate back/forward transitions correctly", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher">
          <NavigationStressTester />
        </Router>,
      );

      expect(screen.getByTestId("route-teacher")).toBeInTheDocument();

      // Simulate browser history navigation
      window.history.replaceState({}, "", "/student");
      act(() => {
        window.dispatchEvent(new PopStateEvent("popstate"));
      });

      await waitFor(() => {
        expect(screen.getByTestId("nav-pathname")).toHaveTextContent("/student");
        expect(screen.getByTestId("route-student")).toBeInTheDocument();
      });
    });
  });

  // =========================================================================
  // SECTION 3: Dual-Storage Isolation & Concurrency Verification
  // =========================================================================
  describe("3. Dual-Storage Concurrency & Persona Isolation", () => {
    const AuthStateInspector = () => {
      const auth = usePlatformAuth();
      return (
        <div>
          <span data-testid="auth-user-name">{auth.user?.name || "null"}</span>
          <span data-testid="auth-user-role">{auth.user?.role || "null"}</span>
          <span data-testid="auth-active-role">{auth.activeRole}</span>
          <span data-testid="auth-token">{auth.token || "null"}</span>
          <span data-testid="auth-is-authenticated">{String(auth.isAuthenticated)}</span>

          <button
            data-testid="btn-demo-teacher"
            onClick={() => auth.switchPersona("teacher_demo")}
          >
            Demo Teacher
          </button>
          <button
            data-testid="btn-demo-student"
            onClick={() => auth.switchPersona("student_demo")}
          >
            Demo Student
          </button>
          <button
            data-testid="btn-set-role-teacher"
            onClick={() => auth.setActiveRole("teacher")}
          >
            Set Role Teacher
          </button>
          <button
            data-testid="btn-set-role-student"
            onClick={() => auth.setActiveRole("student")}
          >
            Set Role Student
          </button>
          <button
            data-testid="btn-logout"
            onClick={async () => {
              await auth.logout();
            }}
          >
            Logout
          </button>
        </div>
      );
    };

    it("maintains strict storage segregation between localStorage (teacher) and sessionStorage (student)", async () => {
      vi.spyOn(authApi, "logout").mockResolvedValue({ loggedOut: true });

      render(
        <PlatformAuthProvider ownerWindow={window} ownerDocument={document}>
          <AuthStateInspector />
        </PlatformAuthProvider>,
      );

      // 1. Activate Demo Teacher
      act(() => {
        fireEvent.click(screen.getByTestId("btn-demo-teacher"));
      });

      expect(screen.getByTestId("auth-user-name")).toHaveTextContent("Dr. Dijkstra");
      expect(screen.getByTestId("auth-user-role")).toHaveTextContent("teacher");

      // Verify localStorage has teacher and sessionStorage is untouched
      expect(window.localStorage.getItem(TEACHER_STORAGE_KEY)).toContain("Dr. Dijkstra");
      expect(window.sessionStorage.getItem(STUDENT_STORAGE_KEY)).toBeNull();

      // 2. Activate Demo Student
      act(() => {
        fireEvent.click(screen.getByTestId("btn-demo-student"));
      });

      expect(screen.getByTestId("auth-user-name")).toHaveTextContent("Alice Smith");
      expect(screen.getByTestId("auth-user-role")).toHaveTextContent("student");

      // Verify BOTH storages coexist: Teacher in localStorage is NOT erased or overwritten
      expect(window.localStorage.getItem(TEACHER_STORAGE_KEY)).toContain("Dr. Dijkstra");
      expect(window.sessionStorage.getItem(STUDENT_STORAGE_KEY)).toContain("Alice Smith");

      // 3. Switch back to Teacher via setActiveRole("teacher")
      act(() => {
        fireEvent.click(screen.getByTestId("btn-set-role-teacher"));
      });

      expect(screen.getByTestId("auth-user-name")).toHaveTextContent("Dr. Dijkstra");
      expect(screen.getByTestId("auth-active-role")).toHaveTextContent("teacher");

      // 4. Switch back to Student via setActiveRole("student")
      act(() => {
        fireEvent.click(screen.getByTestId("btn-set-role-student"));
      });

      expect(screen.getByTestId("auth-user-name")).toHaveTextContent("Alice Smith");
      expect(screen.getByTestId("auth-active-role")).toHaveTextContent("student");

      // 5. Logout should cleanly wipe both
      await act(async () => {
        fireEvent.click(screen.getByTestId("btn-logout"));
      });

      expect(window.localStorage.getItem(TEACHER_STORAGE_KEY)).toBeNull();
      expect(window.sessionStorage.getItem(STUDENT_STORAGE_KEY)).toBeNull();
      expect(screen.getByTestId("auth-is-authenticated")).toHaveTextContent("false");
    });

    it("resiliently survives corrupted JSON in storage without crashing", () => {
      // Inject corrupted JSON into both storages
      window.localStorage.setItem(TEACHER_STORAGE_KEY, "{BAD_JSON: invalid");
      window.sessionStorage.setItem(STUDENT_STORAGE_KEY, "undefined[corrupted]");

      // Provider mounting must not throw
      expect(() => {
        render(
          <PlatformAuthProvider ownerWindow={window} ownerDocument={document}>
            <AuthStateInspector />
          </PlatformAuthProvider>,
        );
      }).not.toThrow();

      // Safely resolves to unauthenticated state without crashing
      expect(screen.getByTestId("auth-user-name")).toHaveTextContent("null");
      expect(screen.getByTestId("auth-is-authenticated")).toHaveTextContent("false");
    });

    it("endures rapid concurrent alternating persona switches without race conditions", () => {
      render(
        <PlatformAuthProvider ownerWindow={window} ownerDocument={document}>
          <AuthStateInspector />
        </PlatformAuthProvider>,
      );

      // 20 rapid alternating clicks
      act(() => {
        for (let i = 0; i < 20; i++) {
          if (i % 2 === 0) {
            fireEvent.click(screen.getByTestId("btn-demo-teacher"));
          } else {
            fireEvent.click(screen.getByTestId("btn-demo-student"));
          }
        }
      });

      // 19th iteration was student
      expect(screen.getByTestId("auth-user-name")).toHaveTextContent("Alice Smith");
      expect(screen.getByTestId("auth-active-role")).toHaveTextContent("student");

      // Both persistence slots remain intact and valid JSON
      expect(() => JSON.parse(window.localStorage.getItem(TEACHER_STORAGE_KEY)!)).not.toThrow();
      expect(() => JSON.parse(window.sessionStorage.getItem(STUDENT_STORAGE_KEY)!)).not.toThrow();
    });
  });

  // =========================================================================
  // SECTION 4: RoleGuard & AppShell Route Security Gates
  // =========================================================================
  describe("4. RoleGuard Security Gates & Access Control", () => {
    it("redirects unauthenticated users to login with returnUrl encoded parameter", async () => {
      window.history.replaceState({}, "", "/teacher/analytics");

      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher/analytics">
          <PlatformAuthProvider
            ownerWindow={window}
            ownerDocument={document}
            initialUser={null}
            initialToken={null}
          >
            <Route path="/teacher/*">
              <RoleGuard allowedRoles={["teacher"]}>
                <div data-testid="protected-teacher-hub">Secret Teacher Content</div>
              </RoleGuard>
            </Route>
          </PlatformAuthProvider>
        </Router>,
      );

      // Secret content must NEVER render
      expect(screen.queryByTestId("protected-teacher-hub")).not.toBeInTheDocument();

      // Router should navigate to /login?returnUrl=/teacher/analytics
      await waitFor(() => {
        expect(window.location.pathname).toBe("/login");
        expect(window.location.search).toContain("returnUrl=%2Fteacher%2Fanalytics");
      });
    });

    it("displays forbidden fallback banner when authenticated user role is disallowed", () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher">
          <PlatformAuthProvider
            ownerWindow={window}
            ownerDocument={document}
            initialUser={{
              id: "stu_1",
              name: "Student Grace",
              role: "student",
              isGuest: true,
            }}
            initialToken="tok_student"
          >
            <RoleGuard allowedRoles={["teacher", "admin"]}>
              <div data-testid="protected-teacher-hub">Secret Teacher Content</div>
            </RoleGuard>
          </PlatformAuthProvider>
        </Router>,
      );

      expect(screen.queryByTestId("protected-teacher-hub")).not.toBeInTheDocument();
      expect(screen.getByTestId("auth-forbidden-banner")).toBeInTheDocument();
      expect(screen.getByText(/requires teacher or admin privileges/i)).toBeInTheDocument();
    });

    it("permits access when user holds admin role", () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/teacher">
          <PlatformAuthProvider
            ownerWindow={window}
            ownerDocument={document}
            initialUser={{
              id: "adm_1",
              name: "Super Admin",
              role: "admin",
              isGuest: false,
            }}
            initialToken="tok_admin"
          >
            <RoleGuard allowedRoles={["teacher", "admin"]}>
              <div data-testid="protected-teacher-hub">Secret Teacher Content</div>
            </RoleGuard>
          </PlatformAuthProvider>
        </Router>,
      );

      expect(screen.getByTestId("protected-teacher-hub")).toBeInTheDocument();
    });
  });

  // =========================================================================
  // SECTION 5: AppShell Direct URL Route Ingestion & Sanitization
  // =========================================================================
  describe("5. AppShell URL Pattern Ingestion & Normalization Stress", () => {
    it("sanitizes lowercase room codes in /join/:code to formatted uppercase", async () => {
      window.history.replaceState({}, "", "/join/abc234");

      render(
        <Router ownerWindow={window} ownerDocument={document}>
          <AppShell />
        </Router>,
      );

      // Should sanitize abc234 into ABC-234 and mount StudentSpace
      await waitFor(() => {
        expect(screen.getByTestId("mock-student-space")).toBeInTheDocument();
        expect(screen.getByTestId("mock-student-space")).toHaveTextContent("Room=ABC-234");
      });
    });

    it("strips lookalike characters (0, O, 1, I, L) from URL join codes", async () => {
      // 0, O, 1, I, L are stripped by the 30-charset filter
      // Remaining valid chars: 234567
      window.history.replaceState({}, "", "/join/O01IL234567");

      render(
        <Router ownerWindow={window} ownerDocument={document}>
          <AppShell />
        </Router>,
      );

      await waitFor(() => {
        expect(screen.getByTestId("mock-student-space")).toBeInTheDocument();
        // 234567 formatted as 234-567
        expect(screen.getByTestId("mock-student-space")).toHaveTextContent("Room=234-567");
      });
    });

    it("extracts room code from search query ?code=... or ?room=...", async () => {
      window.history.replaceState({}, "", "/?code=DEF456");

      render(
        <Router ownerWindow={window} ownerDocument={document}>
          <AppShell />
        </Router>,
      );

      await waitFor(() => {
        expect(screen.getByTestId("mock-student-space")).toBeInTheDocument();
        expect(screen.getByTestId("mock-student-space")).toHaveTextContent("Room=DEF-456");
      });
    });

    it("strictly mounts AuthPortal when student attempts direct URL navigation to /teacher", async () => {
      window.history.replaceState({}, "", "/teacher");

      render(
        <Router ownerWindow={window} ownerDocument={document}>
          <AppShell
            currentUser={{
              id: "stu_bad_actor",
              name: "Intruder Student",
              role: "student",
            }}
          />
        </Router>,
      );

      await waitFor(() => {
        expect(screen.queryByTestId("mock-teacher-studio")).not.toBeInTheDocument();
        expect(screen.getByTestId("auth-portal")).toBeInTheDocument();
      });
    });

    it("transitions from StudentSpace to whiteboard canvas when student triggers exit", async () => {
      render(
        <Router ownerWindow={window} ownerDocument={document}>
          <AppShell initialMode="student" />
        </Router>,
      );

      expect(screen.getByTestId("mock-student-space")).toBeInTheDocument();

      // Trigger exit
      fireEvent.click(screen.getByTestId("student-exit-btn"));

      // AppShell onExit callback sets mode to "whiteboard"
      expect(screen.getByTestId("mock-standalone-canvas")).toBeInTheDocument();
      expect(screen.queryByTestId("mock-student-space")).not.toBeInTheDocument();
    });
  });

  // =========================================================================
  // SECTION 6: Link Navigation Modifiers & External Target Security
  // =========================================================================
  describe("6. Link Component Modifier Keys & Target Handling", () => {
    it("preserves standard browser behavior when modifier keys (meta, ctrl, shift, alt) are held", () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/">
          <Link to="/teacher" data-testid="test-link">Go Teacher</Link>
          <Route path="/" exact element={<div data-testid="view-home">Home</div>} />
          <Route path="/teacher" element={<div data-testid="view-teacher">Teacher</div>} />
        </Router>,
      );

      const link = screen.getByTestId("test-link");

      // Cmd / Meta Click (Open in new tab)
      fireEvent.click(link, { metaKey: true });
      expect(screen.getByTestId("view-home")).toBeInTheDocument();
      expect(screen.queryByTestId("view-teacher")).not.toBeInTheDocument();

      // Ctrl Click
      fireEvent.click(link, { ctrlKey: true });
      expect(screen.getByTestId("view-home")).toBeInTheDocument();

      // Shift Click
      fireEvent.click(link, { shiftKey: true });
      expect(screen.getByTestId("view-home")).toBeInTheDocument();

      // Normal Left Click should navigate
      fireEvent.click(link);
      expect(screen.getByTestId("view-teacher")).toBeInTheDocument();
    });

    it("respects target='_blank' attribute without hijacking client navigation", () => {
      render(
        <Router ownerWindow={window} ownerDocument={document} initialPath="/">
          <Link to="https://example.com" target="_blank" data-testid="blank-link">
            External Tab
          </Link>
          <Route path="/" exact element={<div data-testid="view-home">Home</div>} />
        </Router>,
      );

      const link = screen.getByTestId("blank-link");
      fireEvent.click(link);

      // Current view must remain intact
      expect(screen.getByTestId("view-home")).toBeInTheDocument();
    });
  });

  // =========================================================================
  // SECTION 7: Context Fallbacks Outside Providers
  // =========================================================================
  describe("7. Safe Fallback Behavior Outside Providers", () => {
    const ComponentOutsideRouter = () => {
      const router = useRouter();
      return <div data-testid="outside-router-path">{router.pathname}</div>;
    };

    const ComponentOutsideAuth = () => {
      const auth = usePlatformAuth();
      return (
        <div>
          <span data-testid="outside-auth-role">{auth.role}</span>
          <span data-testid="outside-auth-is-auth">{String(auth.isAuthenticated)}</span>
        </div>
      );
    };

    it("useRouter returns resilient fallback object when mounted outside <Router>", () => {
      render(<ComponentOutsideRouter />);
      expect(screen.getByTestId("outside-router-path")).toBeInTheDocument();
    });

    it("usePlatformAuth returns unauthenticated guest fallback when mounted outside <PlatformAuthProvider>", () => {
      render(<ComponentOutsideAuth />);
      expect(screen.getByTestId("outside-auth-role")).toHaveTextContent("guest");
      expect(screen.getByTestId("outside-auth-is-auth")).toHaveTextContent("false");
    });
  });
});

