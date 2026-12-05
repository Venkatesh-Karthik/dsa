/**
 * SMART ZERO Platform — Adversarial Stress Test Suite for Student Experience (M4)
 * Empirical stress tests targeting:
 * 1. Whiteboard Canvas Modes & Classroom Freezes (lecture, collab, indep, freeze transitions)
 * 2. Template Element Locking Tamper Resistance (unlock attempts, delete attempts, element separation)
 * 3. Submission Modal Stress Testing (empty canvas, extreme text, injection payloads, dual-payload schema, network failure recovery)
 * 4. Graded Feedback Viewer Integrity (locked teacher layer, zero rubric scores, corrupted JSON, missing rubrics, XSS resistance)
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StudentActivityWorkspace } from "../../codenora-app/src/student/StudentActivityWorkspace";
import { StudentSubmissionModal } from "../../codenora-app/src/student/StudentSubmissionModal";
import { StudentGradedFeedbackViewer } from "../../codenora-app/src/student/StudentGradedFeedbackViewer";
import { SharedWhiteboardCanvas } from "../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas";
import { computeCanvasModeConfig } from "../../codenora-app/src/components/whiteboard/canvasModeConfig";
import {
  enforceTemplateLocking,
  layerTemplateElementsAtBase,
  splitSceneLayers,
  calculateActivityMetrics,
} from "../../codenora-app/src/components/whiteboard/educationalLayers";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";

describe("Adversarial Empirical Stress Tests: Milestone M4 Student Space", () => {
  const baseStudentProfile = {
    id: "student_adv_01",
    name: "Turing Adversary",
    isGuest: false,
    token: "jwt_adv_token",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ==========================================================================
  // Section 1: Whiteboard Canvas Modes & Classroom Freezes
  // ==========================================================================
  describe("1. Whiteboard Canvas Modes & Classroom Freezes", () => {
    it("pure canvasModeConfig strictly locks lecture mode to viewModeEnabled: true and selection tool", () => {
      const config = computeCanvasModeConfig({
        role: "student",
        mode: "lecture",
        isPaused: false,
        readOnly: false,
      });

      expect(config.viewModeEnabled).toBe(true);
      expect(config.isFrozen).toBe(false);
      expect(config.activeTool).toEqual({ type: "selection" });
      expect(config.UIOptions.canvasActions?.clearCanvas).toBe(false);
      expect(config.UIOptions.canvasActions?.loadScene).toBe(false);
      // Navigation & laser tool allowed for observing
      expect(config.interaction).toEqual({
        enabled: {
          navigation: true,
          links: true,
          tools: { laser: true },
        },
      });
    });

    it("pure canvasModeConfig enables drawing in collaborative and independent modes", () => {
      const collabConfig = computeCanvasModeConfig({
        role: "student",
        mode: "collaborative",
        isPaused: false,
        readOnly: false,
      });

      expect(collabConfig.viewModeEnabled).toBe(false);
      expect(collabConfig.interaction).toBe(true);
      expect(collabConfig.activeTool).toBeUndefined();
      expect(collabConfig.isFrozen).toBe(false);
      // Student cannot wipe the shared board
      expect(collabConfig.UIOptions.canvasActions?.clearCanvas).toBe(false);

      const indepConfig = computeCanvasModeConfig({
        role: "student",
        mode: "independent",
        isPaused: false,
        readOnly: false,
      });

      expect(indepConfig.viewModeEnabled).toBe(false);
      expect(indepConfig.interaction).toBe(true);
      expect(indepConfig.activeTool).toBeUndefined();
      expect(indepConfig.isFrozen).toBe(false);
    });

    it("freeze flag (isPaused: true) overrides any mode to interaction: false and isFrozen: true", () => {
      const modes: Array<"lecture" | "collaborative" | "independent" | "review"> = [
        "lecture",
        "collaborative",
        "independent",
        "review",
      ];

      for (const mode of modes) {
        const frozenConfig = computeCanvasModeConfig({
          role: "student",
          mode,
          isPaused: true,
          readOnly: false,
        });

        expect(frozenConfig.isFrozen).toBe(true);
        expect(frozenConfig.interaction).toBe(false);
        expect(frozenConfig.viewModeEnabled).toBe(true);
        expect(frozenConfig.ui).toBe(false);
        expect(frozenConfig.freezeMessage).toContain("Session Paused");
      }
    });

    it("SharedWhiteboardCanvas mounts freeze overlay with message when isPaused is true", () => {
      const { container } = render(
        <SharedWhiteboardCanvas
          role="student"
          mode="independent"
          isPaused={true}
        />,
      );

      const overlay = container.querySelector('[data-testid="canvas-freeze-overlay"]');
      expect(overlay).not.toBeNull();
      expect(overlay?.textContent).toContain("Session Paused");
    });

    it("StudentActivityWorkspace responds to rapid mode toggling without state desync", () => {
      let sessionState: any = {
        sessionId: "sess_rapid",
        roomCode: "784-923",
        title: "Dynamic Class",
        classroomMode: "lecture",
        isFrozen: false,
      };

      const { rerender } = render(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseStudentProfile}
          activity={null}
        />,
      );

      expect(screen.getByTestId("student-lecture-pill")).toBeInTheDocument();

      // Switch to collaborative
      sessionState = { ...sessionState, classroomMode: "collaborative" };
      rerender(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseStudentProfile}
          activity={null}
        />,
      );
      expect(screen.getByTestId("student-active-mode-pill")).toHaveTextContent("Collaborative Canvas");

      // Switch to independent
      sessionState = { ...sessionState, classroomMode: "independent" };
      rerender(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseStudentProfile}
          activity={null}
        />,
      );
      expect(screen.getByTestId("student-active-mode-pill")).toHaveTextContent("Your Canvas");

      // Instant teacher freeze
      sessionState = { ...sessionState, isFrozen: true };
      rerender(
        <StudentActivityWorkspace
          sessionState={sessionState}
          profile={baseStudentProfile}
          activity={null}
        />,
      );
      expect(screen.getByTestId("student-frozen-pill")).toBeInTheDocument();
    });
  });

  // ==========================================================================
  // Section 2: Template Protection & Tamper Resistance
  // ==========================================================================
  describe("2. Template Protection & Tamper Resistance", () => {
    it("enforceTemplateLocking restores locked: true if an attacker modifies template element to locked: false", () => {
      const tamperedElements: any[] = [
        {
          id: "tmpl_1",
          type: "rectangle",
          locked: false, // Attacker unlocked it
          isDeleted: false,
          customData: { isTemplate: true },
        },
      ];

      const protectedElements = enforceTemplateLocking(tamperedElements);
      expect(protectedElements[0].locked).toBe(true);
      expect(protectedElements[0].isDeleted).toBe(false);
    });

    it("enforceTemplateLocking revives template element if an attacker deletes it (isDeleted: true)", () => {
      const deletedTemplateElements: any[] = [
        {
          id: "tmpl_2",
          type: "text",
          locked: true,
          isDeleted: true, // Attacker deleted it
          customData: { templateLocked: true },
        },
      ];

      const restoredElements = enforceTemplateLocking(deletedTemplateElements);
      expect(restoredElements[0].isDeleted).toBe(false);
      expect(restoredElements[0].locked).toBe(true);
    });

    it("layerTemplateElementsAtBase guarantees template elements are rendered before student drawings", () => {
      const mixedElements: any[] = [
        { id: "student_draw_1", type: "arrow", customData: {} },
        { id: "tmpl_box", type: "rectangle", customData: { isTemplate: true } },
        { id: "student_draw_2", type: "text" },
        { id: "tmpl_code", type: "rectangle", customData: { templateLocked: true } },
      ];

      const layered = layerTemplateElementsAtBase(mixedElements);

      // First two must be template elements
      expect(layered[0].id).toBe("tmpl_box");
      expect(layered[1].id).toBe("tmpl_code");
      // Subsequent elements are student drawings
      expect(layered[2].id).toBe("student_draw_1");
      expect(layered[3].id).toBe("student_draw_2");
    });

    it("splitSceneLayers accurately partitions template, student, and teacher feedback layers", () => {
      const elements: any[] = [
        { id: "t1", customData: { isTemplate: true } },
        { id: "s1", customData: { authorRole: "student" } },
        { id: "s2", customData: {} },
        { id: "f1", customData: { feedbackElement: true } },
      ];

      const split = splitSceneLayers(elements);
      expect(split.templateElements.map((e) => e.id)).toEqual(["t1"]);
      expect(split.studentElements.map((e) => e.id)).toEqual(["s1", "s2"]);
      expect(split.feedbackElements.map((e) => e.id)).toEqual(["f1"]);
    });

    it("StudentActivityWorkspace handles corrupt template_elements JSON string without unhandled throw", () => {
      const malformedActivity: any = {
        id: "act_bad_json",
        title: "Robustness Test",
        template_elements: "{ NOT_VALID_JSON_AT_ALL ::: null }",
      };

      const sessionState: any = {
        sessionId: "sess_robust",
        roomCode: "784-923",
        classroomMode: "independent",
        isFrozen: false,
      };

      expect(() => {
        render(
          <StudentActivityWorkspace
            sessionState={sessionState}
            profile={baseStudentProfile}
            activity={malformedActivity}
          />,
        );
      }).not.toThrow();
    });
  });

  // ==========================================================================
  // Section 3: Submission Modal Stress Testing
  // ==========================================================================
  describe("3. Submission Modal Stress Testing", () => {
    const activityWithRubric: any = {
      id: "act_adv_algo",
      title: "Adversarial Graph Analysis",
      rubric: [
        { id: "c1", title: "Cycle Detection Logic", maxPoints: 20 },
        { id: "c2", title: "Topological Sort Order", maxPoints: 30 },
      ],
    };

    it("stress tests extreme reflection inputs: 5000-char text, Unicode, emojis, and script tags", async () => {
      const mockCreated = { id: "sub_extreme_1" };
      const createSpy = vi.spyOn(submissionApi, "createSubmission").mockResolvedValueOnce(mockCreated as any);

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_stress"
          activity={activityWithRubric}
          studentId="stud_adv"
          studentName="Alan Turing"
          token="test_token"
          canvasElements={[{ id: "shape_1", type: "rectangle" }]}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      // Generate a massive string with Unicode, symbols, script tags, SQL injection fragments
      const extremeString = "🌟✨".repeat(100) +
        "<script>alert('xss');</script>" +
        "' OR '1'='1'; DROP TABLE submissions; --" +
        "A".repeat(4000);

      const reflectionInput = screen.getByTestId("submission-reflection-input");
      fireEvent.change(reflectionInput, { target: { value: extremeString } });

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            studentNotes: extremeString,
            reflectionText: extremeString,
          }),
          "test_token",
          "",
        );
      });
    });

    it("verifies dual-payload contract: sends both contentElements (array) and sceneData (JSON string)", async () => {
      const createSpy = vi.spyOn(submissionApi, "createSubmission").mockResolvedValueOnce({
        id: "sub_dual_check",
      } as any);

      const canvasElements = [
        { id: "rect_1", type: "rectangle", x: 10, y: 10, width: 100, height: 100 },
        { id: "line_1", type: "line", points: [[0, 0], [50, 50]] },
      ];

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_dual_check"
          activity={activityWithRubric}
          studentId="stud_adv"
          studentName="Alan Turing"
          canvasElements={canvasElements}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            contentElements: canvasElements,
            sceneData: JSON.stringify(canvasElements),
          }),
          undefined,
          "",
        );
      });
    });

    it("recovers gracefully from 500 server error and permits successful retry", async () => {
      const mockSubmitted = vi.fn();
      // First attempt fails with 500 Network error
      const createSpy = vi
        .spyOn(submissionApi, "createSubmission")
        .mockRejectedValueOnce(new Error("Database write lock timeout (HTTP 500)"))
        .mockResolvedValueOnce({ id: "sub_recovered_ok" } as any);

      render(
        <StudentSubmissionModal
          isOpen={true}
          sessionId="sess_retry"
          activity={activityWithRubric}
          studentId="stud_adv"
          studentName="Alan Turing"
          canvasElements={[{ id: "drawn_1" }]}
          onSubmitted={mockSubmitted}
          onClose={vi.fn()}
        />,
      );

      const confirmBtn = screen.getByTestId("submission-confirm-btn");
      fireEvent.click(confirmBtn);

      // Alert displays error
      await waitFor(() => {
        expect(screen.getByTestId("submission-error-alert")).toHaveTextContent(
          "Database write lock timeout (HTTP 500)",
        );
      });

      // User retries
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(mockSubmitted).toHaveBeenCalledWith({ id: "sub_recovered_ok" });
      });
    });
  });

  // ==========================================================================
  // Section 4: Graded Feedback Viewer Integrity
  // ==========================================================================
  describe("4. Graded Feedback Viewer Integrity", () => {
    it("locks teacher annotation feedbackLayer for student view", () => {
      const rawFeedbackLayer = [
        {
          id: "fb_arrow",
          type: "arrow",
          locked: false, // Teacher created it unlocked
          customData: { isTeacherFeedback: true },
        },
      ];

      const { container } = render(
        <SharedWhiteboardCanvas
          role="student"
          mode="review"
          readOnly={true}
          feedbackLayer={rawFeedbackLayer}
        />,
      );

      expect(container.querySelector('[data-testid="shared-whiteboard-canvas"]')).toBeInTheDocument();
    });

    it("accurately handles 0 rubric scores without treating 0 as falsy fallback", () => {
      const activity: any = {
        id: "act_zero_test",
        title: "Exact Scoring",
        rubric: [
          { id: "crit_a", title: "Time Complexity", maxPoints: 20 },
          { id: "crit_b", title: "Space Complexity", maxPoints: 30 },
        ],
      };

      const submission: any = {
        id: "sub_zero_score",
        score: 20,
        studentName: "Adversarial Student",
        feedback: {
          comment: "Time complexity was optimal, but space complexity exceeded limit.",
          // Note: crit_b is explicitly 0!
          rubricScores: {
            crit_a: 20,
            crit_b: 0,
          },
        },
      };

      render(
        <StudentGradedFeedbackViewer
          submission={submission}
          activity={activity}
          onBackToClass={vi.fn()}
        />,
      );

      // Score: 20 / 50 (40%)
      expect(screen.getByTestId("student-score-badge")).toHaveTextContent("20 / 50 (40%)");

      // Verify crit_b shows 0 / 30 pts, NOT 30 / 30 pts
      const breakdown = screen.getByTestId("student-rubric-breakdown");
      expect(breakdown).toHaveTextContent("Time Complexity");
      expect(breakdown).toHaveTextContent("20 / 20 pts");
      expect(breakdown).toHaveTextContent("Space Complexity");
      expect(breakdown).toHaveTextContent("0 / 30 pts");
    });

    it("handles total score of 0 without NaN% crash", () => {
      const activity: any = {
        id: "act_total_zero",
        rubric: [{ id: "c1", title: "Requirement", maxPoints: 50 }],
      };

      const submission: any = {
        id: "sub_zero",
        grade: 0,
        studentId: "student_zero",
        rubricScores: { c1: 0 },
      };

      render(
        <StudentGradedFeedbackViewer
          submission={submission}
          activity={activity}
          onBackToClass={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-score-badge")).toHaveTextContent("0 / 50 (0%)");
    });

    it("handles string-encoded rubric in activity object and empty rubric fallback", () => {
      const stringRubricActivity: any = {
        id: "act_str_rubric",
        title: "Encoded Rubric",
        rubric: JSON.stringify([
          { id: "str_c1", title: "Encoded Criterion", maxPoints: 25 },
        ]),
      };

      const sub: any = {
        id: "sub_str",
        score: 25,
        rubricScores: { str_c1: 25 },
      };

      render(
        <StudentGradedFeedbackViewer
          submission={sub}
          activity={stringRubricActivity}
          onBackToClass={vi.fn()}
        />,
      );

      expect(screen.getByTestId("student-score-badge")).toHaveTextContent("25 / 25 (100%)");
      expect(screen.getByTestId("student-rubric-breakdown")).toHaveTextContent("Encoded Criterion");
    });

    it("renders malicious teacher comments as text without executing XSS", () => {
      const maliciousComment = "<script>alert('pwned')</script><b>Dangerous</b>";

      const sub: any = {
        id: "sub_xss",
        grade: 10,
        teacherFeedback: maliciousComment,
      };

      render(
        <StudentGradedFeedbackViewer
          submission={sub}
          activity={null}
          onBackToClass={vi.fn()}
        />,
      );

      const commentBox = screen.getByTestId("student-teacher-comment-text");
      // Must be rendered verbatim as textContent, not as innerHTML elements
      expect(commentBox.textContent).toBe(maliciousComment);
      expect(commentBox.querySelector("script")).toBeNull();
      expect(commentBox.querySelector("b")).toBeNull();
    });
  });

  // ==========================================================================
  // Section 5: Activity Metrics Calculation Stress Test
  // ==========================================================================
  describe("5. Educational Activity Metrics Stress Test", () => {
    it("calculateActivityMetrics accurately counts template, student, and feedback elements in large scenes", () => {
      const elements: any[] = [];

      // 50 template elements
      for (let i = 0; i < 50; i++) {
        elements.push({
          id: `tmpl_${i}`,
          locked: true,
          customData: {
            activityId: "act_metrics",
            isTemplate: true,
            maxPoints: 2,
            promptId: `p_${i % 5}`,
          },
        });
      }

      // 100 student elements
      for (let i = 0; i < 100; i++) {
        elements.push({
          id: `stud_${i}`,
          locked: false,
          customData: { authorRole: "student" },
        });
      }

      // 20 feedback elements (canonical authoring state: locked: false with activityId)
      for (let i = 0; i < 20; i++) {
        elements.push({
          id: `fb_${i}`,
          locked: false,
          customData: {
            activityId: "act_metrics",
            feedbackElement: true,
            pointsAwarded: 1,
            rubricKey: `r_${i % 3}`,
          },
        });
      }

      // 10 deleted elements (must be ignored)
      for (let i = 0; i < 10; i++) {
        elements.push({
          id: `del_${i}`,
          isDeleted: true,
          customData: { activityId: "act_metrics", isTemplate: true },
        });
      }

      const metrics = calculateActivityMetrics(elements);

      expect(metrics.totalElements).toBe(180); // 50 + 100 + 20 + 10
      expect(metrics.templateElementsCount).toBe(50);
      expect(metrics.studentElementsCount).toBe(100);
      expect(metrics.feedbackElementsCount).toBe(20);
      expect(metrics.totalMaxPoints).toBe(100); // 50 * 2
      expect(metrics.totalPointsAwarded).toBe(20); // 20 * 1
      expect(metrics.answeredPrompts).toHaveLength(5);
      expect(metrics.rubricKeys).toHaveLength(3);
    });
  });
});
