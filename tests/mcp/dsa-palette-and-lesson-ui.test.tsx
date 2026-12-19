import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { LearningSessionEngine } from "../../server/dsa/learningSessionModel";
import { DsaComponentPalette } from "../../codenora-app/src/dsa-mcp/DsaComponentPalette";
import { DsaContextualToolbar } from "../../codenora-app/src/dsa-mcp/DsaContextualToolbar";
import { DsaDeveloperInspector } from "../../codenora-app/src/dsa-mcp/DsaDeveloperInspector";
import { LearningSessionCard } from "../../codenora-app/src/dsa-mcp/LearningSessionCard";
import type { DsaMcpBridgeStatus } from "../../codenora-app/src/dsa-mcp/useDsaMcpBridge";

describe("Redesigned Component Library, Contextual Toolbar & Lesson Card", () => {
  it("renders visual component tiles without permanent forms or live state dumps and inserts on click", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    const onToggleOpen = vi.fn();

    render(
      <DsaComponentPalette
        isOpen={true}
        onToggleOpen={onToggleOpen}
        dsaState={engine.getSnapshot()}
        onExecuteAction={onExecuteAction}
      />,
    );

    expect(screen.queryByTestId("palette-live-editor")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("palette-add-array"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_array",
      expect.objectContaining({
        label: "nums_2",
        values: [10, 25, 7, 42, 18],
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-element"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "insert_element",
      expect.objectContaining({
        arrayId: "nums",
        index: 3,
        value: 30,
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-pointer"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_pointer",
      expect.objectContaining({
        name: "i",
        arrayId: "nums",
        index: 0,
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-variable"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_variable",
      expect.objectContaining({
        name: "largest",
        value: 10,
      }),
    );

    expect(screen.getByTestId("palette-upcoming-linked-list")).toHaveTextContent(
      "Linked list",
    );
    expect(screen.getByTestId("palette-upcoming-tree")).toHaveTextContent(
      "Tree",
    );
  });

  it("shows contextual toolbar only for selected array, pointer, or variable and dispatches canonical actions", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });
    engine.createVariable({ name: "largest", value: 10 });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    const onUndo = vi.fn().mockReturnValue(true);
    const onRedo = vi.fn().mockReturnValue(true);

    // 1. Nothing selected -> toolbar hidden
    const { rerender } = render(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    expect(screen.queryByTestId("dsa-contextual-toolbar")).not.toBeInTheDocument();

    // 2. Array cell selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["el-1"],
        dsaTargets: [{ kind: "array_element", structureId: "nums", index: 1 }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={true}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );

    expect(screen.getByTestId("ctx-selected-label")).toHaveTextContent("nums[1]");

    // Edit values popover
    fireEvent.click(screen.getByTestId("ctx-edit-values-btn"));
    const cellInput = screen.getByTestId("ctx-cell-input-1");
    fireEvent.change(cellInput, { target: { value: "50" } });
    fireEvent.keyDown(cellInput, { key: "Enter" });
    expect(onExecuteAction).toHaveBeenCalledWith("update_array_element", {
      arrayId: "nums",
      index: 1,
      value: 50,
    });

    // Rename array
    fireEvent.click(screen.getByTestId("ctx-rename-btn"));
    const renameInput = screen.getByTestId("ctx-rename-input");
    fireEvent.change(renameInput, { target: { value: "scores" } });
    fireEvent.click(screen.getByTestId("ctx-rename-save-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("rename_array", {
      arrayId: "nums",
      label: "scores",
    });

    fireEvent.click(screen.getByTestId("ctx-add-pointer-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_pointer",
      expect.objectContaining({ arrayId: "nums", index: 1, name: "j" }),
    );

    fireEvent.click(screen.getByTestId("ctx-duplicate-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("duplicate_array", {
      arrayId: "nums",
    });

    fireEvent.click(screen.getByTestId("ctx-undo-btn"));
    expect(onUndo).toHaveBeenCalled();

    // 3. Pointer selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["ptr-el"],
        dsaTargets: [{ kind: "pointer", pointerId: "ptr-i", structureId: "nums" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={true}
        canRedo={true}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    expect(screen.getByTestId("ctx-selected-label")).toHaveTextContent("Pointer i");
    fireEvent.click(screen.getByTestId("ctx-pointer-next-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("move_pointer", {
      pointerId: "ptr-i",
      index: 1,
    });
    fireEvent.click(screen.getByTestId("ctx-pointer-binding-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("update_pointer", {
      pointerId: "ptr-i",
      bindingMode: "index",
    });

    // 4. Variable selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["var-el"],
        dsaTargets: [{ kind: "variable", variableName: "largest" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={true}
        canRedo={true}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    const varValInput = screen.getByTestId("ctx-variable-value-input");
    fireEvent.change(varValInput, { target: { value: "99" } });
    fireEvent.click(screen.getByTestId("ctx-variable-apply-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("set_variable", {
      name: "largest",
      value: 99,
    });
  });

  it("keeps Developer Inspector hidden unless explicitly opened", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [1, 2, 3] });

    const mockStatus: DsaMcpBridgeStatus = {
      bridgeConnected: true,
      activeMcpClients: 1,
      sessionId: "sess-123",
      dsaState: engine.getSnapshot(),
      learningSession: null,
      interactionMode: "teach",
      replayFlashVersion: 0,
      lastToolEvent: { tool: "create_array", timestamp: Date.now() },
      recentToolEvents: [{ tool: "create_array", timestamp: Date.now() }],
      saveStatus: "saved",
      canUndo: false,
      canRedo: false,
      httpEndpointUrl: "http://localhost:3001/mcp",
      setInteractionMode: vi.fn(),
      executeDsaAction: vi.fn().mockReturnValue({ ok: true }),
      undoDsa: vi.fn().mockReturnValue(false),
      redoDsa: vi.fn().mockReturnValue(false),
      clearSelection: vi.fn(),
      navigateLearning: vi.fn(),
      convertClientToScenePoint: vi.fn().mockReturnValue(null),
    };

    const onClose = vi.fn();
    const { rerender } = render(
      <DsaDeveloperInspector isOpen={false} onClose={onClose} status={mockStatus} />,
    );
    expect(screen.queryByTestId("dsa-developer-inspector")).not.toBeInTheDocument();

    rerender(
      <DsaDeveloperInspector isOpen={true} onClose={onClose} status={mockStatus} />,
    );
    expect(screen.getByTestId("dsa-developer-inspector")).toBeInTheDocument();
    expect(screen.getByText("sess-123")).toBeInTheDocument();
    expect(screen.getByText("create_array")).toBeInTheDocument();
  });

  it("renders floating lesson card with diffs, Modified badge, Prev/Next, and 2-click Reset Lesson", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();
    dsa.createArray({ id: "nums", values: [10, 25] });
    learning.createSession({
      title: "Largest Element Lesson",
      initialStepTitle: "Step 1: Intro",
      initialExplanation: "Start at index 0.",
      snapshot: dsa.getSnapshot(),
    });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 1 });
    learning.addStep({
      title: "Step 2: Scan index 1",
      explanation: "Compare nums[1] = 25.",
      snapshot: dsa.getSnapshot(),
    });
    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 99 });
    learning.syncUserModification(dsa.getSnapshot());

    const onNavigate = vi.fn();

    render(
      <LearningSessionCard
        session={learning.getState()}
        replayFlashVersion={0}
        ownerWindow={window}
        onNavigate={onNavigate}
      />,
    );

    expect(screen.getByTestId("lesson-title")).toHaveTextContent(
      "Largest Element Lesson",
    );
    expect(screen.getByTestId("lesson-step-counter")).toHaveTextContent(
      "Step 2 / 2",
    );
    expect(screen.getByTestId("lesson-modified-badge")).toHaveTextContent(
      "Modified by you",
    );
    expect(screen.getByTestId("lesson-step-diffs")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("lesson-prev-btn"));
    expect(onNavigate).toHaveBeenCalledWith("previous");

    fireEvent.click(screen.getByTestId("lesson-replay-btn"));
    expect(onNavigate).toHaveBeenCalledWith("replay");

    fireEvent.click(screen.getByTestId("lesson-reset-step-btn"));
    expect(onNavigate).toHaveBeenCalledWith("reset_step", 1);

    const resetLessonBtn = screen.getByTestId("lesson-reset-all-btn");
    fireEvent.click(resetLessonBtn);
    expect(resetLessonBtn).toHaveTextContent("Confirm Reset?");
    expect(onNavigate).not.toHaveBeenCalledWith("reset_lesson");

    fireEvent.click(resetLessonBtn);
    expect(onNavigate).toHaveBeenCalledWith("reset_lesson");
  });
});
