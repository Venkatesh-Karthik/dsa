/**
 * SMART ZERO Platform — Student Submission & Graded Feedback Automated Tests
 * Feature F-27: Student submission modal, snapshot preview, dual payload, error recovery.
 * Feature F-28: Graded feedback viewer, score percentage, rubric breakdown, review mode canvas.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StudentSubmissionModal } from "../../codenora-app/src/student/StudentSubmissionModal";
import { StudentGradedFeedbackViewer } from "../../codenora-app/src/student/StudentGradedFeedbackViewer";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";

// Mock SharedWhiteboardCanvas for testing review canvas props
vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: React.forwardRef((props: any, ref: any) => {
    const { role, mode, readOnly, initialElements, feedbackLayer, ownerDocument } = props;
    React.useImperativeHandle(ref, () => ({
      getSceneElements: () => initialElements || [],
      getElements: () => initialElements || [],
      getAPI: vi.fn().mockReturnValue({}),
      updateScene: vi.fn(),
      scrollToContent: vi.fn(),
    }));

    return (
      <div
        data-testid="mocked-review-canvas"
        data-role={role}
        data-mode={mode}
        data-readonly={String(Boolean(readOnly))}
        data-initial-count={initialElements?.length || 0}
        data-feedback-count={feedbackLayer?.length || 0}
        data-owner-doc={ownerDocument ? "custom" : "default"}
      >
        Review Canvas (Mode: {mode}, ReadOnly: {String(Boolean(readOnly))})
      </div>
    );
  }),
}));

describe("Features F-27 & F-28: Student Submission & Graded Feedback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Feature F-27: StudentSubmissionModal", () => {
    const baseActivity: any = {
      id: "act_binary_tree",
      title: "Binary Tree Inversion",
      rubric: [
        { id: "r1", title: "Root Pointer Swap", description: "Correct swap of left and right pointers", maxPoints: 10 },
        { id: "r2", title: "Subtree Recursive Steps", description: "Correct recursive traversal", maxPoints: 15 },
      ],
    };

    it("excludes locked template and deleted elements from student element count", () => {
      const elements = [
        { id: "s1", type: "rectangle", x: 10, y: 10 },
        { id: "s2", type: "arrow", x: 50, y: 50 },
        { id: "s3_deleted", type: "text", isDeleted: true },
        { id: "t1_template", type: "line", customData: { isTemplate: true } },
        { id: "t2_locked", type: "rectangle", lockedTemplate: true },
      ];

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={elements}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-elements-count")).toHaveTextContent("2 student elements drawn");
      expect(screen.getByTestId("student-submission-work-preview")).toBeInTheDocument();
    });

    it("renders zero student elements count gracefully on empty canvas", () => {
      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={[]}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-elements-count")).toHaveTextContent("0 student elements drawn");
    });

    it("renders full rubric list with criteria titles and point badges", () => {
      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={[{ id: "el1" }]}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const rubricList = screen.getByTestId("submission-rubric-list");
      expect(rubricList).toHaveTextContent("Root Pointer Swap");
      expect(rubricList).toHaveTextContent("10 pts");
      expect(rubricList).toHaveTextContent("Subtree Recursive Steps");
      expect(rubricList).toHaveTextContent("15 pts");
    });

    it("omits rubric section cleanly when activity has no rubric", () => {
      const noRubricActivity: any = { id: "act_simple", title: "Free Draw" };

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={noRubricActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={[{ id: "el1" }]}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(screen.queryByTestId("submission-rubric-list")).toBeNull();
    });

    it("submits dual payload containing contentElements, sceneData, studentNotes, and reflectionText", async () => {
      const mockSubmitted = vi.fn();
      const mockCreatedSub: any = {
        id: "sub_dual_1",
        sessionId: "sess_101",
        activityId: "act_binary_tree",
        studentId: "stud_101",
        status: "submitted",
      };

      vi.spyOn(submissionApi, "createSubmission").mockResolvedValueOnce(mockCreatedSub);

      const canvasElements = [{ id: "arrow_1", type: "arrow" }];

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          token="bearer_token_123"
          apiBaseUrl="https://api.test.codenora.com"
          canvasElements={canvasElements}
          onSubmitted={mockSubmitted}
          onClose={vi.fn()}
        />,
      );

      const reflectionInput = screen.getByTestId("submission-reflection-input");
      fireEvent.change(reflectionInput, { target: { value: "Swapped root pointers recursively." } });

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(submissionApi.createSubmission).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionId: "sess_101",
            activityId: "act_binary_tree",
            studentId: "stud_101",
            studentName: "Alan Turing",
            contentElements: canvasElements,
            sceneData: JSON.stringify(canvasElements),
            studentNotes: "Swapped root pointers recursively.",
            reflectionText: "Swapped root pointers recursively.",
          }),
          "bearer_token_123",
          "https://api.test.codenora.com",
        );
        expect(mockSubmitted).toHaveBeenCalledWith(mockCreatedSub);
      });
    });

    it("sanitizes whitespace reflection input to undefined", async () => {
      vi.spyOn(submissionApi, "createSubmission").mockResolvedValueOnce({
        id: "sub_2",
      } as any);

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={[{ id: "e1" }]}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const reflectionInput = screen.getByTestId("submission-reflection-input");
      fireEvent.change(reflectionInput, { target: { value: "   \n\t   " } });

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(submissionApi.createSubmission).toHaveBeenCalledWith(
          expect.objectContaining({
            studentNotes: undefined,
            reflectionText: undefined,
          }),
          undefined,
          "",
        );
      });
    });

    it("displays error alert and re-enables buttons on API failure", async () => {
      vi.spyOn(submissionApi, "createSubmission").mockRejectedValueOnce(
        new Error("Submission deadline passed."),
      );

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={[{ id: "e1" }]}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        const errorAlert = screen.getByTestId("submission-error-alert");
        expect(errorAlert).toHaveTextContent("Submission deadline passed.");
        expect(confirmBtn).not.toBeDisabled();
      });
    });

    it("triggers onClose when Cancel or Close buttons are clicked", () => {
      const mockClose = vi.fn();

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_101"
          activity={baseActivity}
          studentId="stud_101"
          studentName="Alan Turing"
          canvasElements={[]}
          onSubmitted={vi.fn()}
          onClose={mockClose}
        />,
      );

      const cancelBtn = screen.getByTestId("submission-cancel-btn");
      fireEvent.click(cancelBtn);
      expect(mockClose).toHaveBeenCalledTimes(1);

      const closeIconBtn = screen.getByTestId("submission-modal-close-btn");
      fireEvent.click(closeIconBtn);
      expect(mockClose).toHaveBeenCalledTimes(2);
    });
  });

  describe("Feature F-28: StudentGradedFeedbackViewer", () => {
    const activityWithRubric: any = {
      id: "act_rubric",
      title: "Quicksort Partitioning",
      rubric: [
        { id: "crit_1", title: "Pivot Selection", maxPoints: 10 },
        { id: "crit_2", title: "Pointer Partition Steps", maxPoints: 40 },
      ],
    };

    it("renders score badge with percentage and rubric breakdown for SubmissionData model", () => {
      const submissionData: any = {
        id: "sub_db_1",
        sessionId: "sess_db",
        studentId: "student_john",
        studentName: "John von Neumann",
        grade: 45,
        status: "graded",
        teacherFeedback: "Excellent work on the boundary conditions!",
        contentElements: [{ id: "s1", type: "rectangle" }],
        teacherAnnotationElements: [{ id: "t_arrow", type: "arrow" }],
        rubricScores: { crit_1: 10, crit_2: 35 },
      };

      const mockBack = vi.fn();

      render(
        <StudentGradedFeedbackViewer
          submission={submissionData}
          activity={activityWithRubric}
          onBackToClass={mockBack}
        />,
      );

      // Score: 45 / 50 = 90%
      const scoreBadge = screen.getByTestId("student-score-badge");
      expect(scoreBadge).toHaveTextContent("45 / 50 (90%)");

      // Teacher comment
      expect(screen.getByTestId("student-teacher-comment-text")).toHaveTextContent(
        "Excellent work on the boundary conditions!",
      );

      // Rubric breakdown
      const breakdown = screen.getByTestId("student-rubric-breakdown");
      expect(breakdown).toHaveTextContent("Pivot Selection");
      expect(breakdown).toHaveTextContent("10 / 10 pts");
      expect(breakdown).toHaveTextContent("Pointer Partition Steps");
      expect(breakdown).toHaveTextContent("35 / 40 pts");

      // Canvas configured in review mode
      const canvas = screen.getByTestId("mocked-review-canvas");
      expect(canvas).toHaveAttribute("data-mode", "review");
      expect(canvas).toHaveAttribute("data-readonly", "true");
      expect(canvas).toHaveAttribute("data-initial-count", "1");
      expect(canvas).toHaveAttribute("data-feedback-count", "1");

      // Back button
      const backBtn = screen.getByTestId("feedback-back-to-class-btn");
      fireEvent.click(backBtn);
      expect(mockBack).toHaveBeenCalled();
    });

    it("normalizes Submission model from E2E harness (sceneData, score, feedback.annotationSceneData)", () => {
      const harnessSubmission: any = {
        id: "sub_harness_1",
        score: 50,
        studentName: "Ada Lovelace",
        sceneData: JSON.stringify([{ id: "el1" }, { id: "el2" }]),
        feedback: {
          comment: "Perfect execution across all test cases.",
          annotationSceneData: JSON.stringify([{ id: "checkmark_1" }]),
          rubricScores: { crit_1: 10, crit_2: 40 },
        },
      };

      render(
        <StudentGradedFeedbackViewer
          submission={harnessSubmission}
          activity={activityWithRubric}
          onBackToClass={vi.fn()}
        />,
      );

      // 50 / 50 = 100%
      expect(screen.getByTestId("student-score-badge")).toHaveTextContent("50 / 50 (100%)");
      expect(screen.getByTestId("student-teacher-comment-text")).toHaveTextContent(
        "Perfect execution across all test cases.",
      );

      const canvas = screen.getByTestId("mocked-review-canvas");
      expect(canvas).toHaveAttribute("data-initial-count", "2");
      expect(canvas).toHaveAttribute("data-feedback-count", "1");
    });

    it("handles zero score and corrupted JSON gracefully without crashing", () => {
      const zeroSub: any = {
        id: "sub_zero",
        grade: 0,
        studentId: "student_zero",
        sceneData: "{INVALID_JSON",
        teacherAnnotationElements: "{INVALID_JSON",
      };

      render(
        <StudentGradedFeedbackViewer
          submission={zeroSub}
          activity={activityWithRubric}
          onBackToClass={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-score-badge")).toHaveTextContent("0 / 50 (0%)");
      const canvas = screen.getByTestId("mocked-review-canvas");
      expect(canvas).toHaveAttribute("data-initial-count", "0");
      expect(canvas).toHaveAttribute("data-feedback-count", "0");
    });

    it("displays encouraging default when teacher feedback comment is null", () => {
      const noCommentSub: any = {
        id: "sub_no_comment",
        grade: 30,
        studentId: "student_anon",
        contentElements: [],
      };

      render(
        <StudentGradedFeedbackViewer
          submission={noCommentSub}
          activity={null}
          onBackToClass={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-teacher-comment-text")).toHaveTextContent(
        "Great effort! Check the teacher markup on the whiteboard for targeted notes.",
      );
    });

    it("propagates ownerDocument to review canvas", () => {
      const mockDoc = document;
      const sub: any = { id: "sub_doc", grade: 80 };

      render(
        <StudentGradedFeedbackViewer
          submission={sub}
          activity={null}
          onBackToClass={vi.fn()}
          ownerDocument={mockDoc}
        />,
      );

      expect(screen.getByTestId("mocked-review-canvas")).toHaveAttribute("data-owner-doc", "custom");
    });
  });
});
