/**
 * Containers, Grouping & Swimlanes Visual Primitives — SMART ZERO Phase II
 *
 * Implements structured containers (basic, section, system_boundary,
 * logical_group, layer, nested) and swimlanes (horizontal, vertical, multi_lane)
 * with dynamic bounds fitting, grouping/ungrouping, and lane-aware layout.
 */

import {
  newElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import type {
  ExcalidrawElement,
  StrokeStyle,
} from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "./design-tokens";

export type ContainerVariant =
  | "basic"
  | "section"
  | "system_boundary"
  | "logical_group"
  | "layer"
  | "nested";

export interface ContainerPrimitiveProps {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  variant?: ContainerVariant;
  title?: string;
  padding?: number;
  strokeColor?: string;
  backgroundColor?: string;
  strokeStyle?: StrokeStyle;
  highlight?: boolean;
  childIds?: string[];
}

export interface ContainerPrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
  contentBounds: { x: number; y: number; width: number; height: number };
  groupId: string;
}

const CONTAINER_STYLES: Record<
  ContainerVariant,
  {
    stroke: string;
    bg: string;
    strokeStyle: StrokeStyle;
    headerBg: string;
    defaultTitle: string;
  }
> = {
  basic: {
    stroke: PALETTE.slate400,
    bg: PALETTE.slate50,
    strokeStyle: "solid",
    headerBg: PALETTE.slate100,
    defaultTitle: "Container",
  },
  section: {
    stroke: PALETTE.blue400,
    bg: PALETTE.blue50,
    strokeStyle: "solid",
    headerBg: PALETTE.blue100,
    defaultTitle: "Section",
  },
  system_boundary: {
    stroke: PALETTE.indigo500,
    bg: "transparent",
    strokeStyle: "dashed",
    headerBg: PALETTE.indigo50,
    defaultTitle: "System Boundary",
  },
  logical_group: {
    stroke: PALETTE.violet500,
    bg: PALETTE.violet50,
    strokeStyle: "dotted",
    headerBg: PALETTE.violet50,
    defaultTitle: "Logical Group",
  },
  layer: {
    stroke: PALETTE.emerald500,
    bg: PALETTE.emerald50,
    strokeStyle: "solid",
    headerBg: PALETTE.emerald50,
    defaultTitle: "Layer",
  },
  nested: {
    stroke: PALETTE.amber500,
    bg: PALETTE.amber50,
    strokeStyle: "dashed",
    headerBg: PALETTE.amber100,
    defaultTitle: "Nested Container",
  },
};

export function createContainerPrimitive(
  props: ContainerPrimitiveProps,
): ContainerPrimitiveResult {
  const {
    id,
    x,
    y,
    width = 340,
    height = 220,
    variant = "basic",
    padding = 24,
    highlight = false,
    childIds = [],
  } = props;

  const style = CONTAINER_STYLES[variant] || CONTAINER_STYLES.basic;
  const title = props.title ?? style.defaultTitle;
  const strokeColor =
    props.strokeColor ?? (highlight ? PALETTE.blue600 : style.stroke);
  const backgroundColor = props.backgroundColor ?? style.bg;
  const strokeStyle = props.strokeStyle ?? style.strokeStyle;
  const groupId = `${id}-container-group`;
  const headerHeight = title ? 32 : 0;

  const allElements: ExcalidrawElement[] = [];

  const frameBox = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor,
    backgroundColor,
    fillStyle: "solid",
    strokeStyle,
    strokeWidth: highlight ? 2.5 : 1.75,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "container",
      containerVariant: variant,
      padding,
      childIds,
      isAiTeaching: true,
    },
  });
  allElements.push(frameBox);

  if (title) {
    const headerBadge = newElement({
      type: "rectangle",
      x: x + 1,
      y: y + 1,
      width: Math.max(80, width - 2),
      height: headerHeight,
      strokeColor: "transparent",
      backgroundColor: style.headerBg,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      roundness: null,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__header`,
        semanticId: id,
        subId: "header",
        role: "container-header",
        isAiTeaching: true,
      },
    });
    const titleText = newTextElement({
      text: title,
      x: x + 14,
      y: y + 8,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__title`,
        semanticId: id,
        subId: "title",
        role: "container-title",
        isAiTeaching: true,
      },
    });
    allElements.push(headerBadge, titleText);
  }

  for (const el of allElements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) (el as any).id = dslId;
  }

  return {
    primaryElement: frameBox,
    allElements,
    bounds: { x, y, width, height },
    contentBounds: {
      x: x + padding,
      y: y + headerHeight + padding,
      width: Math.max(40, width - padding * 2),
      height: Math.max(40, height - headerHeight - padding * 2),
    },
    groupId,
  };
}

export function updateContainerPrimitive(
  existingElements: readonly ExcalidrawElement[],
  updates: Partial<ContainerPrimitiveProps>,
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const container =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];

  const targetX = updates.x ?? container.x;
  const targetY = updates.y ?? container.y;
  const dx = Math.round(targetX - container.x);
  const dy = Math.round(targetY - container.y);

  return existingElements.map((el) => {
    const patch: Record<string, any> = {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    };
    if (el.customData?.subId === "container") {
      if (updates.width) patch.width = updates.width;
      if (updates.height) patch.height = updates.height;
      if (updates.strokeColor) patch.strokeColor = updates.strokeColor;
      if (updates.backgroundColor) patch.backgroundColor = updates.backgroundColor;
      if (updates.childIds) {
        patch.customData = {
          ...(el.customData || {}),
          childIds: updates.childIds,
        };
      }
    }
    if (el.customData?.subId === "header" && updates.width) {
      patch.width = Math.max(80, updates.width - 2);
    }
    if (el.customData?.subId === "title" && updates.title !== undefined) {
      patch.text = updates.title;
    }
    return newElementWith(el as any, patch);
  });
}

/**
 * Computes a container's bounding box tightly wrapping its child elements + padding.
 */
export function fitContainerToElements(
  childElements: readonly ExcalidrawElement[],
  padding = 28,
  headerHeight = 34,
): { x: number; y: number; width: number; height: number } {
  const active = childElements.filter((e) => !e.isDeleted);
  if (active.length === 0) {
    return { x: 0, y: 0, width: 320, height: 200 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of active) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + (el.width || 0));
    maxY = Math.max(maxY, el.y + (el.height || 0));
  }
  return {
    x: Math.round(minX - padding),
    y: Math.round(minY - padding - headerHeight),
    width: Math.round(maxX - minX + padding * 2),
    height: Math.round(maxY - minY + padding * 2 + headerHeight),
  };
}

/**
 * Groups existing canvas elements into a named Container primitive.
 */
export function groupElementsIntoContainer(
  containerId: string,
  childElements: readonly ExcalidrawElement[],
  options: Partial<ContainerPrimitiveProps> = {},
): {
  container: ContainerPrimitiveResult;
  updatedChildren: ExcalidrawElement[];
} {
  const padding = options.padding ?? 28;
  const fitted = fitContainerToElements(childElements, padding);
  const childIds = childElements.map((e) => e.id);
  const container = createContainerPrimitive({
    id: containerId,
    x: options.x ?? fitted.x,
    y: options.y ?? fitted.y,
    width: options.width ?? fitted.width,
    height: options.height ?? fitted.height,
    padding,
    childIds,
    ...options,
  });

  const updatedChildren = childElements.map((el) => {
    const existingGroups = Array.isArray(el.groupIds) ? el.groupIds : [];
    const nextGroups = existingGroups.includes(container.groupId)
      ? existingGroups
      : [...existingGroups, container.groupId];
    return newElementWith(el as any, { groupIds: nextGroups });
  });

  return { container, updatedChildren };
}

/**
 * Ungroups elements from a container groupId without deleting the child elements.
 */
export function ungroupContainer(
  groupId: string,
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  return elements
    .filter((el) => el.customData?.semanticId !== groupId.replace(/-container-group$/, ""))
    .map((el) => {
      const nextGroups = (el.groupIds || []).filter((g) => g !== groupId);
      return newElementWith(el as any, { groupIds: nextGroups });
    });
}

// ============================================================================
// SWIMLANES (HORIZONTAL, VERTICAL, MULTI-LANE)
// ============================================================================

export type SwimlaneOrientation = "horizontal" | "vertical";

export interface SwimlaneLaneSpec {
  id?: string;
  title: string;
  size?: number;
  backgroundColor?: string;
}

export interface SwimlanePrimitiveProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  orientation?: SwimlaneOrientation;
  lanes?: (string | SwimlaneLaneSpec)[];
  laneWidth?: number;
  laneHeight?: number;
  strokeColor?: string;
}

export interface SwimlanePrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
  laneBounds: Array<{
    laneId: string;
    title: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
}

const LANE_HEADER_SIZE = 38;
const SWIMLANE_TITLE_HEIGHT = 32;

export function createSwimlanePrimitive(
  props: SwimlanePrimitiveProps,
): SwimlanePrimitiveResult {
  const {
    id,
    x,
    y,
    title = "Swimlane Workflow",
    orientation = "horizontal",
    lanes: rawLanes = ["Lane 1", "Lane 2", "Lane 3"],
    laneWidth = orientation === "horizontal" ? 560 : 210,
    laneHeight = orientation === "horizontal" ? 130 : 380,
    strokeColor = PALETTE.slate400,
  } = props;

  const lanes: SwimlaneLaneSpec[] = rawLanes.map((l, idx) =>
    typeof l === "string"
      ? { id: `lane_${idx}`, title: l }
      : { id: l.id || `lane_${idx}`, title: l.title, size: l.size, backgroundColor: l.backgroundColor },
  );

  const hasTitle = Boolean(title && title.trim().length > 0);
  const titleOffset = hasTitle ? SWIMLANE_TITLE_HEIGHT : 0;

  let totalWidth = 0;
  let totalHeight = titleOffset;

  if (orientation === "horizontal") {
    totalWidth = laneWidth;
    for (const lane of lanes) {
      totalHeight += lane.size ?? laneHeight;
    }
  } else {
    for (const lane of lanes) {
      totalWidth += lane.size ?? laneWidth;
    }
    totalHeight += laneHeight;
  }

  const groupId = `${id}-swimlane-group`;
  const allElements: ExcalidrawElement[] = [];
  const laneBounds: SwimlanePrimitiveResult["laneBounds"] = [];

  const outer = newElement({
    type: "rectangle",
    x,
    y,
    width: totalWidth,
    height: totalHeight,
    strokeColor,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1.75,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "swimlane",
      orientation,
      laneCount: lanes.length,
      isAiTeaching: true,
    },
  });
  allElements.push(outer);

  if (hasTitle) {
    const titleBg = newElement({
      type: "rectangle",
      x,
      y,
      width: totalWidth,
      height: titleOffset,
      strokeColor,
      backgroundColor: PALETTE.slate100,
      fillStyle: "solid",
      strokeWidth: 1,
      roughness: 0,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__title_bg`,
        semanticId: id,
        subId: "title_bg",
        isAiTeaching: true,
      },
    });
    const titleText = newTextElement({
      text: title,
      x: x + 12,
      y: y + 7,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__title`,
        semanticId: id,
        subId: "title",
        isAiTeaching: true,
      },
    });
    allElements.push(titleBg, titleText);
  }

  let cursorX = x;
  let cursorY = y + titleOffset;

  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    const lw = orientation === "horizontal" ? laneWidth : lane.size ?? laneWidth;
    const lh = orientation === "horizontal" ? lane.size ?? laneHeight : laneHeight;
    const laneBgColor =
      lane.backgroundColor ?? (i % 2 === 0 ? PALETTE.white : PALETTE.slate50);

    const laneRect = newElement({
      type: "rectangle",
      x: cursorX,
      y: cursorY,
      width: lw,
      height: lh,
      strokeColor: PALETTE.slate300,
      backgroundColor: laneBgColor,
      fillStyle: "solid",
      strokeWidth: 1,
      roughness: 0,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__lane_${i}`,
        semanticId: id,
        subId: `lane_${i}`,
        laneId: lane.id,
        role: "swimlane-lane",
        isAiTeaching: true,
      },
    });

    const headerRect = newElement({
      type: "rectangle",
      x: cursorX,
      y: cursorY,
      width: orientation === "horizontal" ? LANE_HEADER_SIZE * 2.4 : lw,
      height: orientation === "horizontal" ? lh : LANE_HEADER_SIZE,
      strokeColor: PALETTE.slate300,
      backgroundColor: PALETTE.blue50,
      fillStyle: "solid",
      strokeWidth: 1,
      roughness: 0,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__lane_hdr_${i}`,
        semanticId: id,
        subId: `lane_hdr_${i}`,
        isAiTeaching: true,
      },
    });

    const laneLabel = newTextElement({
      text: lane.title,
      x: cursorX + 10,
      y: orientation === "horizontal" ? cursorY + Math.round(lh / 2 - 9) : cursorY + 10,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__lane_label_${i}`,
        semanticId: id,
        subId: `lane_label_${i}`,
        isAiTeaching: true,
      },
    });

    allElements.push(laneRect, headerRect, laneLabel);

    laneBounds.push({
      laneId: lane.id || `lane_${i}`,
      title: lane.title,
      x: orientation === "horizontal" ? cursorX + LANE_HEADER_SIZE * 2.4 + 12 : cursorX + 12,
      y: orientation === "horizontal" ? cursorY + 12 : cursorY + LANE_HEADER_SIZE + 12,
      width:
        orientation === "horizontal"
          ? Math.max(60, lw - LANE_HEADER_SIZE * 2.4 - 24)
          : Math.max(60, lw - 24),
      height:
        orientation === "horizontal"
          ? Math.max(40, lh - 24)
          : Math.max(40, lh - LANE_HEADER_SIZE - 24),
    });

    if (orientation === "horizontal") {
      cursorY += lh;
    } else {
      cursorX += lw;
    }
  }

  for (const el of allElements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) (el as any).id = dslId;
  }

  return {
    primaryElement: outer,
    allElements,
    bounds: { x, y, width: totalWidth, height: totalHeight },
    laneBounds,
  };
}

export function addSwimlaneLane(
  props: SwimlanePrimitiveProps,
  lane: string | SwimlaneLaneSpec,
): SwimlanePrimitiveProps {
  const lanes = props.lanes ? [...props.lanes] : ["Lane 1", "Lane 2"];
  lanes.push(lane);
  return { ...props, lanes };
}

export function removeSwimlaneLane(
  props: SwimlanePrimitiveProps,
  laneIndex: number,
): SwimlanePrimitiveProps {
  const lanes = props.lanes ? [...props.lanes] : [];
  if (lanes.length <= 1 || laneIndex < 0 || laneIndex >= lanes.length) {
    return props;
  }
  return { ...props, lanes: lanes.filter((_, idx) => idx !== laneIndex) };
}

export function getLaneContentBounds(
  swimlane: SwimlanePrimitiveResult,
  laneIndex: number,
) {
  return swimlane.laneBounds[laneIndex] ?? null;
}

export function updateSwimlanePrimitive(
  existingElements: readonly ExcalidrawElement[],
  props: Partial<SwimlanePrimitiveProps>,
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const primary =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];

  const targetX = props.x ?? primary.x;
  const targetY = props.y ?? primary.y;
  const dx = Math.round(targetX - primary.x);
  const dy = Math.round(targetY - primary.y);

  return existingElements.map((el) =>
    newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    }),
  );
}
