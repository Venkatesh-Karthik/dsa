import React, { useEffect, useMemo, useRef, useState } from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
  DsaPointer,
  DsaVariable,
} from "../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "./DsaComponentPalette";
import type { DsaActionResult } from "./useDsaMcpBridge";

export interface DsaContextualToolbarProps {
  dsaState: DsaNotebookState | null;
  canUndo: boolean;
  canRedo: boolean;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  onUndo: () => boolean;
  onRedo: () => boolean;
  ownerDocument?: Document;
}

type ActivePopover = "none" | "values" | "rename";

const Divider = () => (
  <span
    role="separator"
    aria-orientation="vertical"
    style={{
      width: "1px",
      height: "18px",
      backgroundColor: "#e4e4e7",
      flexShrink: 0,
    }}
  />
);

const toolbarBtnStyle = (
  active = false,
  danger = false,
  disabled = false,
): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "4px",
  minHeight: "28px",
  padding: "0 9px",
  borderRadius: "7px",
  border: active ? "1px solid #bfdbfe" : "1px solid transparent",
  background: active ? "#eff6ff" : "transparent",
  color: disabled
    ? "#a1a1aa"
    : danger
      ? "#dc2626"
      : active
        ? "#2563eb"
        : "#18181b",
  fontSize: "12px",
  fontWeight: 500,
  cursor: disabled ? "not-allowed" : "pointer",
  whiteSpace: "nowrap",
});

function nextAvailablePointerName(state: DsaNotebookState): string {
  const used = new Set(Object.values(state.pointers).map((p) => p.name));
  for (const name of ["i", "j", "k", "low", "mid", "high"]) {
    if (!used.has(name)) return name;
  }
  let idx = used.size + 1;
  while (used.has(`p${idx}`)) idx += 1;
  return `p${idx}`;
}

export const DsaContextualToolbar: React.FC<DsaContextualToolbarProps> = ({
  dsaState,
  canUndo,
  canRedo,
  onExecuteAction,
  onUndo,
  onRedo,
  ownerDocument,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activePopover, setActivePopover] = useState<ActivePopover>("none");
  const [renameDraft, setRenameDraft] = useState("");
  const [cellDrafts, setCellDrafts] = useState<Record<number, string>>({});
  const [variableValueDraft, setVariableValueDraft] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);

  const primaryTarget = useMemo(() => {
    const targets = dsaState?.selection?.dsaTargets ?? [];
    return (
      targets.find(
        (t) =>
          t.kind === "array_element" ||
          t.kind === "pointer" ||
          t.kind === "variable",
      ) ?? null
    );
  }, [dsaState]);

  const selectedArray: ArrayStructure | null = useMemo(() => {
    if (!dsaState || primaryTarget?.kind !== "array_element" || !primaryTarget.structureId) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "array" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedPointer: DsaPointer | null = useMemo(() => {
    if (!dsaState || primaryTarget?.kind !== "pointer" || !primaryTarget.pointerId) {
      return null;
    }
    return dsaState.pointers[primaryTarget.pointerId] ?? null;
  }, [dsaState, primaryTarget]);

  const selectedVariable: DsaVariable | null = useMemo(() => {
    if (!dsaState || primaryTarget?.kind !== "variable" || !primaryTarget.variableName) {
      return null;
    }
    return dsaState.variables[primaryTarget.variableName] ?? null;
  }, [dsaState, primaryTarget]);

  const allArrays = useMemo(
    () =>
      Object.values(dsaState?.structures ?? {}).filter(
        (s): s is ArrayStructure => s.kind === "array",
      ),
    [dsaState],
  );

  // Sync drafts when selection changes
  useEffect(() => {
    setActivePopover("none");
    setStatusError(null);
    if (selectedArray) {
      setRenameDraft(selectedArray.label || selectedArray.id);
      const drafts: Record<number, string> = {};
      selectedArray.elements.forEach((el) => {
        drafts[el.index] = String(el.value);
      });
      setCellDrafts(drafts);
    } else if (selectedPointer) {
      setRenameDraft(selectedPointer.name);
    } else if (selectedVariable) {
      setRenameDraft(selectedVariable.name);
      setVariableValueDraft(String(selectedVariable.value));
    }
  }, [
    primaryTarget?.kind,
    primaryTarget?.structureId,
    primaryTarget?.pointerId,
    primaryTarget?.variableName,
    selectedArray,
    selectedPointer,
    selectedVariable,
  ]);

  // Dismiss open popover on Escape or click outside
  useEffect(() => {
    if (activePopover === "none" || !ownerDocument) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setActivePopover("none");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActivePopover("none");
      }
    };
    ownerDocument.addEventListener("pointerdown", onPointerDown);
    ownerDocument.addEventListener("keydown", onKeyDown);
    return () => {
      ownerDocument.removeEventListener("pointerdown", onPointerDown);
      ownerDocument.removeEventListener("keydown", onKeyDown);
    };
  }, [activePopover, ownerDocument]);

  if (!dsaState || (!selectedArray && !selectedPointer && !selectedVariable)) {
    return null;
  }

  const runAction = (toolName: string, args: Record<string, unknown>) => {
    const res = onExecuteAction(toolName, args);
    if (!res.ok) {
      setStatusError(res.error || "Action failed");
    } else {
      setStatusError(null);
    }
    return res.ok;
  };

  const selectedIndex =
    primaryTarget?.kind === "array_element" &&
    typeof primaryTarget.index === "number"
      ? Math.min(
          Math.max(0, primaryTarget.index),
          Math.max(0, (selectedArray?.elements.length ?? 1) - 1),
        )
      : 0;

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        top: "64px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 28,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "6px",
        pointerEvents: "auto",
        maxWidth: "calc(100vw - 32px)",
      }}
    >
      <div
        role="toolbar"
        aria-label="Selected component actions"
        data-testid="dsa-contextual-toolbar"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "2px",
          padding: "4px 6px",
          borderRadius: "10px",
          border: "1px solid #e4e4e7",
          background: "#ffffff",
          boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04), 0 8px 24px rgba(9, 9, 11, 0.08)",
          overflowX: "auto",
          maxWidth: "100%",
        }}
      >
        {selectedArray && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedArray.label || selectedArray.id}[{selectedIndex}]
            </span>
            <Divider />
            <button
              type="button"
              data-testid="ctx-edit-values-btn"
              aria-expanded={activePopover === "values"}
              onClick={() =>
                setActivePopover((p) => (p === "values" ? "none" : "values"))
              }
              style={toolbarBtnStyle(activePopover === "values")}
            >
              Edit values
            </button>
            <button
              type="button"
              data-testid="ctx-rename-btn"
              aria-expanded={activePopover === "rename"}
              onClick={() =>
                setActivePopover((p) => (p === "rename" ? "none" : "rename"))
              }
              style={toolbarBtnStyle(activePopover === "rename")}
            >
              Rename
            </button>
            <Divider />
            <button
              type="button"
              data-testid="ctx-insert-element-btn"
              onClick={() =>
                runAction("insert_element", {
                  arrayId: selectedArray.id,
                  index: selectedIndex + 1,
                  value: 0,
                })
              }
              style={toolbarBtnStyle()}
            >
              + Element
            </button>
            <button
              type="button"
              data-testid="ctx-remove-element-btn"
              aria-disabled={selectedArray.elements.length <= 1}
              onClick={() => {
                if (selectedArray.elements.length <= 1) return;
                runAction("remove_element", {
                  arrayId: selectedArray.id,
                  index: selectedIndex,
                });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                selectedArray.elements.length <= 1,
              )}
            >
              − Element
            </button>
            <button
              type="button"
              data-testid="ctx-add-pointer-btn"
              onClick={() =>
                runAction("create_pointer", {
                  name: nextAvailablePointerName(dsaState),
                  arrayId: selectedArray.id,
                  index: selectedIndex,
                  bindingMode: "element",
                })
              }
              style={toolbarBtnStyle()}
            >
              + Pointer
            </button>
            <Divider />
            <button
              type="button"
              data-testid="ctx-duplicate-btn"
              onClick={() =>
                runAction("duplicate_array", {
                  arrayId: selectedArray.id,
                })
              }
              style={toolbarBtnStyle()}
            >
              Duplicate
            </button>
            <button
              type="button"
              data-testid="ctx-delete-btn"
              onClick={() =>
                runAction("remove_array", { arrayId: selectedArray.id })
              }
              style={toolbarBtnStyle(false, true)}
            >
              Delete
            </button>
          </>
        )}

        {selectedPointer && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              Pointer {selectedPointer.name}
            </span>
            <Divider />
            <button
              type="button"
              data-testid="ctx-rename-btn"
              aria-expanded={activePopover === "rename"}
              onClick={() =>
                setActivePopover((p) => (p === "rename" ? "none" : "rename"))
              }
              style={toolbarBtnStyle(activePopover === "rename")}
            >
              Rename
            </button>

            {allArrays.length > 1 && (
              <select
                aria-label="Target array"
                data-testid="ctx-pointer-target-select"
                value={selectedPointer.targetStructureId}
                onChange={(e) =>
                  runAction("update_pointer", {
                    pointerId: selectedPointer.id,
                    arrayId: e.target.value,
                    index: 0,
                  })
                }
                style={{
                  height: "26px",
                  padding: "0 6px",
                  fontSize: "12px",
                  borderRadius: "6px",
                  border: "1px solid #e4e4e7",
                  background: "#fafafa",
                  color: "#18181b",
                }}
              >
                {allArrays.map((arr) => (
                  <option key={arr.id} value={arr.id}>
                    {arr.label || arr.id}
                  </option>
                ))}
              </select>
            )}

            <Divider />
            <button
              type="button"
              data-testid="ctx-pointer-prev-btn"
              aria-label="Move pointer left"
              aria-disabled={(selectedPointer.targetIndex ?? 0) <= 0}
              onClick={() => {
                const cur = selectedPointer.targetIndex ?? 0;
                if (cur <= 0) return;
                runAction("move_pointer", {
                  pointerId: selectedPointer.id,
                  index: cur - 1,
                });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                (selectedPointer.targetIndex ?? 0) <= 0,
              )}
            >
              ◀
            </button>
            <span
              data-testid="ctx-pointer-index"
              style={{
                fontSize: "12px",
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                color: "#52525b",
                padding: "0 4px",
              }}
            >
              [{selectedPointer.targetIndex ?? "-"}]
            </span>
            <button
              type="button"
              data-testid="ctx-pointer-next-btn"
              aria-label="Move pointer right"
              onClick={() => {
                const targetArr = dsaState.structures[selectedPointer.targetStructureId];
                const maxIdx = Math.max(0, (targetArr?.elements.length ?? 1) - 1);
                const cur = selectedPointer.targetIndex ?? 0;
                if (cur >= maxIdx) return;
                runAction("move_pointer", {
                  pointerId: selectedPointer.id,
                  index: cur + 1,
                });
              }}
              style={toolbarBtnStyle()}
            >
              ▶
            </button>
            <Divider />
            <button
              type="button"
              data-testid="ctx-pointer-binding-btn"
              aria-pressed={selectedPointer.bindingMode === "element"}
              onClick={() =>
                runAction("update_pointer", {
                  pointerId: selectedPointer.id,
                  bindingMode:
                    selectedPointer.bindingMode === "element"
                      ? "index"
                      : "element",
                })
              }
              style={toolbarBtnStyle()}
            >
              {selectedPointer.bindingMode === "element"
                ? "Element-bound"
                : "Index-bound"}
            </button>
            <Divider />
            <button
              type="button"
              data-testid="ctx-delete-btn"
              onClick={() =>
                runAction("remove_pointer", { pointerId: selectedPointer.id })
              }
              style={toolbarBtnStyle(false, true)}
            >
              Delete
            </button>
          </>
        )}

        {selectedVariable && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedVariable.name}
            </span>
            <Divider />
            <button
              type="button"
              data-testid="ctx-rename-btn"
              aria-expanded={activePopover === "rename"}
              onClick={() =>
                setActivePopover((p) => (p === "rename" ? "none" : "rename"))
              }
              style={toolbarBtnStyle(activePopover === "rename")}
            >
              Rename
            </button>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "0 4px",
              }}
            >
              <label
                htmlFor="ctx-var-val-input"
                style={{ fontSize: "11.5px", color: "#52525b" }}
              >
                Value
              </label>
              <input
                id="ctx-var-val-input"
                data-testid="ctx-variable-value-input"
                type="text"
                value={variableValueDraft}
                onChange={(e) => setVariableValueDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    runAction("set_variable", {
                      name: selectedVariable.name,
                      value: parsePrimitiveInput(variableValueDraft),
                    });
                  }
                }}
                style={{
                  width: "64px",
                  height: "24px",
                  padding: "0 6px",
                  fontSize: "12px",
                  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                  border: "1px solid #d4d4d8",
                  borderRadius: "6px",
                  color: "#18181b",
                }}
              />
              <button
                type="button"
                data-testid="ctx-variable-apply-btn"
                onClick={() =>
                  runAction("set_variable", {
                    name: selectedVariable.name,
                    value: parsePrimitiveInput(variableValueDraft),
                  })
                }
                style={toolbarBtnStyle(true)}
              >
                Apply
              </button>
            </div>
            <Divider />
            <button
              type="button"
              data-testid="ctx-delete-btn"
              onClick={() =>
                runAction("remove_variable", { name: selectedVariable.name })
              }
              style={toolbarBtnStyle(false, true)}
            >
              Delete
            </button>
          </>
        )}

        {(canUndo || canRedo) && (
          <>
            <Divider />
            <button
              type="button"
              data-testid="ctx-undo-btn"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              aria-disabled={!canUndo}
              onClick={() => {
                if (canUndo) onUndo();
              }}
              style={toolbarBtnStyle(false, false, !canUndo)}
            >
              ↶
            </button>
            <button
              type="button"
              data-testid="ctx-redo-btn"
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              aria-disabled={!canRedo}
              onClick={() => {
                if (canRedo) onRedo();
              }}
              style={toolbarBtnStyle(false, false, !canRedo)}
            >
              ↷
            </button>
          </>
        )}
      </div>

      {/* Inline Popover: Edit Array Values */}
      {activePopover === "values" && selectedArray && (
        <div
          data-testid="ctx-edit-values-popover"
          role="dialog"
          aria-label="Edit array values"
          style={{
            padding: "10px 12px",
            borderRadius: "10px",
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            boxShadow: "0 8px 24px rgba(9, 9, 11, 0.1)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "6px",
            maxWidth: "520px",
          }}
        >
          {selectedArray.elements.map((el) => (
            <label
              key={el.elementId}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "3px",
                fontSize: "10.5px",
                color: "#71717a",
              }}
            >
              <span>{el.index}</span>
              <input
                type="text"
                data-testid={`ctx-cell-input-${el.index}`}
                aria-label={`Element ${el.index} value`}
                value={cellDrafts[el.index] ?? String(el.value)}
                onChange={(e) =>
                  setCellDrafts((prev) => ({
                    ...prev,
                    [el.index]: e.target.value,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    runAction("update_array_element", {
                      arrayId: selectedArray.id,
                      index: el.index,
                      value: parsePrimitiveInput(
                        cellDrafts[el.index] ?? String(el.value),
                      ),
                    });
                  }
                }}
                onBlur={() => {
                  const nextVal = parsePrimitiveInput(
                    cellDrafts[el.index] ?? String(el.value),
                  );
                  if (nextVal !== el.value) {
                    runAction("update_array_element", {
                      arrayId: selectedArray.id,
                      index: el.index,
                      value: nextVal,
                    });
                  }
                }}
                style={{
                  width: "52px",
                  height: "28px",
                  textAlign: "center",
                  fontSize: "12.5px",
                  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                  border:
                    el.index === selectedIndex
                      ? "1.5px solid #2563eb"
                      : "1px solid #d4d4d8",
                  borderRadius: "6px",
                  color: "#18181b",
                }}
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => setActivePopover("none")}
            style={toolbarBtnStyle(true)}
          >
            Done
          </button>
        </div>
      )}

      {/* Inline Popover: Rename Array / Pointer / Variable */}
      {activePopover === "rename" && (
        <div
          data-testid="ctx-rename-popover"
          style={{
            padding: "8px 10px",
            borderRadius: "10px",
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            boxShadow: "0 8px 24px rgba(9, 9, 11, 0.1)",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <input
            type="text"
            autoFocus
            data-testid="ctx-rename-input"
            aria-label="New name"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const ok = selectedArray
                  ? runAction("rename_array", {
                      arrayId: selectedArray.id,
                      label: renameDraft,
                    })
                  : selectedPointer
                    ? runAction("update_pointer", {
                        pointerId: selectedPointer.id,
                        name: renameDraft,
                      })
                    : selectedVariable
                      ? runAction("rename_variable", {
                          oldName: selectedVariable.name,
                          newName: renameDraft,
                        })
                      : false;
                if (ok) setActivePopover("none");
              }
            }}
            style={{
              width: "140px",
              height: "28px",
              padding: "0 8px",
              fontSize: "12.5px",
              border: "1px solid #2563eb",
              borderRadius: "6px",
              color: "#18181b",
            }}
          />
          <button
            type="button"
            data-testid="ctx-rename-save-btn"
            onClick={() => {
              const ok = selectedArray
                ? runAction("rename_array", {
                    arrayId: selectedArray.id,
                    label: renameDraft,
                  })
                : selectedPointer
                  ? runAction("update_pointer", {
                      pointerId: selectedPointer.id,
                      name: renameDraft,
                    })
                  : selectedVariable
                    ? runAction("rename_variable", {
                        oldName: selectedVariable.name,
                        newName: renameDraft,
                      })
                    : false;
              if (ok) setActivePopover("none");
            }}
            style={toolbarBtnStyle(true)}
          >
            Save
          </button>
        </div>
      )}

      {statusError && (
        <div
          role="status"
          style={{
            padding: "4px 10px",
            borderRadius: "8px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#dc2626",
            fontSize: "11.5px",
          }}
        >
          {statusError}
        </div>
      )}
    </div>
  );
};
