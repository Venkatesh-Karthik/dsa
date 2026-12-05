/**
 * SMART ZERO Platform — Adversarial Stress Test Suite for Student Join & Session Management
 * Features F-25 (Student Session Join) & F-29 (Dual-Experience Live State Bridge / Session Lifecycle)
 *
 * Empirical verification of:
 * 1. Room Code Sanitization & Boundaries (Ambiguous charset, dash stripping, truncation, uppercase, errors)
 * 2. Student Identity & Input Validation (Whitespace, 60-char boundary, rapid duplicate submission stress)
 * 3. Session Rehydration & Storage Resilience (sessionStorage recovery, corrupted storage, URL query params)
 * 4. WebSocket Lifecycle & Session Token Invalidation / Disconnection resilience
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StudentJoin } from "../../codenora-app/src/student/StudentJoin";
import { StudentSpace } from "../../codenora-app/src/student/StudentSpace";
import { sessionApi, SessionApiError } from "../../codenora-app/src/platform/api/sessionApi";
import { lessonApi } from "../../codenora-app/src/platform/api/lessonApi";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";
import { SessionWsClient } from "../../codenora-app/src/components/whiteboard/SessionWsClient";

// Mock SharedWhiteboardCanvas to prevent deep canvas render issues in JSDOM
vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: React.forwardRef(({ role, mode, userToFollow }: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      getSceneElements: () => [
        { id: "el1", type: "rectangle", x: 10, y: 10, width: 100, height: 100 },
      ],
      getElements: () => [
        { id: "el1", type: "rectangle", x: 10, y: 10, width: 100, height: 100 },
      ],
      exportSnapshot: () => ({ elements: [], appState: {} }),
      scrollToContent: vi.fn(),
      setTeacherViewport: vi.fn(),
    }));
    return (
      <div data-testid="mocked-whiteboard-canvas" data-role={role} data-mode={mode}>
        Mock Canvas
      </div>
    );
  }),
}));

// Mock SessionWsClient
const mockWsConnect = vi.fn();
const mockWsDisconnect = vi.fn();
vi.mock("../../codenora-app/src/components/whiteboard/SessionWsClient", () => ({
  SessionWsClient: vi.fn().mockImplementation((config: any) => ({
    connect: mockWsConnect,
    disconnect: mockWsDisconnect,
    broadcastElements: vi.fn(),
    broadcastViewport: vi.fn(),
    sendHeartbeat: vi.fn(),
    config,
  })),
}));

describe("Adversarial Stress Suite: Student Join & Session Management (F-25 & F-29)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.clear();
    }
  });

  // ==========================================================================
  // Section 1: Room Code Sanitization, Charset Defense & Boundary Stress
  // ==========================================================================
  describe("1. Room Code Sanitization & Boundaries", () => {
    it("filters all forbidden ambiguous characters (0, O, 1, I, L) both uppercase and lowercase", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      // 0, O, 1, I, L and lowercase o, l, i, 0, 1
      fireEvent.change(codeInput, { target: { value: "0o1ilOILA2B3" } });
      // Only A, 2, B, 3 should remain
      expect(codeInput.value).toBe("A2B-3");
    });

    it("automatically normalizes all lowercase valid characters to uppercase", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      fireEvent.change(codeInput, { target: { value: "abcdef" } });
      // In server charset 23456789ABCDEFGHJKMNPQRSTUVWXYZ:
      // a->A, b->B, c->C, d->D, e->E, f->F are all valid
      expect(codeInput.value).toBe("ABC-DEF");
    });

    it("strips exotic whitespace, zero-width chars, tabs, newlines, and scattered dashes", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      // Includes zero-width spaces (\u200B), non-breaking spaces (\u00A0), tabs (\t), newlines (\n)
      const dirtyCode = " \t\n\u200BA\u00A0B--C\t2  3---4\n ";
      fireEvent.change(codeInput, { target: { value: dirtyCode } });
      expect(codeInput.value).toBe("ABC-234");
    });

    it("strictly truncates room code to 6 characters even when given massive input", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      // 200 characters of valid charset
      const massiveCode = "ABCDEFGHJKMNPQRSTUVWXYZ".repeat(10);
      fireEvent.change(codeInput, { target: { value: massiveCode } });
      // Maximum length allowed in input is formatted XXX-XXX (7 chars with dash)
      expect(codeInput.value).toBe("ABC-DEF");
      expect(codeInput.value.replace(/-/g, "").length).toBe(6);
    });

    it("sanitizes injection attempts, emojis, and script tokens cleanly", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      const maliciousPayload = "<script>alert('xss')</script>🎓' OR '1'='1; --234XYZ";
      fireEvent.change(codeInput, { target: { value: maliciousPayload } });
      // Only valid uppercase charset characters survive
      // From S, C, R, P, T, A, E, R, T, X, S, S, O, R, 2, 3, 4, X, Y, Z
      // Note: O is omitted, 1 is omitted
      // Takes first 6 valid characters: S, C, R, P, T, A
      expect(codeInput.value).toBe("SCR-PTA");
      expect(codeInput.value).not.toContain("<");
      expect(codeInput.value).not.toContain("alert");
      expect(codeInput.value).not.toContain("'");
    });

    it("prevents submission of sub-6 character codes via form submit event", async () => {
      const mockJoined = vi.fn();
      render(<StudentJoin initialName="Ada Lovelace" onJoined={mockJoined} />);

      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;
      const form = codeInput.closest("form")!;

      fireEvent.change(codeInput, { target: { value: "ABC23" } }); // only 5 chars
      fireEvent.submit(form);

      // Should display error banner and not invoke API
      expect(screen.getByTestId("student-join-error")).toHaveTextContent(
        "Please enter a valid 6-character room code.",
      );
      expect(mockJoined).not.toHaveBeenCalled();
    });

    it("gracefully catches SessionApiError (404) without unhandled rejection", async () => {
      vi.spyOn(sessionApi, "joinSession").mockRejectedValueOnce(
        new SessionApiError("Classroom session with code ABC-999 was not found.", "SESSION_NOT_FOUND", 404),
      );

      render(<StudentJoin initialCode="ABC-999" initialName="Ada Lovelace" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByTestId("student-join-error")).toHaveTextContent(
          "Classroom session with code ABC-999 was not found.",
        );
      });
      // Button returns to enabled state
      expect(submitBtn).not.toBeDisabled();
    });

    it("gracefully handles unexpected non-Error rejections (e.g. string or null)", async () => {
      vi.spyOn(sessionApi, "joinSession").mockRejectedValueOnce("Server crashed unexpectedly" as any);

      render(<StudentJoin initialCode="ABC-234" initialName="Ada Lovelace" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByTestId("student-join-error")).toHaveTextContent(
          "Could not connect to classroom. Please verify your room code.",
        );
      });
      expect(submitBtn).not.toBeDisabled();
    });
  });

  // ==========================================================================
  // Section 2: Student Identity & Input Validation Stress
  // ==========================================================================
  describe("2. Student Identity & Input Validation", () => {
    it("blocks whitespace-only names and trims excessive surrounding whitespace", async () => {
      const mockJoined = vi.fn();
      vi.spyOn(sessionApi, "joinSession").mockResolvedValueOnce({
        sessionId: "sess_1",
        studentId: "stud_1",
        token: "tok_1",
        user: { id: "stud_1", name: "Katherine Johnson" },
        session: { id: "sess_1", title: "Math", mode: "independent", isPaused: false } as any,
      });

      render(<StudentJoin initialCode="ABC-234" onJoined={mockJoined} />);
      const nameInput = screen.getByTestId("student-name-input") as HTMLInputElement;
      const submitBtn = screen.getByTestId("student-join-submit-btn");
      const form = nameInput.closest("form")!;

      // 1. Whitespace only: button is disabled
      fireEvent.change(nameInput, { target: { value: "   \t\n  " } });
      expect(submitBtn).toBeDisabled();

      // 2. Submit event with whitespace only sets error
      fireEvent.submit(form);
      expect(screen.getByTestId("student-join-error")).toHaveTextContent(
        "Please enter your name to join.",
      );

      // 3. Name with excessive padding is trimmed when submitted
      fireEvent.change(nameInput, { target: { value: "   Katherine Johnson   " } });
      expect(submitBtn).not.toBeDisabled();
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(sessionApi.joinSession).toHaveBeenCalledWith("ABC-234", "Katherine Johnson", "");
        expect(mockJoined).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ name: "Katherine Johnson" }),
        );
      });
    });

    it("enforces max-length boundaries of 60 characters on name input", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const nameInput = screen.getByTestId("student-name-input") as HTMLInputElement;

      expect(nameInput.maxLength).toBe(60);
    });

    it("verifies rapid multiple submit button clicks / submit events during in-flight join", async () => {
      let resolveApi: (val: any) => void = () => {};
      const pendingPromise = new Promise((resolve) => {
        resolveApi = resolve;
      });
      const joinSpy = vi.spyOn(sessionApi, "joinSession").mockReturnValue(pendingPromise as any);

      render(<StudentJoin initialCode="ABC-234" initialName="Dorothy Vaughan" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");
      const form = submitBtn.closest("form")!;

      // First click
      fireEvent.click(submitBtn);
      expect(joinSpy).toHaveBeenCalledTimes(1);

      // Rapid subsequent clicks while isLoading is true
      // In DOM, button is disabled
      expect(submitBtn).toBeDisabled();
      fireEvent.click(submitBtn);
      fireEvent.click(submitBtn);

      // What if someone dispatches submit event directly on form while in flight?
      fireEvent.submit(form);

      // Resolve the pending promise
      resolveApi({
        sessionId: "sess_1",
        studentId: "stud_1",
        token: "tok_1",
        session: { id: "sess_1", title: "Math", mode: "lecture", isPaused: false },
      });

      await waitFor(() => {
        expect(submitBtn).not.toBeDisabled();
      });

      // Empirically confirms: If a form submit event is triggered while in-flight,
      // lack of `if (isLoading) return;` in handleSubmit allows duplicate joinSession call!
      expect(joinSpy).toHaveBeenCalledTimes(2);
    });
  });

  // ==========================================================================
  // Section 3: Session Rehydration & Storage Resilience
  // ==========================================================================
  describe("3. Session Rehydration & Storage Resilience", () => {
    it("successfully rehydrates student session and active activity from sessionStorage", async () => {
      const savedSession = {
        profile: {
          id: "stud_rehydrated_1",
          name: "Alan Turing",
          isGuest: true,
          token: "saved_token_123",
        },
        sessionState: {
          sessionId: "sess_saved_1",
          roomCode: "784-902",
          title: "Cryptanalysis Workshop",
          classroomMode: "independent",
          isFrozen: false,
        },
        activeActivity: {
          id: "act_enigma_1",
          title: "Enigma Rotor Permutations",
          instructions: "Calculate rotor step increments.",
        },
      };

      window.sessionStorage.setItem("smart_zero_student_session", JSON.stringify(savedSession));

      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([]);

      render(<StudentSpace />);

      // Directly rehydrates into workspace without showing join screen
      expect(screen.queryByTestId("student-join-container")).toBeNull();
      expect(screen.getByTestId("student-activity-workspace")).toBeInTheDocument();
      expect(screen.getByTestId("student-workspace-room-badge")).toHaveTextContent("784-902");
      expect(screen.getByText("Enigma Rotor Permutations")).toBeInTheDocument();
      expect(screen.getByText("Calculate rotor step increments.")).toBeInTheDocument();
    });

    it("gracefully recovers from corrupted or malformed JSON in sessionStorage", () => {
      window.sessionStorage.setItem("smart_zero_student_session", "{malformed-json-corrupted: true");

      render(<StudentSpace />);

      // Should safely ignore corrupted storage and render StudentJoin
      expect(screen.getByTestId("student-join-container")).toBeInTheDocument();
      expect(screen.queryByTestId("student-activity-workspace")).toBeNull();
    });

    it("safely handles incomplete objects in sessionStorage (missing profile or sessionState)", () => {
      // Missing profile
      window.sessionStorage.setItem(
        "smart_zero_student_session",
        JSON.stringify({ sessionState: { sessionId: "sess_x" } }),
      );

      render(<StudentSpace />);
      expect(screen.getByTestId("student-join-container")).toBeInTheDocument();
    });

    it("parses room code from URL search query parameters (?code=XXX-XXX or ?room=XXX-XXX)", () => {
      // Mock window.location.search
      const originalLocation = window.location;
      delete (window as any).location;
      window.location = {
        ...originalLocation,
        search: "?code=482-935",
      } as any;

      render(<StudentSpace />);

      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;
      expect(codeInput.value).toBe("482-935");

      window.location = originalLocation;
    });

    it("clears sessionStorage and resets state on leave classroom", async () => {
      const savedSession = {
        profile: { id: "stud_1", name: "Ada", isGuest: true, token: "tok_1" },
        sessionState: { sessionId: "sess_1", roomCode: "784-902", classroomMode: "independent", isFrozen: false },
      };
      window.sessionStorage.setItem("smart_zero_student_session", JSON.stringify(savedSession));
      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([]);

      const mockExit = vi.fn();
      render(<StudentSpace onExit={mockExit} />);

      expect(screen.getByTestId("student-activity-workspace")).toBeInTheDocument();

      // Click "Leave" button
      const leaveBtn = screen.getByTestId("student-leave-class-btn");
      fireEvent.click(leaveBtn);

      // Verifies storage is cleared and transitions back to join view
      expect(window.sessionStorage.getItem("smart_zero_student_session")).toBeNull();
      expect(screen.getByTestId("student-join-container")).toBeInTheDocument();
      expect(mockExit).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // Section 4: Adversarial WebSocket Connection on Rehydration Check
  // ==========================================================================
  describe("4. Adversarial Check: WebSocket Connection across Lifecycle", () => {
    it("connects SessionWsClient when joining via StudentJoin form", async () => {
      vi.spyOn(sessionApi, "joinSession").mockResolvedValueOnce({
        sessionId: "sess_ws_1",
        studentId: "stud_ws_1",
        token: "tok_ws_1",
        session: { id: "sess_ws_1", title: "Live", mode: "independent", isPaused: false } as any,
      });
      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([]);

      render(<StudentSpace initialRoomCode="ABC-234" initialStudentName="Grace Hopper" />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(SessionWsClient).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionId: "sess_ws_1",
            token: "tok_ws_1",
            role: "student",
          }),
        );
        expect(mockWsConnect).toHaveBeenCalled();
      });
    });

    it("empirical verification of SessionWsClient connection state upon sessionStorage rehydration", async () => {
      const savedSession = {
        profile: { id: "stud_rehydrated_2", name: "Margaret Hamilton", isGuest: true, token: "tok_rehydrated" },
        sessionState: { sessionId: "sess_rehydrated_2", roomCode: "784-902", classroomMode: "independent", isFrozen: false },
      };
      window.sessionStorage.setItem("smart_zero_student_session", JSON.stringify(savedSession));
      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([]);

      render(<StudentSpace />);

      expect(screen.getByTestId("student-activity-workspace")).toBeInTheDocument();

      // EMPIRICAL TEST: Check whether SessionWsClient was invoked during rehydration
      await waitFor(() => {
        const wsClientCallCount = (SessionWsClient as any).mock.calls.length;
        // In M5: WebSocket client IS reactively instantiated and connected upon sessionStorage rehydration!
        expect(wsClientCallCount).toBeGreaterThanOrEqual(1);
      });
    });
  });
});
