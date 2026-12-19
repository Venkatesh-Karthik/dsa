/**
 * DSA Notebook — Deterministic Excalidraw DSA Renderer & Two-Way Sync
 *
 * Projects the canonical DsaNotebookState onto Excalidraw elements by reusing
 * existing visual primitives (array-cell, pointer, design-tokens) while
 * keeping all user-created whiteboard drawings/annotations untouched.
 */

import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
  syncInvalidIndices,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { createArrayCell } from "../../ai/visual-primitives/array-cell";
import { createPointer } from "../../ai/visual-primitives/pointer";
import {
  FONT_FAMILY,
  PALETTE,
  TOKENS,
  mapSemanticStateToNodeTokens,
} from "../../ai/visual-primitives/design-tokens";

import type {
  ArrayStructure,
  CanvasSelectionSummary,
  CanvasSelectionTarget,
  CanvasUserAnnotation,
  ComparisonOperandResolved,
  DsaHighlightStyle,
  DsaNotebookState,
  DsaPointer,
  UserCanvasSyncPayload,
} from "../../../server/dsa/dsaStateModel";

export type DsaLayoutOverrides = Record<
  string,
  { originX: number; originY: number }
>;

interface CellGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BoxBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ARRAY_START_X = 340;
export const ARRAY_START_Y = 195;
export const ARRAY_VERTICAL_SPACING = 210;
const CELL_WIDTH = TOKENS.GEOMETRY.cellWidth; // 64
const CELL_HEIGHT = TOKENS.GEOMETRY.cellHeight; // 64
const CELL_GAP = 10;
const VARIABLE_WIDTH = 160;
const VARIABLE_HEIGHT = 60;
const VARIABLE_GAP = 16;

function boxesOverlap(a: BoxBounds, b: BoxBounds, padding = 10): boolean {
  return (
    a.x < b.x + b.width + padding &&
    a.x + a.width + padding > b.x &&
    a.y < b.y + b.height + padding &&
    a.y + a.height + padding > b.y
  );
}

function createCenteredText(
  opts: {
    text: string;
    fontSize: number;
    fontFamily: number;
    strokeColor: string;
    groupIds?: string[];
    customData?: Record<string, unknown>;
  },
  centerX: number,
  centerY: number,
): ExcalidrawTextElement {
  const el = newTextElement({
    text: opts.text,
    x: centerX,
    y: centerY,
    fontSize: opts.fontSize,
    fontFamily: opts.fontFamily as any,
    textAlign: "center",
    verticalAlign: "middle",
    autoResize: true,
    strokeColor: opts.strokeColor,
    groupIds: opts.groupIds,
    customData: opts.customData,
  });

  const measuredW = el.width > 0 ? el.width : opts.text.length * opts.fontSize * 0.6;
  const measuredH = el.height > 0 ? el.height : opts.fontSize * 1.25;

  return newElementWith(el, {
    x: Math.round(centerX - measuredW / 2),
    y: Math.round(centerY - measuredH / 2),
  });
}

function mapHighlightToPrimitiveAndColors(style?: DsaHighlightStyle): {
  primitiveHighlight?: string;
  strokeColor?: string;
  backgroundColor?: string;
  textColor?: string;
} {
  if (!style) return {};
  switch (style) {
    case "compare":
      return {
        primitiveHighlight: "decision",
        strokeColor: PALETTE.indigo600,
        backgroundColor: PALETTE.indigo50,
        textColor: PALETTE.indigo600,
      };
    case "warning":
      return {
        primitiveHighlight: "path",
        strokeColor: PALETTE.amber600,
        backgroundColor: PALETTE.amber50,
        textColor: PALETTE.amber600,
      };
    case "accent":
      return {
        primitiveHighlight: "decision",
        strokeColor: PALETTE.indigo500,
        backgroundColor: PALETTE.indigo50,
        textColor: PALETTE.indigo600,
      };
    case "current":
    case "found":
    case "target":
    case "visited":
    case "eliminated": {
      const tokens = mapSemanticStateToNodeTokens(style);
      return {
        primitiveHighlight: style,
        strokeColor: tokens.stroke,
        backgroundColor: tokens.fill,
        textColor: tokens.textPrimary,
      };
    }
    default:
      return {};
  }
}

function stampDsaElement(
  el: ExcalidrawElement,
  extraData: Record<string, unknown>,
): ExcalidrawElement {
  return newElementWith(el, {
    customData: {
      ...(el.customData || {}),
      isDsaMcp: true,
      ...extraData,
    },
  });
}

function renderArrayStructure(
  array: ArrayStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const arrayGroupId = `dsa_arr_group_${array.id}`;

  // Place array title cleanly above the pointer lane so it never collides with pointer at index 0
  const titleText = `${array.label || array.id}  [${array.elements.length}]`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 102,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [arrayGroupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `array_title:${array.id}`,
      dsaKind: "array_title",
      dsaStructureId: array.id,
    }),
  );
  occupiedBoxes.push({
    x: titleEl.x,
    y: titleEl.y,
    width: Math.max(titleEl.width, titleText.length * 9),
    height: Math.max(titleEl.height, 22),
  });

  array.elements.forEach((cell, idx) => {
    const cellX = originX + idx * (CELL_WIDTH + CELL_GAP);
    const cellY = originY;
    const hl = state.highlights[cell.elementId];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style);

    const primitive = createArrayCell({
      id: `${array.id}_${cell.elementId}`,
      x: cellX,
      y: cellY,
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
      value: cell.value === null ? "null" : String(cell.value),
      index: idx,
      highlight: mapped.primitiveHighlight,
      strokeColor: mapped.strokeColor,
      backgroundColor: mapped.backgroundColor,
    });

    cellGeomByElementId.set(cell.elementId, {
      x: cellX,
      y: cellY,
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
    });
    occupiedBoxes.push({
      x: cellX,
      y: cellY,
      width: CELL_WIDTH,
      height: CELL_HEIGHT + 24,
    });

    const cellGroupId = `${array.id}_${cell.elementId}-group`;
    const cellValueStr = cell.value === null ? "null" : String(cell.value);
    const valueFontSize =
      cellValueStr.length >= 5 ? 13 : cellValueStr.length >= 4 ? 15 : 17;

    primitive.allElements.forEach((subEl) => {
      const subRole = (subEl.customData?.subRole as string | undefined) || "rect";
      const dsaKey = `array_cell:${array.id}:${cell.elementId}:${subRole}`;

      let adjustedEl: ExcalidrawElement = subEl;
      if (subRole === "value" && subEl.type === "text") {
        adjustedEl = createCenteredText(
          {
            text: cellValueStr,
            fontSize: valueFontSize,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: mapped.textColor ?? PALETTE.slate800,
            groupIds: [cellGroupId, arrayGroupId],
            customData: subEl.customData,
          },
          cellX + CELL_WIDTH / 2,
          cellY + CELL_HEIGHT / 2,
        );
      } else if (subRole === "index" && subEl.type === "text") {
        adjustedEl = createCenteredText(
          {
            text: String(idx),
            fontSize: 12,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds: [cellGroupId, arrayGroupId],
            customData: subEl.customData,
          },
          cellX + CELL_WIDTH / 2,
          cellY + CELL_HEIGHT + 14,
        );
      } else {
        adjustedEl = newElementWith(subEl, {
          roundness: { type: 3 },
          groupIds: [cellGroupId, arrayGroupId],
        });
      }

      const stamped = stampDsaElement(adjustedEl, {
        dsaKey,
        dsaKind: "array_cell",
        dsaStructureId: array.id,
        dsaElementId: cell.elementId,
        dsaIndex: idx,
        dsaSubRole: subRole,
        dsaValue: cell.value,
      });
      elements.push(stamped);
      if (subRole === "rect") {
        rectByKey.set(`el:${cell.elementId}`, stamped);
      }
    });
  });

  return elements;
}

function renderPointersForArray(
  array: ArrayStructure,
  originX: number,
  originY: number,
  pointers: DsaPointer[],
  cellGeomByElementId: Map<string, CellGeometry>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const boundGroups = new Map<string, DsaPointer[]>();
  const detached: DsaPointer[] = [];

  for (const ptr of pointers) {
    if (ptr.targetIndex === null || !ptr.targetElementId) {
      detached.push(ptr);
      continue;
    }
    const groupKey = `${ptr.targetIndex}:${ptr.placement}`;
    const list = boundGroups.get(groupKey) || [];
    list.push(ptr);
    boundGroups.set(groupKey, list);
  }

  for (const group of boundGroups.values()) {
    group.forEach((ptr, slotIdx) => {
      const geom = ptr.targetElementId
        ? cellGeomByElementId.get(ptr.targetElementId)
        : undefined;
      if (!geom) return;

      const labelTextEl = createCenteredText(
        {
          text: ptr.name,
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: ptr.color || PALETTE.purple600,
        },
        0,
        0,
      );
      const pillW = Math.max(30, Math.ceil(labelTextEl.width) + 16);
      const pillH = 24;
      const spread = (slotIdx - (group.length - 1) / 2) * (pillW + 8);
      const anchorX = geom.x + geom.width / 2 + spread;
      const stroke = ptr.color || PALETTE.purple600;
      const groupId = `ptr_${ptr.id}-group`;

      if (ptr.placement === "above") {
        const pillCenterY = geom.y - 54;
        const arrowStartY = pillCenterY + pillH / 2 + 2;
        const arrowTargetY = geom.y - 6;

        const prim = createPointer({
          id: `ptr_${ptr.id}`,
          x: anchorX,
          y: arrowStartY,
          targetX: anchorX,
          targetY: arrowTargetY,
          label: ptr.name,
          highlight: "target",
          placement: "above",
        });

        const badgeRect = newElement({
          type: "rectangle",
          x: Math.round(anchorX - pillW / 2),
          y: Math.round(pillCenterY - pillH / 2),
          width: pillW,
          height: pillH,
          strokeColor: stroke,
          backgroundColor: PALETTE.purple50,
          fillStyle: "solid",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: { type: 3 },
          groupIds: [groupId],
        });

        const badgeLabel = createCenteredText(
          {
            text: ptr.name,
            fontSize: 13,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: stroke,
            groupIds: [groupId],
          },
          anchorX,
          pillCenterY,
        );

        const arrowEl = prim.allElements.find((e) => e.type === "arrow");
        elements.push(
          stampDsaElement(badgeRect, {
            dsaKey: `pointer:${ptr.id}:badge_rect`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "badge_rect",
          }),
          stampDsaElement(badgeLabel, {
            dsaKey: `pointer:${ptr.id}:label`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "label",
          }),
        );
        if (arrowEl) {
          elements.push(
            stampDsaElement(
              newElementWith(arrowEl, { strokeColor: stroke, groupIds: [groupId] }),
              {
                dsaKey: `pointer:${ptr.id}:arrow`,
                dsaKind: "pointer",
                dsaPointerId: ptr.id,
                dsaPointerName: ptr.name,
                dsaStructureId: ptr.targetStructureId,
                dsaElementId: ptr.targetElementId,
                dsaIndex: ptr.targetIndex,
                dsaSubRole: "arrow",
              },
            ),
          );
        }

        occupiedBoxes.push({
          x: badgeRect.x,
          y: badgeRect.y,
          width: pillW,
          height: arrowTargetY - badgeRect.y,
        });
      } else {
        const arrowTargetY = geom.y + geom.height + 28;
        const arrowStartY = geom.y + geom.height + 58;
        const pillCenterY = arrowStartY + pillH / 2 + 4;

        const prim = createPointer({
          id: `ptr_${ptr.id}`,
          x: anchorX,
          y: arrowStartY,
          targetX: anchorX,
          targetY: arrowTargetY,
          label: ptr.name,
          highlight: "target",
          placement: "below",
        });

        const badgeRect = newElement({
          type: "rectangle",
          x: Math.round(anchorX - pillW / 2),
          y: Math.round(pillCenterY - pillH / 2),
          width: pillW,
          height: pillH,
          strokeColor: stroke,
          backgroundColor: PALETTE.purple50,
          fillStyle: "solid",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: { type: 3 },
          groupIds: [groupId],
        });

        const badgeLabel = createCenteredText(
          {
            text: ptr.name,
            fontSize: 13,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: stroke,
            groupIds: [groupId],
          },
          anchorX,
          pillCenterY,
        );

        const arrowEl = prim.allElements.find((e) => e.type === "arrow");
        elements.push(
          stampDsaElement(badgeRect, {
            dsaKey: `pointer:${ptr.id}:badge_rect`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "badge_rect",
          }),
          stampDsaElement(badgeLabel, {
            dsaKey: `pointer:${ptr.id}:label`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "label",
          }),
        );
        if (arrowEl) {
          elements.push(
            stampDsaElement(
              newElementWith(arrowEl, { strokeColor: stroke, groupIds: [groupId] }),
              {
                dsaKey: `pointer:${ptr.id}:arrow`,
                dsaKind: "pointer",
                dsaPointerId: ptr.id,
                dsaPointerName: ptr.name,
                dsaStructureId: ptr.targetStructureId,
                dsaElementId: ptr.targetElementId,
                dsaIndex: ptr.targetIndex,
                dsaSubRole: "arrow",
              },
            ),
          );
        }

        occupiedBoxes.push({
          x: badgeRect.x,
          y: arrowTargetY,
          width: pillW,
          height: badgeRect.y + pillH - arrowTargetY,
        });
      }
    });
  }

  // Render detached pointers visibly while avoiding collisions with user annotations or other elements
  const arrayRight =
    originX + array.elements.length * (CELL_WIDTH + CELL_GAP) + 28;
  detached.forEach((ptr, idx) => {
    const labelStr = `${ptr.name} -> null`;
    const measured = createCenteredText(
      {
        text: labelStr,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.rose600,
      },
      0,
      0,
    );
    const badgeW = Math.max(140, Math.ceil(measured.width) + 28);
    const badgeH = 30;

    // Candidate positions: right of array, stepping down if user annotations occupy that region,
    // or directly above-right / below-right
    let badgeX = arrayRight;
    let badgeY = originY + idx * 42;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate: BoxBounds = {
        x: badgeX,
        y: badgeY,
        width: badgeW,
        height: badgeH,
      };
      if (!occupiedBoxes.some((b) => boxesOverlap(candidate, b, 12))) {
        break;
      }
      if (attempt < 6) {
        badgeY += 42;
      } else if (attempt === 6) {
        badgeX = originX;
        badgeY = originY - 142;
      } else {
        badgeX += badgeW + 16;
      }
    }

    occupiedBoxes.push({
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
    });

    const groupId = `ptr_detached_${ptr.id}`;
    const box = newElement({
      type: "rectangle",
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
      strokeColor: PALETTE.rose500,
      backgroundColor: PALETTE.rose50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const text = createCenteredText(
      {
        text: labelStr,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.rose600,
        groupIds: [groupId],
      },
      badgeX + badgeW / 2,
      badgeY + badgeH / 2,
    );
    elements.push(
      stampDsaElement(box, {
        dsaKey: `pointer_detached:${ptr.id}:rect`,
        dsaKind: "pointer",
        dsaPointerId: ptr.id,
        dsaPointerName: ptr.name,
        dsaStructureId: ptr.targetStructureId,
        dsaSubRole: "detached_rect",
      }),
      stampDsaElement(text, {
        dsaKey: `pointer_detached:${ptr.id}:label`,
        dsaKind: "pointer",
        dsaPointerId: ptr.id,
        dsaPointerName: ptr.name,
        dsaStructureId: ptr.targetStructureId,
        dsaSubRole: "detached_label",
      }),
    );
  });

  return elements;
}

export function renderDsaStateToElements(
  state: DsaNotebookState,
  layoutOverrides: DsaLayoutOverrides = {},
  userElements: readonly ExcalidrawElement[] = [],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const cellGeomByElementId = new Map<string, CellGeometry>();
  const rectByKey = new Map<string, ExcalidrawElement>();
  const occupiedBoxes: BoxBounds[] = userElements
    .filter((e) => !e.isDeleted)
    .map((e) => ({
      x: e.x,
      y: e.y,
      width: Math.max(e.width, 40),
      height: Math.max(e.height, 24),
    }));

  const structures = Object.values(state.structures);
  let maxBottomY = ARRAY_START_Y;
  let hasBelowPointers = false;
  for (const ptr of Object.values(state.pointers)) {
    if (ptr.placement === "below" && ptr.targetIndex !== null) {
      hasBelowPointers = true;
    }
  }

  structures.forEach((structure, idx) => {
    const override = layoutOverrides[structure.id];
    const originX = override?.originX ?? ARRAY_START_X;
    const originY =
      override?.originY ?? ARRAY_START_Y + idx * ARRAY_VERTICAL_SPACING;

    const arrayEls = renderArrayStructure(
      structure,
      originX,
      originY,
      state,
      cellGeomByElementId,
      rectByKey,
      occupiedBoxes,
    );
    elements.push(...arrayEls);

    const attachedPointers = Object.values(state.pointers).filter(
      (p) => p.targetStructureId === structure.id,
    );
    const pointerEls = renderPointersForArray(
      structure,
      originX,
      originY,
      attachedPointers,
      cellGeomByElementId,
      occupiedBoxes,
    );
    elements.push(...pointerEls);

    maxBottomY = Math.max(
      maxBottomY,
      originY + CELL_HEIGHT + (hasBelowPointers ? 104 : 48),
    );
  });

  // Render Variables
  const variables = Object.values(state.variables);
  const varsOrigin = layoutOverrides.__variables__ ?? {
    originX: ARRAY_START_X,
    originY: structures.length > 0 ? maxBottomY + 20 : ARRAY_START_Y,
  };

  variables.forEach((variable, idx) => {
    const vx = varsOrigin.originX + idx * (VARIABLE_WIDTH + VARIABLE_GAP);
    const vy = varsOrigin.originY;
    const groupId = `var_group_${variable.name}`;
    const styleTokens = mapSemanticStateToNodeTokens(variable.highlight);

    const rect = newElement({
      type: "rectangle",
      x: vx,
      y: vy,
      width: VARIABLE_WIDTH,
      height: VARIABLE_HEIGHT,
      strokeColor: styleTokens.stroke,
      backgroundColor: styleTokens.fill,
      fillStyle: "solid",
      strokeWidth: styleTokens.strokeWidth,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const nameText = createCenteredText(
      {
        text: variable.name,
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate500,
        groupIds: [groupId],
      },
      vx + VARIABLE_WIDTH / 2,
      vy + 17,
    );
    const valStr = variable.value === null ? "null" : String(variable.value);
    const valueText = createCenteredText(
      {
        text: valStr,
        fontSize: 18,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: styleTokens.textPrimary,
        groupIds: [groupId],
      },
      vx + VARIABLE_WIDTH / 2,
      vy + 41,
    );

    const stampedRect = stampDsaElement(rect, {
      dsaKey: `variable:${variable.name}:rect`,
      dsaKind: "variable",
      dsaVariableName: variable.name,
      dsaSubRole: "rect",
      dsaValue: variable.value,
    });
    rectByKey.set(`var:${variable.name}`, stampedRect);
    occupiedBoxes.push({
      x: vx,
      y: vy,
      width: VARIABLE_WIDTH,
      height: VARIABLE_HEIGHT,
    });

    elements.push(
      stampedRect,
      stampDsaElement(nameText, {
        dsaKey: `variable:${variable.name}:name`,
        dsaKind: "variable",
        dsaVariableName: variable.name,
        dsaSubRole: "name",
      }),
      stampDsaElement(valueText, {
        dsaKey: `variable:${variable.name}:value`,
        dsaKind: "variable",
        dsaVariableName: variable.name,
        dsaSubRole: "value",
        dsaValue: variable.value,
      }),
    );
  });

  // Render Comparisons (perimeter-routed arrows + dynamically sized badge)
  const cmpOriginY =
    variables.length > 0
      ? varsOrigin.originY + VARIABLE_HEIGHT + 34
      : maxBottomY + 28;

  state.comparisons.forEach((cmp, idx) => {
    const resolveRect = (op: ComparisonOperandResolved) =>
      op.kind === "array_element"
        ? rectByKey.get(`el:${op.elementId}`)
        : rectByKey.get(`var:${op.variableName}`);

    const leftRect = resolveRect(cmp.left);
    const rightRect = resolveRect(cmp.right);

    if (leftRect && rightRect) {
      const leftBottomClear =
        leftRect.customData?.dsaKind === "array_cell"
          ? leftRect.y + leftRect.height + 26
          : leftRect.y + leftRect.height + 6;
      const rightTopClear = rightRect.y - 6;

      let startX = leftRect.x + leftRect.width / 2;
      let startY = leftBottomClear;
      let points: LocalPoint[];

      if (Math.abs(leftRect.y - rightRect.y) < 20) {
        // Same row (e.g. comparing two array elements): route cleanly beneath index labels
        const endX = rightRect.x + rightRect.width / 2;
        const dipY = Math.max(leftBottomClear, rightRect.y + rightRect.height + 26) + 20;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(0, dipY - startY),
          pointFrom<LocalPoint>(endX - startX, dipY - startY),
          pointFrom<LocalPoint>(endX - startX, 0),
        ];
      } else if (leftRect.y < rightRect.y) {
        // Left is above right (e.g. array cell -> variable card below)
        const endX = rightRect.x + rightRect.width / 2;
        const endY = rightTopClear;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(endX - startX, endY - startY),
        ];
      } else {
        // Left is below right
        startY = leftRect.y - 6;
        const endX = rightRect.x + rightRect.width / 2;
        const endY =
          rightRect.customData?.dsaKind === "array_cell"
            ? rightRect.y + rightRect.height + 26
            : rightRect.y + rightRect.height + 6;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(endX - startX, endY - startY),
        ];
      }

      const arrowStroke =
        cmp.result === true
          ? PALETTE.green600
          : cmp.result === false
            ? PALETTE.rose600
            : PALETTE.indigo500;

      const arrow = newArrowElement({
        type: "arrow",
        x: startX,
        y: startY,
        width: 1,
        height: 1,
        points,
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: arrowStroke,
        strokeStyle: "dashed",
        strokeWidth: 2,
        roughness: 0,
      });
      elements.push(
        stampDsaElement(arrow, {
          dsaKey: `comparison:${cmp.id}:arrow`,
          dsaKind: "comparison",
          dsaComparisonId: cmp.id,
          dsaSubRole: "arrow",
        }),
      );
    }

    const badgeText = cmp.label ? `${cmp.label}: ${cmp.summary}` : cmp.summary;
    const badgeColor =
      cmp.result === true
        ? {
            stroke: PALETTE.green500,
            fill: PALETTE.green50,
            text: PALETTE.green600,
          }
        : cmp.result === false
          ? {
              stroke: PALETTE.rose500,
              fill: PALETTE.rose50,
              text: PALETTE.rose600,
            }
          : {
              stroke: PALETTE.indigo500,
              fill: PALETTE.indigo50,
              text: PALETTE.indigo600,
            };

    const probeLabel = createCenteredText(
      {
        text: badgeText,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: badgeColor.text,
      },
      0,
      0,
    );
    const measuredTextW =
      probeLabel.width > 0 ? probeLabel.width : badgeText.length * 8.4;
    const badgeWidth = Math.max(240, Math.ceil(measuredTextW) + 38);
    const badgeHeight = Math.max(40, Math.ceil(probeLabel.height || 18) + 20);
    const badgeX = ARRAY_START_X;
    const badgeY = cmpOriginY + idx * (badgeHeight + 12);
    const groupId = `cmp_group_${cmp.id}`;

    const badgeRect = newElement({
      type: "rectangle",
      x: badgeX,
      y: badgeY,
      width: badgeWidth,
      height: badgeHeight,
      strokeColor: badgeColor.stroke,
      backgroundColor: badgeColor.fill,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const badgeLabel = createCenteredText(
      {
        text: badgeText,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: badgeColor.text,
        groupIds: [groupId],
      },
      badgeX + badgeWidth / 2,
      badgeY + badgeHeight / 2,
    );
    elements.push(
      stampDsaElement(badgeRect, {
        dsaKey: `comparison:${cmp.id}:rect`,
        dsaKind: "comparison",
        dsaComparisonId: cmp.id,
        dsaSubRole: "rect",
      }),
      stampDsaElement(badgeLabel, {
        dsaKey: `comparison:${cmp.id}:label`,
        dsaKind: "comparison",
        dsaComparisonId: cmp.id,
        dsaSubRole: "label",
      }),
    );
  });

  return elements;
}

export function reconcileDsaCanvas(
  state: DsaNotebookState,
  currentElements: readonly ExcalidrawElement[],
  layoutOverrides: DsaLayoutOverrides = {},
): ExcalidrawElement[] {
  const preservedUserElements: ExcalidrawElement[] = [];
  const existingDsaByKey = new Map<string, ExcalidrawElement>();

  for (const el of currentElements) {
    if (el.isDeleted) continue;
    if (el.customData?.isDsaMcp) {
      const key = el.customData?.dsaKey as string | undefined;
      if (key) {
        existingDsaByKey.set(key, el);
      }
    } else {
      preservedUserElements.push(el);
    }
  }

  const freshDsaElements = renderDsaStateToElements(
    state,
    layoutOverrides,
    preservedUserElements,
  );
  const reconciledDsa = freshDsaElements.map((fresh) => {
    const key = fresh.customData?.dsaKey as string | undefined;
    const prev = key ? existingDsaByKey.get(key) : undefined;
    if (!prev || prev.type !== fresh.type) {
      return fresh;
    }

    const patch: Record<string, unknown> = {
      x: fresh.x,
      y: fresh.y,
      width: fresh.width,
      height: fresh.height,
      strokeColor: fresh.strokeColor,
      backgroundColor: fresh.backgroundColor,
      strokeWidth: fresh.strokeWidth,
      strokeStyle: fresh.strokeStyle,
      fillStyle: fresh.fillStyle,
      groupIds: fresh.groupIds,
      roundness: fresh.roundness,
      customData: fresh.customData,
    };
    if (fresh.type === "text") {
      patch.text = (fresh as ExcalidrawTextElement).text;
      patch.originalText = (fresh as ExcalidrawTextElement).originalText;
      patch.fontSize = (fresh as ExcalidrawTextElement).fontSize;
    }
    if (fresh.type === "arrow") {
      patch.points = (fresh as any).points;
      patch.startArrowhead = (fresh as any).startArrowhead;
      patch.endArrowhead = (fresh as any).endArrowhead;
    }

    return newElementWith(prev, patch as any);
  });

  return syncInvalidIndices([
    ...preservedUserElements,
    ...reconciledDsa,
  ]) as ExcalidrawElement[];
}

export interface ManualCanvasDetectionResult {
  hasSemanticUpdates: boolean;
  needsLocalReconcile: boolean;
  syncPayload: UserCanvasSyncPayload;
}

export function detectManualCanvasEdits(params: {
  prevElements: readonly ExcalidrawElement[];
  currentElements: readonly ExcalidrawElement[];
  selectedElementIds?: Record<string, boolean> | null;
  currentState: DsaNotebookState | null;
  layoutOverrides: DsaLayoutOverrides;
}): ManualCanvasDetectionResult {
  const {
    prevElements,
    currentElements,
    selectedElementIds,
    currentState,
    layoutOverrides,
  } = params;

  const prevById = new Map(prevElements.map((e) => [e.id, e]));
  const syncPayload: UserCanvasSyncPayload = {};
  let hasSemanticUpdates = false;
  let needsLocalReconcile = false;

  const movedArrayOrigins = new Map<string, { originX: number; originY: number }>();
  let movedVarsOrigin: { originX: number; originY: number } | null = null;

  const elementValueEdits: NonNullable<UserCanvasSyncPayload["elementValueEdits"]> =
    [];
  const variableValueEdits: NonNullable<
    UserCanvasSyncPayload["variableValueEdits"]
  > = [];

  const structuresList = currentState ? Object.values(currentState.structures) : [];
  const variablesList = currentState ? Object.values(currentState.variables) : [];

  for (const el of currentElements) {
    if (el.isDeleted || !el.customData?.isDsaMcp) continue;
    const prev = prevById.get(el.id);

    if (
      el.customData.dsaKind === "array_cell" &&
      el.customData.dsaSubRole === "rect" &&
      Number(el.customData.dsaIndex) === 0 &&
      currentState
    ) {
      const arrayId = String(el.customData.dsaStructureId);
      const sIdx = structuresList.findIndex((s) => s.id === arrayId);
      const expected = layoutOverrides[arrayId] ?? {
        originX: ARRAY_START_X,
        originY: ARRAY_START_Y + Math.max(0, sIdx) * ARRAY_VERTICAL_SPACING,
      };
      if (
        Math.abs(el.x - expected.originX) > 1 ||
        Math.abs(el.y - expected.originY) > 1
      ) {
        movedArrayOrigins.set(arrayId, {
          originX: Math.round(el.x),
          originY: Math.round(el.y),
        });
      }
    }

    if (
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "rect" &&
      currentState &&
      variablesList.length > 0 &&
      el.customData.dsaVariableName === variablesList[0].name
    ) {
      const structuresCount = structuresList.length;
      const expected = layoutOverrides.__variables__ ?? {
        originX: ARRAY_START_X,
        originY:
          structuresCount > 0
            ? ARRAY_START_Y + structuresCount * ARRAY_VERTICAL_SPACING + 28
            : ARRAY_START_Y,
      };
      if (
        Math.abs(el.x - expected.originX) > 1 ||
        Math.abs(el.y - expected.originY) > 1
      ) {
        movedVarsOrigin = {
          originX: Math.round(el.x),
          originY: Math.round(el.y),
        };
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaKind === "array_cell" &&
      el.customData.dsaSubRole === "value"
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        elementValueEdits.push({
          arrayId: String(el.customData.dsaStructureId),
          elementId: String(el.customData.dsaElementId),
          index: Number(el.customData.dsaIndex),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "value"
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        variableValueEdits.push({
          name: String(el.customData.dsaVariableName),
          value: currentText,
        });
      }
    }
  }

  for (const [arrayId, origin] of movedArrayOrigins.entries()) {
    layoutOverrides[arrayId] = origin;
    needsLocalReconcile = true;
  }

  if (movedVarsOrigin) {
    layoutOverrides.__variables__ = movedVarsOrigin;
    needsLocalReconcile = true;
  }

  if (elementValueEdits.length > 0) {
    syncPayload.elementValueEdits = elementValueEdits;
    hasSemanticUpdates = true;
  }

  if (variableValueEdits.length > 0) {
    syncPayload.variableValueEdits = variableValueEdits;
    hasSemanticUpdates = true;
  }

  // Detect explicit deletion of entire DSA structures, pointers, or variables
  if (currentState) {
    const prevStructures = new Set<string>();
    const currStructures = new Set<string>();
    const prevPointers = new Set<string>();
    const currPointers = new Set<string>();
    const prevVars = new Set<string>();
    const currVars = new Set<string>();

    for (const el of prevElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      if (el.customData.dsaKind === "array_cell" && el.customData.dsaStructureId) {
        prevStructures.add(String(el.customData.dsaStructureId));
      } else if (el.customData.dsaKind === "pointer" && el.customData.dsaPointerId) {
        prevPointers.add(String(el.customData.dsaPointerId));
      } else if (el.customData.dsaKind === "variable" && el.customData.dsaVariableName) {
        prevVars.add(String(el.customData.dsaVariableName));
      }
    }

    for (const el of currentElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      if (el.customData.dsaKind === "array_cell" && el.customData.dsaStructureId) {
        currStructures.add(String(el.customData.dsaStructureId));
      } else if (el.customData.dsaKind === "pointer" && el.customData.dsaPointerId) {
        currPointers.add(String(el.customData.dsaPointerId));
      } else if (el.customData.dsaKind === "variable" && el.customData.dsaVariableName) {
        currVars.add(String(el.customData.dsaVariableName));
      }
    }

    const deletedStructureIds = Array.from(prevStructures).filter(
      (id) => !currStructures.has(id) && Boolean(currentState.structures[id]),
    );
    const deletedPointerIds = Array.from(prevPointers).filter(
      (id) => !currPointers.has(id) && Boolean(currentState.pointers[id]),
    );
    const deletedVariableNames = Array.from(prevVars).filter(
      (name) => !currVars.has(name) && Boolean(currentState.variables[name]),
    );

    if (deletedStructureIds.length > 0) {
      syncPayload.deletedStructureIds = deletedStructureIds;
      hasSemanticUpdates = true;
    }
    if (deletedPointerIds.length > 0) {
      syncPayload.deletedPointerIds = deletedPointerIds;
      hasSemanticUpdates = true;
    }
    if (deletedVariableNames.length > 0) {
      syncPayload.deletedVariableNames = deletedVariableNames;
      hasSemanticUpdates = true;
    }
  }

  // Collect user-created annotations & drawings (all non-DSA elements)
  const userAnnotations: CanvasUserAnnotation[] = [];
  for (const el of currentElements) {
    if (el.isDeleted || el.customData?.isDsaMcp) continue;
    userAnnotations.push({
      id: el.id,
      type: el.type,
      text: el.type === "text" ? (el as ExcalidrawTextElement).text : undefined,
      x: Math.round(el.x),
      y: Math.round(el.y),
      width: Math.round(el.width),
      height: Math.round(el.height),
    });
  }

  const prevAnnotationsJson = JSON.stringify(
    currentState?.userAnnotations ?? [],
  );
  if (JSON.stringify(userAnnotations) !== prevAnnotationsJson) {
    syncPayload.userAnnotations = userAnnotations;
    hasSemanticUpdates = true;
  }

  // Extract current selection summary
  const selectedIds = selectedElementIds
    ? Object.entries(selectedElementIds)
        .filter(([, selected]) => Boolean(selected))
        .map(([id]) => id)
    : [];

  const elById = new Map(
    currentElements.filter((e) => !e.isDeleted).map((e) => [e.id, e]),
  );
  const dsaTargets: CanvasSelectionTarget[] = [];
  const seenTargets = new Set<string>();

  for (const id of selectedIds) {
    const el = elById.get(id);
    if (!el) continue;
    if (el.customData?.isDsaMcp) {
      const kind = el.customData.dsaKind as string | undefined;
      if (kind === "array_cell") {
        const key = `el:${String(el.customData.dsaElementId)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "array_element",
            structureId: String(el.customData.dsaStructureId),
            elementId: String(el.customData.dsaElementId),
            index: Number(el.customData.dsaIndex),
          });
        }
      } else if (kind === "pointer") {
        const key = `ptr:${String(el.customData.dsaPointerId)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "pointer",
            pointerId: String(el.customData.dsaPointerId),
            structureId: el.customData.dsaStructureId
              ? String(el.customData.dsaStructureId)
              : undefined,
          });
        }
      } else if (kind === "variable") {
        const key = `var:${String(el.customData.dsaVariableName)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "variable",
            variableName: String(el.customData.dsaVariableName),
          });
        }
      }
    } else {
      dsaTargets.push({
        kind: "annotation",
        annotationId: el.id,
      });
    }
  }

  const selection: CanvasSelectionSummary = {
    elementIds: selectedIds,
    dsaTargets,
  };
  const prevSelJson = JSON.stringify(
    currentState?.selection ?? { elementIds: [], dsaTargets: [] },
  );
  if (JSON.stringify(selection) !== prevSelJson) {
    syncPayload.selection = selection;
    hasSemanticUpdates = true;
  }

  return {
    hasSemanticUpdates,
    needsLocalReconcile,
    syncPayload,
  };
}
