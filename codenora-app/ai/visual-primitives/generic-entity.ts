import {
  newElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";

import { ROUNDNESS } from "@excalidraw/common";

import type { ExcalidrawElement, FillStyle } from "@excalidraw/element/types";

import { TOKENS, mapSemanticStateToNodeTokens } from "./design-tokens";

export interface GenericEntityProps {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  shape: "rectangle" | "ellipse" | "diamond";
  highlight?: string;
  role?: string;
  strokeColor?: string;
  backgroundColor?: string;
  strokeWidth?: number;
  fillStyle?: FillStyle;
}

export interface GenericEntityPrimitive {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
}

/**
 * Deterministically wraps long lines in entity labels at word/arrow boundaries
 * so cards never expand into ultra-wide single-line strips that break layout bounds.
 */
export function wrapEntityLabel(
  label: string,
  maxCharsPerLine = 34,
): string {
  if (!label) {
    return "";
  }
  const rawLines = label.split("\n");
  const outLines: string[] = [];

  for (const raw of rawLines) {
    const trimmed = raw.trimEnd();
    if (trimmed.length <= maxCharsPerLine) {
      outLines.push(trimmed);
      continue;
    }
    const tokens = trimmed.split(/\s+/);
    let curr = "";
    for (const tok of tokens) {
      if (!curr) {
        curr = tok;
      } else if (curr.length + 1 + tok.length <= maxCharsPerLine) {
        curr = `${curr} ${tok}`;
      } else {
        outLines.push(curr);
        curr = tok;
      }
    }
    if (curr) {
      outLines.push(curr);
    }
  }

  return outLines.join("\n");
}

/**
 * Single source of truth for GenericEntity dimensions shared between
 * layout-engine bounds measurement and primitive rendering.
 */
export function computeGenericEntityDimensions(
  label: string,
  baseWidth: number,
  baseHeight: number,
  maxCharsPerLine = 34,
): { width: number; height: number; wrappedLabel: string } {
  const fontSize = TOKENS.TYPOGRAPHY.NodePrimary.fontSize;
  const wrappedLabel = wrapEntityLabel(label ?? "", maxCharsPerLine);
  const lines = wrappedLabel ? wrappedLabel.split("\n") : [];
  const maxLineLen =
    lines.length > 0 ? Math.max(...lines.map((l) => l.length)) : 0;
  const PADDING_X = 18;
  const PADDING_Y = 14;
  const estTextWidth = Math.ceil(maxLineLen * (fontSize * 0.62));
  const estTextHeight = Math.ceil(
    Math.max(1, lines.length) * (fontSize * 1.35),
  );

  return {
    width: Math.max(baseWidth, estTextWidth + PADDING_X * 2),
    height: Math.max(baseHeight, estTextHeight + PADDING_Y * 2),
    wrappedLabel,
  };
}

export function createGenericEntity(
  props: GenericEntityProps,
): GenericEntityPrimitive {
  const {
    id,
    x,
    y,
    width,
    height,
    label,
    shape,
    highlight,
    role = "entity",
    strokeColor,
    backgroundColor,
    strokeWidth,
    fillStyle = "solid",
  } = props;

  const style = mapSemanticStateToNodeTokens(highlight);
  const groupId = `${id}-group`;
  const PADDING_X = 18;

  const maxChars =
    role === "summary" || role === "legend" || width >= 360 ? 52 : 34;
  const {
    width: effectiveWidth,
    height: effectiveHeight,
    wrappedLabel,
  } = computeGenericEntityDimensions(label ?? "", width, height, maxChars);

  const entity = newElement({
    type: shape,
    x,
    y,
    width: effectiveWidth,
    height: effectiveHeight,
    strokeColor: strokeColor ?? style.stroke,
    backgroundColor: backgroundColor ?? style.fill,
    fillStyle,
    strokeWidth: strokeWidth ?? style.strokeWidth,
    roughness: 0,
    roundness:
      shape === "rectangle" ? { type: ROUNDNESS.ADAPTIVE_RADIUS } : null,
    groupIds: [groupId],
    customData: {
      dslId: id,
      role,
      semanticType: "entity",
      label: wrappedLabel,
    },
  });

  const estTextW = Math.max(20, effectiveWidth - PADDING_X * 2);
  const estTextH = Math.max(20, effectiveHeight - 28);
  const textX = x + Math.round((effectiveWidth - estTextW) / 2);
  const textY = y + Math.round((effectiveHeight - estTextH) / 2);
  const rawTextLabel = newTextElement({
    text: wrappedLabel,
    x: textX,
    y: textY,
    width: estTextW,
    fontSize: TOKENS.TYPOGRAPHY.NodePrimary.fontSize,
    fontFamily: TOKENS.TYPOGRAPHY.NodePrimary.fontFamily,
    textAlign: "center",
    verticalAlign: "middle",
    strokeColor: style.textPrimary,
    containerId: shape === "rectangle" ? entity.id : undefined,
    groupIds: [groupId],
    customData: { dslId: `${id}-label` },
  });
  const textLabel = newElementWith(rawTextLabel, {
    x: textX,
    y: textY,
    width: estTextW,
    height: estTextH,
  });

  const finalEntity =
    shape === "rectangle"
      ? newElementWith(entity, {
          boundElements: [{ type: "text", id: textLabel.id }],
        })
      : entity;

  return {
    primaryElement: finalEntity,
    allElements: [finalEntity, textLabel],
  };
}
