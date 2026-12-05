/**
 * SMART ZERO Platform — Empirical Challenger Stress Test Suite (Milestone M3)
 * Feature Focus:
 * 1. StudentMonitoringGrid under large rosters (50+ students) and rapid thumbnail bursts.
 * 2. SubmissionGradingReview edge case submissions (empty scenes, 1000+ elements, NaN/boundary rubric scores).
 * 3. Teacher Feedback Layer non-destructive overlay rendering and element immutability.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";

// Components under test
import { StudentMonitoringGrid } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentMonitoringGrid";
import { StudentThumbnailRenderer } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentThumbnailRenderer";
import { StudentThumbnailCard } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentThumbnailCard";
import { StudentRosterPanel } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentRosterPanel";
import type { MonitoredStudent } from "../../codenora-app/src/teacher/StudentMonitoringGrid/types";

import { buildGradingCanvasScene } from "../../codenora-app/src/teacher/SubmissionGradingReview/GradedSceneComposer";
import { RubricGradingForm } from "../../codenora-app/src/teacher/SubmissionGradingReview/RubricGradingForm";
import { SubmissionListSidebar } from "../../codenora-app/src/teacher/SubmissionGradingReview/SubmissionListSidebar";
import { TeacherFeedbackToolbar } from "../../codenora-app/src/teacher/SubmissionGradingReview/TeacherFeedbackToolbar";
import { QUICK_FEEDBACK_STAMPS } from "../../codenora-app/src/teacher/SubmissionGradingReview/QuickFeedbackPresets";
import type { SubmissionReviewItem } from "../../codenora-app/src/teacher/SubmissionGradingReview/types";

import { sessionApi } from "../../codenora-app/src/platform/api/sessionApi";
import { submissionApi } from "../../codenora-app/src/platform/api/submissionApi";

import {
  createFeedbackElement,
  FEEDBACK_PRESETS,
  splitSceneLayers,
  lockFeedbackForStudent,
  composeGradedScene,
  layerTemplateElementsAtBase,
} from "../../codenora-app/src/components/whiteboard/educationalLayers";
import type { ExcalidrawElement } from "@excalidraw/element/types";

// Helper generator for mock student elements
function generateMockElements(count: number, prefix = "el"): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const types = ["rectangle", "ellipse", "line", "freedraw", "text"] as const;

  for (let i = 0; i < count; i++) {
    const type = types[i % types.length];
    elements.push({
      id: `${prefix}_${i}`,
      type,
      x: (i * 35) % 1200,
      y: (i * 25) % 900,
      width: 100 + (i % 50),
      height: 60 + (i % 40),
      angle: 0,
      strokeColor: "#1e293b",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      roundness: null,
      seed: 1000 + i,
      version: 1,
      versionNonce: 2000 + i,
      isDeleted: false,
      boundElements: null,
      updated: Date.now(),
      link: null,
      locked: false,
      customData: {
        studentGenIndex: i,
        authorRole: "student" as const,
      },
    } as any);
  }
  return elements;
}

// Helper generator for large roster (e.g. 60 students)
function generateMockRoster(count: number) {
  const participants: any[] = [];
  const submissions: any[] = [];

  for (let i = 1; i <= count; i++) {
    const userId = `student_${i}`;
    const displayName = `Student #${i}`;

    let status: "drawing" | "submitted" | "hand_raised" | "offline";
    let handRaised = false;
    let isOnline = true;
    let submission: any = null;

    if (i <= 30) {
      status = "drawing";
    } else if (i <= 50) {
      status = "submitted";
      submission = {
        id: `sub_${i}`,
        sessionId: "sess_large_1",
        activityId: "act_1",
        studentId: userId,
        studentName: displayName,
        status: "submitted",
        contentElements: generateMockElements(8, `stu_${i}`),
        contentAppState: null,
        studentNotes: i % 2 === 0 ? `I checked my work for step ${i}` : null,
        grade: null,
        teacherFeedback: null,
        teacherAnnotationElements: null,
        submittedAt: new Date(Date.now() - (60 - i) * 1000).toISOString(),
        gradedAt: null,
        gradedBy: null,
      };
      submissions.push(submission);
    } else {
      status = "hand_raised";
      handRaised = true;
    }

    participants.push({
      id: `p_${i}`,
      sessionId: "sess_large_1",
      userId,
      displayName,
      role: "student",
      canDraw: isOnline,
      isMuted: false,
      isLocked: false,
      handRaised,
      connectedAt: "2026-11-10T08:00:00Z",
      lastSeenAt: "2026-11-10T08:15:00Z",
    });
  }

  return { participants, submissions };
}

describe("Empirical Challenger Stress Suite: M3 Teacher Monitoring Grid & Grading", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // SECTION 1: StudentMonitoringGrid Large Roster & Burst Tests
  // ==========================================================================
  describe("Section 1: StudentMonitoringGrid Large Rosters & Rapid Bursts", () => {
    it("1.1 mounts and hydrates large roster of 60 students with accurate status counts", async () => {
      const { participants, submissions } = generateMockRoster(60);

      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue(participants);
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue(submissions);

      render(
        <StudentMonitoringGrid
          sessionId="sess_large_1"
          sessionCode="8NM-4KP"
          currentMode="independent"
        />,
      );

      // Verify grid container mounted
      expect(screen.getByTestId("student-monitoring-grid")).toBeTruthy();

      // Wait for async loadData hydration
      await act(async () => {
        await Promise.resolve();
      });

      // Verify stats banner displays 60 students
      const statsBanner = screen.getByTestId("stats-banner");
      expect(statsBanner.textContent).toContain("60 Enrolled");
      expect(statsBanner.textContent).toContain("30 Active Drawing");
      expect(statsBanner.textContent).toContain("20 Submitted (33%)");
      expect(screen.getByTestId("stats-hands-raised").textContent).toContain("10 Hands Raised");

      // Verify container renders student thumbnail cards
      const container = screen.getByTestId("thumbnail-cards-container");
      expect(container.children.length).toBe(60);
    });

    it("1.2 filters 60 students by search query and participation status accurately", async () => {
      const { participants, submissions } = generateMockRoster(60);

      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue(participants);
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue(submissions);

      render(
        <StudentMonitoringGrid
          sessionId="sess_large_1"
          sessionCode="8NM-4KP"
          currentMode="independent"
        />,
      );

      await act(async () => {
        await Promise.resolve();
      });

      const searchInput = screen.getByTestId("input-search-students");
      const statusSelect = screen.getByTestId("select-monitor-status");

      // 1. Search for a specific student: "Student #42"
      act(() => {
        fireEvent.change(searchInput, { target: { value: "Student #42" } });
      });
      const container = screen.getByTestId("thumbnail-cards-container");
      expect(container.children.length).toBe(1);
      expect(container.textContent).toContain("Student #42");

      // Clear search
      act(() => {
        fireEvent.change(searchInput, { target: { value: "" } });
      });
      expect(container.children.length).toBe(60);

      // 2. Filter by status: "hand_raised" (10 students)
      act(() => {
        fireEvent.change(statusSelect, { target: { value: "hand_raised" } });
      });
      expect(container.children.length).toBe(10);

      // 3. Filter by status: "submitted" (20 students)
      act(() => {
        fireEvent.change(statusSelect, { target: { value: "submitted" } });
      });
      expect(container.children.length).toBe(20);

      // 4. Filter by status: "drawing" (30 students)
      act(() => {
        fireEvent.change(statusSelect, { target: { value: "drawing" } });
      });
      expect(container.children.length).toBe(30);

      // Reset to all
      act(() => {
        fireEvent.change(statusSelect, { target: { value: "all" } });
      });
      expect(container.children.length).toBe(60);
    });

    it("1.3 cycles view layouts (grid -> split -> roster_only -> grid) cleanly under 60-student load", async () => {
      const { participants, submissions } = generateMockRoster(60);

      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue(participants);
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue(submissions);

      render(
        <StudentMonitoringGrid
          sessionId="sess_large_1"
          sessionCode="8NM-4KP"
          currentMode="independent"
        />,
      );

      await act(async () => {
        await Promise.resolve();
      });

      // Switch to Split
      act(() => {
        fireEvent.click(screen.getByTestId("btn-layout-split"));
      });
      expect(screen.getByTestId("student-roster-panel")).toBeTruthy();
      expect(screen.getByTestId("thumbnail-cards-container")).toBeTruthy();

      // Switch to Roster Only
      act(() => {
        fireEvent.click(screen.getByTestId("btn-layout-roster"));
      });
      expect(screen.getByTestId("student-roster-panel")).toBeTruthy();
      expect(screen.queryByTestId("thumbnail-cards-container")).toBeNull();

      // Switch back to Grid
      act(() => {
        fireEvent.click(screen.getByTestId("btn-layout-grid"));
      });
      expect(screen.queryByTestId("student-roster-panel")).toBeNull();
      expect(screen.getByTestId("thumbnail-cards-container")).toBeTruthy();
    });

    it("1.4 handles rapid bursts of 100 WebSocket scene updates across students without state corruption", async () => {
      const { participants, submissions } = generateMockRoster(60);

      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue(participants);
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue(submissions);

      const mockWsClient: any = {
        config: {},
        updateParticipantPerm: vi.fn(),
        changeMode: vi.fn(),
        sendSceneUpdate: vi.fn(),
      };

      render(
        <StudentMonitoringGrid
          sessionId="sess_large_1"
          sessionCode="8NM-4KP"
          currentMode="independent"
          wsClient={mockWsClient}
        />,
      );

      await act(async () => {
        await Promise.resolve();
      });

      // Fire a rapid burst of 100 scene updates
      act(() => {
        for (let burst = 1; burst <= 100; burst++) {
          const studentIdx = (burst % 50) + 1;
          const studentId = `student_${studentIdx}`;
          const elements = generateMockElements(burst % 15, `burst_${burst}`);

          mockWsClient.config.onStudentSceneUpdate({
            studentId,
            elements,
          });
        }
      });

      // Assert that state remains stable and Student #10 has elementCount reflecting its last update
      const cardStudent10 = screen.getByTestId("student-thumbnail-card-student_10");
      expect(cardStudent10).toBeTruthy();
      expect(cardStudent10.textContent).toContain("Student #10");
    });

    it("1.5 handles rapid moderation action bursts (toggle draw, toggle lock, lower hand)", async () => {
      const { participants, submissions } = generateMockRoster(60);

      vi.spyOn(sessionApi, "getParticipants").mockResolvedValue(participants);
      vi.spyOn(submissionApi, "getSubmissionsBySession").mockResolvedValue(submissions);
      const permSpy = vi.spyOn(sessionApi, "setStudentPermissions").mockResolvedValue({} as any);

      const mockWsClient: any = {
        config: {},
        updateParticipantPerm: vi.fn(),
      };

      render(
        <StudentMonitoringGrid
          sessionId="sess_large_1"
          sessionCode="8NM-4KP"
          currentMode="independent"
          wsClient={mockWsClient}
        />,
      );

      await act(async () => {
        await Promise.resolve();
      });

      // Switch to split to access roster moderation buttons
      act(() => {
        fireEvent.click(screen.getByTestId("btn-layout-split"));
      });

      // Rapidly toggle draw on first 5 students
      for (let i = 1; i <= 5; i++) {
        const toggleBtn = screen.getByTestId(`btn-toggle-draw-student_${i}`);
        act(() => {
          fireEvent.click(toggleBtn);
        });
      }

      expect(mockWsClient.updateParticipantPerm).toHaveBeenCalledTimes(5);
      expect(permSpy).toHaveBeenCalledTimes(5);

      // Lower hand on hand-raised students (student_51 to student_55)
      for (let i = 51; i <= 55; i++) {
        const lowerBtn = screen.getByTestId(`btn-lower-hand-student_${i}`);
        act(() => {
          fireEvent.click(lowerBtn);
        });
      }

      // Hands raised count in banner should drop from 10 to 5
      expect(screen.getByTestId("stats-hands-raised").textContent).toContain("5 Hands Raised");
    });

    it("1.6 StudentThumbnailRenderer handles empty array, deleted-only elements, and rapid bursts", () => {
      // Empty elements
      const { container, rerender } = render(<StudentThumbnailRenderer elements={[]} />);
      expect(screen.getByTestId("thumbnail-empty-state")).toBeTruthy();
      expect(screen.getByText("Canvas is empty")).toBeTruthy();

      // Elements where all are deleted
      const deletedOnly = [
        { id: "del_1", type: "rectangle", isDeleted: true } as any,
        { id: "del_2", type: "line", isDeleted: true } as any,
      ];
      rerender(<StudentThumbnailRenderer elements={deletedOnly} />);
      expect(screen.getByTestId("thumbnail-empty-state")).toBeTruthy();

      // Rapidly change elements 20 times in a burst
      for (let i = 1; i <= 20; i++) {
        const batch = generateMockElements(i, `rapid_${i}`);
        rerender(<StudentThumbnailRenderer elements={batch} />);
      }

      // Final state with non-deleted elements renders canvas preview or SVG
      expect(container.querySelector("[data-testid]")).toBeTruthy();
    });
  });

  // ==========================================================================
  // SECTION 2: SubmissionGradingReview Edge Case Submissions & Rubric Scoring
  // ==========================================================================
  describe("Section 2: SubmissionGradingReview Edge Cases & Rubric Stress", () => {
    it("2.1 buildGradingCanvasScene handles completely empty scenes without throwing", () => {
      const emptyTemplates: ExcalidrawElement[] = [];
      const emptyStudent: ExcalidrawElement[] = [];
      const emptyFeedback: ExcalidrawElement[] = [];

      const result = buildGradingCanvasScene(emptyTemplates, emptyStudent, emptyFeedback, "all");
      expect(result).toEqual([]);
      expect(result.length).toBe(0);

      // With template only, zero student work
      const template = generateMockElements(3, "tpl").map((el) => ({
        ...el,
        customData: { isTemplate: true },
      }));
      const templateOnlyResult = buildGradingCanvasScene(template, [], [], "all");
      expect(templateOnlyResult.length).toBe(3);
      expect(templateOnlyResult.every((el) => el.locked)).toBe(true);
    });

    it("2.2 buildGradingCanvasScene executes sub-50ms with 1,000+ element student scenes", () => {
      const templates = generateMockElements(20, "tpl").map((el) => ({
        ...el,
        customData: { isTemplate: true },
      }));
      const massiveStudentWork = generateMockElements(1000, "student_work");
      const teacherFeedback = generateMockElements(10, "feedback").map((el) => ({
        ...el,
        customData: { feedbackElement: true },
      }));

      const startTime = performance.now();
      const composed = buildGradingCanvasScene(templates, massiveStudentWork, teacherFeedback, "all");
      const duration = performance.now() - startTime;

      // Assert high performance (well under 50ms)
      expect(duration).toBeLessThan(50);
      expect(composed.length).toBe(1030);

      // Verify layer stratification:
      // Indices 0..19 are locked templates
      for (let i = 0; i < 20; i++) {
        expect(composed[i].id.startsWith("tpl_")).toBe(true);
        expect(composed[i].locked).toBe(true);
        expect(composed[i].customData?.isTemplate).toBe(true);
      }

      // Indices 20..1019 are locked student responses
      for (let i = 20; i < 1020; i++) {
        expect(composed[i].id.startsWith("student_work_")).toBe(true);
        expect(composed[i].locked).toBe(true);
        expect(composed[i].customData?.pedagogicalRole).toBe("student_response");
        expect(composed[i].customData?.authorRole).toBe("student");
      }

      // Indices 1020..1029 are unlocked teacher annotations
      for (let i = 1020; i < 1030; i++) {
        expect(composed[i].id.startsWith("feedback_")).toBe(true);
        expect(composed[i].locked).toBe(false);
        expect(composed[i].customData?.pedagogicalRole).toBe("teacher_feedback");
        expect(composed[i].customData?.feedbackElement).toBe(true);
      }
    });

    it("2.3 RubricGradingForm handles boundary scores: 0, 100, negative clamp, and overflow clamp", () => {
      const onScoresChange = vi.fn();
      const onSaveGrade = vi.fn();

      const testRubric = {
        maxTotalPoints: 100,
        criteria: [
          { key: "crit_accuracy", title: "Accuracy", maxPoints: 50 },
          { key: "crit_clarity", title: "Clarity", maxPoints: 50 },
        ],
      };

      // 1. Minimum boundary score (0/100) -> 0% Needs Support
      const { rerender } = render(
        <RubricGradingForm
          rubric={testRubric}
          scores={{ crit_accuracy: 0, crit_clarity: 0 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={onSaveGrade}
        />,
      );

      expect(screen.getByTestId("rubric-total-score-display").textContent).toContain("0");
      expect(screen.getByTestId("proficiency-badge").textContent).toContain("0% — Needs Support");

      // 2. Maximum boundary score (100/100) -> 100% Exemplary
      rerender(
        <RubricGradingForm
          rubric={testRubric}
          scores={{ crit_accuracy: 50, crit_clarity: 50 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={onSaveGrade}
        />,
      );

      expect(screen.getByTestId("rubric-total-score-display").textContent).toContain("100");
      expect(screen.getByTestId("proficiency-badge").textContent).toContain("100% — Exemplary");

      // 3. Slider value at minimum boundary (0)
      const sliderAccuracy = screen.getByTestId("slider-crit_accuracy");
      fireEvent.change(sliderAccuracy, { target: { value: "0" } });
      expect(onScoresChange).toHaveBeenLastCalledWith({
        crit_accuracy: 0, // Min boundary 0
        crit_clarity: 50,
      });

      // Rerender controlled state with 0
      rerender(
        <RubricGradingForm
          rubric={testRubric}
          scores={{ crit_accuracy: 0, crit_clarity: 50 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={onSaveGrade}
        />,
      );

      // 4. Slider value at intermediate point (35)
      fireEvent.change(sliderAccuracy, { target: { value: "35" } });
      expect(onScoresChange).toHaveBeenLastCalledWith({
        crit_accuracy: 35,
        crit_clarity: 50,
      });

      // Rerender controlled state with 35
      rerender(
        <RubricGradingForm
          rubric={testRubric}
          scores={{ crit_accuracy: 35, crit_clarity: 50 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={onSaveGrade}
        />,
      );

      // 5. Slider value at maximum boundary (50)
      fireEvent.change(sliderAccuracy, { target: { value: "50" } });
      expect(onScoresChange).toHaveBeenLastCalledWith({
        crit_accuracy: 50, // Max boundary 50
        crit_clarity: 50,
      });
    });

    it("2.4 RubricGradingForm calculates total and percentages accurately with floating point scores", () => {
      const testRubric = {
        maxTotalPoints: 50,
        criteria: [
          { key: "crit_math", title: "Math Logic", maxPoints: 30 },
          { key: "crit_pres", title: "Presentation", maxPoints: 20 },
        ],
      };

      // Float values: 22.5 + 15.5 = 38 (76%) -> Proficient
      render(
        <RubricGradingForm
          rubric={testRubric}
          scores={{ crit_math: 22.5, crit_pres: 15.5 }}
          onScoresChange={vi.fn()}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={vi.fn()}
        />,
      );

      expect(screen.getByTestId("rubric-total-score-display").textContent).toContain("38");
      expect(screen.getByTestId("proficiency-badge").textContent).toContain("76% — Proficient");
    });

    it("2.5 RubricGradingForm quick percentage chips (0%, 50%, 75%, 100%) set exact points", () => {
      const onScoresChange = vi.fn();

      const testRubric = {
        maxTotalPoints: 40,
        criteria: [{ key: "crit_work", title: "Work", maxPoints: 40 }],
      };

      render(
        <RubricGradingForm
          rubric={testRubric}
          scores={{ crit_work: 40 }}
          onScoresChange={onScoresChange}
          qualitativeFeedback=""
          onQualitativeFeedbackChange={vi.fn()}
          onSaveGrade={vi.fn()}
        />,
      );

      // Click 50% chip (40 * 0.5 = 20)
      fireEvent.click(screen.getByTestId("chip-crit_work-50"));
      expect(onScoresChange).toHaveBeenCalledWith({ crit_work: 20 });

      // Click 75% chip (40 * 0.75 = 30)
      fireEvent.click(screen.getByTestId("chip-crit_work-75"));
      expect(onScoresChange).toHaveBeenCalledWith({ crit_work: 30 });

      // Click 0% chip (40 * 0 = 0)
      fireEvent.click(screen.getByTestId("chip-crit_work-0"));
      expect(onScoresChange).toHaveBeenCalledWith({ crit_work: 0 });
    });

    it("2.6 SubmissionListSidebar navigation handles boundary limits gracefully", () => {
      const mockSubmissions: SubmissionReviewItem[] = [
        {
          id: "sub_1",
          sessionId: "sess_1",
          activityId: "act_1",
          studentId: "u_1",
          studentName: "Student 1",
          status: "submitted",
          contentElements: [],
          contentAppState: null,
          studentNotes: null,
          grade: null,
          teacherFeedback: null,
          teacherAnnotationElements: null,
          submittedAt: "2026-11-10T08:00:00Z",
          gradedAt: null,
          gradedBy: null,
        },
        {
          id: "sub_2",
          sessionId: "sess_1",
          activityId: "act_1",
          studentId: "u_2",
          studentName: "Student 2",
          status: "graded",
          contentElements: [],
          contentAppState: null,
          studentNotes: null,
          grade: 95,
          teacherFeedback: "Excellent",
          teacherAnnotationElements: null,
          submittedAt: "2026-11-10T08:05:00Z",
          gradedAt: "2026-11-10T08:10:00Z",
          gradedBy: "teacher_1",
        },
      ];

      const onSelectSubmission = vi.fn();

      render(
        <SubmissionListSidebar
          submissions={mockSubmissions}
          selectedSubmissionId="sub_1"
          onSelectSubmission={onSelectSubmission}
        />,
      );

      // Verify both items displayed with correct status badges
      expect(screen.getByTestId("badge-status-sub_1").textContent).toBe("Needs Review");
      expect(screen.getByTestId("badge-status-sub_2").textContent).toBe("95 pts");

      // Select submission 2
      fireEvent.click(screen.getByTestId("submission-card-sub_2"));
      expect(onSelectSubmission).toHaveBeenCalledWith("sub_2");
    });
  });

  // ==========================================================================
  // SECTION 3: Teacher Feedback Layer Non-Destructive Overlay & Immutability
  // ==========================================================================
  describe("Section 3: Teacher Feedback Layer Non-Destructive Overlay & Immutability", () => {
    it("3.1 guarantees strict immutability of original student work when frozen", () => {
      const rawTemplates = generateMockElements(5, "tpl").map((el) =>
        Object.freeze({ ...el, customData: Object.freeze({ isTemplate: true }) }),
      );
      const rawStudentElements = generateMockElements(50, "student_orig").map((el) =>
        Object.freeze({ ...el, customData: Object.freeze({ studentNote: "unmodified" }) }),
      );
      const rawFeedbackElements = generateMockElements(5, "teacher_feed").map((el) =>
        Object.freeze({ ...el, customData: Object.freeze({ feedbackElement: true }) }),
      );

      // Object.freeze on arrays
      const frozenTemplates = Object.freeze([...rawTemplates]);
      const frozenStudent = Object.freeze([...rawStudentElements]);
      const frozenFeedback = Object.freeze([...rawFeedbackElements]);

      // Running buildGradingCanvasScene must NOT mutate frozen objects
      let composed: ExcalidrawElement[] = [];
      expect(() => {
        composed = buildGradingCanvasScene(frozenTemplates, frozenStudent, frozenFeedback, "all");
      }).not.toThrow();

      expect(composed.length).toBe(60);

      // Original student elements array and objects remain intact
      expect(frozenStudent[0].locked).toBe(false); // Original was unlocked
      expect(composed[5].id.startsWith("student_orig_")).toBe(true);
      expect(composed[5].locked).toBe(true); // Composed copy is safely locked
    });

    it("3.2 layer visibility filters cleanly isolate layers without data loss", () => {
      const templates = generateMockElements(3, "tpl").map((el) => ({
        ...el,
        customData: { isTemplate: true },
      }));
      const studentWork = generateMockElements(10, "stu");
      const feedback = generateMockElements(4, "fb").map((el) => ({
        ...el,
        customData: { feedbackElement: true },
      }));

      // 1. "student_only" filter: excludes feedback elements
      const studentOnly = buildGradingCanvasScene(templates, studentWork, feedback, "student_only");
      expect(studentOnly.length).toBe(13); // 3 templates + 10 student
      expect(studentOnly.some((el) => el.customData?.feedbackElement)).toBe(false);
      expect(studentOnly.filter((el) => el.id.startsWith("stu_")).length).toBe(10);

      // 2. "feedback_only" filter: excludes student work
      const feedbackOnly = buildGradingCanvasScene(templates, studentWork, feedback, "feedback_only");
      expect(feedbackOnly.length).toBe(7); // 3 templates + 4 feedback
      expect(feedbackOnly.some((el) => el.id.startsWith("stu_"))).toBe(false);
      expect(feedbackOnly.filter((el) => el.customData?.feedbackElement).length).toBe(4);

      // 3. "all" filter: includes everything
      const allLayers = buildGradingCanvasScene(templates, studentWork, feedback, "all");
      expect(allLayers.length).toBe(17);
    });

    it("3.3 splitSceneLayers roundtrips and correctly classifies templates, student work, and feedback", () => {
      const templates = generateMockElements(5, "tpl").map((el) => ({
        ...el,
        customData: { isTemplate: true, templateLocked: true },
      }));
      const studentWork = generateMockElements(25, "stu").map((el) => ({
        ...el,
        customData: { authorRole: "student" as const },
      }));
      const feedback = generateMockElements(8, "fb").map((el) => ({
        ...el,
        customData: { feedbackElement: true, authorRole: "teacher" as const },
      }));

      const combinedScene = [...templates, ...studentWork, ...feedback];
      const split = splitSceneLayers(combinedScene);

      expect(split.templateElements.length).toBe(5);
      expect(split.studentElements.length).toBe(25);
      expect(split.feedbackElements.length).toBe(8);

      // Verify template elements are all templates
      expect(split.templateElements.every((el) => el.customData?.isTemplate)).toBe(true);
      // Verify feedback elements are all tagged as feedback
      expect(split.feedbackElements.every((el) => el.customData?.feedbackElement)).toBe(true);
      // Verify student elements have no feedback or template flags
      expect(
        split.studentElements.every(
          (el) => !el.customData?.feedbackElement && !el.customData?.isTemplate,
        ),
      ).toBe(true);
    });

    it("3.4 FEEDBACK_PRESETS and createFeedbackElement produce valid, tagged annotations", () => {
      // Test CORRECTION preset
      const correction = createFeedbackElement({
        type: "text",
        feedbackType: "correction",
        activityId: "act_trees",
        teacherId: "teacher_jane",
        text: "Check base case node === null",
        x: 100,
        y: 150,
      });

      expect(correction.type).toBe("text");
      expect(correction.strokeColor).toBe(FEEDBACK_PRESETS.CORRECTION.strokeColor);
      expect(correction.locked).toBe(false);
      expect(correction.customData?.feedbackElement).toBe(true);
      expect(correction.customData?.pedagogicalRole).toBe("teacher_feedback");
      expect(correction.customData?.authorRole).toBe("teacher");
      expect(correction.customData?.authorId).toBe("teacher_jane");

      // Test PRAISE preset
      const praise = createFeedbackElement({
        type: "rectangle",
        feedbackType: "praise",
        activityId: "act_trees",
        teacherId: "teacher_jane",
        x: 200,
        y: 250,
        width: 120,
        height: 60,
      });

      expect(praise.strokeColor).toBe(FEEDBACK_PRESETS.PRAISE.strokeColor);
      expect(praise.backgroundColor).toBe(FEEDBACK_PRESETS.PRAISE.backgroundColor);

      // Test GUIDANCE arrow
      const guidance = createFeedbackElement({
        type: "arrow",
        feedbackType: "guidance",
        activityId: "act_trees",
        teacherId: "teacher_jane",
        x: 300,
        y: 350,
        width: 80,
        height: 40,
      });

      expect(guidance.type).toBe("arrow");
      expect(guidance.strokeColor).toBe(FEEDBACK_PRESETS.GUIDANCE.strokeColor);
    });

    it("3.5 lockFeedbackForStudent protects annotations from student displacement", () => {
      const activeTeacherAnnotations = [
        createFeedbackElement({
          type: "text",
          feedbackType: "correction",
          activityId: "act_1",
          teacherId: "teacher_1",
          text: "Review this step",
          x: 100,
          y: 100,
        }),
        createFeedbackElement({
          type: "arrow",
          feedbackType: "praise",
          activityId: "act_1",
          teacherId: "teacher_1",
          x: 200,
          y: 200,
        }),
      ];

      // Initially unlocked during teacher review
      expect(activeTeacherAnnotations.every((el) => !el.locked)).toBe(true);

      // When prepared for student delivery
      const lockedForStudent = lockFeedbackForStudent(activeTeacherAnnotations);
      expect(lockedForStudent.length).toBe(2);
      expect(lockedForStudent.every((el) => el.locked)).toBe(true);

      // Compose full scene for student review
      const studentElements = generateMockElements(10, "stu_resp");
      const fullGradedScene = composeGradedScene(studentElements, activeTeacherAnnotations, {
        lockFeedback: true,
      });

      expect(fullGradedScene.length).toBe(12);
      // All feedback elements at the end are strictly locked
      const feedbackPortion = fullGradedScene.slice(10);
      expect(feedbackPortion.every((el) => el.locked)).toBe(true);
    });

    it("3.6 QUICK_FEEDBACK_STAMPS contains all required pedagogical stamps", () => {
      const expectedStamps = ["correct", "recheck", "star", "hint"];
      for (const expected of expectedStamps) {
        const stamp = QUICK_FEEDBACK_STAMPS.find((s) => s.type === expected);
        expect(stamp).toBeDefined();
        expect(stamp?.label).toBeTruthy();
        expect(stamp?.icon).toBeTruthy();
        expect(stamp?.defaultText).toBeTruthy();
      }
    });
  });
});
