import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LessonList } from "../../codenora-app/src/teacher/LessonBuilder/LessonList";
import { ActivitySequenceList } from "../../codenora-app/src/teacher/LessonBuilder/ActivitySequenceList";
import { TemplateCanvasAuthoring } from "../../codenora-app/src/teacher/LessonBuilder/TemplateCanvasAuthoring";
import { RubricEditor } from "../../codenora-app/src/teacher/LessonBuilder/RubricEditor";
import { ScaffoldConfigPanel } from "../../codenora-app/src/teacher/LessonBuilder/ScaffoldConfigPanel";
import { ActivityEditor } from "../../codenora-app/src/teacher/LessonBuilder/ActivityEditor";
import { LessonEditor } from "../../codenora-app/src/teacher/LessonBuilder/LessonEditor";
import type {
  LessonRecord,
  LessonWithActivities,
  LessonActivityRecord,
  ActivityRubric,
} from "../../codenora-app/src/teacher/LessonBuilder/types";

describe("Feature F-21: Lesson & Activity Builder UI Test Suite", () => {
  const dummyLessons: LessonRecord[] = [
    {
      id: "les_1",
      creator_id: "teacher_1",
      title: "Binary Trees & BST",
      subject: "Computer Science",
      description: "Learn recursive binary search tree traversals.",
      status: "published",
      metadata: "{}",
      created_at: "2026-11-10",
      updated_at: "2026-11-10",
    },
    {
      id: "les_2",
      creator_id: "teacher_1",
      title: "Coordinate Geometry Proofs",
      subject: "Mathematics",
      description: "Cartesian plane proofs and slopes.",
      status: "draft",
      metadata: "{}",
      created_at: "2026-11-10",
      updated_at: "2026-11-10",
    },
  ];

  describe("LessonList", () => {
    it("renders catalog of lessons with titles, subjects, and status badges", () => {
      render(
        <LessonList
          lessons={dummyLessons}
          isLoading={false}
          error={null}
          onSelectLesson={vi.fn()}
          onCreateLesson={vi.fn()}
          onDeleteLesson={vi.fn()}
          onLaunchSession={vi.fn()}
        />,
      );

      expect(screen.getByText("Binary Trees & BST")).toBeTruthy();
      expect(screen.getByText("Coordinate Geometry Proofs")).toBeTruthy();
      expect(screen.getByTestId("status-badge-les_1").textContent).toBe("published");
      expect(screen.getByTestId("status-badge-les_2").textContent).toBe("draft");
    });

    it("filters lessons by search query input", () => {
      render(
        <LessonList
          lessons={dummyLessons}
          isLoading={false}
          error={null}
          onSelectLesson={vi.fn()}
          onCreateLesson={vi.fn()}
          onDeleteLesson={vi.fn()}
        />,
      );

      const searchInput = screen.getByTestId("input-search-lessons");
      fireEvent.change(searchInput, { target: { value: "Geometry" } });

      expect(screen.queryByText("Binary Trees & BST")).toBeNull();
      expect(screen.getByText("Coordinate Geometry Proofs")).toBeTruthy();
    });

    it("opens New Lesson modal, submits valid form, and calls onCreateLesson", async () => {
      const onCreateMock = vi.fn().mockResolvedValue({
        id: "les_new",
        creator_id: "teacher_1",
        title: "New Algorithmic Unit",
        subject: "Algorithms",
        description: null,
        status: "draft",
        metadata: "{}",
        created_at: "2026-11-10",
        updated_at: "2026-11-10",
      });
      const onSelectMock = vi.fn();

      render(
        <LessonList
          lessons={dummyLessons}
          isLoading={false}
          error={null}
          onSelectLesson={onSelectMock}
          onCreateLesson={onCreateMock}
          onDeleteLesson={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId("btn-create-lesson"));
      expect(screen.getByTestId("modal-create-lesson")).toBeTruthy();

      fireEvent.change(screen.getByTestId("input-new-lesson-title"), {
        target: { value: "New Algorithmic Unit" },
      });
      fireEvent.change(screen.getByTestId("input-new-lesson-subject"), {
        target: { value: "Algorithms" },
      });

      fireEvent.click(screen.getByTestId("btn-submit-create"));

      await waitFor(() => {
        expect(onCreateMock).toHaveBeenCalledWith({
          title: "New Algorithmic Unit",
          subject: "Algorithms",
          description: undefined,
          status: "draft",
        });
        expect(onSelectMock).toHaveBeenCalledWith("les_new");
      });
    });
  });

  describe("ActivitySequenceList", () => {
    const dummyActivities: LessonActivityRecord[] = [
      {
        id: "act_1",
        lesson_id: "les_1",
        title: "Slide 1: Inversion Code",
        activity_type: "coding_challenge",
        order_index: 0,
        instructions: "Invert binary tree",
        template_elements: null,
        rubric: null,
        created_at: "2026-11-10",
        updated_at: "2026-11-10",
      },
      {
        id: "act_2",
        lesson_id: "les_1",
        title: "Slide 2: Coordinate Proof",
        activity_type: "whiteboard_prompt",
        order_index: 1,
        instructions: "Plot points on coordinate plane",
        template_elements: null,
        rubric: null,
        created_at: "2026-11-10",
        updated_at: "2026-11-10",
      },
    ];

    it("renders slides and handles slide switching", () => {
      const onSelectMock = vi.fn();
      render(
        <ActivitySequenceList
          activities={dummyActivities}
          activeActivityId="act_1"
          onSelectActivity={onSelectMock}
          onAddActivity={vi.fn()}
          onReorderActivities={vi.fn()}
          onDeleteActivity={vi.fn()}
        />,
      );

      expect(screen.getByText("Slide 1: Inversion Code")).toBeTruthy();
      expect(screen.getByText("Slide 2: Coordinate Proof")).toBeTruthy();

      fireEvent.click(screen.getByTestId("activity-slide-act_2"));
      expect(onSelectMock).toHaveBeenCalledWith("act_2");
    });

    it("reorders slides when move up/down clicked", () => {
      const onReorderMock = vi.fn();
      render(
        <ActivitySequenceList
          activities={dummyActivities}
          activeActivityId="act_1"
          onSelectActivity={vi.fn()}
          onAddActivity={vi.fn()}
          onReorderActivities={onReorderMock}
          onDeleteActivity={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId("btn-move-down-act_1"));
      expect(onReorderMock).toHaveBeenCalled();
      const calledWith = onReorderMock.mock.calls[0][0];
      expect(calledWith[0].id).toBe("act_2");
      expect(calledWith[1].id).toBe("act_1");
    });

    it("opens Add Slide menu and selects activity type", () => {
      const onAddMock = vi.fn();
      render(
        <ActivitySequenceList
          activities={dummyActivities}
          activeActivityId="act_1"
          onSelectActivity={vi.fn()}
          onAddActivity={onAddMock}
          onReorderActivities={vi.fn()}
          onDeleteActivity={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId("btn-add-activity-dropdown"));
      expect(screen.getByTestId("add-activity-menu")).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-add-type-code"));
      expect(onAddMock).toHaveBeenCalledWith("code");
    });
  });

  describe("TemplateCanvasAuthoring", () => {
    it("renders toolbar with prompt, code, grid, and slot generation tools", () => {
      const onChangeMock = vi.fn();
      render(
        <TemplateCanvasAuthoring
          activityId="act_1"
          initialElements={[]}
          onElementsChange={onChangeMock}
        />,
      );

      expect(screen.getByTestId("btn-insert-prompt")).toBeTruthy();
      expect(screen.getByTestId("btn-insert-code")).toBeTruthy();
      expect(screen.getByTestId("btn-insert-grid")).toBeTruthy();
      expect(screen.getByTestId("btn-insert-slot")).toBeTruthy();
      expect(screen.getByTestId("btn-lock-template")).toBeTruthy();

      // Click insert prompt box
      fireEvent.click(screen.getByTestId("btn-insert-prompt"));
      expect(onChangeMock).toHaveBeenCalled();
      const elements = onChangeMock.mock.calls[0][0];
      expect(elements.length).toBeGreaterThan(0);
      expect(elements[0].locked).toBe(true);
      expect(elements[0].customData.isTemplate).toBe(true);
    });

    it("toggles student preview simulation modal", () => {
      render(
        <TemplateCanvasAuthoring
          activityId="act_1"
          initialElements={[]}
          onElementsChange={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId("btn-student-preview"));
      expect(screen.getByTestId("student-preview-modal")).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-close-preview"));
      expect(screen.queryByTestId("student-preview-modal")).toBeNull();
    });
  });

  describe("RubricEditor", () => {
    const sampleRubric: ActivityRubric = {
      totalMaxPoints: 20,
      criteria: [
        {
          id: "crit_1",
          title: "Algorithmic Correctness",
          description: "All test cases pass",
          maxPoints: 10,
        },
        {
          id: "crit_2",
          title: "Clean Code",
          description: "Proper variables and modularity",
          maxPoints: 10,
        },
      ],
    };

    it("displays criteria and calculates total max points accurately", () => {
      render(<RubricEditor rubric={sampleRubric} onChange={vi.fn()} />);

      expect(screen.getByTestId("rubric-total-points").textContent).toBe("20");
      expect(screen.getByDisplayValue("Algorithmic Correctness")).toBeTruthy();
      expect(screen.getByDisplayValue("Clean Code")).toBeTruthy();
    });

    it("adds a criterion and updates points", () => {
      const onChangeMock = vi.fn();
      render(<RubricEditor rubric={sampleRubric} onChange={onChangeMock} />);

      fireEvent.click(screen.getByTestId("btn-add-criterion"));
      expect(onChangeMock).toHaveBeenCalled();
      const updated = onChangeMock.mock.calls[0][0] as ActivityRubric;
      expect(updated.criteria.length).toBe(3);
      expect(updated.totalMaxPoints).toBe(30);
    });

    it("deletes a criterion and recalculates total points", () => {
      const onChangeMock = vi.fn();
      render(<RubricEditor rubric={sampleRubric} onChange={onChangeMock} />);

      fireEvent.click(screen.getByTestId("btn-delete-crit-crit_1"));
      expect(onChangeMock).toHaveBeenCalled();
      const updated = onChangeMock.mock.calls[0][0] as ActivityRubric;
      expect(updated.criteria.length).toBe(1);
      expect(updated.totalMaxPoints).toBe(10);
    });
  });

  describe("ScaffoldConfigPanel", () => {
    it("renders support tiers and toggles allow hints checkbox", () => {
      const onChangeMock = vi.fn();
      render(
        <ScaffoldConfigPanel
          config={null}
          currentElements={[]}
          onChange={onChangeMock}
        />,
      );

      expect(screen.getByTestId("scaffold-tier-baseline")).toBeTruthy();
      expect(screen.getByTestId("scaffold-tier-guided")).toBeTruthy();
      expect(screen.getByTestId("scaffold-tier-hint")).toBeTruthy();
      expect(screen.getByTestId("scaffold-tier-solution")).toBeTruthy();

      const checkbox = screen.getByTestId("checkbox-allow-hints");
      fireEvent.click(checkbox);
      expect(onChangeMock).toHaveBeenCalled();
      expect(onChangeMock.mock.calls[0][0].allowStudentRequestedHints).toBe(false);
    });
  });

  describe("ActivityEditor & LessonEditor", () => {
    const fullLesson: LessonWithActivities = {
      id: "les_full",
      creator_id: "teacher_1",
      title: "Full Stack Graph Theory",
      subject: "CS",
      description: "Complete graph curriculum",
      status: "draft",
      metadata: "{}",
      created_at: "2026-11-10",
      updated_at: "2026-11-10",
      activities: [
        {
          id: "act_full_1",
          lesson_id: "les_full",
          title: "BFS Algorithm Slide",
          activity_type: "coding_challenge",
          order_index: 0,
          instructions: "Implement BFS traversal",
          template_elements: JSON.stringify([]),
          rubric: JSON.stringify({ totalMaxPoints: 10, criteria: [] }),
          created_at: "2026-11-10",
          updated_at: "2026-11-10",
        },
      ],
    };

    it("switches sub-tabs in ActivityEditor between Template Canvas, Rubric, and Scaffolding", () => {
      render(
        <ActivityEditor
          lessonId="les_full"
          activity={fullLesson.activities[0]}
          onUpdateActivity={vi.fn()}
          onDeleteActivity={vi.fn()}
        />,
      );

      expect(screen.getByTestId("template-canvas-authoring")).toBeTruthy();

      fireEvent.click(screen.getByTestId("tab-rubric"));
      expect(screen.getByTestId("rubric-editor")).toBeTruthy();

      fireEvent.click(screen.getByTestId("tab-scaffold"));
      expect(screen.getByTestId("scaffold-config-panel")).toBeTruthy();
    });

    it("mounts LessonEditor with header and sequence list", () => {
      const onLaunchMock = vi.fn();
      render(
        <LessonEditor
          lesson={fullLesson}
          onBackToList={vi.fn()}
          onUpdateLesson={vi.fn()}
          onDeleteLesson={vi.fn()}
          onAddActivity={vi.fn()}
          onUpdateActivity={vi.fn()}
          onDeleteActivity={vi.fn()}
          onReorderActivities={vi.fn()}
          onLaunchSession={onLaunchMock}
        />,
      );

      expect(screen.getByTestId("lesson-header-bar")).toBeTruthy();
      expect(screen.getByTestId("activity-sequence-list")).toBeTruthy();
      expect(screen.getByTestId("btn-launch-live-session")).toBeTruthy();

      fireEvent.click(screen.getByTestId("btn-launch-live-session"));
      expect(onLaunchMock).toHaveBeenCalledWith(fullLesson);
    });
  });
});
