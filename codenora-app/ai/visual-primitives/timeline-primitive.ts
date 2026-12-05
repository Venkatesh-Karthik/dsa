/**
 * Timeline & Sequence Visual Primitives — SMART ZERO Phase II
 *
 * Implements horizontal/vertical timelines, milestones, event markers,
 * sequence blocks, duration blocks, and progress indicators with structured
 * items, dates/phases, and annotations.
 */

import {
  newElement,
  newArrowElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "./design-tokens";

export type TimelineVariant =
  | "timeline_horizontal"
  | "timeline_vertical"
  | "timeline_milestone"
  | "timeline_event"
  | "timeline_sequence_block"
  | "timeline_duration_block"
  | "timeline_progress"
  | "milestone"
  | "event_marker"
  | "sequence_block"
  | "duration_block"
  | "progress_indicator";

export interface TimelineItemSpec {
  id?: string;
  label: string;
  timeLabel?: string;
  description?: string;
  status?: "completed" | "active" | "upcoming";
  progress?: number;
}

export interface TimelinePrimitiveProps {
  id: string;
  x: number;
  y: number;
  variant?: TimelineVariant;
  title?: string;
  items?: TimelineItemSpec[];
  width?: number;
  height?: number;
  progress?: number; // 0..100 for progress_indicator
  strokeColor?: string;
}

export interface TimelinePrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
}

const DEFAULT_ITEMS: TimelineItemSpec[] = [
  { id: "t1", timeLabel: "Phase 1", label: "Init", status: "completed" },
  { id: "t2", timeLabel: "Phase 2", label: "Process", status: "active" },
  { id: "t3", timeLabel: "Phase 3", label: "Complete", status: "upcoming" },
];

export function createTimelinePrimitive(
  props: TimelinePrimitiveProps,
): TimelinePrimitiveResult {
  const {
    id,
    x,
    y,
    variant = "timeline_horizontal",
    title,
    items = DEFAULT_ITEMS,
    strokeColor = PALETTE.blue600,
    progress = 65,
  } = props;

  const groupId = `${id}-timeline-group`;
  const allElements: ExcalidrawElement[] = [];

  // Single-item / specialized sequence variants
  if (variant === "progress_indicator" || variant === "timeline_progress") {
    const w = props.width ?? 280;
    const h = props.height ?? 36;
    const pct = Math.max(0, Math.min(100, progress));
    const fillW = Math.max(12, Math.round((w * pct) / 100));

    const track = newElement({
      type: "rectangle",
      x,
      y,
      width: w,
      height: h,
      strokeColor: PALETTE.slate300,
      backgroundColor: PALETTE.slate100,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: {
        dslId: id,
        semanticId: id,
        subId: "container",
        role: "timeline",
        timelineVariant: variant,
        isAiTeaching: true,
      },
    });
    const bar = newElement({
      type: "rectangle",
      x: x + 2,
      y: y + 2,
      width: Math.max(8, fillW - 4),
      height: h - 4,
      strokeColor: "transparent",
      backgroundColor: strokeColor,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: {
        dslId: `${id}__bar`,
        semanticId: id,
        subId: "bar",
        isAiTeaching: true,
      },
    });
    const labelEl = newTextElement({
      text: `${title || "Progress"}: ${pct}%`,
      x: x + 12,
      y: y + 9,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: pct > 40 ? PALETTE.white : PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__label`,
        semanticId: id,
        subId: "label",
        isAiTeaching: true,
      },
    });
    allElements.push(track, bar, labelEl);
    for (const el of allElements) {
      if (el.customData?.dslId) (el as any).id = el.customData.dslId;
    }
    return {
      primaryElement: track,
      allElements,
      bounds: { x, y, width: w, height: h },
    };
  }

  if (
    variant === "milestone" ||
    variant === "event_marker" ||
    variant === "timeline_milestone" ||
    variant === "timeline_event"
  ) {
    const isMilestone =
      variant === "milestone" || variant === "timeline_milestone";
    const size = 44;
    const diamond = newElement({
      type: isMilestone ? "diamond" : "ellipse",
      x,
      y,
      width: size,
      height: size,
      strokeColor: PALETTE.amber600,
      backgroundColor: PALETTE.amber50,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      groupIds: [groupId],
      customData: {
        dslId: id,
        semanticId: id,
        subId: "container",
        role: "timeline",
        timelineVariant: variant,
        isAiTeaching: true,
      },
    });
    const textEl = newTextElement({
      text: title || items[0]?.label || "Milestone",
      x: x - 16,
      y: y + size + 8,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "center",
      verticalAlign: "top",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__label`,
        semanticId: id,
        subId: "label",
        isAiTeaching: true,
      },
    });
    allElements.push(diamond, textEl);
    for (const el of allElements) {
      if (el.customData?.dslId) (el as any).id = el.customData.dslId;
    }
    return {
      primaryElement: diamond,
      allElements,
      bounds: { x, y, width: Math.max(size, 96), height: size + 32 },
    };
  }

  if (
    variant === "sequence_block" ||
    variant === "duration_block" ||
    variant === "timeline_sequence_block" ||
    variant === "timeline_duration_block"
  ) {
    const isDuration =
      variant === "duration_block" || variant === "timeline_duration_block";
    const w = props.width ?? 180;
    const h = props.height ?? 64;
    const block = newElement({
      type: "rectangle",
      x,
      y,
      width: w,
      height: h,
      strokeColor: PALETTE.indigo600,
      backgroundColor: PALETTE.indigo50,
      fillStyle: "solid",
      strokeWidth: 1.75,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: {
        dslId: id,
        semanticId: id,
        subId: "container",
        role: "timeline",
        timelineVariant: variant,
        isAiTeaching: true,
      },
    });
    const textEl = newTextElement({
      text: title || items[0]?.label || (isDuration ? "Duration (T0 → T1)" : "Sequence Step"),
      x: x + 14,
      y: y + Math.round(h / 2 - 9),
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__label`,
        semanticId: id,
        subId: "label",
        isAiTeaching: true,
      },
    });
    allElements.push(block, textEl);
    for (const el of allElements) {
      if (el.customData?.dslId) (el as any).id = el.customData.dslId;
    }
    return {
      primaryElement: block,
      allElements,
      bounds: { x, y, width: w, height: h },
    };
  }

  // Horizontal or Vertical multi-item timeline
  const isVertical = variant === "timeline_vertical";
  const count = Math.max(1, items.length);
  const stepSpan = isVertical ? 96 : 165;
  const totalWidth = isVertical ? props.width ?? 320 : Math.max(props.width ?? 0, count * stepSpan + 40);
  const totalHeight = isVertical ? Math.max(props.height ?? 0, count * stepSpan + 48) : props.height ?? 140;

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: totalWidth,
    height: totalHeight,
    strokeColor: PALETTE.slate200,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "timeline",
      timelineVariant: variant,
      itemCount: count,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 14,
        y: y + 8,
        fontSize: 13,
        fontFamily: FONT_FAMILY.SANS,
        textAlign: "left",
        verticalAlign: "top",
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__title`,
          semanticId: id,
          subId: "title",
          isAiTeaching: true,
        },
      }),
    );
  }

  const spineStartX = isVertical ? x + 48 : x + 36;
  const spineStartY = isVertical ? y + 48 : y + 70;
  const spineEndX = isVertical ? spineStartX : x + totalWidth - 36;
  const spineEndY = isVertical ? y + totalHeight - 30 : spineStartY;

  const spine = newArrowElement({
    type: "arrow",
    x: spineStartX,
    y: spineStartY,
    points: [
      pointFrom(0, 0),
      pointFrom(spineEndX - spineStartX, spineEndY - spineStartY),
    ],
    strokeColor: PALETTE.slate400,
    strokeWidth: 2,
    roughness: 0,
    endArrowhead: "arrow",
    groupIds: [groupId],
    customData: {
      dslId: `${id}__spine`,
      semanticId: id,
      subId: "spine",
      isAiTeaching: true,
    },
  });
  allElements.push(spine);

  for (let i = 0; i < count; i++) {
    const item = items[i];
    const nodeX = isVertical ? spineStartX - 10 : spineStartX + 32 + i * stepSpan;
    const nodeY = isVertical ? spineStartY + 12 + i * stepSpan : spineStartY - 10;

    const statusColor =
      item.status === "completed"
        ? PALETTE.emerald500
        : item.status === "active"
        ? PALETTE.blue600
        : PALETTE.slate400;

    const statusBg =
      item.status === "completed"
        ? PALETTE.emerald50
        : item.status === "active"
        ? PALETTE.blue50
        : PALETTE.white;

    const marker = newElement({
      type: "ellipse",
      x: nodeX,
      y: nodeY,
      width: 20,
      height: 20,
      strokeColor: statusColor,
      backgroundColor: statusBg,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__marker_${i}`,
        semanticId: id,
        subId: `marker_${i}`,
        isAiTeaching: true,
      },
    });

    const timeText = newTextElement({
      text: item.timeLabel || `T${i + 1}`,
      x: isVertical ? nodeX + 32 : nodeX - 18,
      y: isVertical ? nodeY - 2 : nodeY - 26,
      fontSize: 11,
      fontFamily: FONT_FAMILY.MONO,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: PALETTE.slate500,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__time_${i}`,
        semanticId: id,
        subId: `time_${i}`,
        isAiTeaching: true,
      },
    });

    const labelText = newTextElement({
      text: item.label,
      x: isVertical ? nodeX + 32 : nodeX - 24,
      y: isVertical ? nodeY + 14 : nodeY + 28,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__item_label_${i}`,
        semanticId: id,
        subId: `item_label_${i}`,
        isAiTeaching: true,
      },
    });

    allElements.push(marker, timeText, labelText);
  }

  for (const el of allElements) {
    if (el.customData?.dslId) (el as any).id = el.customData.dslId;
  }

  return {
    primaryElement: container,
    allElements,
    bounds: { x, y, width: totalWidth, height: totalHeight },
  };
}

export function addTimelineItem(
  props: TimelinePrimitiveProps,
  item: TimelineItemSpec,
): TimelinePrimitiveProps {
  const items = props.items ? [...props.items] : [...DEFAULT_ITEMS];
  items.push(item);
  return { ...props, items };
}

export function removeTimelineItem(
  props: TimelinePrimitiveProps,
  index: number,
): TimelinePrimitiveProps {
  const items = props.items ? [...props.items] : [...DEFAULT_ITEMS];
  if (items.length <= 1 || index < 0 || index >= items.length) return props;
  return { ...props, items: items.filter((_, idx) => idx !== index) };
}

export function updateTimelinePrimitive(
  existingElements: readonly ExcalidrawElement[],
  updates: Partial<TimelinePrimitiveProps>,
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const primary =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];
  const dx = Math.round((updates.x ?? primary.x) - primary.x);
  const dy = Math.round((updates.y ?? primary.y) - primary.y);

  return existingElements.map((el) =>
    newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    }),
  );
}
