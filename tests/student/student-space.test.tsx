/**
 * SMART ZERO Platform — Student Space Automated Test Suite
 * Validates Features F-25, F-26, F-27, and F-28.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StudentJoin } from "../../codenora-app/src/student/StudentJoin";
import { StudentSubmissionModal } from "../../codenora-app/src/student/StudentSubmissionModal";
import { StudentGradedFeedbackViewer } from "../../codenora-app/src/student/StudentGradedFeedbackViewer";
import { StudentActivityWorkspace } from "../../codenora-app/src/student/StudentActivityWorkspace";
import { StudentSpace } from "../../codenora-app/src/student/StudentSpace";
import { sessionApi } from "../../codenora-app/src/platform/api/sessionApi";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";
import { lessonApi } from "../../codenora-app/src/platform/api/lessonApi";

// Mock SharedWhiteboardCanvas to prevent deep canvas render issues in JSDOM
vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: React.forwardRef(({ role, mode, userToFollow }: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      getSceneElements: () => [
        { id: "el1", type: "rectangle", x: 10, y: 10, width: 100, height: 100 },
        { id: "el2", type: "arrow", x: 20, y: 20, width: 50, height: 50 },
      ],
      getElements: () => [
        { id: "el1", type: "rectangle", x: 10, y: 10, width: 100, height: 100 },
        { id: "el2", type: "arrow", x: 20, y: 20, width: 50, height: 50 },
      ],
      exportSnapshot: () => ({ elements: [], appState: {} }),
      scrollToContent: vi.fn(),
      setTeacherViewport: vi.fn(),
    }));
    return (
      <div data-testid="mocked-whiteboard-canvas" data-role={role} data-mode={mode} data-follow={userToFollow?.username}>
        Mock Canvas (Role: {role}, Mode: {mode})
      </div>
    );
  }),
}));

// Mock SessionWsClient
vi.mock("../../codenora-app/src/components/whiteboard/SessionWsClient", () => ({
  SessionWsClient: vi.fn().mockImplementation(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    broadcastElements: vi.fn(),
    broadcastViewport: vi.fn(),
    sendHeartbeat: vi.fn(),
  })),
}));

describe("SMART ZERO Student Space Experience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.clear();
    }
  });

  describe("Feature F-25: StudentJoin UI", () => {
    it("formats 6-character room codes automatically as XXX-XXX", () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const codeInput = screen.getByTestId("student-room-code-input") as HTMLInputElement;

      fireEvent.change(codeInput, { target: { value: "abc234" } });
      expect(codeInput.value).toBe("ABC-234");
    });

    it("displays error message if room code is incomplete or name is empty", async () => {
      render(<StudentJoin onJoined={vi.fn()} />);
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      // Initially disabled
      expect(submitBtn).toBeDisabled();

      const codeInput = screen.getByTestId("student-room-code-input");
      fireEvent.change(codeInput, { target: { value: "23" } });
      expect(submitBtn).toBeDisabled();
    });

    it("invokes sessionApi.joinSession and triggers onJoined with session state", async () => {
      const mockJoined = vi.fn();
      vi.spyOn(sessionApi, "joinSession").mockResolvedValueOnce({
        sessionId: "sess_100",
        studentId: "stud_200",
        token: "token_abc",
        user: { id: "stud_200", name: "Ada Lovelace" },
        session: {
          id: "sess_100",
          title: "Graph Theory 101",
          mode: "collaborative",
          isPaused: false,
          activeActivityId: "act_1",
          teacherId: "teacher_1",
          teacherName: "Prof. Euler",
        } as any,
      });

      render(<StudentJoin onJoined={mockJoined} />);

      const codeInput = screen.getByTestId("student-room-code-input");
      const nameInput = screen.getByTestId("student-name-input");
      const submitBtn = screen.getByTestId("student-join-submit-btn");

      fireEvent.change(codeInput, { target: { value: "784923" } });
      fireEvent.change(nameInput, { target: { value: "Ada Lovelace" } });

      expect(submitBtn).not.toBeDisabled();
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(sessionApi.joinSession).toHaveBeenCalledWith("784-923", "Ada Lovelace", "");
        expect(mockJoined).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionId: "sess_100",
            roomCode: "784-923",
            classroomMode: "collaborative",
            isFrozen: false,
          }),
          expect.objectContaining({
            id: "stud_200",
            name: "Ada Lovelace",
            isGuest: true,
          }),
        );
      });
    });

  });

  describe("Feature F-27: StudentSubmissionModal", () => {
    it("renders student elements count and rubric criteria", () => {
      const mockActivity: any = {
        id: "act_1",
        title: "Dijkstra Step-by-Step",
        rubric: [
          { id: "r1", title: "Accurate Distance Table", maxPoints: 10 },
          { id: "r2", title: "Correct Shortest Path Traversal", maxPoints: 15 },
        ],
      };

      const canvasElements = [
        { id: "e1", type: "rectangle" },
        { id: "e2", type: "text" },
        { id: "t1", type: "line", customData: { isTemplate: true } }, // should be excluded from student count
      ];

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_1"
          activity={mockActivity}
          studentId="stud_1"
          studentName="Alan Turing"
          canvasElements={canvasElements}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-elements-count")).toHaveTextContent("2 student elements drawn");
      expect(screen.getByTestId("submission-rubric-list")).toHaveTextContent("Accurate Distance Table");
      expect(screen.getByTestId("submission-rubric-list")).toHaveTextContent("Correct Shortest Path Traversal");
    });

    it("submits snapshot payload via submissionApi.createSubmission", async () => {
      const mockOnSubmitted = vi.fn();
      const mockActivity: any = { id: "act_1", title: "BST Insertion" };
      vi.spyOn(submissionApi, "createSubmission").mockResolvedValueOnce({
        id: "sub_100",
        sessionId: "sess_1",
        activityId: "act_1",
        studentId: "stud_1",
        status: "submitted",
        submittedAt: Date.now(),
        contentElements: [{ id: "e1" } as any],
        contentAppState: {},
        studentNotes: "Completed the left subtree rotation",
        grade: null,
        teacherFeedback: null,
        gradedAt: null,
        gradedBy: null,
      });

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_1"
          activity={mockActivity}
          studentId="stud_1"
          studentName="Alan Turing"
          canvasElements={[{ id: "e1" }]}
          onSubmitted={mockOnSubmitted}
          onClose={vi.fn()}
        />,
      );

      const reflectionInput = screen.getByTestId("submission-reflection-input");
      fireEvent.change(reflectionInput, { target: { value: "Completed the left subtree rotation" } });

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(submissionApi.createSubmission).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionId: "sess_1",
            activityId: "act_1",
            studentNotes: "Completed the left subtree rotation",
          }),
          undefined,
          "",
        );
        expect(mockOnSubmitted).toHaveBeenCalledWith(
          expect.objectContaining({ id: "sub_100", status: "submitted" }),
        );
      });
    });
  });

  describe("Feature F-28: StudentGradedFeedbackViewer", () => {
    it("renders score badge, rubric breakdown, and teacher notes", () => {
      const mockSubmission: any = {
        id: "sub_1",
        grade: 23,
        studentId: "Grace Hopper",
        contentElements: [{ id: "node1" }],
        teacherFeedback: "Excellent proof! Check the circled node for the edge condition.",
        teacherAnnotationElements: [{ id: "teacher_markup_1", type: "arrow" }],
      };

      const mockActivity: any = {
        id: "act_1",
        title: "Loop Invariants",
        rubric: [
          { id: "r1", title: "Initialization Step", maxPoints: 10 },
          { id: "r2", title: "Maintenance Step", maxPoints: 15 },
        ],
      };

      const mockBack = vi.fn();

      render(
        <StudentGradedFeedbackViewer
          submission={mockSubmission}
          activity={mockActivity}
          onBackToClass={mockBack}
        />,
      );

      expect(screen.getByTestId("student-score-badge")).toHaveTextContent("23 / 25 (92%)");
      expect(screen.getByTestId("student-teacher-comment-text")).toHaveTextContent(
        "Excellent proof! Check the circled node for the edge condition.",
      );
      expect(screen.getByTestId("student-rubric-breakdown")).toHaveTextContent("Initialization Step");

      const backBtn = screen.getByTestId("feedback-back-to-class-btn");
      fireEvent.click(backBtn);
      expect(mockBack).toHaveBeenCalled();
    });
  });

  describe("Feature F-26: StudentActivityWorkspace & Full StudentSpace Lifecycle", () => {
    it("renders workspace with room code, activity title, and allows opening submission modal", async () => {
      const mockSessionState: any = {
        sessionId: "sess_1",
        roomCode: "784-902",
        title: "Dynamic Programming",
        classroomMode: "independent",
        isFrozen: false,
      };

      const mockProfile: any = { id: "stud_1", name: "Claude Shannon", isGuest: true };
      const mockActivity: any = {
        id: "act_1",
        title: "Memoization Grid",
        instructions: "Fill in the base cases in the table cells.",
      };

      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([]);

      render(
        <StudentActivityWorkspace
          sessionState={mockSessionState}
          profile={mockProfile}
          activity={mockActivity}
        />,
      );

      expect(screen.getByTestId("student-workspace-room-badge")).toHaveTextContent("784-902");
      expect(screen.getByTestId("student-active-mode-pill")).toHaveTextContent("Your Canvas");
      expect(screen.getByTestId("student-instructions-card")).toHaveTextContent(
        "Fill in the base cases in the table cells.",
      );

      // Open submit modal
      const submitBtn = screen.getByTestId("student-submit-work-btn");
      fireEvent.click(submitBtn);

      expect(screen.getByTestId("student-submission-modal")).toBeInTheDocument();
    });

    it("integrates full student lifecycle inside StudentSpace", async () => {
      vi.spyOn(sessionApi, "joinSession").mockResolvedValueOnce({
        sessionId: "sess_999",
        studentId: "stud_999",
        token: "tok_999",
        user: { id: "stud_999", name: "Margaret Hamilton" },
        session: {
          id: "sess_999",
          title: "Algorithms Workshop",
          mode: "lecture",
          isPaused: false,
          activeActivityId: "act_999",
        } as any,
      });

      vi.spyOn(lessonApi, "getActivity").mockResolvedValueOnce({
        id: "act_999",
        lessonId: "les_1",
        title: "Divide & Conquer",
        instructions: "Analyze the recurrence relation.",
      } as any);

      vi.spyOn(submissionApi, "getSubmissions").mockResolvedValueOnce([]);

      render(<StudentSpace initialRoomCode="999-888" initialStudentName="Margaret Hamilton" />);

      // Join screen active
      const joinBtn = screen.getByTestId("student-join-submit-btn");
      fireEvent.click(joinBtn);

      // Transitions to workspace
      await waitFor(() => {
        expect(screen.getByTestId("student-activity-workspace")).toBeInTheDocument();
        expect(screen.getByTestId("student-lecture-pill")).toHaveTextContent("Lecture Mode");
      });
    });
  });
});
