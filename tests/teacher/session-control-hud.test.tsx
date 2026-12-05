import { describe, it, expect, vi, beforeEach } from "vitest";
import React, { createRef } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { RoomCodeBadge } from "../../codenora-app/src/teacher/SessionControlHUD/RoomCodeBadge";
import { RoomCodeModal } from "../../codenora-app/src/teacher/SessionControlHUD/RoomCodeModal";
import { ClassroomModeSwitcher } from "../../codenora-app/src/teacher/SessionControlHUD/ClassroomModeSwitcher";
import { FreezeSessionToggle } from "../../codenora-app/src/teacher/SessionControlHUD/FreezeSessionToggle";
import { ViewportBroadcastToggle } from "../../codenora-app/src/teacher/SessionControlHUD/ViewportBroadcastToggle";
import { ActivitySwitcher } from "../../codenora-app/src/teacher/SessionControlHUD/ActivitySwitcher";
import { ParticipantCounterBadge } from "../../codenora-app/src/teacher/SessionControlHUD/ParticipantCounterBadge";
import { SessionHUDToasts } from "../../codenora-app/src/teacher/SessionControlHUD/SessionHUDToasts";
import { SessionControlHUD } from "../../codenora-app/src/teacher/SessionControlHUD/SessionControlHUD";
import type { SessionInfo } from "../../codenora-app/src/teacher/SessionControlHUD/types";
import { sessionApi } from "../../codenora-app/src/platform/api/sessionApi";

describe("Feature F-22: Live Session Control HUD Test Suite", () => {
  const dummySession: SessionInfo = {
    id: "sess_hud_1",
    code: "7KY-9MP",
    teacherId: "teacher_1",
    title: "Intro to Advanced Data Structures",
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

  describe("RoomCodeBadge & RoomCodeModal", () => {
    it("renders formatted room code XXX-XXX and handles clipboard copy", async () => {
      const copyMock = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: {
          writeText: copyMock,
        },
      });

      render(
        <RoomCodeBadge
          code="7KY9MP"
          status="active"
          sessionId="sess_hud_1"
          onOpenQRModal={vi.fn()}
        />,
      );

      expect(screen.getByTestId("room-code-display").textContent).toBe("7KY-9MP");
      expect(screen.getByTestId("status-indicator-dot")).toBeTruthy();

      await act(async () => {
        fireEvent.click(screen.getByTestId("btn-copy-room-code"));
      });
      expect(copyMock).toHaveBeenCalled();
      expect(screen.getByText("✓ Copied")).toBeTruthy();
    });

    it("renders RoomCodeModal with vector QR code and handles Escape key", () => {
      const onCloseMock = vi.fn();
      render(
        <RoomCodeModal
          isOpen={true}
          code="7KY-9MP"
          sessionId="sess_hud_1"
          onClose={onCloseMock}
        />,
      );

      expect(screen.getByTestId("modal-large-code").textContent).toBe("7KY-9MP");
      expect(screen.getByTestId("modal-qr-container")).toBeTruthy();

      // Test Escape key
      fireEvent.keyDown(document, { key: "Escape" });
      expect(onCloseMock).toHaveBeenCalled();
    });
  });

  describe("ClassroomModeSwitcher", () => {
    it("renders all 4 pedagogical modes with active pill state", () => {
      const onModeMock = vi.fn();
      render(
        <ClassroomModeSwitcher
          currentMode="lecture"
          onModeChange={onModeMock}
        />,
      );

      expect(screen.getByTestId("mode-btn-lecture")).toBeTruthy();
      expect(screen.getByTestId("mode-btn-collaborative")).toBeTruthy();
      expect(screen.getByTestId("mode-btn-independent")).toBeTruthy();
      expect(screen.getByTestId("mode-btn-review")).toBeTruthy();

      fireEvent.click(screen.getByTestId("mode-btn-collaborative"));
      expect(onModeMock).toHaveBeenCalledWith("collaborative");
    });
  });

  describe("FreezeSessionToggle", () => {
    it("toggles pause state and renders appropriate text/color latch", () => {
      const onToggleMock = vi.fn();
      const { rerender } = render(
        <FreezeSessionToggle isPaused={false} onTogglePause={onToggleMock} />,
      );

      expect(screen.getByText("Pause All")).toBeTruthy();
      fireEvent.click(screen.getByTestId("btn-freeze-session"));
      expect(onToggleMock).toHaveBeenCalled();

      // Rerender as paused
      rerender(<FreezeSessionToggle isPaused={true} onTogglePause={onToggleMock} />);
      expect(screen.getByText("Resume Class")).toBeTruthy();
    });
  });

  describe("ViewportBroadcastToggle", () => {
    it("toggles broadcasting state on click", () => {
      const onToggleMock = vi.fn();
      render(
        <ViewportBroadcastToggle
          isBroadcasting={false}
          onToggleBroadcast={onToggleMock}
        />,
      );

      expect(screen.getByText("Sync Viewport")).toBeTruthy();
      fireEvent.click(screen.getByTestId("btn-toggle-viewport-broadcast"));
      expect(onToggleMock).toHaveBeenCalled();
    });
  });

  describe("ActivitySwitcher", () => {
    const activities = [
      {
        id: "act_1",
        lesson_id: "les_1",
        title: "BST Tree",
        activity_type: "whiteboard_prompt" as const,
        order_index: 0,
        instructions: "",
        template_elements: null,
        rubric: null,
        created_at: "",
        updated_at: "",
      },
      {
        id: "act_2",
        lesson_id: "les_1",
        title: "Traversal Code",
        activity_type: "coding_challenge" as const,
        order_index: 1,
        instructions: "",
        template_elements: null,
        rubric: null,
        created_at: "",
        updated_at: "",
      },
    ];

    it("steps forward and backward through activities and selects via menu", () => {
      const onSelectMock = vi.fn();
      render(
        <ActivitySwitcher
          activities={activities}
          activeActivityId="act_1"
          onSelectActivity={onSelectMock}
        />,
      );

      expect(screen.getByText(/Act 1\/2: BST Tree/)).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-next-activity"));
      expect(onSelectMock).toHaveBeenCalledWith(activities[1]);

      // Open dropdown
      fireEvent.click(screen.getByTestId("btn-activity-dropdown"));
      expect(screen.getByTestId("activity-switcher-menu")).toBeTruthy();

      fireEvent.click(screen.getByTestId("activity-option-act_2"));
      expect(onSelectMock).toHaveBeenCalledWith(activities[1]);
    });
  });

  describe("ParticipantCounterBadge & SessionHUDToasts", () => {
    it("renders participant count and alert badge when hands are raised", () => {
      const onOpenRosterMock = vi.fn();
      render(
        <ParticipantCounterBadge
          connectedCount={15}
          handRaisedCount={2}
          participants={[
            {
              id: "p1",
              sessionId: "sess_1",
              userId: "u1",
              displayName: "Alice",
              role: "student",
              canDraw: true,
              isMuted: false,
              isLocked: false,
              handRaised: true,
              connectedAt: "",
              lastSeenAt: "",
            },
          ]}
          onOpenRoster={onOpenRosterMock}
        />,
      );

      expect(screen.getByText(/15 Online/)).toBeTruthy();
      expect(screen.getByTestId("hand-raise-badge")).toBeTruthy();
      expect(screen.getByText(/2 Raised/)).toBeTruthy();

      fireEvent.click(screen.getByTestId("hand-raise-badge"));
      expect(onOpenRosterMock).toHaveBeenCalled();
    });

    it("renders toasts and handles dismissal", () => {
      const onDismissMock = vi.fn();
      render(
        <SessionHUDToasts
          toasts={[
            {
              id: "t1",
              type: "success",
              message: "Classroom switched to Collaborative mode",
              timestamp: Date.now(),
            },
          ]}
          onDismiss={onDismissMock}
        />,
      );

      expect(screen.getByText("Classroom switched to Collaborative mode")).toBeTruthy();
      fireEvent.click(screen.getByTestId("btn-dismiss-toast-t1"));
      expect(onDismissMock).toHaveBeenCalledWith("t1");
    });
  });

  describe("Integrated SessionControlHUD", () => {
    it("mounts full HUD container with room badge, switcher, freeze button, and counter", async () => {
      const onEndMock = vi.fn();
      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue([]);

      await act(async () => {
        render(
          <SessionControlHUD
            sessionId={dummySession.id}
            initialSession={dummySession}
            onEndSession={onEndMock}
          />,
        );
      });

      expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      expect(screen.getByTestId("room-code-badge")).toBeTruthy();
      expect(screen.getByTestId("classroom-mode-switcher")).toBeTruthy();
      expect(screen.getByTestId("btn-freeze-session")).toBeTruthy();
      expect(screen.getByTestId("participant-counter-badge")).toBeTruthy();
      expect(screen.getByTestId("btn-end-session")).toBeTruthy();
    });
  });
});
