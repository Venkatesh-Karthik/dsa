import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, act, waitFor, cleanup } from "@testing-library/react";
import { RoomCodeBadge } from "../../codenora-app/src/teacher/SessionControlHUD/RoomCodeBadge";
import { ParticipantCounterBadge } from "../../codenora-app/src/teacher/SessionControlHUD/ParticipantCounterBadge";
import { useSessionControlHUD } from "../../codenora-app/src/teacher/SessionControlHUD/useSessionControlHUD";
import type { SessionInfo } from "../../codenora-app/src/teacher/SessionControlHUD/types";
import type { LessonActivityRecord } from "../../codenora-app/src/platform/api/lessonApi";
import type { ISessionWsClient } from "../../codenora-app/src/components/whiteboard/types";

// Consumer component to test useSessionControlHUD hook directly
function HUDHookTestWrapper({
  options,
  onStateUpdate,
}: {
  options: any;
  onStateUpdate?: (state: ReturnType<typeof useSessionControlHUD>) => void;
}) {
  const hook = useSessionControlHUD(options);
  if (onStateUpdate) {
    onStateUpdate(hook);
  }

  return (
    <div data-testid="hud-hook-wrapper">
      <span data-testid="hud-mode">{hook.classroomMode}</span>
      <span data-testid="hud-paused">{hook.isPaused ? "PAUSED" : "RUNNING"}</span>
      <span data-testid="hud-connected">{hook.connectedCount}</span>
      <span data-testid="hud-hands">{hook.handRaisedCount}</span>
      <span data-testid="hud-activity">{hook.currentActivityId || "NONE"}</span>
      <button data-testid="hud-btn-pause" onClick={() => hook.togglePause()}>
        Toggle Pause
      </button>
      <button data-testid="hud-btn-mode-collab" onClick={() => hook.changeMode("collaborative")}>
        Collab
      </button>
      <button data-testid="hud-btn-end" onClick={() => hook.endSession()}>
        End
      </button>
    </div>
  );
}

describe("Empirical Challenger M3: HUD Controls & Boundary Stress Suite", () => {
  const baseSession: SessionInfo = {
    id: "sess_boundary_stress",
    code: "4MK-8PZ",
    teacherId: "teacher_stress",
    title: "Edge Cases and Boundary Stress Test",
    status: "active",
    mode: "lecture",
    isPaused: false,
    allowStudentDraw: true,
    allowStudentChat: true,
    settings: {},
    startedAt: Date.now(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // ============================================================================
  // Suite 1: RoomCodeBadge Defensive Null Safety & Malformed Code Handling
  // ============================================================================
  describe("1. RoomCodeBadge Null-Safety & Malformed Codes", () => {
    it("renders fallback '--- ---' and disables action buttons when code is undefined", () => {
      render(
        <RoomCodeBadge
          code={undefined as any}
          status="active"
          sessionId="sess_test"
          onOpenQRModal={vi.fn()}
        />,
      );

      const codeDisplay = screen.getByTestId("room-code-display");
      expect(codeDisplay.textContent).toBe("--- ---");

      const copyBtn = screen.getByTestId("btn-copy-room-code");
      expect(copyBtn).toBeDisabled();

      const qrBtn = screen.getByTestId("btn-open-qr-modal");
      expect(qrBtn).toBeDisabled();
    });

    it("renders fallback '--- ---' and disables action buttons when code is null", () => {
      render(
        <RoomCodeBadge
          code={null as any}
          status="active"
          sessionId="sess_test"
        />,
      );

      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");
      expect(screen.getByTestId("btn-copy-room-code")).toBeDisabled();
      expect(screen.getByTestId("btn-open-qr-modal")).toBeDisabled();
    });

    it("renders fallback '--- ---' when code is an empty string", () => {
      render(
        <RoomCodeBadge
          code=""
          status="active"
          sessionId="sess_test"
        />,
      );

      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");
      expect(screen.getByTestId("btn-copy-room-code")).toBeDisabled();
      expect(screen.getByTestId("btn-open-qr-modal")).toBeDisabled();
    });

    it("renders fallback '--- ---' when code contains only whitespace", () => {
      render(
        <RoomCodeBadge
          code="     "
          status="active"
          sessionId="sess_test"
        />,
      );

      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");
      expect(screen.getByTestId("btn-copy-room-code")).toBeDisabled();
      expect(screen.getByTestId("btn-open-qr-modal")).toBeDisabled();
    });

    it("safely handles non-string code payloads (numbers, objects, booleans) without throwing", () => {
      const { rerender } = render(
        <RoomCodeBadge
          code={123456 as any}
          status="active"
          sessionId="sess_test"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");

      rerender(
        <RoomCodeBadge
          code={{} as any}
          status="active"
          sessionId="sess_test"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");

      rerender(
        <RoomCodeBadge
          code={true as any}
          status="active"
          sessionId="sess_test"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");
    });

    it("correctly auto-hyphenates 6-character unhyphenated alphanumeric codes", () => {
      render(
        <RoomCodeBadge
          code="7KY9MP"
          status="active"
          sessionId="sess_test"
        />,
      );

      expect(screen.getByTestId("room-code-display").textContent).toBe("7KY-9MP");
      expect(screen.getByTestId("btn-copy-room-code")).not.toBeDisabled();
      expect(screen.getByTestId("btn-open-qr-modal")).not.toBeDisabled();
    });

    it("preserves pre-hyphenated 6-character codes without double-hyphenation", () => {
      render(
        <RoomCodeBadge
          code="7KY-9MP"
          status="active"
          sessionId="sess_test"
        />,
      );

      expect(screen.getByTestId("room-code-display").textContent).toBe("7KY-9MP");
    });

    it("safely displays non-standard length codes without crashing or double hyphenation", () => {
      const { rerender } = render(
        <RoomCodeBadge
          code="ABC"
          status="active"
          sessionId="sess_test"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("ABC");

      rerender(
        <RoomCodeBadge
          code="ABCDEFGHIJKL"
          status="active"
          sessionId="sess_test"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("ABCDEFGHIJKL");
    });

    it("does not trigger onOpenQRModal when disabled button is clicked with empty code", () => {
      const onOpenQRMock = vi.fn();
      render(
        <RoomCodeBadge
          code=""
          status="active"
          sessionId="sess_test"
          onOpenQRModal={onOpenQRMock}
        />,
      );

      const qrBtn = screen.getByTestId("btn-open-qr-modal");
      fireEvent.click(qrBtn);
      expect(onOpenQRMock).not.toHaveBeenCalled();
    });

    it("does not trigger clipboard copy when disabled button is clicked with null code", async () => {
      const copyMock = vi.fn();
      Object.assign(navigator, { clipboard: { writeText: copyMock } });

      render(
        <RoomCodeBadge
          code={null as any}
          status="active"
          sessionId="sess_test"
        />,
      );

      const copyBtn = screen.getByTestId("btn-copy-room-code");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyMock).not.toHaveBeenCalled();
    });

    it("survives unmount while copy timer is active without memory leak or state update errors", async () => {
      const copyMock = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText: copyMock } });

      const { unmount } = render(
        <RoomCodeBadge
          code="9XZ-4PQ"
          status="active"
          sessionId="sess_test"
        />,
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("btn-copy-room-code"));
      });
      expect(screen.getByText("✓ Copied")).toBeTruthy();

      // Immediately unmount while timer is pending (1500ms timeout)
      expect(() => unmount()).not.toThrow();
    });

    it("handles clipboard writeText rejection gracefully without throwing unhandled error", async () => {
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      Object.assign(navigator, {
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new Error("Permission denied to clipboard")),
        },
      });

      render(
        <RoomCodeBadge
          code="9XZ-4PQ"
          status="active"
          sessionId="sess_test"
        />,
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("btn-copy-room-code"));
      });

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Failed to copy join URL",
        expect.any(Error),
      );
    });
  });

  // ============================================================================
  // Suite 2: ParticipantCounterBadge Robustness with Null/Empty Rosters
  // ============================================================================
  describe("2. ParticipantCounterBadge with Null/Empty Rosters", () => {
    it("renders cleanly with empty participants array and 0 connected students", () => {
      render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={[]}
        />,
      );

      expect(screen.getByText(/0 Online/)).toBeTruthy();
      expect(screen.queryByTestId("hand-raise-badge")).toBeNull();
    });

    it("safely handles null participants prop without throwing", () => {
      render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={null as any}
        />,
      );

      expect(screen.getByText(/0 Online/)).toBeTruthy();
    });

    it("safely handles undefined participants prop without throwing", () => {
      render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={undefined as any}
        />,
      );

      expect(screen.getByText(/0 Online/)).toBeTruthy();
    });

    it("safely handles non-array participants prop (e.g. object, number) without throwing", () => {
      const { rerender } = render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={{} as any}
        />,
      );
      expect(screen.getByText(/0 Online/)).toBeTruthy();

      rerender(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={42 as any}
        />,
      );
      expect(screen.getByText(/0 Online/)).toBeTruthy();
    });

    it("opens quick roster flyout and displays empty message when participants is empty", () => {
      render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={[]}
        />,
      );

      const rosterBtn = screen.getByTestId("btn-participant-roster-preview");
      fireEvent.click(rosterBtn);

      expect(screen.getByTestId("roster-flyout")).toBeTruthy();
      expect(screen.getByText("No students connected yet.")).toBeTruthy();
      expect(screen.getByText("Active Roster (0)")).toBeTruthy();
    });

    it("opens quick roster flyout and displays empty message when participants is null", () => {
      render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={null as any}
        />,
      );

      const rosterBtn = screen.getByTestId("btn-participant-roster-preview");
      fireEvent.click(rosterBtn);

      expect(screen.getByTestId("roster-flyout")).toBeTruthy();
      expect(screen.getByText("No students connected yet.")).toBeTruthy();
      expect(screen.getByText("Active Roster (0)")).toBeTruthy();
    });

    it("triggers onOpenRoster from full grid link and closes flyout", () => {
      const onOpenRosterMock = vi.fn();
      render(
        <ParticipantCounterBadge
          connectedCount={0}
          handRaisedCount={0}
          participants={[]}
          onOpenRoster={onOpenRosterMock}
        />,
      );

      fireEvent.click(screen.getByTestId("btn-participant-roster-preview"));
      expect(screen.getByTestId("roster-flyout")).toBeTruthy();

      const openFullGridBtn = screen.getByTestId("btn-open-full-roster");
      fireEvent.click(openFullGridBtn);

      expect(onOpenRosterMock).toHaveBeenCalled();
      expect(screen.queryByTestId("roster-flyout")).toBeNull();
    });

    it("renders hand-raise alert badge only when handRaisedCount > 0 and handles click", () => {
      const onOpenRosterMock = vi.fn();
      const { rerender } = render(
        <ParticipantCounterBadge
          connectedCount={5}
          handRaisedCount={0}
          participants={[]}
          onOpenRoster={onOpenRosterMock}
        />,
      );

      expect(screen.queryByTestId("hand-raise-badge")).toBeNull();

      rerender(
        <ParticipantCounterBadge
          connectedCount={5}
          handRaisedCount={3}
          participants={[]}
          onOpenRoster={onOpenRosterMock}
        />,
      );

      const handBadge = screen.getByTestId("hand-raise-badge");
      expect(handBadge).toBeTruthy();
      expect(screen.getByText("3 Raised")).toBeTruthy();

      fireEvent.click(handBadge);
      expect(onOpenRosterMock).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Suite 3: useSessionControlHUD with Null, Empty, and Corrupted Rosters
  // ============================================================================
  describe("3. useSessionControlHUD Roster Null-Safety & Edge Scenarios", () => {
    it("initializes with 0 connected and 0 hands raised when participants REST returns empty array", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: baseSession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HUDHookTestWrapper
          options={{
            sessionId: baseSession.id,
            initialSession: baseSession,
          }}
          onStateUpdate={(h) => {
            hookState = h;
          }}
        />,
      );

      await waitFor(() => {
        expect(hookState.connectedCount).toBe(0);
        expect(hookState.handRaisedCount).toBe(0);
        expect(hookState.participants).toEqual([]);
      });
    });

    it("safely handles REST returning null data for participants without throwing", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: null }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: baseSession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HUDHookTestWrapper
          options={{
            sessionId: baseSession.id,
            initialSession: baseSession,
          }}
          onStateUpdate={(h) => {
            hookState = h;
          }}
        />,
      );

      await waitFor(() => {
        expect(hookState.connectedCount).toBe(0);
        expect(hookState.handRaisedCount).toBe(0);
        expect(Array.isArray(hookState.participants)).toBe(true);
      });
    });

    it("safely handles REST participant fetch network error without crashing hook", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: false,
            status: 500,
            statusText: "Server Error",
            json: async () => ({ success: false, error: { message: "Internal DB error" } }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: baseSession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HUDHookTestWrapper
          options={{
            sessionId: baseSession.id,
            initialSession: baseSession,
          }}
          onStateUpdate={(h) => {
            hookState = h;
          }}
        />,
      );

      // Should default safely to 0 and empty array
      expect(hookState.connectedCount).toBe(0);
      expect(hookState.handRaisedCount).toBe(0);
      expect(hookState.participants).toEqual([]);
    });

    it("handles initialSession with missing or undefined properties gracefully", async () => {
      const minimalSession: SessionInfo = {
        id: "sess_minimal",
        code: "111-222",
        teacherId: "teacher_1",
        title: "Minimal Session",
        status: "active",
        mode: undefined as any,
        isPaused: undefined as any,
        allowStudentDraw: true,
        allowStudentChat: true,
        settings: {},
        startedAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response);

      let hookState: any = null;
      await act(async () => {
        render(
          <HUDHookTestWrapper
            options={{
              sessionId: minimalSession.id,
              initialSession: minimalSession,
              lessonActivities: undefined,
            }}
            onStateUpdate={(h) => {
              hookState = h;
            }}
          />,
        );
      });

      // Default classroomMode should fall back to "lecture"
      expect(hookState.classroomMode).toBe("lecture");
      // Default isPaused should fall back to false
      expect(hookState.isPaused).toBe(false);
      // Activity should be null
      expect(hookState.currentActivityId).toBeNull();
    });

    it("handles activity selection with missing template_elements or null template cleanly", async () => {
      const activityWithoutTemplate: LessonActivityRecord = {
        id: "act_no_elements",
        lesson_id: "les_1",
        title: "No Template Activity",
        activity_type: "whiteboard_prompt",
        order_index: 0,
        instructions: "Freehand drawing",
        template_elements: null,
        rubric: null,
        created_at: "",
        updated_at: "",
      };

      const mockWs: Partial<ISessionWsClient> = {
        startActivity: vi.fn(),
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response);

      let hookState: any = null;
      await act(async () => {
        render(
          <HUDHookTestWrapper
            options={{
              sessionId: baseSession.id,
              initialSession: baseSession,
              lessonActivities: [activityWithoutTemplate],
              wsClient: mockWs as ISessionWsClient,
            }}
            onStateUpdate={(h) => {
              hookState = h;
            }}
          />,
        );
      });

      await act(async () => {
        hookState.selectActivity(activityWithoutTemplate);
      });

      expect(hookState.currentActivityId).toBe("act_no_elements");
      expect(mockWs.startActivity).toHaveBeenCalledWith(
        "act_no_elements",
        "No Template Activity",
        [],
      );
    });
  });
});
