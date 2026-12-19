import React, { useMemo, useState } from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
  DsaPrimitiveValue,
} from "../../../server/dsa/dsaStateModel";
import type { DsaActionResult } from "./useDsaMcpBridge";

export const DSA_COMPONENT_DRAG_MIME = "application/x-dsa-component";

export interface PaletteDragPayload {
  kind: "array" | "array_element" | "pointer" | "variable";
  toolName: string;
  args: Record<string, unknown>;
}

export interface DsaComponentPaletteProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
}

export function parsePrimitiveInput(raw: string): DsaPrimitiveValue {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
  if (trimmed.toLowerCase() === "true") return true;
  if (trimmed.toLowerCase() === "false") return false;
  if (!Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

const UPCOMING_STRUCTURES = [
  { id: "linked-list", name: "Linked list" },
  { id: "stack", name: "Stack" },
  { id: "queue", name: "Queue" },
  { id: "tree", name: "Tree" },
  { id: "graph", name: "Graph" },
] as const;

function nextPointerName(dsaState: DsaNotebookState | null): string {
  const existing = new Set(
    Object.values(dsaState?.pointers ?? {}).map((p) => p.name),
  );
  for (const candidate of ["i", "j", "k", "low", "mid", "high"]) {
    if (!existing.has(candidate)) return candidate;
  }
  let idx = existing.size + 1;
  while (existing.has(`p${idx}`)) idx += 1;
  return `p${idx}`;
}

function nextVariableName(dsaState: DsaNotebookState | null): string {
  const existing = new Set(Object.keys(dsaState?.variables ?? {}));
  for (const candidate of ["largest", "temp", "count", "sum", "ans"]) {
    if (!existing.has(candidate)) return candidate;
  }
  let idx = existing.size + 1;
  while (existing.has(`var${idx}`)) idx += 1;
  return `var${idx}`;
}

const ArrayPreviewSvg = () => (
  <svg width="68" height="24" viewBox="0 0 68 24" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="18" height="18" rx="4" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.2" />
    <rect x="24" y="2" width="18" height="18" rx="4" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.2" />
    <rect x="46" y="2" width="18" height="18" rx="4" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.2" />
    <text x="11" y="14" textAnchor="middle" fill="#18181b" fontSize="8" fontWeight="600">10</text>
    <text x="33" y="14" textAnchor="middle" fill="#1d4ed8" fontSize="8" fontWeight="600">25</text>
    <text x="55" y="14" textAnchor="middle" fill="#18181b" fontSize="8" fontWeight="600">7</text>
  </svg>
);

const ElementPreviewSvg = () => (
  <svg width="36" height="24" viewBox="0 0 36 24" fill="none" aria-hidden="true">
    <rect x="6" y="2" width="22" height="20" rx="5" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.3" />
    <text x="17" y="15" textAnchor="middle" fill="#18181b" fontSize="9" fontWeight="600">30</text>
  </svg>
);

const PointerPreviewSvg = () => (
  <svg width="36" height="26" viewBox="0 0 36 26" fill="none" aria-hidden="true">
    <text x="18" y="9" textAnchor="middle" fill="#2563eb" fontSize="9" fontWeight="700">i</text>
    <path d="M18 11V20M18 20L14.5 16.5M18 20L21.5 16.5" stroke="#2563eb" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const VariablePreviewSvg = () => (
  <svg width="56" height="24" viewBox="0 0 56 24" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="52" height="20" rx="5" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.2" />
    <text x="28" y="15" textAnchor="middle" fill="#18181b" fontSize="8.5" fontWeight="600">x = 10</text>
  </svg>
);

const UpcomingStructureIcon: React.FC<{ id: string }> = ({ id }) => {
  switch (id) {
    case "linked-list":
      return (
        <svg width="20" height="14" viewBox="0 0 20 14" fill="none" aria-hidden="true">
          <rect x="1" y="3" width="6" height="8" rx="1.5" stroke="#71717a" strokeWidth="1.2" />
          <path d="M7 7H12M12 7L10 5M12 7L10 9" stroke="#71717a" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="13" y="3" width="6" height="8" rx="1.5" stroke="#71717a" strokeWidth="1.2" />
        </svg>
      );
    case "stack":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="10" height="3" rx="1" stroke="#71717a" strokeWidth="1.2" />
          <rect x="3" y="7" width="10" height="3" rx="1" stroke="#71717a" strokeWidth="1.2" />
          <rect x="3" y="11" width="10" height="3" rx="1" stroke="#71717a" strokeWidth="1.2" />
        </svg>
      );
    case "queue":
      return (
        <svg width="18" height="14" viewBox="0 0 18 14" fill="none" aria-hidden="true">
          <path d="M2 3H16M2 11H16" stroke="#71717a" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="5" y="4.5" width="3" height="5" rx="0.8" stroke="#71717a" strokeWidth="1.1" />
          <rect x="10" y="4.5" width="3" height="5" rx="0.8" stroke="#71717a" strokeWidth="1.1" />
        </svg>
      );
    case "tree":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="3.5" r="2" stroke="#71717a" strokeWidth="1.2" />
          <circle cx="4" cy="12" r="2" stroke="#71717a" strokeWidth="1.2" />
          <circle cx="12" cy="12" r="2" stroke="#71717a" strokeWidth="1.2" />
          <path d="M6.8 5.2L4.8 10.2M9.2 5.2L11.2 10.2" stroke="#71717a" strokeWidth="1.1" />
        </svg>
      );
    default:
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="3.5" cy="8" r="2" stroke="#71717a" strokeWidth="1.2" />
          <circle cx="11.5" cy="4" r="2" stroke="#71717a" strokeWidth="1.2" />
          <circle cx="11.5" cy="12" r="2" stroke="#71717a" strokeWidth="1.2" />
          <path d="M5.2 7L9.8 4.8M5.2 9L9.8 11.2" stroke="#71717a" strokeWidth="1.1" />
        </svg>
      );
  }
};

export const DsaComponentPalette: React.FC<DsaComponentPaletteProps> = ({
  isOpen,
  onToggleOpen,
  dsaState,
  onExecuteAction,
}) => {
  const [notice, setNotice] = useState<string | null>(null);

  const arrays = useMemo(
    () =>
      Object.values(dsaState?.structures ?? {}).filter(
        (s): s is ArrayStructure => s.kind === "array",
      ),
    [dsaState],
  );

  const selectedArrayTarget = useMemo(() => {
    const hit = dsaState?.selection?.dsaTargets?.find(
      (t) => t.kind === "array_element",
    );
    if (hit?.structureId) {
      return {
        arrayId: hit.structureId,
        index: hit.index ?? 0,
      };
    }
    if (arrays.length > 0) {
      return { arrayId: arrays[0].id, index: 0 };
    }
    return null;
  }, [dsaState, arrays]);

  const buildPayload = (
    kind: PaletteDragPayload["kind"],
  ): PaletteDragPayload | null => {
    switch (kind) {
      case "array": {
        const idx = arrays.length + 1;
        const label = idx === 1 ? "nums" : `nums_${idx}`;
        return {
          kind,
          toolName: "create_array",
          args: {
            label,
            values: [10, 25, 7, 42, 18],
          },
        };
      }
      case "array_element": {
        if (selectedArrayTarget) {
          const targetArr = arrays.find(
            (a) => a.id === selectedArrayTarget.arrayId,
          );
          if (targetArr) {
            return {
              kind,
              toolName: "insert_element",
              args: {
                arrayId: targetArr.id,
                index: targetArr.elements.length,
                value: 30,
              },
            };
          }
        }
        return {
          kind,
          toolName: "create_array",
          args: {
            label: "nums",
            values: [30],
          },
        };
      }
      case "pointer": {
        if (!selectedArrayTarget) {
          return null;
        }
        return {
          kind,
          toolName: "create_pointer",
          args: {
            name: nextPointerName(dsaState),
            arrayId: selectedArrayTarget.arrayId,
            index: selectedArrayTarget.index,
            bindingMode: "element",
            overwrite: true,
          },
        };
      }
      case "variable": {
        return {
          kind,
          toolName: "create_variable",
          args: {
            name: nextVariableName(dsaState),
            value: 10,
            overwrite: true,
          },
        };
      }
    }
  };

  const handleDragStart = (
    e: React.DragEvent<HTMLElement>,
    kind: PaletteDragPayload["kind"],
  ) => {
    const payload = buildPayload(kind);
    if (!payload) {
      e.preventDefault();
      setNotice("Add an array first to attach a pointer");
      return;
    }
    setNotice(null);
    e.dataTransfer.setData(DSA_COMPONENT_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleInsertClick = (kind: PaletteDragPayload["kind"]) => {
    const payload = buildPayload(kind);
    if (!payload) {
      setNotice("Add an array first to attach a pointer");
      return;
    }
    const res = onExecuteAction(payload.toolName, payload.args);
    if (!res.ok) {
      setNotice(res.error || "Could not add component");
    } else {
      setNotice(null);
    }
  };

  if (!isOpen) {
    return (
      <div
        className="pointer-events-auto"
        style={{
          position: "absolute",
          top: "12px",
          left: "60px",
          zIndex: 25,
        }}
      >
        <button
          type="button"
          data-testid="dsa-palette-toggle"
          onClick={() => onToggleOpen(true)}
          title="Open DSA component library"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "7px",
            minHeight: "34px",
            padding: "0 12px",
            borderRadius: "10px",
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            color: "#18181b",
            fontSize: "12.5px",
            fontWeight: 500,
            boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04), 0 4px 12px rgba(9, 9, 11, 0.06)",
            cursor: "pointer",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="5" height="5" rx="1.2" stroke="#2563eb" strokeWidth="1.4" />
            <rect x="9" y="2" width="5" height="5" rx="1.2" stroke="#52525b" strokeWidth="1.4" />
            <rect x="2" y="9" width="5" height="5" rx="1.2" stroke="#52525b" strokeWidth="1.4" />
            <rect x="9" y="9" width="5" height="5" rx="1.2" stroke="#52525b" strokeWidth="1.4" />
          </svg>
          <span>Components</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      data-testid="dsa-component-palette"
      aria-label="Component library"
      className="pointer-events-auto"
      style={{
        position: "absolute",
        top: "70px",
        left: "16px",
        width: "232px",
        maxHeight: "calc(100% - 184px)",
        zIndex: 25,
        display: "flex",
        flexDirection: "column",
        borderRadius: "12px",
        border: "1px solid #e4e4e7",
        background: "#ffffff",
        boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04), 0 8px 24px rgba(9, 9, 11, 0.08)",
        overflow: "hidden",
      }}
    >
      {/* Compact Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "9px 12px",
          borderBottom: "1px solid #f4f4f5",
        }}
      >
        <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#18181b" }}>
          Components
        </span>
        <button
          type="button"
          data-testid="dsa-palette-collapse"
          aria-label="Collapse components"
          onClick={() => onToggleOpen(false)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minWidth: "24px",
            minHeight: "24px",
            borderRadius: "6px",
            border: "1px solid transparent",
            background: "transparent",
            color: "#71717a",
            cursor: "pointer",
            fontSize: "13px",
          }}
        >
          ‹
        </button>
      </div>

      {/* Scrollable Component Tiles */}
      <div
        style={{
          overflowY: "auto",
          padding: "10px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div>
          <div
            style={{
              fontSize: "11px",
              fontWeight: 500,
              color: "#71717a",
              marginBottom: "7px",
              paddingLeft: "2px",
            }}
          >
            Click or drag to canvas
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "6px",
            }}
          >
            <button
              type="button"
              data-testid="palette-add-array"
              draggable
              onDragStart={(e) => handleDragStart(e, "array")}
              onClick={() => handleInsertClick("array")}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "10px 6px",
                borderRadius: "9px",
                border: "1px solid #e4e4e7",
                background: "#fafafa",
                cursor: "grab",
                textAlign: "center",
              }}
            >
              <span data-testid="palette-item-array">
                <ArrayPreviewSvg />
              </span>
              <span style={{ fontSize: "11.5px", fontWeight: 500, color: "#18181b" }}>
                Array
              </span>
            </button>

            <button
              type="button"
              data-testid="palette-add-element"
              draggable
              onDragStart={(e) => handleDragStart(e, "array_element")}
              onClick={() => handleInsertClick("array_element")}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "10px 6px",
                borderRadius: "9px",
                border: "1px solid #e4e4e7",
                background: "#fafafa",
                cursor: "grab",
                textAlign: "center",
              }}
            >
              <span data-testid="palette-item-array-element">
                <ElementPreviewSvg />
              </span>
              <span style={{ fontSize: "11.5px", fontWeight: 500, color: "#18181b" }}>
                Array element
              </span>
            </button>

            <button
              type="button"
              data-testid="palette-add-pointer"
              draggable
              onDragStart={(e) => handleDragStart(e, "pointer")}
              onClick={() => handleInsertClick("pointer")}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                padding: "10px 6px",
                borderRadius: "9px",
                border: "1px solid #e4e4e7",
                background: "#fafafa",
                cursor: "grab",
                textAlign: "center",
              }}
            >
              <span data-testid="palette-item-pointer">
                <PointerPreviewSvg />
              </span>
              <span style={{ fontSize: "11.5px", fontWeight: 500, color: "#18181b" }}>
                Pointer
              </span>
            </button>

            <button
              type="button"
              data-testid="palette-add-variable"
              draggable
              onDragStart={(e) => handleDragStart(e, "variable")}
              onClick={() => handleInsertClick("variable")}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "10px 6px",
                borderRadius: "9px",
                border: "1px solid #e4e4e7",
                background: "#fafafa",
                cursor: "grab",
                textAlign: "center",
              }}
            >
              <span data-testid="palette-item-variable">
                <VariablePreviewSvg />
              </span>
              <span style={{ fontSize: "11.5px", fontWeight: 500, color: "#18181b" }}>
                Variable
              </span>
            </button>
          </div>
        </div>

        <p
          role="status"
          style={{
            margin: 0,
            minHeight: notice ? "auto" : 0,
            fontSize: "11px",
            color: "#dc2626",
            padding: notice ? "4px 6px" : 0,
            borderRadius: "6px",
            background: notice ? "#fef2f2" : "transparent",
          }}
        >
          {notice ?? ""}
        </p>

        {/* Future Structures */}
        <section data-testid="palette-upcoming-structures">
          <div
            style={{
              fontSize: "11px",
              fontWeight: 500,
              color: "#71717a",
              marginBottom: "6px",
              paddingLeft: "2px",
            }}
          >
            Coming soon
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {UPCOMING_STRUCTURES.map((item) => (
              <div
                key={item.id}
                data-testid={`palette-upcoming-${item.id}`}
                aria-disabled="true"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "5px 8px",
                  borderRadius: "7px",
                  color: "#71717a",
                  opacity: 0.72,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <UpcomingStructureIcon id={item.id} />
                  <span style={{ fontSize: "12px", fontWeight: 500, color: "#52525b" }}>
                    {item.name}
                  </span>
                </div>
                <span style={{ fontSize: "10.5px", color: "#a1a1aa" }}>
                  Soon
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
};
