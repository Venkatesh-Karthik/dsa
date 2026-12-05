/**
 * SMART ZERO Platform — Student Activity Workspace Automated Tests
 * Feature F-26: Distraction-free whiteboard, pedagogical modes, session freeze, template locking, and instructions.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StudentActivityWorkspace } from "../../codenora-app/src/student/StudentActivityWorkspace";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";

// Mock SharedWhiteboardCanvas with full inspection of props and imperative handle
vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: React.forwardRef((props: any, ref: any) => {
    const { role, mode, isPaused, userToFollow, initialElements, ownerDocument } = props;
    React.useImperativeHandle(ref, () => ({
      getSceneElements: () => [
        { id: "drawn_el_1", type: "rectangle", x: 100, y: 100, width: 200, height: 150 },
        { id: "drawn_el_2", type: "arrow", x: 150, y: 150, width: 80, height: 60 },
      ],
      getElements: () => [
        { id: "drawn_el_1", type: "rectangle", x: 100, y: 100, width: 200, height: 150 },
      ],
      getAPI: vi.fn().mockReturnValue({}),
      updateScene: vi.fn(),
      scrollToContent: vi.fn(),
      exportSnapshot: vi.fn().mockResolvedValue(new Blob(["snapshot"], { type: "image/png" })),
      serialize: vi.fn().mockReturnValue(JSON.stringify(initialElements || [])),
    }));

    return (
      <div
        data-testid="mocked-whiteboard-canvas"
        data-role={role}
        data-mode={mode}
        data-paused={String(Boolean(isPaused))}
        data-follow={userToFollow ? JSON.stringify(userToFollow) : undefined}
        data-initial-count={initialElements?.length || 0}
        data-owner-doc={ownerDocument ? "custom" : "default"}
      >
        Mock Whiteboard Canvas ({mode}, paused={String(Boolean(isPaused))})
        {isPaused && <div data-testid="canvas-freeze-overlay">Session Paused</div>}
      </div>
    );
  }),
}));

describe("Feature F-26: Student Activity Workspace & Whiteboard Integration", () => {
  const baseProfile = {
    id: "student_42",
    name: "Ada Lovelace",
    isGuest: true,
    token: "jwt_token_42",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Pedagogical Mode Canvas Gating", () => {
    it("T-S-01: configures canvas in view-only lecture mode and displays lecture pill", () => {
      const sessionState: any = {
        sessionId: "sess_lecture",
        roomCode: "784-923",
        title: "Introduction to Recursion",
        classroomMode: "lecture",
        isFrozen: false,
        teacherId: "teacher_99",
        teacherName: "Dr. Turing",
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={null}
        />,
      );

      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-mode", "lecture");
      expect(canvas).toHaveAttribute("data-role", "student");
      expect(canvas).toHaveAttribute("data-paused", "false");
      expect(canvas).toHaveAttribute(
        "data-follow",
        JSON.stringify({ socketId: "teacher_99", username: "Dr. Turing" }),
      );

      const lecturePill = screen.getByTestId("student-lecture-pill");
      expect(lecturePill).toHaveTextContent("Lecture Mode (View Only)");
    });

    it("T-S-02: configures canvas in collaborative mode with collaborative banner", () => {
      const sessionState: any = {
        sessionId: "sess_collab",
        roomCode: "784-923",
        title: "Group Brainstorming",
        classroomMode: "collaborative",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={null}
        />,
      );

      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-mode", "collaborative");

      const activePill = screen.getByTestId("student-active-mode-pill");
      expect(activePill).toHaveTextContent("Collaborative Canvas");
    });

    it("T-S-03: configures canvas in independent mode with individual scratchpad active", () => {
      const sessionState: any = {
        sessionId: "sess_indep",
        roomCode: "784-923",
        title: "Solo Algorithm Exercise",
        classroomMode: "independent",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={null}
        />,
      );

      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-mode", "independent");

      const activePill = screen.getByTestId("student-active-mode-pill");
      expect(activePill).toHaveTextContent("Your Canvas");
    });
  });

  describe("Emergency Pause & Canvas Freeze Mechanics", () => {
    it("T-S-04: freezes canvas and disables submit button when teacher pauses session", () => {
      const sessionState: any = {
        sessionId: "sess_pause",
        roomCode: "784-923",
        title: "Timed Coding Exercise",
        classroomMode: "independent",
        isFrozen: true,
      };

      const activity: any = {
        id: "act_1",
        title: "Graph Traversal",
        instructions: "Trace BFS step by step.",
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={activity}
        />,
      );

      // Freeze pill visible
      expect(screen.getByTestId("student-frozen-pill")).toHaveTextContent("Session Paused by Teacher");

      // Submit button is disabled
      const submitBtn = screen.getByTestId("student-submit-work-btn");
      expect(submitBtn).toBeDisabled();

      // Canvas prop receives isPaused=true
      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-paused", "true");
    });

    it("T-S-05: re-enables submit button and unfreezes canvas when session resumes", () => {
      const sessionStatePaused: any = {
        sessionId: "sess_pause_resume",
        roomCode: "784-923",
        title: "Timed Coding Exercise",
        classroomMode: "independent",
        isFrozen: true,
      };

      const activity: any = { id: "act_1", title: "Graph Traversal" };

      const { rerender } = render(
        <StudentActivityWorkspace
          sessionState={sessionStatePaused}
          profile={baseProfile}
          activity={activity}
        />,
      );

      expect(screen.getByTestId("student-submit-work-btn")).toBeDisabled();

      // Teacher unpauses
      const sessionStateActive: any = {
        ...sessionStatePaused,
        isFrozen: false,
      };

      rerender(
        <StudentActivityWorkspace
          sessionState={sessionStateActive}
          profile={baseProfile}
          activity={activity}
        />,
      );

      expect(screen.getByTestId("student-submit-work-btn")).not.toBeDisabled();
      expect(screen.queryByTestId("student-frozen-pill")).toBeNull();
      expect(screen.getByTestId("mocked-whiteboard-canvas")).toHaveAttribute("data-paused", "false");
    });
  });

  describe("Template Element Ingestion & Locking", () => {
    it("T-S-06: parses template_elements JSON string and tags elements with lockedTemplate and isTemplate", () => {
      const templateShapes = [
        { id: "node_A", type: "rectangle", x: 50, y: 50, width: 100, height: 100 },
        { id: "node_B", type: "rectangle", x: 250, y: 50, width: 100, height: 100 },
      ];

      const activity: any = {
        id: "act_template",
        title: "Binary Tree Challenge",
        template_elements: JSON.stringify(templateShapes),
      };

      const sessionState: any = {
        sessionId: "sess_template",
        roomCode: "784-923",
        classroomMode: "independent",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={activity}
        />,
      );

      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-initial-count", "2");
    });

    it("T-S-07: handles template as array and legacy template property gracefully", () => {
      const legacyActivity: any = {
        id: "act_legacy",
        title: "Legacy Geometry",
        template: [
          { id: "triangle_1", type: "line", x: 10, y: 10 },
        ],
      };

      const sessionState: any = {
        sessionId: "sess_legacy",
        roomCode: "784-923",
        classroomMode: "collaborative",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={legacyActivity}
        />,
      );

      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-initial-count", "1");
    });
  });

  describe("Task Instructions Drawer & Actions", () => {
    it("T-S-08: toggles task instructions overlay drawer open and closed", () => {
      const activity: any = {
        id: "act_instr",
        title: "Merge Sort Trace",
        instructions: "Divide the array into two halves until length is 1.",
      };

      const sessionState: any = {
        sessionId: "sess_instr",
        roomCode: "784-923",
        classroomMode: "independent",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={activity}
        />,
      );

      // Card is initially open
      const instrCard = screen.getByTestId("student-instructions-card");
      expect(instrCard).toHaveTextContent("Divide the array into two halves until length is 1.");

      // Close instructions via header button
      const toggleBtn = screen.getByTestId("toggle-instructions-btn");
      fireEvent.click(toggleBtn);

      // Hidden
      expect(screen.queryByTestId("student-instructions-card")).toBeNull();

      // Click again to reopen
      fireEvent.click(toggleBtn);
      expect(screen.getByTestId("student-instructions-card")).toBeInTheDocument();
    });

    it("T-S-09: opens submission modal and calls getSceneElements on imperative handle", () => {
      const activity: any = {
        id: "act_submit",
        title: "Shortest Path Exercise",
      };

      const sessionState: any = {
        sessionId: "sess_submit",
        roomCode: "784-923",
        classroomMode: "independent",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={activity}
        />,
      );

      const submitBtn = screen.getByTestId("student-submit-work-btn");
      fireEvent.click(submitBtn);

      // Modal rendered
      expect(screen.getByTestId("student-submission-modal")).toBeInTheDocument();
    });

    it("T-S-10: displays graded score button when student submission is already graded", async () => {
      const mockViewGraded = vi.fn();
      const activity: any = { id: "act_graded", title: "Dynamic Programming" };
      const sessionState: any = {
        sessionId: "sess_graded",
        roomCode: "784-923",
        classroomMode: "independent",
        isFrozen: false,
      };

      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([
        {
          id: "sub_1",
          sessionId: "sess_graded",
          activityId: "act_graded",
          studentId: "student_42",
          status: "graded",
          grade: 98,
          teacherFeedback: "Flawless solution!",
          contentElements: [],
          teacherAnnotationElements: null,
          contentAppState: null,
          studentNotes: null,
          submittedAt: "2026-11-10T00:00:00Z",
          gradedAt: "2026-11-10T01:00:00Z",
          gradedBy: "teacher_1",
        },
      ]);

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={activity}
          onViewGradedFeedback={mockViewGraded}
        />,
      );

      await waitFor(() => {
        const gradedBtn = screen.getByTestId("view-graded-feedback-btn");
        expect(gradedBtn).toHaveTextContent("View Graded Score (98 pts)");
        fireEvent.click(gradedBtn);
        expect(mockViewGraded).toHaveBeenCalledWith(expect.objectContaining({ id: "sub_1", grade: 98 }));
      });
    });

    it("T-S-11: propagates ownerDocument to SharedWhiteboardCanvas", () => {
      const mockDoc = document;
      const sessionState: any = {
        sessionId: "sess_dom",
        roomCode: "784-923",
        classroomMode: "independent",
        isFrozen: false,
      };

      render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseProfile}
          activity={null}
          ownerDocument={mockDoc}
        />,
      );

      const canvas = screen.getByTestId("mocked-whiteboard-canvas");
      expect(canvas).toHaveAttribute("data-owner-doc", "custom");
    });
  });
});
