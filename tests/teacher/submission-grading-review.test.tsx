import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { buildGradingCanvasScene } from "../../codenora-app/src/teacher/SubmissionGradingReview/GradedSceneComposer";
import { TeacherFeedbackToolbar } from "../../codenora-app/src/teacher/SubmissionGradingReview/TeacherFeedbackToolbar";
import { RubricGradingForm } from "../../codenora-app/src/teacher/SubmissionGradingReview/RubricGradingForm";
import { SubmissionListSidebar } from "../../codenora-app/src/teacher/SubmissionGradingReview/SubmissionListSidebar";
import { SubmissionGradingReview } from "../../codenora-app/src/teacher/SubmissionGradingReview/SubmissionGradingReview";
import type { SubmissionReviewItem } from "../../codenora-app/src/teacher/SubmissionGradingReview/types";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";

describe("Feature F-24: Visual Grading & Feedback Review HUD Test Suite", () => {
  const dummySubmission: SubmissionReviewItem = {
    id: "sub_review_1",
    sessionId: "sess_1",
    activityId: "act_1",
    activityTitle: "Binary Search Implementation",
    studentId: "u_alice",
    studentName: "Alice Chen",
    status: "submitted",
    contentElements: [
      {
        id: "st_1",
        type: "rectangle",
        x: 10,
        y: 10,
        width: 100,
        height: 60,
      } as any,
    ],
    contentAppState: null,
    studentNotes: "Not sure about the base case loop condition",
    grade: null,
    teacherFeedback: null,
    teacherAnnotationElements: null,
    submittedAt: "2026-11-10T05:00:00Z",
    gradedAt: null,
    gradedBy: null,
  };

  describe("GradedSceneComposer", () => {
    it("locks base templates at the bottom and student work during grading", () => {
      const template = [
        {
          id: "tpl_1",
          type: "rectangle",
          customData: { isTemplate: true },
        } as any,
      ];
      const student = [{ id: "stu_1", type: "line" } as any];
      const feedback = [
        {
          id: "fb_1",
          type: "text",
          customData: { feedbackElement: true },
        } as any,
      ];

      const scene = buildGradingCanvasScene(template, student, feedback, "all");
      expect(scene.length).toBe(3);
      expect(scene[0].id).toBe("tpl_1");
      expect(scene[0].locked).toBe(true);
      expect(scene[1].id).toBe("stu_1");
      expect(scene[1].locked).toBe(true); // Locked while grading
      expect(scene[2].id).toBe("fb_1");
      expect(scene[2].locked).toBe(false); // Editable by teacher
    });

    it("respects layer visibility filters", () => {
      const template = [{ id: "tpl_1" } as any];
      const student = [{ id: "stu_1" } as any];
      const feedback = [{ id: "fb_1", customData: { feedbackElement: true } } as any];

      const studentOnly = buildGradingCanvasScene(template, student, feedback, "student_only");
      expect(studentOnly.find((el) => el.id === "fb_1")).toBeUndefined();

      const feedbackOnly = buildGradingCanvasScene(template, student, feedback, "feedback_only");
      expect(feedbackOnly.find((el) => el.id === "stu_1")).toBeUndefined();
    });
  });

  describe("TeacherFeedbackToolbar", () => {
    it("handles switching feedback category, tool, and inserting stamps", () => {
      const onChangeCategory = vi.fn();
      const onChangeTool = vi.fn();
      const onInsertStamp = vi.fn();

      render(
        <TeacherFeedbackToolbar
          activeFeedbackType="correction"
          onChangeFeedbackType={onChangeCategory}
          activeTool="freedraw"
          onChangeTool={onChangeTool}
          onInsertStamp={onInsertStamp}
          layerVisibility="all"
          onChangeLayerVisibility={vi.fn()}
        />,
      );

      expect(screen.getByTestId("feedback-type-correction")).toBeTruthy();
      expect(screen.getByTestId("feedback-type-praise")).toBeTruthy();

      fireEvent.click(screen.getByTestId("feedback-type-praise"));
      expect(onChangeCategory).toHaveBeenCalledWith("praise");

      fireEvent.click(screen.getByTestId("feedback-tool-arrow"));
      expect(onChangeTool).toHaveBeenCalledWith("arrow");

      fireEvent.click(screen.getByTestId("stamp-btn-correct"));
      expect(onInsertStamp).toHaveBeenCalledWith("correct");
    });
  });

  describe("RubricGradingForm", () => {
    it("dynamically computes score total, percentage, and proficiency tier badge", () => {
      const onScoresChange = vi.fn();
      const onSaveGrade = vi.fn();

      const sampleRubric = {
        maxTotalPoints: 50,
        criteria: [
          {
            key: "crit_acc",
            title: "Accuracy",
            description: "Math correctness",
            maxPoints: 30,
          },
          {
            key: "crit_pres",
            title: "Presentation",
            description: "Clean diagram",
            maxPoints: 20,
          },
        ],
      };

      const { rerender } = render(
        <RubricGradingForm
          rubric={sampleRubric}
          scores={{ crit_acc: 30, crit_pres: 20 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          studentNotes="I found problem 2 hard"
          onSaveGrade={onSaveGrade}
        />,
      );

      expect(screen.getByText("50")).toBeTruthy();
      expect(screen.getByTestId("proficiency-badge").textContent).toContain("100% — Exemplary");
      expect(screen.getByTestId("student-notes-card")).toBeTruthy();

      // Adjust slider
      const slider = screen.getByTestId("slider-crit_acc");
      fireEvent.change(slider, { target: { value: "15" } });
      expect(onScoresChange).toHaveBeenCalled();

      // Rerender with lower score
      rerender(
        <RubricGradingForm
          rubric={sampleRubric}
          scores={{ crit_acc: 15, crit_pres: 15 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback="Good progress"
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={onSaveGrade}
        />,
      );

      expect(screen.getByText("30")).toBeTruthy();
      expect(screen.getByTestId("proficiency-badge").textContent).toContain("60% — Developing");
    });
  });

  describe("SubmissionListSidebar", () => {
    it("renders submissions and filters by status and student search", () => {
      const onSelectMock = vi.fn();
      render(
        <SubmissionListSidebar
          submissions={[dummySubmission]}
          selectedSubmissionId="sub_review_1"
          onSelectSubmission={onSelectMock}
        />,
      );

      expect(screen.getByText("Alice Chen")).toBeTruthy();
      expect(screen.getByTestId("badge-status-sub_review_1").textContent).toBe("Needs Review");

      fireEvent.click(screen.getByTestId("submission-card-sub_review_1"));
      expect(onSelectMock).toHaveBeenCalledWith("sub_review_1");
    });
  });

  describe("Integrated SubmissionGradingReview", () => {
    it("mounts workspace and coordinates grading", async () => {
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue([dummySubmission as any]);
      const onCloseMock = vi.fn();
      await act(async () => {
        render(
          <SubmissionGradingReview
            sessionId="sess_1"
            onClose={onCloseMock}
          />,
        );
      });

      expect(screen.getByTestId("submission-grading-review")).toBeTruthy();
      expect(screen.getByTestId("grading-review-header")).toBeTruthy();
      expect(screen.getByTestId("submission-list-sidebar")).toBeTruthy();
      expect(screen.getByTestId("teacher-feedback-toolbar")).toBeTruthy();
      expect(screen.getByTestId("rubric-grading-form")).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-close-grading"));
      expect(onCloseMock).toHaveBeenCalled();
    });

    it("saves grade using FALLBACK_CRITERIA when activity rubric is absent (does not collapse to 0)", async () => {
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue([dummySubmission as any]);
      const gradeSpy = vi.spyOn(submissionApi, "gradeSubmission").mockResolvedValue({
        ...dummySubmission,
        grade: 100,
        status: "graded",
      } as any);

      await act(async () => {
        render(
          <SubmissionGradingReview
            sessionId="sess_1"
            initialSubmissionId="sub_review_1"
            onClose={vi.fn()}
          />,
        );
      });

      await waitFor(() => {
        expect(screen.getAllByText("Alice Chen").length).toBeGreaterThan(0);
      });

      // Click save grade
      const saveBtn = screen.getByTestId("btn-save-grade");
      await act(async () => {
        fireEvent.click(saveBtn);
      });

      await waitFor(() => {
        expect(gradeSpy).toHaveBeenCalledWith(
          "sub_review_1",
          expect.objectContaining({
            grade: 100, // Total score from FALLBACK_CRITERIA (40 + 40 + 20)
          }),
          undefined,
        );
      });
    });

    it("inserts stamp and includes it in teacherAnnotationElements on grade save", async () => {
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue([dummySubmission as any]);
      const gradeSpy = vi.spyOn(submissionApi, "gradeSubmission").mockResolvedValue({
        ...dummySubmission,
        grade: 100,
        status: "graded",
      } as any);

      await act(async () => {
        render(
          <SubmissionGradingReview
            sessionId="sess_1"
            initialSubmissionId="sub_review_1"
            onClose={vi.fn()}
          />,
        );
      });

      await waitFor(() => {
        expect(screen.getAllByText("Alice Chen").length).toBeGreaterThan(0);
      });

      // Insert stamp
      const stampBtn = screen.getByTestId("stamp-btn-correct");
      await act(async () => {
        fireEvent.click(stampBtn);
      });

      // Save grade
      const saveBtn = screen.getByTestId("btn-save-grade");
      await act(async () => {
        fireEvent.click(saveBtn);
      });

      await waitFor(() => {
        expect(gradeSpy).toHaveBeenCalledWith(
          "sub_review_1",
          expect.objectContaining({
            teacherAnnotationElements: expect.arrayContaining([
              expect.objectContaining({
                customData: expect.objectContaining({
                  feedbackElement: true,
                  feedbackType: "praise",
                }),
              }),
            ]),
          }),
          undefined,
        );
      });
    });
  });
});
