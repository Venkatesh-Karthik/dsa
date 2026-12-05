/**
 * SMART ZERO Platform — Student Join UI & Guest Authentication Automated Tests
 * Feature F-25: Code entry, normalization, display name constraints, API handshake, and error handling.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StudentJoin } from "../../codenora-app/src/student/StudentJoin";
import { sessionApi } from "../../codenora-app/src/platform/api/sessionApi";

describe("Feature F-25: Student Join & Guest Authentication (StudentJoin)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Room Code Input Formatting & Charset Rules", () => {
    it("formats 6-character room codes automatically as XXX-XXX with uppercase", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      fireEvent.change(codeInput, { target: { value: "abc234" } });
      expect(codeInput.value).toBe("ABC-234");
    });

    it("formats partial inputs with hyphen only when length exceeds 3", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      fireEvent.change(codeInput, { target: { value: "784" } });
      expect(codeInput.value).toBe("784");

      fireEvent.change(codeInput, { target: { value: "7849" } });
      expect(codeInput.value).toBe("784-9");
    });

    it("filters ambiguous characters 0, O, 1, I, L according to server charset", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      // 0, O, 1, I, L must be stripped
      fireEvent.change(codeInput, { target: { value: "A0B1CIL" } });
      // Only A, B, C are valid server charset characters
      expect(codeInput.value).toBe("ABC");
    });

    it("strips special symbols, spaces, and punctuation", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      fireEvent.change(codeInput, { target: { value: " #AB-9 $ 2%Z " } });
      expect(codeInput.value).toBe("AB9-2Z");
    });

    it("clamps code length to maximum 6 alphanumeric characters", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      fireEvent.change(codeInput, { target: { value: "ABCDEF99999" } });
      expect(codeInput.value).toBe("ABC-DEF");
    });

    it("initializes with formatted code when initialCode prop is provided", () => {
      render(<StudentJoin initialCode="xyz789" onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;
      expect(codeInput.value).toBe("XYZ-789");
    });
  });

  describe("Display Name Validation & Constraints", () => {
    it("disables submit button when name is empty or pure whitespace", () => {
      render(<StudentJoin initialCode="ABC-234" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");
      const nameInput = screen.getByTestId("student-name-input");

      // Name is empty
      expect(submitBtn).toBeDisabled();

      // Name is whitespace only
      fireEvent.change(nameInput, { target: { value: "    " } });
      expect(submitBtn).toBeDisabled();
    });

    it("trims whitespace from student name before calling sessionApi.joinSession", async () => {
      const mockJoined = vi.fn();
      vi.spyOn(sessionApi, "joinSession").mockResolvedValueOnce({
        sessionId: "sess_1",
        studentId: "stud_1",
        token: "tok_1",
        session: { id: "sess_1", title: "Math", mode: "lecture", isPaused: false } as any,
      });

      render(<StudentJoin initialCode="ABC-234" onJoined={mockJoined} />);
      const nameInput = screen.getByTestId("student-name-input");
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.change(nameInput, { target: { value: "  Grace Hopper  " } });
      expect(submitBtn).not.toBeDisabled();
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(sessionApi.joinSession).toHaveBeenCalledWith("ABC-234", "Grace Hopper", "");
        expect(mockJoined).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ name: "Grace Hopper" }),
        );
      });
    });

    it("preserves international, accented, and non-ASCII characters in student name", async () => {
      const mockJoined = vi.fn();
      vi.spyOn(sessionApi, "joinSession").mockResolvedValueOnce({
        sessionId: "sess_2",
        studentId: "stud_2",
        token: "tok_2",
        session: { id: "sess_2", title: "Physics", mode: "lecture", isPaused: false } as any,
      });

      render(<StudentJoin initialCode="ABC-234" onJoined={mockJoined} />);
      const nameInput = screen.getByTestId("student-name-input");
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.change(nameInput, { target: { value: "François Müller-李小龙" } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(sessionApi.joinSession).toHaveBeenCalledWith(
          "ABC-234",
          "François Müller-李小龙",
          "",
        );
      });
    });
  });

  describe("Button State Machine & Loading States", () => {
    it("enables submit button only when both 6-char code and name are present", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input");
      const nameInput = screen.getByTestId("student-name-input");
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      // Case 1: code 5 chars, name valid -> disabled
      fireEvent.change(codeInput, { target: { value: "ABC23" } });
      fireEvent.change(nameInput, { target: { value: "Katherine Johnson" } });
      expect(submitBtn).toBeDisabled();

      // Case 2: code 6 chars, name empty -> disabled
      fireEvent.change(codeInput, { target: { value: "ABC234" } });
      fireEvent.change(nameInput, { target: { value: "" } });
      expect(submitBtn).toBeDisabled();

      // Case 3: code 6 chars, name non-empty -> enabled
      fireEvent.change(nameInput, { target: { value: "Katherine Johnson" } });
      expect(submitBtn).not.toBeDisabled();
    });

    it("shows loading indicator and disables inputs while request is in flight", async () => {
      let resolveJoin: (val: any) => void = () => {};
      const pendingPromise = new Promise((resolve) => {
        resolveJoin = resolve;
      });
      vi.spyOn(sessionApi, "joinSession").mockReturnValueOnce(pendingPromise as any);

      render(<StudentJoin initialCode="ABC-234" initialName="Dorothy Vaughan" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");
      const codeInput = screen.getByTestId("student-room-code-input");
      const nameInput = screen.getByTestId("student-name-input");

      fireEvent.click(submitBtn);

      // Loading state active
      expect(submitBtn).toHaveTextContent("Connecting to Classroom...");
      expect(submitBtn).toBeDisabled();
      expect(codeInput).toBeDisabled();
      expect(nameInput).toBeDisabled();

      // Complete promise
      resolveJoin({
        sessionId: "sess_3",
        studentId: "stud_3",
        token: "tok_3",
        session: { id: "sess_3", title: "Math", mode: "lecture", isPaused: false },
      });

      await waitFor(() => {
        expect(submitBtn).toHaveTextContent("Join Classroom");
      });
    });
  });

  describe("Error Handling & Alert Banner", () => {
    it("displays error banner when session is not found (404)", async () => {
      vi.spyOn(sessionApi, "joinSession").mockRejectedValueOnce(
        new Error("Classroom session with code ABC-999 was not found."),
      );

      render(<StudentJoin initialCode="ABC-999" initialName="Mary Jackson" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.click(submitBtn);

      await waitFor(() => {
        const errorAlert = screen.getByTestId("student-join-error");
        expect(errorAlert).toHaveTextContent("Classroom session with code ABC-999 was not found.");
      });
    });

    it("displays fallback error message on generic network rejection", async () => {
      vi.spyOn(sessionApi, "joinSession").mockRejectedValueOnce({});

      render(<StudentJoin initialCode="ABC-234" initialName="Mary Jackson" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.click(submitBtn);

      await waitFor(() => {
        const errorAlert = screen.getByTestId("student-join-error");
        expect(errorAlert).toHaveTextContent("Could not connect to classroom. Please verify your room code.");
      });
    });

    it("dismisses error banner when student modifies room code or name", async () => {
      vi.spyOn(sessionApi, "joinSession").mockRejectedValueOnce(
        new Error("Invalid room code"),
      );

      render(<StudentJoin initialCode="ABC-234" initialName="Mary Jackson" onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByTestId("student-join-error")).toBeInTheDocument();
      });

      // Typing clears error
      const codeInput = screen.getByTestId("student-room-code-input");
      fireEvent.change(codeInput, { target: { value: "ABC-235" } });
      expect(screen.queryByTestId("student-join-error")).toBeNull();
    });
  });

  describe("DOM Ownership & Cancellation", () => {
    it("renders cancel button and triggers onCancel callback when provided", () => {
      const mockCancel = vi.fn();
      render(<StudentJoin onJoined={vi.fn()} onCancel={mockCancel} />);

      const cancelBtn = screen.getByTestId("student-join-cancel-btn");
      expect(cancelBtn).toBeInTheDocument();

      fireEvent.click(cancelBtn);
      expect(mockCancel).toHaveBeenCalledTimes(1);
    });

    it("omits cancel button when onCancel prop is not provided", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      expect(screen.queryByTestId("student-join-cancel-btn")).toBeNull();
    });

    it("accepts ownerDocument and ownerWindow props without throwing", () => {
      const mockDoc = document;
      const mockWin = window;

      const { container } = render(
        <StudentJoin
          onJoined={vi.fn()}
          ownerDocument={mockDoc}
          ownerWindow={mockWin}
        />,
      );
      expect(container.querySelector("[data-testid='student-join-container']")).toBeInTheDocument();
    });
  });
});
