/**
 * Unified Canvas Manipulation Engine — SMART ZERO Phase V
 *
 * Provides deterministic, undo/redo-compatible manipulation operations over
 * Excalidraw scene elements:
 * - Selection & multi-selection (including groups & nested groups)
 * - Movement & connected-arrow synchronization
 * - Constraint-aware resizing & transformation
 * - Grouping, ungrouping & nested grouping
 * - Alignment & distribution
 * - Layer ordering (bring forward, send backward, front, back)
 * - Locking & protection
 * - Copy, cut, paste, duplicate & delete with ID/group/binding remapping
 * - Style editing & connector manipulation
 * - Context-aware action resolution
 * - Manual modification preservation across AI updates
 */

import { newArrowElement, newElementWith } from "@excalidraw/element";
import { pointFrom } from "@excalidraw/math";
import type {
  Arrowhead,
  ExcalidrawElement,
  StrokeStyle,
} from "@excalidraw/element/types";

import { VisualElementRegistry } from "../visual-elements/element-registry";
import { computePerimeterPoint } from "../connector-renderer";

export type SelectionMode = "replace" | "add" | "remove" | "toggle";
export type AlignmentKind =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "center_x"
  | "center_y";
export type LayerOrderAction =
  | "bring_forward"
  | "send_backward"
  | "bring_to_front"
  | "send_to_back";

export interface CanvasStylePatch {
  strokeColor?: string;
  backgroundColor?: string;
  opacity?: number;
  strokeWidth?: number;
  strokeStyle?: StrokeStyle;
  fontSize?: number;
  textAlign?: "left" | "center" | "right";
  roundness?: ExcalidrawElement["roundness"];
}

export interface CanvasClipboardPayload {
  elements: ExcalidrawElement[];
  copiedAt: number;
}

export interface CanvasSnapshot {
  elements: ExcalidrawElement[];
  selectedIds: Record<string, boolean>;
  label: string;
  timestamp: number;
}

let idSeq = 0;
function nextManipId(prefix = "el"): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

function markUserModified(el: ExcalidrawElement): Record<string, unknown> {
  return {
    ...(el.customData || {}),
    userModified: true,
    modifiedAt: Date.now(),
  };
}

// ============================================================================
// 1. UNIFIED SELECTION
// ============================================================================

export function selectElements(
  currentSelected: Record<string, boolean>,
  ids: string[],
  mode: SelectionMode = "replace",
): Record<string, boolean> {
  const next: Record<string, boolean> =
    mode === "replace" ? {} : { ...currentSelected };
  for (const id of ids) {
    if (mode === "remove") {
      delete next[id];
    } else if (mode === "toggle") {
      if (next[id]) delete next[id];
      else next[id] = true;
    } else {
      next[id] = true;
    }
  }
  return next;
}

export function selectGroup(
  elements: readonly ExcalidrawElement[],
  groupId: string,
  currentSelected: Record<string, boolean> = {},
  mode: SelectionMode = "replace",
): Record<string, boolean> {
  const memberIds = elements
    .filter((el) => !el.isDeleted && el.groupIds?.includes(groupId))
    .map((el) => el.id);
  return selectElements(currentSelected, memberIds, mode);
}

export function selectAllElements(
  elements: readonly ExcalidrawElement[],
  options: { includeLocked?: boolean } = {},
): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const el of elements) {
    if (el.isDeleted) continue;
    if (!options.includeLocked && el.locked) continue;
    next[el.id] = true;
  }
  return next;
}

export function getSelectedElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
): ExcalidrawElement[] {
  return elements.filter((el) => !el.isDeleted && Boolean(selectedIds[el.id]));
}

// ============================================================================
// 2. CONNECTOR SYNCHRONIZATION & INTERACTION
// ============================================================================

export function syncAttachedConnectors(
  elements: readonly ExcalidrawElement[],
  movedIds: Set<string>,
): ExcalidrawElement[] {
  if (movedIds.size === 0) return [...elements];
  const byId = new Map(elements.map((e) => [e.id, e]));
  const updatedArrows = new Map<string, ExcalidrawElement>();
  const movedArrowMidpoints = new Map<string, { mx: number; my: number }>();

  for (const el of elements) {
    if (el.isDeleted || el.type !== "arrow") continue;
    const arrow = el as any;
    const startId = arrow.startBinding?.elementId as string | undefined;
    const endId = arrow.endBinding?.elementId as string | undefined;
    if (
      (!startId || !movedIds.has(startId)) &&
      (!endId || !movedIds.has(endId))
    ) {
      continue;
    }

    const startTarget = startId ? byId.get(startId) : undefined;
    const endTarget = endId ? byId.get(endId) : undefined;
    const lastPt =
      arrow.points && arrow.points.length > 0
        ? arrow.points[arrow.points.length - 1]
        : [100, 0];

    const fallbackEnd = {
      x: arrow.x + lastPt[0],
      y: arrow.y + lastPt[1],
    };
    const startCenter = startTarget
      ? {
          x: startTarget.x + (startTarget.width || 0) / 2,
          y: startTarget.y + (startTarget.height || 0) / 2,
        }
      : { x: arrow.x, y: arrow.y };
    const endCenter = endTarget
      ? {
          x: endTarget.x + (endTarget.width || 0) / 2,
          y: endTarget.y + (endTarget.height || 0) / 2,
        }
      : fallbackEnd;

    const toEndpointShape = (type?: string): "rectangle" | "diamond" | "ellipse" =>
      type === "diamond" ? "diamond" : type === "ellipse" ? "ellipse" : "rectangle";

    const startPt = startTarget
      ? computePerimeterPoint(
          {
            x: startTarget.x,
            y: startTarget.y,
            width: Math.max(1, startTarget.width || 1),
            height: Math.max(1, startTarget.height || 1),
          },
          endCenter,
          toEndpointShape(startTarget.type),
        )
      : startCenter;
    const endPt = endTarget
      ? computePerimeterPoint(
          {
            x: endTarget.x,
            y: endTarget.y,
            width: Math.max(1, endTarget.width || 1),
            height: Math.max(1, endTarget.height || 1),
          },
          startCenter,
          toEndpointShape(endTarget.type),
        )
      : endCenter;

    const sx = Math.round(startPt.x);
    const sy = Math.round(startPt.y);
    const ex = Math.round(endPt.x);
    const ey = Math.round(endPt.y);

    updatedArrows.set(
      el.id,
      newElementWith(el as any, {
        x: sx,
        y: sy,
        points: [pointFrom(0, 0), pointFrom(ex - sx, ey - sy)],
      }),
    );
    movedArrowMidpoints.set(el.id, {
      mx: Math.round((sx + ex) / 2),
      my: Math.round((sy + ey) / 2),
    });
  }

  if (updatedArrows.size === 0) return [...elements];

  return elements.map((el) => {
    const updatedArrow = updatedArrows.get(el.id);
    if (updatedArrow) return updatedArrow;
    if (el.type === "text" && !el.isDeleted) {
      const arrowId =
        ((el as any).containerId as string | undefined) ||
        (el.customData?.forArrowId as string | undefined);
      const mid = arrowId ? movedArrowMidpoints.get(arrowId) : undefined;
      if (mid) {
        return newElementWith(el as any, {
          x: Math.round(mid.mx - (el.width || 40) / 2),
          y: Math.round(mid.my - (el.height || 16) / 2),
        });
      }
    }
    return el;
  });
}

export function attachConnectorBetween(
  elements: readonly ExcalidrawElement[],
  fromId: string,
  toId: string,
  options: {
    id?: string;
    strokeColor?: string;
    strokeStyle?: StrokeStyle;
    startArrowhead?: Arrowhead | null;
    endArrowhead?: Arrowhead | null;
  } = {},
): ExcalidrawElement[] {
  const fromEl = elements.find((e) => e.id === fromId && !e.isDeleted);
  const toEl = elements.find((e) => e.id === toId && !e.isDeleted);
  if (!fromEl || !toEl) return [...elements];

  const sx = Math.round(fromEl.x + (fromEl.width || 0) / 2);
  const sy = Math.round(fromEl.y + (fromEl.height || 0) / 2);
  const ex = Math.round(toEl.x + (toEl.width || 0) / 2);
  const ey = Math.round(toEl.y + (toEl.height || 0) / 2);

  const arrowId = options.id || nextManipId("conn");
  const arrow = newArrowElement({
    type: "arrow",
    x: sx,
    y: sy,
    points: [pointFrom(0, 0), pointFrom(ex - sx, ey - sy)],
    strokeColor: options.strokeColor || "#334155",
    strokeWidth: 2,
    strokeStyle: options.strokeStyle || "solid",
    startArrowhead: options.startArrowhead ?? null,
    endArrowhead: options.endArrowhead ?? "arrow",
    customData: {
      dslId: arrowId,
      semanticId: arrowId,
      role: "connector",
      userModified: true,
    },
  });
  (arrow as any).id = arrowId;
  (arrow as any).startBinding = {
    elementId: fromId,
    focus: 0,
    gap: 4,
    fixedPoint: null,
  };
  (arrow as any).endBinding = {
    elementId: toId,
    focus: 0,
    gap: 4,
    fixedPoint: null,
  };

  const updated = elements.map((el) => {
    if (el.id !== fromId && el.id !== toId) return el;
    const prevBound = Array.isArray(el.boundElements) ? el.boundElements : [];
    return newElementWith(el as any, {
      boundElements: [...prevBound, { id: arrowId, type: "arrow" }],
    });
  });

  return [...updated, arrow];
}

export function updateConnectorProperties(
  elements: readonly ExcalidrawElement[],
  connectorId: string,
  patch: {
    startArrowhead?: Arrowhead | null;
    endArrowhead?: Arrowhead | null;
    strokeStyle?: StrokeStyle;
    strokeColor?: string;
    reverseDirection?: boolean;
  },
): ExcalidrawElement[] {
  return elements.map((el) => {
    if (el.id !== connectorId || el.type !== "arrow") return el;
    const arrow = el as any;
    const updates: Record<string, any> = {
      customData: markUserModified(el),
    };
    if (patch.startArrowhead !== undefined) {
      updates.startArrowhead = patch.startArrowhead;
    }
    if (patch.endArrowhead !== undefined) {
      updates.endArrowhead = patch.endArrowhead;
    }
    if (patch.strokeStyle !== undefined) {
      updates.strokeStyle = patch.strokeStyle;
    }
    if (patch.strokeColor !== undefined) {
      updates.strokeColor = patch.strokeColor;
    }
    if (patch.reverseDirection) {
      updates.startArrowhead = arrow.endArrowhead ?? null;
      updates.endArrowhead = arrow.startArrowhead ?? null;
      updates.startBinding = arrow.endBinding ?? null;
      updates.endBinding = arrow.startBinding ?? null;
    }
    return newElementWith(el as any, updates);
  });
}

// ============================================================================
// 3. MOVEMENT & RESIZING
// ============================================================================

export function moveSelectedElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  dx: number,
  dy: number,
): ExcalidrawElement[] {
  const movedIds = new Set<string>();
  const moved = elements.map((el) => {
    if (el.isDeleted || !selectedIds[el.id] || el.locked) return el;
    movedIds.add(el.id);
    return newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      customData: markUserModified(el),
    });
  });
  return syncAttachedConnectors(moved, movedIds);
}

export function resizeElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  options: {
    width?: number;
    height?: number;
    scaleX?: number;
    scaleY?: number;
    preserveAspectRatio?: boolean;
  },
): ExcalidrawElement[] {
  const resizedIds = new Set<string>();
  const resized = elements.map((el) => {
    if (el.isDeleted || !selectedIds[el.id] || el.locked) return el;
    const primType =
      (el.customData?.shapeKind as string | undefined) ||
      (el.customData?.primitiveType as string | undefined);
    const def = primType ? VisualElementRegistry.get(primType) : undefined;
    const minW = def?.validationRules.minWidth ?? 24;
    const minH = def?.validationRules.minHeight ?? 20;

    let nextW = el.width;
    let nextH = el.height;

    if (typeof options.width === "number") {
      nextW = options.width;
      if (options.preserveAspectRatio && el.width > 0) {
        nextH = Math.round((options.width / el.width) * el.height);
      }
    }
    if (typeof options.height === "number" && !options.preserveAspectRatio) {
      nextH = options.height;
    }
    if (typeof options.scaleX === "number") {
      nextW = Math.round(el.width * options.scaleX);
      if (options.preserveAspectRatio) {
        nextH = Math.round(el.height * options.scaleX);
      }
    }
    if (typeof options.scaleY === "number" && !options.preserveAspectRatio) {
      nextH = Math.round(el.height * options.scaleY);
    }

    nextW = Math.max(minW, Math.min(2400, Math.round(nextW)));
    nextH = Math.max(minH, Math.min(2400, Math.round(nextH)));
    resizedIds.add(el.id);

    return newElementWith(el as any, {
      width: nextW,
      height: nextH,
      customData: markUserModified(el),
    });
  });

  return syncAttachedConnectors(resized, resizedIds);
}

// ============================================================================
// 4. GROUPING & UNGROUPING (INCLUDING NESTED GROUPS)
// ============================================================================

export function groupElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  groupId: string = nextManipId("grp"),
): { elements: ExcalidrawElement[]; groupId: string } {
  const selectedCount = elements.filter(
    (el) => !el.isDeleted && selectedIds[el.id] && !el.locked,
  ).length;
  if (selectedCount < 2) {
    return { elements: [...elements], groupId };
  }

  const next = elements.map((el) => {
    if (el.isDeleted || !selectedIds[el.id] || el.locked) return el;
    const existingGroups = Array.isArray(el.groupIds) ? el.groupIds : [];
    if (existingGroups.includes(groupId)) return el;
    return newElementWith(el as any, {
      groupIds: [...existingGroups, groupId],
      customData: markUserModified(el),
    });
  });

  return { elements: next, groupId };
}

export function ungroupElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
): ExcalidrawElement[] {
  const groupIdsToRemove = new Set<string>();
  for (const el of elements) {
    if (!el.isDeleted && selectedIds[el.id] && el.groupIds?.length) {
      // Remove outermost groupId to support nested groups cleanly
      groupIdsToRemove.add(el.groupIds[el.groupIds.length - 1]);
    }
  }
  if (groupIdsToRemove.size === 0) return [...elements];

  return elements.map((el) => {
    if (el.isDeleted || !el.groupIds?.length) return el;
    const nextGroups = el.groupIds.filter((g) => !groupIdsToRemove.has(g));
    if (nextGroups.length === el.groupIds.length) return el;
    return newElementWith(el as any, {
      groupIds: nextGroups,
      customData: markUserModified(el),
    });
  });
}

// ============================================================================
// 5. ALIGNMENT & DISTRIBUTION
// ============================================================================

export function alignElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  alignment: AlignmentKind,
): ExcalidrawElement[] {
  const targets = elements.filter(
    (el) => !el.isDeleted && selectedIds[el.id] && !el.locked,
  );
  if (targets.length < 2) return [...elements];

  const minX = Math.min(...targets.map((e) => e.x));
  const maxX = Math.max(...targets.map((e) => e.x + e.width));
  const minY = Math.min(...targets.map((e) => e.y));
  const maxY = Math.max(...targets.map((e) => e.y + e.height));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  const movedIds = new Set<string>();
  const aligned = elements.map((el) => {
    if (el.isDeleted || !selectedIds[el.id] || el.locked) return el;
    let nextX = el.x;
    let nextY = el.y;
    switch (alignment) {
      case "left":
        nextX = minX;
        break;
      case "right":
        nextX = maxX - el.width;
        break;
      case "center_x":
        nextX = Math.round(centerX - el.width / 2);
        break;
      case "top":
        nextY = minY;
        break;
      case "bottom":
        nextY = maxY - el.height;
        break;
      case "center_y":
        nextY = Math.round(centerY - el.height / 2);
        break;
    }
    movedIds.add(el.id);
    return newElementWith(el as any, {
      x: Math.round(nextX),
      y: Math.round(nextY),
      customData: markUserModified(el),
    });
  });

  return syncAttachedConnectors(aligned, movedIds);
}

export function distributeElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  axis: "horizontal" | "vertical",
): ExcalidrawElement[] {
  const targets = elements
    .filter((el) => !el.isDeleted && selectedIds[el.id] && !el.locked)
    .sort((a, b) => (axis === "horizontal" ? a.x - b.x : a.y - b.y));
  if (targets.length < 3) return [...elements];

  const first = targets[0];
  const last = targets[targets.length - 1];
  const totalSpan =
    axis === "horizontal"
      ? last.x + last.width - first.x
      : last.y + last.height - first.y;
  const occupied = targets.reduce(
    (sum, el) => sum + (axis === "horizontal" ? el.width : el.height),
    0,
  );
  const gap = (totalSpan - occupied) / (targets.length - 1);

  const posMap = new Map<string, number>();
  let cursor = axis === "horizontal" ? first.x : first.y;
  for (const el of targets) {
    posMap.set(el.id, Math.round(cursor));
    cursor += (axis === "horizontal" ? el.width : el.height) + gap;
  }

  const movedIds = new Set<string>();
  const distributed = elements.map((el) => {
    const newCoord = posMap.get(el.id);
    if (newCoord === undefined) return el;
    movedIds.add(el.id);
    return newElementWith(el as any, {
      x: axis === "horizontal" ? newCoord : el.x,
      y: axis === "vertical" ? newCoord : el.y,
      customData: markUserModified(el),
    });
  });

  return syncAttachedConnectors(distributed, movedIds);
}

// ============================================================================
// 6. LAYER & ORDERING CONTROLS
// ============================================================================

export function reorderLayers(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  action: LayerOrderAction,
): ExcalidrawElement[] {
  const list = [...elements];
  const isSel = (el: ExcalidrawElement) => !el.isDeleted && Boolean(selectedIds[el.id]);

  if (action === "bring_to_front") {
    const unselected = list.filter((e) => !isSel(e));
    const selected = list.filter(isSel);
    return [...unselected, ...selected];
  }
  if (action === "send_to_back") {
    const unselected = list.filter((e) => !isSel(e));
    const selected = list.filter(isSel);
    return [...selected, ...unselected];
  }
  if (action === "bring_forward") {
    for (let i = list.length - 2; i >= 0; i--) {
      if (isSel(list[i]) && !isSel(list[i + 1])) {
        const tmp = list[i];
        list[i] = list[i + 1];
        list[i + 1] = tmp;
      }
    }
    return list;
  }
  // send_backward
  for (let i = 1; i < list.length; i++) {
    if (isSel(list[i]) && !isSel(list[i - 1])) {
      const tmp = list[i];
      list[i] = list[i - 1];
      list[i - 1] = tmp;
    }
  }
  return list;
}

// ============================================================================
// 7. LOCKING & PROTECTION
// ============================================================================

export function setElementsLocked(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  locked: boolean,
): ExcalidrawElement[] {
  return elements.map((el) => {
    if (el.isDeleted || !selectedIds[el.id]) return el;
    return newElementWith(el as any, {
      locked,
      customData: markUserModified(el),
    });
  });
}

// ============================================================================
// 8. COPY, CUT, PASTE, DUPLICATE & DELETE
// ============================================================================

export function copyElementsToClipboard(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
): CanvasClipboardPayload {
  const selected = elements.filter((el) => !el.isDeleted && Boolean(selectedIds[el.id]));
  return {
    elements: selected.map((el) => JSON.parse(JSON.stringify(el))),
    copiedAt: Date.now(),
  };
}

export function deleteElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
): ExcalidrawElement[] {
  const deletedIds = new Set(
    elements
      .filter((el) => !el.isDeleted && selectedIds[el.id] && !el.locked)
      .map((el) => el.id),
  );
  if (deletedIds.size === 0) return [...elements];

  return elements.map((el) => {
    if (deletedIds.has(el.id)) {
      return newElementWith(el as any, { isDeleted: true });
    }
    if (Array.isArray(el.boundElements) && el.boundElements.some((b) => deletedIds.has(b.id))) {
      return newElementWith(el as any, {
        boundElements: el.boundElements.filter((b) => !deletedIds.has(b.id)),
      });
    }
    return el;
  });
}

export function cutElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
): { elements: ExcalidrawElement[]; clipboard: CanvasClipboardPayload } {
  const clipboard = copyElementsToClipboard(elements, selectedIds);
  const next = deleteElements(elements, selectedIds);
  return { elements: next, clipboard };
}

export function pasteElementsFromClipboard(
  elements: readonly ExcalidrawElement[],
  clipboard: CanvasClipboardPayload,
  offset: { dx: number; dy: number } = { dx: 32, dy: 32 },
): { elements: ExcalidrawElement[]; pastedIds: string[] } {
  if (!clipboard.elements.length) {
    return { elements: [...elements], pastedIds: [] };
  }

  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();

  for (const src of clipboard.elements) {
    idMap.set(src.id, nextManipId("paste"));
    for (const g of src.groupIds || []) {
      if (!groupMap.has(g)) {
        groupMap.set(g, nextManipId("pgrp"));
      }
    }
  }

  const pasted: ExcalidrawElement[] = clipboard.elements.map((src) => {
    const newId = idMap.get(src.id)!;
    const clone: any = JSON.parse(JSON.stringify(src));
    clone.id = newId;
    clone.x = Math.round(src.x + offset.dx);
    clone.y = Math.round(src.y + offset.dy);
    clone.locked = false;
    clone.isDeleted = false;
    clone.groupIds = (src.groupIds || []).map((g) => groupMap.get(g) || g);
    if (clone.startBinding?.elementId && idMap.has(clone.startBinding.elementId)) {
      clone.startBinding.elementId = idMap.get(clone.startBinding.elementId);
    }
    if (clone.endBinding?.elementId && idMap.has(clone.endBinding.elementId)) {
      clone.endBinding.elementId = idMap.get(clone.endBinding.elementId);
    }
    if (Array.isArray(clone.boundElements)) {
      clone.boundElements = clone.boundElements
        .filter((b: any) => idMap.has(b.id))
        .map((b: any) => ({ ...b, id: idMap.get(b.id) }));
    }
    clone.customData = {
      ...(src.customData || {}),
      dslId: newId,
      userModified: true,
    };
    return clone as ExcalidrawElement;
  });

  return {
    elements: [...elements, ...pasted],
    pastedIds: pasted.map((e) => e.id),
  };
}

export function duplicateElements(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  offset: { dx: number; dy: number } = { dx: 28, dy: 28 },
): { elements: ExcalidrawElement[]; duplicatedIds: string[] } {
  const clip = copyElementsToClipboard(elements, selectedIds);
  const res = pasteElementsFromClipboard(elements, clip, offset);
  return { elements: res.elements, duplicatedIds: res.pastedIds };
}

// ============================================================================
// 9. STYLE EDITING & CONTEXTUAL ACTIONS
// ============================================================================

export function updateElementsStyle(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  stylePatch: CanvasStylePatch,
): ExcalidrawElement[] {
  return elements.map((el) => {
    if (el.isDeleted || !selectedIds[el.id] || el.locked) return el;
    const patch: Record<string, any> = {
      customData: markUserModified(el),
    };
    if (stylePatch.strokeColor !== undefined) patch.strokeColor = stylePatch.strokeColor;
    if (stylePatch.backgroundColor !== undefined) patch.backgroundColor = stylePatch.backgroundColor;
    if (stylePatch.opacity !== undefined) patch.opacity = stylePatch.opacity;
    if (stylePatch.strokeWidth !== undefined) patch.strokeWidth = stylePatch.strokeWidth;
    if (stylePatch.strokeStyle !== undefined) patch.strokeStyle = stylePatch.strokeStyle;
    if (stylePatch.roundness !== undefined) patch.roundness = stylePatch.roundness;
    if (el.type === "text") {
      if (stylePatch.fontSize !== undefined) patch.fontSize = stylePatch.fontSize;
      if (stylePatch.textAlign !== undefined) patch.textAlign = stylePatch.textAlign;
    }
    return newElementWith(el as any, patch);
  });
}

export function getContextualActionsForSelection(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
): string[] {
  const selected = getSelectedElements(elements, selectedIds);
  if (selected.length === 0) return [];

  const hasUnlocked = selected.some((e) => !e.locked);
  const hasLocked = selected.some((e) => e.locked);
  const hasGroup = selected.some((e) => (e.groupIds?.length ?? 0) > 0);

  const actions = ["copy"];
  if (hasUnlocked) {
    actions.push("duplicate", "delete", "style", "bring_forward", "send_backward", "lock");
  }
  if (hasLocked) {
    actions.push("unlock");
  }
  if (selected.length >= 2 && hasUnlocked) {
    actions.push("group", "align_left", "align_center_x", "align_top");
  }
  if (selected.length === 2 && hasUnlocked) {
    actions.push("connect");
  }
  if (selected.length >= 3 && hasUnlocked) {
    actions.push("distribute_horizontal", "distribute_vertical");
  }
  if (hasGroup) {
    actions.push("ungroup");
  }
  return actions;
}

// ============================================================================
// 10. UNDO / REDO HISTORY MANAGER & MANUAL EDIT PRESERVATION
// ============================================================================

export class CanvasHistoryManager {
  private undoStack: CanvasSnapshot[] = [];
  private redoStack: CanvasSnapshot[] = [];
  private maxSnapshots = 50;

  public pushSnapshot(
    elements: readonly ExcalidrawElement[],
    selectedIds: Record<string, boolean>,
    label: string,
  ): void {
    this.undoStack.push({
      elements: elements.map((e) => JSON.parse(JSON.stringify(e))),
      selectedIds: { ...selectedIds },
      label,
      timestamp: Date.now(),
    });
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(
    currentElements: readonly ExcalidrawElement[],
    currentSelected: Record<string, boolean>,
  ): CanvasSnapshot | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push({
      elements: currentElements.map((e) => JSON.parse(JSON.stringify(e))),
      selectedIds: { ...currentSelected },
      label: "redo",
      timestamp: Date.now(),
    });
    return prev;
  }

  public redo(
    currentElements: readonly ExcalidrawElement[],
    currentSelected: Record<string, boolean>,
  ): CanvasSnapshot | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push({
      elements: currentElements.map((e) => JSON.parse(JSON.stringify(e))),
      selectedIds: { ...currentSelected },
      label: "undo",
      timestamp: Date.now(),
    });
    return next;
  }
}

/**
 * Preserves manual user modifications (position, size, style, lock, groups)
 * when AI regenerates or reconciles elements with matching semantic/dsl IDs.
 */
export function preserveManualModifications(
  existingElements: readonly ExcalidrawElement[],
  incomingAiElements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  const modifiedByKey = new Map<string, ExcalidrawElement>();
  for (const el of existingElements) {
    if (el.customData?.userModified) {
      const key =
        (el.customData?.dslId as string | undefined) ||
        (el.customData?.semanticId as string | undefined) ||
        el.id;
      modifiedByKey.set(key, el);
    }
  }
  if (modifiedByKey.size === 0) return [...incomingAiElements];

  return incomingAiElements.map((aiEl) => {
    const key =
      (aiEl.customData?.dslId as string | undefined) ||
      (aiEl.customData?.semanticId as string | undefined) ||
      aiEl.id;
    const userEl = modifiedByKey.get(key);
    if (!userEl) return aiEl;

    return newElementWith(aiEl as any, {
      x: userEl.x,
      y: userEl.y,
      width: userEl.width,
      height: userEl.height,
      strokeColor: userEl.strokeColor,
      backgroundColor: userEl.backgroundColor,
      opacity: userEl.opacity,
      locked: userEl.locked,
      groupIds: userEl.groupIds,
      ...(aiEl.type === "text" && userEl.type === "text"
        ? { text: (userEl as any).text, originalText: (userEl as any).originalText }
        : {}),
      customData: {
        ...(aiEl.customData || {}),
        ...(userEl.customData?.visualProps
          ? { visualProps: userEl.customData.visualProps }
          : {}),
        ...(userEl.customData?.visualElementType
          ? { visualElementType: userEl.customData.visualElementType }
          : {}),
        userModified: true,
      },
    });
  });
}
