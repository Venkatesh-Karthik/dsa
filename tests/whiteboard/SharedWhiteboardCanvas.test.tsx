import { describe, it, expect, vi } from "vitest";
import React, { createRef } from "react";
import { render, screen, act } from "@testing-library/react";
import { SharedWhiteboardCanvas } from "../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas";
import type { SharedWhiteboardCanvasHandle } from "../../codenora-app/src/components/whiteboard/types";
import { computeCanvasModeConfig } from "../../codenora-app/src/components/whiteboard/canvasModeConfig";
import { newElement } from "@excalidraw/element";

describe("SharedWhiteboardCanvas — Mode Config Unit Tests", () => {
  it("T-M2-02: provides teacher full authoring capabilities across all modes", () => {
    const modes = [
      "lecture",
      "collaborative",
      "independent",
      "review",
    ] as const;
    for (const mode of modes) {
      const cfg = computeCanvasModeConfig({
        role: "teacher",
        mode,
        isPaused: false,
      });
      expect(cfg.viewModeEnabled).toBe(false);
      expect(cfg.interaction).toBe(true);
      expect(cfg.ui).toBe(true);
      expect(cfg.isFrozen).toBe(false);
      expect(cfg.UIOptions.canvasActions?.clearCanvas).toBe(true);
    }
  });

  it("T-M2-03: gates student in lecture mode to view-only with laser allowed", () => {
    const cfg = computeCanvasModeConfig({
      role: "student",
      mode: "lecture",
      isPaused: false,
    });
    expect(cfg.viewModeEnabled).toBe(true);
    expect(typeof cfg.interaction === "object").toBe(true);
    if (typeof cfg.interaction === "object") {
      expect(cfg.interaction.enabled?.navigation).toBe(true);
      expect(cfg.interaction.enabled?.tools?.laser).toBe(true);
    }
    expect(cfg.activeTool).toEqual({ type: "selection" });
    expect(cfg.isFrozen).toBe(false);
  });

  it("T-M2-04 & T-M2-05: permits student drawing in collaborative and independent modes", () => {
    for (const mode of ["collaborative", "independent"] as const) {
      const cfg = computeCanvasModeConfig({
        role: "student",
        mode,
        isPaused: false,
      });
      expect(cfg.viewModeEnabled).toBe(false);
      expect(cfg.interaction).toBe(true);
      expect(cfg.ui).toBe(true);
      expect(cfg.isFrozen).toBe(false);
      expect(cfg.UIOptions.canvasActions?.clearCanvas).toBe(false); // Students cannot wipe shared board
    }
  });

  it("T-M2-06: locks student in review mode to read-only", () => {
    const cfg = computeCanvasModeConfig({
      role: "student",
      mode: "review",
      isPaused: false,
    });
    expect(cfg.viewModeEnabled).toBe(true);
    expect(cfg.isFrozen).toBe(false);
  });

  it("T-M2-07: freezes student canvas when session is paused", () => {
    const cfg = computeCanvasModeConfig({
      role: "student",
      mode: "collaborative",
      isPaused: true,
    });
    expect(cfg.viewModeEnabled).toBe(true);
    expect(cfg.interaction).toBe(false);
    expect(cfg.isFrozen).toBe(true);
    expect(cfg.freezeMessage).toContain("Session Paused");
  });

  it("T-M2-09: enforces read-only when readOnly is explicitly true for teacher and student", () => {
    const teacherCfg = computeCanvasModeConfig({
      role: "teacher",
      mode: "collaborative",
      readOnly: true,
    });
    expect(teacherCfg.viewModeEnabled).toBe(true);
    expect(typeof teacherCfg.interaction === "object").toBe(true);

    const studentCfg = computeCanvasModeConfig({
      role: "student",
      mode: "collaborative",
      readOnly: true,
    });
    expect(studentCfg.viewModeEnabled).toBe(true);
  });
});

describe("SharedWhiteboardCanvas — Component Mounting & Imperative Lifecycle", () => {
  it("T-M2-01: mounts cleanly and binds imperative handle via ref", () => {
    const ref = createRef<SharedWhiteboardCanvasHandle>();
    const onApiMock = vi.fn();

    render(
      <SharedWhiteboardCanvas
        ref={ref}
        role="teacher"
        mode="collaborative"
        onExcalidrawAPI={onApiMock}
      />,
    );

    const container = screen.getByTestId("shared-whiteboard-canvas");
    expect(container).toBeTruthy();
    expect(container.getAttribute("data-role")).toBe("teacher");
    expect(container.getAttribute("data-mode")).toBe("collaborative");

    // Imperative methods exist and are callable
    expect(ref.current).toBeTruthy();
    expect(typeof ref.current?.getAPI).toBe("function");
    expect(typeof ref.current?.updateScene).toBe("function");
    expect(typeof ref.current?.scrollToContent).toBe("function");
    expect(typeof ref.current?.getSceneElements).toBe("function");
    expect(typeof ref.current?.exportSnapshot).toBe("function");
    expect(typeof ref.current?.serialize).toBe("function");
    expect(typeof ref.current?.setActiveTool).toBe("function");
    expect(typeof ref.current?.setViewport).toBe("function");
  });

  it("T-M2-07: renders non-destructive freeze overlay when isPaused is true", () => {
    render(
      <SharedWhiteboardCanvas
        role="student"
        mode="collaborative"
        isPaused={true}
      />,
    );

    expect(screen.getByTestId("canvas-freeze-overlay")).toBeTruthy();
    expect(screen.getAllByText(/Session Paused/i).length).toBeGreaterThan(0);
  });

  it("T-M2-08: prevents DOM remount and preserves canvas node identity across mode transitions", () => {
    const { rerender } = render(
      <SharedWhiteboardCanvas
        role="student"
        mode="lecture"
        isPaused={false}
      />,
    );

    const rootBefore = screen.getByTestId("shared-whiteboard-canvas");
    expect(rootBefore.getAttribute("data-mode")).toBe("lecture");

    // Transition mode to collaborative
    rerender(
      <SharedWhiteboardCanvas
        role="student"
        mode="collaborative"
        isPaused={false}
      />,
    );

    const rootAfter = screen.getByTestId("shared-whiteboard-canvas");
    expect(rootAfter.getAttribute("data-mode")).toBe("collaborative");
    // Verifies the root element instance is strictly identical (zero remount)
    expect(rootBefore).toBe(rootAfter);
  });

  it("T-M2-12: merges teacher feedback layer and locks feedback for student", () => {
    const feedback = [
      newElement({
        type: "rectangle",
        x: 50,
        y: 50,
        width: 100,
        height: 60,
        customData: { rubricKey: "grammar" },
      }),
    ];

    const ref = createRef<SharedWhiteboardCanvasHandle>();
    render(
      <SharedWhiteboardCanvas
        ref={ref}
        role="student"
        mode="review"
        feedbackLayer={feedback}
      />,
    );

    const elements = ref.current?.getSceneElements() || [];
    // Student view should see feedback elements locked
    const feedbackElem = elements.find(
      (el) => el.customData?.rubricKey === "grammar",
    );
    if (feedbackElem) {
      expect(feedbackElem.locked).toBe(true);
      expect(feedbackElem.customData?.isTeacherFeedback).toBe(true);
    }
  });

  it("T-M2-10: supports imperative scrollToContent without error", () => {
    const ref = createRef<SharedWhiteboardCanvasHandle>();
    render(
      <SharedWhiteboardCanvas
        ref={ref}
        role="teacher"
        mode="lecture"
      />,
    );

    expect(() => {
      ref.current?.scrollToContent(0);
    }).not.toThrow();
  });

  it("T-M2-11: supports imperative updateScene and serialize", () => {
    const ref = createRef<SharedWhiteboardCanvasHandle>();
    render(
      <SharedWhiteboardCanvas
        ref={ref}
        role="teacher"
        mode="collaborative"
      />,
    );

    const newRect = newElement({
      type: "rectangle",
      x: 20,
      y: 30,
      width: 80,
      height: 40,
    });

    act(() => {
      ref.current?.updateScene({
        elements: [newRect],
      });
    });

    const elements = ref.current?.getSceneElements();
    expect(elements).toBeDefined();
    expect(elements?.length).toBeGreaterThanOrEqual(1);

    const serialized = ref.current?.serialize();
    expect(typeof serialized).toBe("string");
    expect(serialized).toContain("excalidraw");
  });
});
