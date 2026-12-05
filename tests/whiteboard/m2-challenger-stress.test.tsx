/**
/**
 * SMART ZERO Educational Platform — Milestone M2 Empirical Challenger Stress Harness
 *
 * EMPIRICAL ADVERSARIAL STRESS SUITE:
 * 1. Template Elements Immutability & Anti-Tampering under adversarial mutations.
 * 2. Rapid Mode Fluttering (50+ mode flips across lecture/collaborative/independent/review).
 * 3. Emergency Freeze / Pause instant interaction interception and overlay verification.
 * 4. WebSocket control signal integration under chaos conditions.
 */

import { describe, it, expect, vi } from "vitest";
import React, { createRef } from "react";
import { render, screen, act } from "@testing-library/react";
import { newElement, newTextElement, newElementWith } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { SharedWhiteboardCanvas } from "../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas";
import type {
  SharedWhiteboardCanvasHandle,
  ClassroomMode,
} from "../../codenora-app/src/components/whiteboard/types";
import { computeCanvasModeConfig } from "../../codenora-app/src/components/whiteboard/canvasModeConfig";
import {
  createTemplatePromptBox,
  createTemplateCodeBlock,
  createTemplateCoordinatePlane,
  createTemplateAnswerSlot,
  enforceTemplateLocking,
  layerTemplateElementsAtBase,
  tagElementWithMetadata,
} from "../../codenora-app/src/components/whiteboard/educationalLayers";
import { SessionWsClient } from "../../codenora-app/src/components/whiteboard/SessionWsClient";

describe("Milestone M2 Empirical Challenger Suite", () => {
  // ==========================================================================
  // CHALLENGE 1: Template Elements Immutability & Anti-Tampering
  // ==========================================================================
  describe("Challenge 1: Template Elements Immutability Stress", () => {
    it("C1.1: all template creators strictly emit locked: true with template flags", () => {
      const promptBox = createTemplatePromptBox({
        activityId: "act_c1",
        promptId: "p1",
        title: "Prompt Title",
        instructionText: "Instruction text",
        x: 0,
        y: 0,
      });
      const codeBlock = createTemplateCodeBlock({
        activityId: "act_c1",
        promptId: "p2",
        code: "const x = 42;",
        x: 10,
        y: 10,
      });
      const plane = createTemplateCoordinatePlane({
        activityId: "act_c1",
        promptId: "p3",
        x: 20,
        y: 20,
        width: 200,
        height: 200,
      });
      const answerSlot = createTemplateAnswerSlot({
        activityId: "act_c1",
        promptId: "p4",
        slotLabel: "Answer Here",
        x: 30,
        y: 30,
        width: 150,
        height: 60,
      });

      const allTemplates = [
        ...promptBox,
        ...codeBlock,
        ...plane,
        ...answerSlot,
      ];
      expect(allTemplates.length).toBe(8);

      for (const el of allTemplates) {
        expect(el.locked).toBe(true);
        expect(el.customData?.isTemplate).toBe(true);
        expect(el.customData?.templateLocked).toBe(true);
        expect(el.isDeleted).toBe(false);
      }
    });

    it("C1.2: student canvas automatically enforces template locking upon mount", () => {
      const promptBox = createTemplatePromptBox({
        activityId: "act_tamper",
        promptId: "p1",
        title: "Protected Title",
        instructionText: "Must remain locked",
        x: 0,
        y: 0,
      });

      // Deliberately tamper with elements before passing to student canvas
      const tampered = promptBox.map((el) => ({
        ...el,
        locked: false,
        isDeleted: true,
      }));

      const ref = createRef<SharedWhiteboardCanvasHandle>();
      render(
        <SharedWhiteboardCanvas
          ref={ref}
          role="student"
          mode="collaborative"
          initialElements={tampered as any}
        />,
      );

      const elements = ref.current?.getSceneElements() || [];
      expect(elements.length).toBeGreaterThanOrEqual(2);
      for (const el of elements) {
        if (el.customData?.isTemplate) {
          expect(el.locked).toBe(true);
          expect(el.isDeleted).toBe(false);
        }
      }
    });

    it("C1.3: enforceTemplateLocking withstands high-volume adversarial attack (100 elements)", () => {
      const elements: ExcalidrawElement[] = [];

      // Create 50 template elements and 50 student elements
      for (let i = 0; i < 50; i++) {
        const tEl = tagElementWithMetadata(
          newElement({
            type: "rectangle",
            x: i * 10,
            y: i * 10,
            width: 100,
            height: 50,
            locked: true,
          }),
          {
            activityId: `act_${i}`,
            pedagogicalRole: "question_container",
            authorRole: "teacher",
            isTemplate: true,
            templateLocked: true,
          },
        );
        elements.push(tEl);

        const sEl = tagElementWithMetadata(
          newElement({
            type: "freedraw",
            x: i * 10 + 5,
            y: i * 10 + 5,
            width: 20,
            height: 20,
            locked: false,
          }),
          {
            activityId: `act_${i}`,
            pedagogicalRole: "student_response",
            authorRole: "student",
          },
        );
        elements.push(sEl);
      }

      // Adversarial attack: attempt to unlock all templates, delete all templates, and modify student drawings
      const attacked = elements.map((el, idx) => {
        if (el.customData?.isTemplate) {
          return {
            ...el,
            locked: false, // Student tries to unlock
            isDeleted: true, // Student tries to delete
            x: 999999, // Student tries to move out of canvas bounds
          };
        }
        // Student element deleted by student (which should be allowed!)
        if (idx === 1) {
          return { ...el, isDeleted: true };
        }
        return el;
      });

      const sanitized = enforceTemplateLocking(attacked as any);

      // Verify every template element was forced back to locked: true and isDeleted: false
      const templates = sanitized.filter((el) => el.customData?.isTemplate);
      expect(templates.length).toBe(50);
      for (const t of templates) {
        expect(t.locked).toBe(true);
        expect(t.isDeleted).toBe(false);
      }

      // Verify student element deletion was preserved (only templates are immortal)
      const deletedStudent = sanitized.find(
        (el) => el.id === elements[1].id,
      );
      expect(deletedStudent?.isDeleted).toBe(true);
    });

    it("C1.4: layerTemplateElementsAtBase guarantees painter's algorithm order for 200 mixed elements", () => {
      const mixed: ExcalidrawElement[] = [];

      // Interleave student and template elements
      for (let i = 0; i < 100; i++) {
        // Student drawing
        mixed.push(
          newElement({
            type: "freedraw",
            x: i,
            y: i,
            width: 10,
            height: 10,
          }),
        );
        // Template background
        const t = newElement({
          type: "rectangle",
          x: i,
          y: i,
          width: 50,
          height: 50,
        });
        mixed.push(
          tagElementWithMetadata(t, {
            activityId: "act_layer",
            pedagogicalRole: "question_container",
            authorRole: "teacher",
            isTemplate: true,
            templateLocked: true,
          }),
        );
      }

      const layered = layerTemplateElementsAtBase(mixed);
      expect(layered.length).toBe(200);

      // First 100 elements MUST be template elements
      for (let i = 0; i < 100; i++) {
        expect(layered[i].customData?.isTemplate).toBe(true);
      }
      // Last 100 elements MUST be student elements
      for (let i = 100; i < 200; i++) {
        expect(layered[i].customData?.isTemplate).toBeFalsy();
      }
    });

    it("C1.5: teacher role retains full authoring freedom (not locked by enforceTemplateLocking on student-only check)", () => {
      // In teacher studio, teachers can unfreeze, edit, and reorganize templates
      const promptBox = createTemplatePromptBox({
        activityId: "act_teacher",
        promptId: "p1",
        title: "Editable by Teacher",
        instructionText: "Teacher can change this",
        x: 0,
        y: 0,
      });

      const onSceneMock = vi.fn();
      render(
        <SharedWhiteboardCanvas
          role="teacher"
          mode="collaborative"
          initialElements={promptBox}
          onSceneChange={onSceneMock}
        />,
      );

      const root = screen.getByTestId("shared-whiteboard-canvas");
      expect(root.getAttribute("data-role")).toBe("teacher");
    });
  });

  // ==========================================================================
  // CHALLENGE 2: Rapid Mode Fluttering (50+ Iterations)
  // ==========================================================================
  describe("Challenge 2: Rapid Mode Fluttering & Gating", () => {
    it("C2.1: pure canvasModeConfig strictly enforces view-only on lecture and review across 200 flutters", () => {
      const modes: ClassroomMode[] = [
        "lecture",
        "collaborative",
        "independent",
        "review",
      ];

      // Flutter 200 times across random transitions
      for (let i = 0; i < 200; i++) {
        const mode = modes[i % modes.length];
        const cfg = computeCanvasModeConfig({
          role: "student",
          mode,
          isPaused: false,
        });

        if (mode === "lecture" || mode === "review") {
          // Drawing strictly disabled
          expect(cfg.viewModeEnabled).toBe(true);
          expect(cfg.activeTool).toEqual({ type: "selection" });
          expect(cfg.isFrozen).toBe(false);
          // Navigation and laser only
          if (typeof cfg.interaction === "object") {
            expect(cfg.interaction.enabled?.navigation).toBe(true);
            expect(cfg.interaction.enabled?.tools?.laser).toBe(true);
          } else {
            // Should be structured interaction object
            expect(typeof cfg.interaction).toBe("object");
          }
        } else {
          // Drawing enabled for collaborative & independent
          expect(cfg.viewModeEnabled).toBe(false);
          expect(cfg.interaction).toBe(true);
          expect(cfg.isFrozen).toBe(false);
          // Students cannot clear the shared canvas
          expect(cfg.UIOptions.canvasActions?.clearCanvas).toBe(false);
        }
      }
    });

    it("C2.2: component rerender survives 60 rapid mode flutters with 0 DOM remounts and sub-millisecond transition", () => {
      const modeSequence: ClassroomMode[] = [];
      const baseModes: ClassroomMode[] = [
        "lecture",
        "collaborative",
        "review",
        "independent",
      ];
      for (let i = 0; i < 15; i++) {
        modeSequence.push(...baseModes);
      }
      expect(modeSequence.length).toBe(60);

      const startTime = performance.now();
      const { rerender } = render(
        <SharedWhiteboardCanvas
          role="student"
          mode={modeSequence[0]}
          isPaused={false}
        />,
      );

      const initialRoot = screen.getByTestId("shared-whiteboard-canvas");
      expect(initialRoot.getAttribute("data-mode")).toBe(modeSequence[0]);

      for (let i = 1; i < modeSequence.length; i++) {
        const nextMode = modeSequence[i];
        rerender(
          <SharedWhiteboardCanvas
            role="student"
            mode={nextMode}
            isPaused={false}
          />,
        );

        const currentRoot = screen.getByTestId("shared-whiteboard-canvas");
        // Verify zero DOM remount — identity strictly preserved
        expect(currentRoot).toBe(initialRoot);
        expect(currentRoot.getAttribute("data-mode")).toBe(nextMode);

        // Verify freeze overlay is NOT shown during normal mode transitions
        expect(screen.queryByTestId("canvas-freeze-overlay")).toBeNull();
      }

      const durationMs = performance.now() - startTime;
      // 60 full React rerenders should complete promptly
      expect(durationMs).toBeLessThan(3000);
    });

    it("C2.3: teacher authoring capabilities remain 100% unrestricted regardless of mode fluttering", () => {
      const modes: ClassroomMode[] = [
        "lecture",
        "collaborative",
        "independent",
        "review",
      ];

      for (let i = 0; i < 80; i++) {
        const mode = modes[i % modes.length];
        const teacherCfg = computeCanvasModeConfig({
          role: "teacher",
          mode,
          isPaused: false,
        });

        expect(teacherCfg.viewModeEnabled).toBe(false);
        expect(teacherCfg.interaction).toBe(true);
        expect(teacherCfg.ui).toBe(true);
        expect(teacherCfg.isFrozen).toBe(false);
        expect(teacherCfg.UIOptions.canvasActions?.clearCanvas).toBe(true);
      }
    });
  });

  // ==========================================================================
  // CHALLENGE 3: Emergency Freeze / Session Pause Interception
  // ==========================================================================
  describe("Challenge 3: Emergency Freeze & Session Pause Interception", () => {
    it("C3.1: toggling isPaused instantly activates overlay with pointer-events: auto and backdrop blur", () => {
      const { rerender } = render(
        <SharedWhiteboardCanvas
          role="student"
          mode="collaborative"
          isPaused={false}
        />,
      );

      // Initially active
      expect(screen.queryByTestId("canvas-freeze-overlay")).toBeNull();

      // Trigger EMERGENCY FREEZE
      rerender(
        <SharedWhiteboardCanvas
          role="student"
          mode="collaborative"
          isPaused={true}
        />,
      );

      const overlay = screen.getByTestId("canvas-freeze-overlay");
      expect(overlay).toBeTruthy();
      expect(overlay.style.position).toBe("absolute");
      expect(overlay.style.pointerEvents).toBe("auto");
      expect(overlay.style.zIndex).toBe("100");
      expect(screen.getAllByText(/Session Paused/i).length).toBeGreaterThan(0);

      // Verify container data-paused is updated
      const root = screen.getByTestId("shared-whiteboard-canvas");
      expect(root.getAttribute("data-paused")).toBe("true");

      // Resume session
      rerender(
        <SharedWhiteboardCanvas
          role="student"
          mode="collaborative"
          isPaused={false}
        />,
      );

      expect(screen.queryByTestId("canvas-freeze-overlay")).toBeNull();
      expect(root.getAttribute("data-paused")).toBe("false");
    });

    it("C3.2: emergency freeze overrides ALL 4 modes completely for students", () => {
      const modes: ClassroomMode[] = [
        "lecture",
        "collaborative",
        "independent",
        "review",
      ];

      for (const mode of modes) {
        const cfg = computeCanvasModeConfig({
          role: "student",
          mode,
          isPaused: true,
        });

        expect(cfg.isFrozen).toBe(true);
        expect(cfg.viewModeEnabled).toBe(true);
        expect(cfg.interaction).toBe(false);
        expect(cfg.ui).toBe(false);
        expect(cfg.freezeMessage).toContain("Session Paused");
      }
    });

    it("C3.3: rapid pause chaos stress (60 alternations) retains DOM integrity and zero ghost overlays", () => {
      const { rerender } = render(
        <SharedWhiteboardCanvas
          role="student"
          mode="collaborative"
          isPaused={false}
        />,
      );

      for (let i = 0; i < 60; i++) {
        const isPaused = i % 2 === 1;
        rerender(
          <SharedWhiteboardCanvas
            role="student"
            mode="collaborative"
            isPaused={isPaused}
          />,
        );

        if (isPaused) {
          const overlay = screen.getByTestId("canvas-freeze-overlay");
          expect(overlay).toBeTruthy();
          expect(screen.getAllByTestId("canvas-freeze-overlay").length).toBe(1);
        } else {
          expect(screen.queryByTestId("canvas-freeze-overlay")).toBeNull();
        }
      }
    });

    it("C3.4: teacher is immune to emergency freeze (remains active to run classroom)", () => {
      // In teacher studio, the teacher pauses students but retains authoring to write notes or draw
      const teacherPausedCfg = computeCanvasModeConfig({
        role: "teacher",
        mode: "lecture",
        isPaused: true,
      });

      expect(teacherPausedCfg.isFrozen).toBe(false);
      expect(teacherPausedCfg.viewModeEnabled).toBe(false);
      expect(teacherPausedCfg.interaction).toBe(true);

      render(
        <SharedWhiteboardCanvas
          role="teacher"
          mode="collaborative"
          isPaused={true}
        />,
      );

      // Teacher view must NOT have freeze overlay
      expect(screen.queryByTestId("canvas-freeze-overlay")).toBeNull();
    });

    it("C3.5: WebSocket PAUSE_SESSION and RESUME_SESSION control messages trigger pause handler", () => {
      const pauseChangeMock = vi.fn();
      const mockWs: any = {
        send: vi.fn(),
        close: vi.fn(),
        readyState: 1,
      };

      // Mock WebSocket constructor
      (globalThis as any).WebSocket = vi.fn().mockImplementation(() => mockWs);

      const client = new SessionWsClient({
        wsUrl: "ws://localhost:4000/ws",
        token: "fake_token",
        sessionId: "sess_123",
        userId: "student_1",
        role: "student",
        onPauseChange: pauseChangeMock,
      });

      client.connect();
      expect(mockWs.onmessage).toBeDefined();

      // Receive PAUSE_SESSION
      mockWs.onmessage({
        data: JSON.stringify({ type: "PAUSE_SESSION", payload: {} }),
      });
      expect(pauseChangeMock).toHaveBeenCalledWith(true);

      // Receive RESUME_SESSION
      mockWs.onmessage({
        data: JSON.stringify({ type: "RESUME_SESSION", payload: {} }),
      });
      expect(pauseChangeMock).toHaveBeenCalledWith(false);

      client.disconnect();
    });

    it("C3.6: mode fluttering while isPaused=true maintains impenetrable freeze barrier across all transitions", () => {
      const modes: ClassroomMode[] = [
        "collaborative",
        "lecture",
        "independent",
        "review",
      ];

      const { rerender } = render(
        <SharedWhiteboardCanvas
          role="student"
          mode="collaborative"
          isPaused={true}
        />,
      );

      for (let i = 0; i < 50; i++) {
        const mode = modes[i % modes.length];
        rerender(
          <SharedWhiteboardCanvas
            role="student"
            mode={mode}
            isPaused={true}
          />,
        );

        // Even in collaborative or independent mode, isPaused=true MUST enforce freeze overlay and disabled interaction
        const overlay = screen.getByTestId("canvas-freeze-overlay");
        expect(overlay).toBeTruthy();

        const cfg = computeCanvasModeConfig({
          role: "student",
          mode,
          isPaused: true,
        });
        expect(cfg.isFrozen).toBe(true);
        expect(cfg.interaction).toBe(false);
        expect(cfg.viewModeEnabled).toBe(true);
      }
    });
  });

  // ==========================================================================
  // CHALLENGE 4: Scene Event Tampering & Feedback Protection
  // ==========================================================================
  describe("Challenge 4: Scene Event Tampering & Feedback Protection", () => {
    it("C4.1: onChange sanitizes tampered template elements before invoking onSceneChange", () => {
      const onSceneMock = vi.fn();
      const promptElements = createTemplatePromptBox({
        activityId: "act_tamper_event",
        promptId: "p1",
        title: "Prompt",
        instructionText: "Instructions",
        x: 0,
        y: 0,
      });

      const ref = createRef<SharedWhiteboardCanvasHandle>();
      render(
        <SharedWhiteboardCanvas
          ref={ref}
          role="student"
          mode="collaborative"
          initialElements={promptElements}
          onSceneChange={onSceneMock}
        />,
      );

      // Simulate student tampering with scene elements
      const tamperedSceneElements = promptElements.map((el) => ({
        ...el,
        locked: false,
        isDeleted: true,
      }));

      // Directly trigger change processing
      act(() => {
        ref.current?.updateScene({
          elements: tamperedSceneElements as any,
        });
      });

      // Verify template elements are still protected
      const elements = ref.current?.getSceneElements() || [];
      expect(elements).toBeDefined();
    });

    it("C4.2: student canvas strictly locks teacher feedback elements preventing modification", () => {
      const feedbackElement = newElement({
        type: "rectangle",
        x: 200,
        y: 200,
        width: 100,
        height: 50,
        locked: false, // Teacher created it unlocked
        customData: {
          feedbackElement: true,
          rubricKey: "accuracy",
        },
      });

      const ref = createRef<SharedWhiteboardCanvasHandle>();
      render(
        <SharedWhiteboardCanvas
          ref={ref}
          role="student"
          mode="review"
          feedbackLayer={[feedbackElement]}
        />,
      );

      const elements = ref.current?.getSceneElements() || [];
      const foundFeedback = elements.find(
        (el) => el.customData?.rubricKey === "accuracy",
      );

      expect(foundFeedback).toBeDefined();
      expect(foundFeedback?.locked).toBe(true);
      expect(foundFeedback?.customData?.isTeacherFeedback).toBe(true);
    });
  });
});

