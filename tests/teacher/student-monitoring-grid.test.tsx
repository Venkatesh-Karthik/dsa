import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { StudentThumbnailRenderer } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentThumbnailRenderer";
import { StudentThumbnailCard } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentThumbnailCard";
import { StudentRosterPanel } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentRosterPanel";
import { StudentDetailModal } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentDetailModal";
import { StudentSpotlightModal } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentSpotlightModal";
import { StudentMonitoringGrid } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentMonitoringGrid";
import type { MonitoredStudent } from "../../codenora-app/src/teacher/StudentMonitoringGrid/types";
import { sessionApi } from "../../codenora-app/src/platform/api/sessionApi";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";

describe("Feature F-23: Live Student Monitoring Grid Test Suite", () => {
  const dummyStudent: MonitoredStudent = {
    userId: "u_alice",
    displayName: "Alice Chen",
    isGuest: false,
    isOnline: true,
    participationStatus: "drawing",
    canDraw: true,
    isLocked: false,
    isMuted: false,
    handRaised: true,
    lastActiveTimestamp: Date.now(),
    elementCount: 14,
    elements: [],
    submissionId: "sub_1",
    submissionStatus: "submitted",
    score: 90,
  };

  describe("StudentThumbnailRenderer", () => {
    it("renders empty state placeholder when elements array is empty", () => {
      render(<StudentThumbnailRenderer elements={[]} />);
      expect(screen.getByTestId("thumbnail-empty-state")).toBeTruthy();
      expect(screen.getByText("Canvas is empty")).toBeTruthy();
    });

    it("renders thumbnail preview when elements are present", () => {
      const dummyElements = [
        {
          id: "el_1",
          type: "rectangle",
          x: 0,
          y: 0,
          width: 50,
          height: 50,
          isDeleted: false,
        } as any,
      ];

      render(<StudentThumbnailRenderer elements={dummyElements} />);
      expect(screen.getByTestId("thumbnail-canvas-preview")).toBeTruthy();
      expect(screen.getByText(/1 canvas elements/)).toBeTruthy();
    });
  });

  describe("StudentThumbnailCard", () => {
    it("renders student card with display name, element count, status, and actions", () => {
      const onInspectMock = vi.fn();
      const onSpotlightMock = vi.fn();
      const onGradeMock = vi.fn();

      render(
        <StudentThumbnailCard
          student={dummyStudent}
          onInspect={onInspectMock}
          onSpotlight={onSpotlightMock}
          onOpenGrading={onGradeMock}
        />,
      );

      expect(screen.getByText("Alice Chen")).toBeTruthy();
      expect(screen.getByText("14 elements")).toBeTruthy();
      expect(screen.getByTestId("hand-raised-badge-u_alice")).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-inspect-u_alice"));
      expect(onInspectMock).toHaveBeenCalledWith(dummyStudent);

      fireEvent.click(screen.getByTestId("btn-spotlight-u_alice"));
      expect(onSpotlightMock).toHaveBeenCalledWith(dummyStudent);

      fireEvent.click(screen.getByTestId("btn-grade-u_alice"));
      expect(onGradeMock).toHaveBeenCalledWith("sub_1");
    });
  });

  describe("StudentRosterPanel", () => {
    it("renders participant list and handles draw/lock/lowerHand toggles", () => {
      const onDrawMock = vi.fn();
      const onLockMock = vi.fn();
      const onLowerHandMock = vi.fn();

      render(
        <StudentRosterPanel
          students={[dummyStudent]}
          onToggleDraw={onDrawMock}
          onToggleLock={onLockMock}
          onLowerHand={onLowerHandMock}
          onSelectStudent={vi.fn()}
        />,
      );

      expect(screen.getByText("Alice Chen")).toBeTruthy();

      // Lower hand
      fireEvent.click(screen.getByTestId("btn-lower-hand-u_alice"));
      expect(onLowerHandMock).toHaveBeenCalledWith("u_alice");

      // Toggle Draw
      fireEvent.click(screen.getByTestId("btn-toggle-draw-u_alice"));
      expect(onDrawMock).toHaveBeenCalledWith("u_alice", true);

      // Toggle Lock
      fireEvent.click(screen.getByTestId("btn-toggle-lock-u_alice"));
      expect(onLockMock).toHaveBeenCalledWith("u_alice", false);
    });
  });

  describe("StudentDetailModal & StudentSpotlightModal", () => {
    it("renders detail inspection modal and handles close and spotlight", () => {
      const onCloseMock = vi.fn();
      const onSpotlightMock = vi.fn();

      render(
        <StudentDetailModal
          isOpen={true}
          student={dummyStudent}
          onClose={onCloseMock}
          onSpotlight={onSpotlightMock}
        />,
      );

      expect(screen.getByTestId("student-detail-modal")).toBeTruthy();
      expect(screen.getByText(/Alice Chen's Live Canvas/)).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-modal-spotlight"));
      expect(onSpotlightMock).toHaveBeenCalledWith(dummyStudent);
      expect(onCloseMock).toHaveBeenCalled();
    });

    it("renders StudentSpotlightModal confirmation and confirms broadcast", () => {
      const onConfirmMock = vi.fn();
      const onCancelMock = vi.fn();

      render(
        <StudentSpotlightModal
          isOpen={true}
          candidate={dummyStudent}
          onConfirm={onConfirmMock}
          onCancel={onCancelMock}
        />,
      );

      expect(screen.getByTestId("student-spotlight-modal")).toBeTruthy();
      expect(screen.getByText(/Spotlight Student Solution/)).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-confirm-spotlight"));
      expect(onConfirmMock).toHaveBeenCalledWith(dummyStudent);
    });
  });

  describe("Integrated StudentMonitoringGrid", () => {
    it("renders stats banner, filter input, layout toggles, and cards", async () => {
      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue([dummyStudent as any]);
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue([]);

      await act(async () => {
        render(
          <StudentMonitoringGrid
            sessionId="sess_1"
            sessionCode="8NM-4KP"
            currentMode="independent"
          />,
        );
      });

      await waitFor(() => {
        expect(screen.getByTestId("student-monitoring-grid")).toBeTruthy();
        expect(screen.getByTestId("stats-banner")).toBeTruthy();
        expect(screen.getByTestId("input-search-students")).toBeTruthy();
        expect(screen.getByTestId("thumbnail-cards-container")).toBeTruthy();
      });

      // Switch layout to Split
      await act(async () => {
        fireEvent.click(screen.getByTestId("btn-layout-split"));
      });
      expect(screen.getByTestId("student-roster-panel")).toBeTruthy();
      expect(screen.getByTestId("thumbnail-cards-container")).toBeTruthy();
    });
  });
});
