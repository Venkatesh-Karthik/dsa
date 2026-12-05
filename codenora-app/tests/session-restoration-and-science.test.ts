import React, { act } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { AITeachingAgent } from "../components/AITeachingAgent";
import { SpecializedElementEditor } from "../components/SpecializedElementEditor";
import {
  ACTIVE_LESSON_SESSION_STORAGE_KEY,
  persistActiveLessonSession,
  loadSavedLessonSession,
  clearSavedLessonSession,
  serializeLessonSession,
  restoreLessonSession,
  applySpecializedElementEdit,
} from "../ai/canvas-semantic-sync";
import { insertVisualElementToCanvas } from "../ai/visual-elements/canvas-element-inserter";
import { getBinarySearchVisualLesson } from "../ai/backend/mock-lessons";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import type { LessonPlaybackController } from "../ai/lesson-playback-controller";

function createMockExcalidrawApi(initialElements: any[] = []) {
  let sceneElements: any[] = [...initialElements];
  const changeListeners: Array<(elements: readonly any[], appState: any) => void> = [];
  const makeAppState = () => ({
    zoom: { value: 1 },
    scrollX: 0,
    scrollY: 0,
    selectedElementIds: {},
    activeTool: { type: "selection" },
  });

  const api: any = {
    isDestroyed: false,
    getSceneElements: () => sceneElements,
    getSceneElementsIncludingDeleted: () => sceneElements,
    getAppState: () => makeAppState(),
    updateScene: (opts: any) => {
      if (opts.elements) {
        sceneElements = [...opts.elements];
      }
      for (const cb of changeListeners) {
        cb(sceneElements, makeAppState());
      }
    },
    scrollToContent: vi.fn(),
    setViewport: vi.fn(),
    setActiveTool: vi.fn(),
    onChange: (cb: any) => {
      changeListeners.push(cb);
      return () => {
        const idx = changeListeners.indexOf(cb);
        if (idx >= 0) changeListeners.splice(idx, 1);
      };
    },
  };

  return api;
}

describe("Automatic Session Restoration & Science Visualization Editors", () => {
  beforeEach(() => {
    window.localStorage.clear();
    (window as any).__cognoraPlaybackController = undefined;
    (window as any).__cognoraStartLessonDirectly = undefined;
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("starts cleanly when no saved session exists (fresh user startup)", () => {
    const mockApi = createMockExcalidrawApi();
    render(React.createElement(AITeachingAgent, { excalidrawAPI: mockApi }));

    expect(screen.queryByText(/CognoraAITeachingAgent Recovered/i)).toBeNull();
    expect(mockApi.getSceneElements().length).toBe(0);
    expect((window as any).__cognoraPlaybackController).toBeUndefined();
  });

  it("persists active lesson, step index, and manual edits, then restores automatically on reload with working playback", () => {
    const api1 = createMockExcalidrawApi();
    const { unmount } = render(
      React.createElement(AITeachingAgent, { excalidrawAPI: api1 }),
    );

    const sampleLesson = getBinarySearchVisualLesson();
    act(() => {
      (window as any).__cognoraStartLessonDirectly(sampleLesson);
    });

    const controller1 = (window as any).__cognoraPlaybackController as LessonPlaybackController;
    expect(controller1).toBeTruthy();

    // Advance one step
    act(() => {
      controller1.next(true);
    });
    expect(controller1.getState().currentIndex).toBe(1);

    // Simulate a manual user edit on a canvas node (move + rename)
    const beforeEdit = api1.getSceneElements();
    expect(beforeEdit.length).toBeGreaterThan(0);
    const targetBox = beforeEdit.find((el: any) => el.type === "rectangle" && el.customData?.dslId);
    expect(targetBox).toBeTruthy();
    const targetText = beforeEdit.find(
      (el: any) => el.type === "text" && el.containerId === targetBox.id,
    );

    act(() => {
      const updated = beforeEdit.map((el: any) => {
        if (el.id === targetBox.id) {
          return { ...el, x: el.x + 120, y: el.y + 45 };
        }
        if (targetText && el.id === targetText.id) {
          return { ...el, text: "EditedNode", originalText: "EditedNode" };
        }
        return el;
      });
      api1.updateScene({ elements: updated });
    });

    // Verify localStorage holds the persisted session
    const saved = loadSavedLessonSession(window);
    expect(saved).not.toBeNull();
    expect(saved?.valid).toBe(true);
    expect(saved?.currentIndex).toBe(1);

    // Unmount (simulate page reload) and mount fresh AITeachingAgent on an empty canvas
    unmount();
    controller1.destroy();
    (window as any).__cognoraPlaybackController = undefined;

    const api2 = createMockExcalidrawApi();
    render(React.createElement(AITeachingAgent, { excalidrawAPI: api2 }));

    const controller2 = (window as any).__cognoraPlaybackController as LessonPlaybackController;
    expect(controller2).toBeTruthy();
    expect(controller2.getState().currentIndex).toBe(1);

    // Verify canvas restored elements without duplicates and manual edit survived restoration
    const restoredEls = api2.getSceneElements();
    expect(restoredEls.length).toBeGreaterThan(0);
    const ids = restoredEls.map((e: any) => e.id);
    expect(new Set(ids).size).toBe(ids.length);

    if (targetText) {
      const restoredText = restoredEls.find(
        (el: any) => el.type === "text" && el.text === "EditedNode",
      );
      expect(restoredText).toBeTruthy();
    }

    // Verify forward & backward playback & seek/replay after restoration still work and preserve edits
    const totalStates = controller2.getState().totalSteps;
    if (totalStates > 2) {
      act(() => {
        controller2.next(true);
      });
      expect(controller2.getState().currentIndex).toBe(2);
    }

    act(() => {
      controller2.prev(true);
    });
    expect(controller2.getState().currentIndex).toBe(totalStates > 2 ? 1 : 0);

    if (targetText) {
      const stillEdited = api2
        .getSceneElements()
        .find((el: any) => el.type === "text" && el.text === "EditedNode");
      expect(stillEdited).toBeTruthy();
    }

    act(() => {
      controller2.seek(0, false);
    });
    expect(controller2.getState().currentIndex).toBe(0);

    act(() => {
      controller2.replay();
      controller2.stop();
    });
    controller2.destroy();
  });

  it("ignores corrupted or incompatible saved session payloads safely", () => {
    window.localStorage.setItem(ACTIVE_LESSON_SESSION_STORAGE_KEY, "{not-valid-json");
    const apiBadJson = createMockExcalidrawApi();
    render(React.createElement(AITeachingAgent, { excalidrawAPI: apiBadJson }));
    expect(screen.queryByText(/CognoraAITeachingAgent Recovered/i)).toBeNull();
    expect(apiBadJson.getSceneElements().length).toBe(0);

    window.localStorage.setItem(
      ACTIVE_LESSON_SESSION_STORAGE_KEY,
      JSON.stringify({
        version: 99,
        lesson: { title: "Missing structure" },
        currentIndex: 5,
        elements: "invalid",
      }),
    );
    const apiBadSchema = createMockExcalidrawApi();
    render(React.createElement(AITeachingAgent, { excalidrawAPI: apiBadSchema }));
    expect(apiBadSchema.getSceneElements().length).toBe(0);
    expect((window as any).__cognoraPlaybackController).toBeUndefined();
  });

  it("restores standalone canvas elements when no active lesson exists and clears saved session cleanly", () => {
    const apiSource = createMockExcalidrawApi();
    insertVisualElementToCanvas(apiSource, "science_bio_cell", { x: 100, y: 120 });
    const elements = apiSource.getSceneElements();
    expect(elements.length).toBeGreaterThan(0);

    const savedOk = persistActiveLessonSession(window, {
      lesson: null,
      currentIndex: 0,
      elements,
    });
    expect(savedOk).toBe(true);

    const freshApi = createMockExcalidrawApi();
    render(React.createElement(AITeachingAgent, { excalidrawAPI: freshApi }));
    expect(freshApi.getSceneElements().length).toBe(elements.length);

    clearSavedLessonSession(window);
    expect(window.localStorage.getItem(ACTIVE_LESSON_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("renders full Physics Forces editor, applies changes to canvas/semantic model, and survives serialization", () => {
    const api = createMockExcalidrawApi();
    const inserted = insertVisualElementToCanvas(api, "science_physics_forces", {
      x: 100,
      y: 100,
    });
    expect(inserted).not.toBeNull();
    const semanticId = inserted!.primaryId;
    const primaryBefore = api
      .getSceneElements()
      .find((el: any) => el.customData?.visualElementType === "science_physics_forces");
    expect(primaryBefore).toBeTruthy();

    const lesson = getBinarySearchVisualLesson();
    const processed = UniversalConceptIntelligenceEngine.processQuestion(
      lesson.title,
      lesson as any,
    );

    const onApplyEdit = vi.fn((sid: string, elType: string, nextProps: Record<string, any>) => {
      applySpecializedElementEdit({
        excalidrawAPI: api,
        semanticId: sid,
        elementType: elType,
        nextProps,
        timeline: processed.timeline,
        authoritativeModel: processed.authoritativeModel,
        currentIndex: 0,
      });
    });

    const { rerender } = render(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_physics_forces",
          displayName: "Physics Forces Diagram",
          props: primaryBefore.customData.visualProps,
        },
        onApplyEdit,
      }),
    );

    expect(screen.getByTestId("specialized-editor-science-physics")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Force 1 label"), {
      target: { value: "Normal Force" },
    });
    expect(onApplyEdit).toHaveBeenCalled();

    const latestPrimary1 = api
      .getSceneElements()
      .find((el: any) => el.customData?.visualProps?.forces);
    rerender(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_physics_forces",
          displayName: "Physics Forces Diagram",
          props: latestPrimary1.customData.visualProps,
        },
        onApplyEdit,
      }),
    );

    fireEvent.click(screen.getByText("+ Vector"));
    const latestPrimary2 = api
      .getSceneElements()
      .find((el: any) => el.customData?.visualProps?.forces);
    expect(latestPrimary2.customData.visualProps.forces.length).toBeGreaterThanOrEqual(5);
    expect(
      api.getSceneElements().some((el: any) => el.type === "text" && el.text === "Normal Force"),
    ).toBe(true);

    // Check timeline override & serialization roundtrip
    expect(processed.timeline.manualOverrides?.modifiedEntities.get(semanticId)).toBeTruthy();
    const raw = serializeLessonSession({
      lesson,
      currentIndex: 0,
      elements: api.getSceneElements(),
      overrides: processed.timeline.manualOverrides,
    });
    const restored = restoreLessonSession(raw);
    expect(restored.valid).toBe(true);
    expect(
      (
        restored.manualOverrides.modifiedEntities.get(semanticId)?.visualProps as
          | Record<string, any>
          | undefined
      )?.forces?.[0]?.label,
    ).toBe("Normal Force");
  });

  it("renders full Electrical Circuit editor, updates components/wires, and prunes orphaned wires on deletion", () => {
    const api = createMockExcalidrawApi();
    const inserted = insertVisualElementToCanvas(api, "science_circuit", {
      x: 120,
      y: 120,
    });
    expect(inserted).not.toBeNull();
    const semanticId = inserted!.primaryId;
    const primary = api
      .getSceneElements()
      .find((el: any) => el.customData?.visualElementType === "science_circuit");
    expect(primary).toBeTruthy();

    const onApplyEdit = vi.fn((sid: string, elType: string, nextProps: Record<string, any>) => {
      applySpecializedElementEdit({
        excalidrawAPI: api,
        semanticId: sid,
        elementType: elType,
        nextProps,
      });
    });

    const getProps = () =>
      api
        .getSceneElements()
        .find((el: any) => el.customData?.visualElementType === "science_circuit")
        ?.customData?.visualProps;

    const { rerender } = render(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_circuit",
          displayName: "Electrical Circuit",
          props: primary.customData.visualProps,
        },
        onApplyEdit,
      }),
    );

    expect(screen.getByTestId("specialized-editor-science-circuit")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Component 2 kind"), {
      target: { value: "capacitor" },
    });
    rerender(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_circuit",
          displayName: "Electrical Circuit",
          props: getProps(),
        },
        onApplyEdit,
      }),
    );

    fireEvent.change(screen.getByLabelText("Component 2 label"), {
      target: { value: "C1 10uF" },
    });
    rerender(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_circuit",
          displayName: "Electrical Circuit",
          props: getProps(),
        },
        onApplyEdit,
      }),
    );

    expect(getProps().components[1].kind).toBe("capacitor");
    expect(getProps().components[1].label).toBe("C1 10uF");

    fireEvent.click(screen.getByText("+ Component"));
    rerender(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_circuit",
          displayName: "Electrical Circuit",
          props: getProps(),
        },
        onApplyEdit,
      }),
    );
    const removedId = getProps().components[0].id;
    fireEvent.click(screen.getByLabelText("Remove component 1"));

    const afterPrune = getProps();
    expect(afterPrune.components.some((c: any) => c.id === removedId)).toBe(false);
    expect(
      afterPrune.wires.every((w: any) => w.from !== removedId && w.to !== removedId),
    ).toBe(true);
  });

  it("renders full Biological Structure editor and updates kind and organelle labels cleanly", () => {
    const api = createMockExcalidrawApi();
    const inserted = insertVisualElementToCanvas(api, "science_bio_cell", {
      x: 150,
      y: 120,
    });
    expect(inserted).not.toBeNull();
    const semanticId = inserted!.primaryId;
    const primary = api
      .getSceneElements()
      .find((el: any) => el.customData?.visualElementType === "science_bio_cell");
    expect(primary).toBeTruthy();

    const onApplyEdit = vi.fn((sid: string, elType: string, nextProps: Record<string, any>) => {
      applySpecializedElementEdit({
        excalidrawAPI: api,
        semanticId: sid,
        elementType: elType,
        nextProps,
      });
    });

    const getProps = () =>
      api
        .getSceneElements()
        .find((el: any) => el.customData?.visualElementType === "science_bio_cell")
        ?.customData?.visualProps;

    const { rerender } = render(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_bio_cell",
          displayName: "Biological Cell",
          props: primary.customData.visualProps,
        },
        onApplyEdit,
      }),
    );

    expect(screen.getByTestId("specialized-editor-science-bio")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Structure Kind"), {
      target: { value: "mitochondria" },
    });
    rerender(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_bio_cell",
          displayName: "Biological Cell",
          props: getProps(),
        },
        onApplyEdit,
      }),
    );

    fireEvent.click(screen.getByText("+ Label"));
    rerender(
      React.createElement(SpecializedElementEditor, {
        editorData: {
          semanticId,
          elementType: "science_bio_cell",
          displayName: "Biological Cell",
          props: getProps(),
        },
        onApplyEdit,
      }),
    );

    fireEvent.change(screen.getByLabelText("Organelle 1"), {
      target: { value: "Cristae" },
    });

    const finalProps = getProps();
    expect(finalProps.kind).toBe("mitochondria");
    expect(finalProps.labels[0]).toBe("Cristae");
    expect(
      api.getSceneElements().some((el: any) => el.type === "text" && el.text.includes("Cristae")),
    ).toBe(true);
  });
});
