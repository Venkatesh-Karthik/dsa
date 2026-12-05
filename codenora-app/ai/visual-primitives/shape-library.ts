/**
 * Expanded Shape & Flowchart Visual Primitive Library — SMART ZERO Phase II
 *
 * Implements 24+ geometric/semantic shapes and 19 standard flowchart symbols
 * using native Excalidraw elements (rectangle, diamond, ellipse, linear polygons,
 * and grouped text labels) so every element supports native selection, resizing,
 * grouping, connectors, styling, undo/redo, and AI teaching playback.
 */

import {
  newElement,
  newLinearElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type {
  ExcalidrawElement,
  FillStyle,
  StrokeStyle,
} from "@excalidraw/element/types";

import { measureTextBounds } from "../layout-engine";
import { PALETTE, FONT_FAMILY } from "./design-tokens";

export type ShapeVariant =
  | "rectangle"
  | "rounded_rectangle"
  | "circle"
  | "ellipse"
  | "diamond"
  | "rhombus"
  | "hexagon"
  | "pentagon"
  | "trapezoid"
  | "parallelogram"
  | "octagon"
  | "capsule"
  | "cloud"
  | "star"
  | "cross"
  | "callout"
  | "speech_bubble"
  | "thought_bubble"
  | "document"
  | "multi_document"
  | "database_cylinder"
  | "manual_input"
  | "display"
  | "preparation"
  | "delay"
  | "bracket_left"
  | "bracket_right";

export type FlowchartVariant =
  | "fc_start"
  | "fc_end"
  | "fc_process"
  | "fc_decision"
  | "fc_input"
  | "fc_output"
  | "fc_io"
  | "fc_document"
  | "fc_multi_document"
  | "fc_database"
  | "fc_manual_operation"
  | "fc_preparation"
  | "fc_delay"
  | "fc_predefined_process"
  | "fc_subroutine"
  | "fc_merge"
  | "fc_connector"
  | "fc_off_page_connector"
  | "fc_annotation";

export type AnyShapeKind = ShapeVariant | FlowchartVariant;

export interface ConnectionAnchor {
  id: string;
  side: "top" | "right" | "bottom" | "left" | "center";
  x: number;
  y: number;
}

export interface ShapePrimitiveProps {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  shapeKind: AnyShapeKind;
  label?: string;
  sublabel?: string;
  strokeColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fillStyle?: FillStyle;
  strokeStyle?: StrokeStyle;
  strokeWidth?: number;
  fontSize?: number;
  highlight?: boolean;
  groupIds?: string[];
  extraCustomData?: Record<string, any>;
}

export interface ShapePrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
  anchors: ConnectionAnchor[];
}

const DEFAULT_SHAPE_DIMENSIONS: Partial<
  Record<AnyShapeKind, { width: number; height: number }>
> = {
  circle: { width: 110, height: 110 },
  diamond: { width: 140, height: 100 },
  rhombus: { width: 150, height: 90 },
  fc_decision: { width: 160, height: 104 },
  fc_connector: { width: 56, height: 56 },
  fc_merge: { width: 84, height: 72 },
  fc_start: { width: 150, height: 60 },
  fc_end: { width: 150, height: 60 },
  capsule: { width: 150, height: 60 },
  star: { width: 120, height: 120 },
  cross: { width: 100, height: 100 },
  database_cylinder: { width: 120, height: 116 },
  fc_database: { width: 120, height: 116 },
  bracket_left: { width: 40, height: 140 },
  bracket_right: { width: 40, height: 140 },
};

const FLOWCHART_DEFAULT_STYLES: Partial<
  Record<
    FlowchartVariant,
    { stroke: string; bg: string; defaultLabel: string }
  >
> = {
  fc_start: { stroke: PALETTE.emerald600, bg: PALETTE.emerald50, defaultLabel: "Start" },
  fc_end: { stroke: PALETTE.rose600, bg: PALETTE.rose50, defaultLabel: "End" },
  fc_process: { stroke: PALETTE.blue600, bg: PALETTE.blue50, defaultLabel: "Process" },
  fc_decision: { stroke: PALETTE.amber600, bg: PALETTE.amber50, defaultLabel: "Condition?" },
  fc_input: { stroke: PALETTE.indigo600, bg: PALETTE.indigo50, defaultLabel: "Input" },
  fc_output: { stroke: PALETTE.indigo600, bg: PALETTE.indigo50, defaultLabel: "Output" },
  fc_io: { stroke: PALETTE.indigo600, bg: PALETTE.indigo50, defaultLabel: "Input / Output" },
  fc_document: { stroke: PALETTE.slate700, bg: PALETTE.slate50, defaultLabel: "Document" },
  fc_multi_document: { stroke: PALETTE.slate700, bg: PALETTE.slate50, defaultLabel: "Documents" },
  fc_database: { stroke: PALETTE.cyan600, bg: PALETTE.cyan50, defaultLabel: "Database" },
  fc_manual_operation: { stroke: PALETTE.amber600, bg: PALETTE.amber50, defaultLabel: "Manual Op" },
  fc_preparation: { stroke: PALETTE.violet600, bg: PALETTE.violet50, defaultLabel: "Prepare" },
  fc_delay: { stroke: PALETTE.slate600, bg: PALETTE.slate100, defaultLabel: "Delay" },
  fc_predefined_process: { stroke: PALETTE.blue600, bg: PALETTE.blue50, defaultLabel: "Subprocess" },
  fc_subroutine: { stroke: PALETTE.blue600, bg: PALETTE.blue50, defaultLabel: "Subroutine" },
  fc_merge: { stroke: PALETTE.slate700, bg: PALETTE.slate100, defaultLabel: "Merge" },
  fc_connector: { stroke: PALETTE.slate700, bg: PALETTE.white, defaultLabel: "A" },
  fc_off_page_connector: { stroke: PALETTE.violet600, bg: PALETTE.violet50, defaultLabel: "Page 2" },
  fc_annotation: { stroke: PALETTE.slate500, bg: PALETTE.amber50, defaultLabel: "Note" },
};

/**
 * Computes standard connection anchor points around any rectangular bounding box.
 */
export function getElementConnectionAnchors(bounds: {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}): ConnectionAnchor[] {
  const { x, y, width, height } = bounds;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const prefix = bounds.id ? `${bounds.id}:` : "";
  return [
    { id: `${prefix}top`, side: "top", x: cx, y },
    { id: `${prefix}right`, side: "right", x: x + width, y: cy },
    { id: `${prefix}bottom`, side: "bottom", x: cx, y: y + height },
    { id: `${prefix}left`, side: "left", x, y: cy },
    { id: `${prefix}center`, side: "center", x: cx, y: cy },
  ];
}

function getPolygonPoints(
  kind: AnyShapeKind,
  w: number,
  h: number,
): LocalPoint[] | null {
  switch (kind) {
    case "hexagon":
    case "preparation":
    case "fc_preparation": {
      const inset = Math.round(Math.min(w * 0.2, 28));
      return [
        pointFrom(inset, 0),
        pointFrom(w - inset, 0),
        pointFrom(w, h / 2),
        pointFrom(w - inset, h),
        pointFrom(inset, h),
        pointFrom(0, h / 2),
        pointFrom(inset, 0),
      ];
    }
    case "pentagon":
      return [
        pointFrom(w / 2, 0),
        pointFrom(w, h * 0.38),
        pointFrom(w * 0.81, h),
        pointFrom(w * 0.19, h),
        pointFrom(0, h * 0.38),
        pointFrom(w / 2, 0),
      ];
    case "octagon": {
      const cx = w * 0.29;
      const cy = h * 0.29;
      return [
        pointFrom(cx, 0),
        pointFrom(w - cx, 0),
        pointFrom(w, cy),
        pointFrom(w, h - cy),
        pointFrom(w - cx, h),
        pointFrom(cx, h),
        pointFrom(0, h - cy),
        pointFrom(0, cy),
        pointFrom(cx, 0),
      ];
    }
    case "trapezoid":
    case "fc_manual_operation": {
      const inset = Math.round(w * 0.16);
      return [
        pointFrom(0, 0),
        pointFrom(w, 0),
        pointFrom(w - inset, h),
        pointFrom(inset, h),
        pointFrom(0, 0),
      ];
    }
    case "parallelogram":
    case "fc_input":
    case "fc_output":
    case "fc_io": {
      const skew = Math.round(Math.min(w * 0.18, 28));
      return [
        pointFrom(skew, 0),
        pointFrom(w, 0),
        pointFrom(w - skew, h),
        pointFrom(0, h),
        pointFrom(skew, 0),
      ];
    }
    case "rhombus":
      return [
        pointFrom(w / 2, 0),
        pointFrom(w, h / 2),
        pointFrom(w / 2, h),
        pointFrom(0, h / 2),
        pointFrom(w / 2, 0),
      ];
    case "star": {
      const pts: LocalPoint[] = [];
      const cx = w / 2;
      const cy = h / 2;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.42;
      for (let i = 0; i <= 10; i++) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        pts.push(
          pointFrom(
            Math.round(cx + r * Math.cos(angle)),
            Math.round(cy + r * Math.sin(angle)),
          ),
        );
      }
      return pts;
    }
    case "cross": {
      const t1 = w * 0.33;
      const t2 = w * 0.67;
      const y1 = h * 0.33;
      const y2 = h * 0.67;
      return [
        pointFrom(t1, 0),
        pointFrom(t2, 0),
        pointFrom(t2, y1),
        pointFrom(w, y1),
        pointFrom(w, y2),
        pointFrom(t2, y2),
        pointFrom(t2, h),
        pointFrom(t1, h),
        pointFrom(t1, y2),
        pointFrom(0, y2),
        pointFrom(0, y1),
        pointFrom(t1, y1),
        pointFrom(t1, 0),
      ];
    }
    case "manual_input": {
      const drop = Math.round(h * 0.24);
      return [
        pointFrom(0, drop),
        pointFrom(w, 0),
        pointFrom(w, h),
        pointFrom(0, h),
        pointFrom(0, drop),
      ];
    }
    case "display": {
      const tip = Math.round(w * 0.18);
      return [
        pointFrom(tip, 0),
        pointFrom(w - tip, 0),
        pointFrom(w, h / 2),
        pointFrom(w - tip, h),
        pointFrom(tip, h),
        pointFrom(0, h / 2),
        pointFrom(tip, 0),
      ];
    }
    case "delay":
    case "fc_delay": {
      const curve = Math.round(w * 0.25);
      return [
        pointFrom(0, 0),
        pointFrom(w - curve, 0),
        pointFrom(w, h * 0.22),
        pointFrom(w, h * 0.78),
        pointFrom(w - curve, h),
        pointFrom(0, h),
        pointFrom(0, 0),
      ];
    }
    case "fc_merge":
      return [
        pointFrom(0, 0),
        pointFrom(w, 0),
        pointFrom(w / 2, h),
        pointFrom(0, 0),
      ];
    case "fc_off_page_connector":
      return [
        pointFrom(0, 0),
        pointFrom(w, 0),
        pointFrom(w, h * 0.7),
        pointFrom(w / 2, h),
        pointFrom(0, h * 0.7),
        pointFrom(0, 0),
      ];
    case "document":
    case "fc_document":
      return [
        pointFrom(0, 0),
        pointFrom(w, 0),
        pointFrom(w, h * 0.82),
        pointFrom(w * 0.72, h * 0.94),
        pointFrom(w * 0.45, h * 0.84),
        pointFrom(w * 0.2, h * 0.74),
        pointFrom(0, h * 0.86),
        pointFrom(0, 0),
      ];
    case "callout":
    case "speech_bubble":
      return [
        pointFrom(0, 0),
        pointFrom(w, 0),
        pointFrom(w, h * 0.78),
        pointFrom(w * 0.42, h * 0.78),
        pointFrom(w * 0.24, h),
        pointFrom(w * 0.26, h * 0.78),
        pointFrom(0, h * 0.78),
        pointFrom(0, 0),
      ];
    case "cloud":
      return [
        pointFrom(w * 0.22, h * 0.85),
        pointFrom(w * 0.05, h * 0.72),
        pointFrom(w * 0.04, h * 0.44),
        pointFrom(w * 0.2, h * 0.25),
        pointFrom(w * 0.38, h * 0.08),
        pointFrom(w * 0.62, h * 0.1),
        pointFrom(w * 0.78, h * 0.26),
        pointFrom(w * 0.95, h * 0.42),
        pointFrom(w * 0.92, h * 0.72),
        pointFrom(w * 0.76, h * 0.85),
        pointFrom(w * 0.22, h * 0.85),
      ];
    case "bracket_left":
      return [
        pointFrom(w, 0),
        pointFrom(w * 0.45, 0),
        pointFrom(w * 0.45, h * 0.44),
        pointFrom(0, h * 0.5),
        pointFrom(w * 0.45, h * 0.56),
        pointFrom(w * 0.45, h),
        pointFrom(w, h),
      ];
    case "bracket_right":
      return [
        pointFrom(0, 0),
        pointFrom(w * 0.55, 0),
        pointFrom(w * 0.55, h * 0.44),
        pointFrom(w, h * 0.5),
        pointFrom(w * 0.55, h * 0.56),
        pointFrom(w * 0.55, h),
        pointFrom(0, h),
      ];
    case "fc_annotation":
      return [
        pointFrom(w * 0.22, 0),
        pointFrom(0, 0),
        pointFrom(0, h),
        pointFrom(w * 0.22, h),
      ];
    default:
      return null;
  }
}

/**
 * Creates any Shape or Flowchart visual primitive on the Excalidraw canvas.
 */
export function createShapePrimitive(
  props: ShapePrimitiveProps,
): ShapePrimitiveResult {
  const {
    id,
    x,
    y,
    shapeKind,
    sublabel,
    fillStyle = "solid",
    strokeStyle = "solid",
    fontSize = 14,
    highlight = false,
    groupIds: extraGroups = [],
    extraCustomData = {},
  } = props;

  const fcStyle = FLOWCHART_DEFAULT_STYLES[shapeKind as FlowchartVariant];
  const label = props.label ?? fcStyle?.defaultLabel ?? "";
  const strokeColor =
    props.strokeColor ?? (highlight ? PALETTE.blue600 : fcStyle?.stroke ?? PALETTE.slate700);
  const backgroundColor =
    props.backgroundColor ?? (highlight ? PALETTE.blue50 : fcStyle?.bg ?? PALETTE.white);
  const textColor = props.textColor ?? PALETTE.slate800;
  const strokeWidth = props.strokeWidth ?? (highlight ? 2.5 : 1.75);

  const defaultDims = DEFAULT_SHAPE_DIMENSIONS[shapeKind] || {
    width: 150,
    height: 78,
  };
  const labelBounds = label
    ? measureTextBounds(label, fontSize, 20)
    : { width: 0, height: 0 };
  const width = Math.max(
    props.width ?? defaultDims.width,
    label ? Math.min(340, Math.round(labelBounds.width + 44)) : 0,
  );
  const height = Math.max(
    props.height ?? defaultDims.height,
    label ? Math.round(labelBounds.height + 30) : 0,
  );

  const groupId = `${id}-shape-group`;
  const groupIds = [groupId, ...extraGroups];
  const allElements: ExcalidrawElement[] = [];

  const baseCustomData = {
    dslId: id,
    semanticId: id,
    subId: "primary",
    shapeKind,
    role: shapeKind.startsWith("fc_") ? "flowchart-node" : "shape",
    isAiTeaching: true,
    ...extraCustomData,
  };

  let primaryElement: ExcalidrawElement;
  const polygonPts = getPolygonPoints(shapeKind, width, height);

  if (shapeKind === "diamond" || shapeKind === "fc_decision") {
    primaryElement = newElement({
      type: "diamond",
      x,
      y,
      width,
      height,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds,
      customData: baseCustomData,
    });
    allElements.push(primaryElement);
  } else if (
    shapeKind === "circle" ||
    shapeKind === "ellipse" ||
    shapeKind === "fc_connector" ||
    shapeKind === "thought_bubble"
  ) {
    primaryElement = newElement({
      type: "ellipse",
      x,
      y,
      width,
      height,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: null,
      groupIds,
      customData: baseCustomData,
    });
    allElements.push(primaryElement);
  } else if (
    shapeKind === "database_cylinder" ||
    shapeKind === "fc_database"
  ) {
    // Cylinder body + top & bottom ellipses
    primaryElement = newElement({
      type: "rectangle",
      x,
      y: y + 12,
      width,
      height: Math.max(40, height - 24),
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: null,
      groupIds,
      customData: baseCustomData,
    });
    const topCap = newElement({
      type: "ellipse",
      x,
      y,
      width,
      height: 24,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: null,
      groupIds,
      customData: {
        dslId: `${id}__cap_top`,
        semanticId: id,
        subId: "cap_top",
        isAiTeaching: true,
      },
    });
    const bottomCap = newElement({
      type: "ellipse",
      x,
      y: y + height - 24,
      width,
      height: 24,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: null,
      groupIds,
      customData: {
        dslId: `${id}__cap_bottom`,
        semanticId: id,
        subId: "cap_bottom",
        isAiTeaching: true,
      },
    });
    allElements.push(bottomCap, primaryElement, topCap);
  } else if (
    shapeKind === "multi_document" ||
    shapeKind === "fc_multi_document"
  ) {
    const backOffset = 8;
    const backSheet = newElement({
      type: "rectangle",
      x: x + backOffset,
      y: y - backOffset,
      width,
      height,
      strokeColor,
      backgroundColor: PALETTE.slate100,
      fillStyle,
      strokeStyle,
      strokeWidth: Math.max(1, strokeWidth - 0.5),
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds,
      customData: {
        dslId: `${id}__sheet_back`,
        semanticId: id,
        subId: "sheet_back",
        isAiTeaching: true,
      },
    });
    primaryElement = newElement({
      type: "rectangle",
      x,
      y,
      width,
      height,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds,
      customData: baseCustomData,
    });
    allElements.push(backSheet, primaryElement);
  } else if (
    shapeKind === "fc_predefined_process" ||
    shapeKind === "fc_subroutine"
  ) {
    primaryElement = newElement({
      type: "rectangle",
      x,
      y,
      width,
      height,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: null,
      groupIds,
      customData: baseCustomData,
    });
    const leftBar = newLinearElement({
      type: "line",
      x: x + 12,
      y,
      points: [pointFrom(0, 0), pointFrom(0, height)],
      strokeColor,
      strokeWidth,
      roughness: 0,
      groupIds,
      customData: {
        dslId: `${id}__sub_left`,
        semanticId: id,
        subId: "sub_left",
        isAiTeaching: true,
      },
    });
    const rightBar = newLinearElement({
      type: "line",
      x: x + width - 12,
      y,
      points: [pointFrom(0, 0), pointFrom(0, height)],
      strokeColor,
      strokeWidth,
      roughness: 0,
      groupIds,
      customData: {
        dslId: `${id}__sub_right`,
        semanticId: id,
        subId: "sub_right",
        isAiTeaching: true,
      },
    });
    allElements.push(primaryElement, leftBar, rightBar);
  } else if (polygonPts) {
    const isClosed =
      shapeKind !== "bracket_left" &&
      shapeKind !== "bracket_right" &&
      shapeKind !== "fc_annotation";
    primaryElement = newLinearElement({
      type: "line",
      x,
      y,
      points: polygonPts,
      strokeColor,
      backgroundColor: isClosed ? backgroundColor : "transparent",
      fillStyle: isClosed ? fillStyle : "solid",
      strokeStyle,
      strokeWidth,
      roughness: 0,
      polygon: isClosed,
      roundness:
        shapeKind === "cloud"
          ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
          : null,
      groupIds,
      customData: baseCustomData,
    });
    allElements.push(primaryElement);
  } else {
    // rectangle, rounded_rectangle, capsule, fc_start, fc_end, fc_process
    const useRounded =
      shapeKind === "rounded_rectangle" ||
      shapeKind === "capsule" ||
      shapeKind === "fc_start" ||
      shapeKind === "fc_end" ||
      shapeKind === "fc_process";
    primaryElement = newElement({
      type: "rectangle",
      x,
      y,
      width,
      height,
      strokeColor,
      backgroundColor,
      fillStyle,
      strokeStyle,
      strokeWidth,
      roughness: 0,
      roundness: useRounded
        ? { type: ROUNDNESS.ADAPTIVE_RADIUS }
        : null,
      groupIds,
      customData: baseCustomData,
    });
    allElements.push(primaryElement);
  }

  // Optional label text
  if (label && label.trim().length > 0) {
    const labelText = sublabel ? `${label}\n${sublabel}` : label;
    const textBounds = measureTextBounds(labelText, fontSize, 20);
    const textEl = newTextElement({
      text: labelText,
      x: Math.round(x + (width - textBounds.width) / 2),
      y: Math.round(y + (height - textBounds.height) / 2),
      fontSize,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "center",
      verticalAlign: "middle",
      strokeColor: textColor,
      groupIds,
      customData: {
        dslId: `${id}__label`,
        semanticId: id,
        subId: "label",
        role: "shape-label",
        isAiTeaching: true,
      },
    });
    allElements.push(textEl);
  }

  for (const el of allElements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) {
      (el as any).id = dslId;
    }
  }

  return {
    primaryElement,
    allElements,
    bounds: { x, y, width, height },
    anchors: getElementConnectionAnchors({ id, x, y, width, height }),
  };
}

/**
 * Creates a standard Flowchart visual primitive.
 */
export function createFlowchartPrimitive(
  props: Omit<ShapePrimitiveProps, "shapeKind"> & { shapeKind: FlowchartVariant },
): ShapePrimitiveResult {
  return createShapePrimitive(props);
}

/**
 * Updates an existing Shape/Flowchart primitive in place (position, label, highlight, colors).
 */
export function updateShapePrimitive(
  existingElements: readonly ExcalidrawElement[],
  updates: Partial<ShapePrimitiveProps>,
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const primary =
    existingElements.find((e) => e.customData?.subId === "primary") ||
    existingElements[0];

  const targetX = updates.x ?? primary.x;
  const targetY = updates.y ?? primary.y;
  const dx = Math.round(targetX - primary.x);
  const dy = Math.round(targetY - primary.y);

  return existingElements.map((el) => {
    const patch: Record<string, any> = {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    };

    if (el.customData?.subId === "primary") {
      if (updates.strokeColor) patch.strokeColor = updates.strokeColor;
      if (updates.backgroundColor) patch.backgroundColor = updates.backgroundColor;
      if (updates.highlight !== undefined) {
        patch.strokeWidth = updates.highlight ? 2.5 : 1.75;
        if (updates.highlight && !updates.strokeColor) {
          patch.strokeColor = PALETTE.blue600;
        }
      }
    }

    if (el.customData?.subId === "label" && updates.label !== undefined) {
      patch.text = updates.sublabel
        ? `${updates.label}\n${updates.sublabel}`
        : updates.label;
    }

    return newElementWith(el as any, patch);
  });
}
