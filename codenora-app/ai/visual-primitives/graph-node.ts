import { newElement, newTextElement } from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { TOKENS, mapSemanticStateToNodeTokens } from "./design-tokens";

export interface GraphNodeProps {
  id: string;
  x: number;
  y: number;
  label: string;
  value?: string | number;
  highlight?: string;
  diameter?: number;
}

export interface GraphNodePrimitive {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
}

export function createGraphNode(props: GraphNodeProps): GraphNodePrimitive {
  const {
    id,
    x,
    y,
    label,
    value,
    highlight,
    diameter = TOKENS.GEOMETRY.nodeDiameter,
  } = props;

  const style = mapSemanticStateToNodeTokens(highlight);
  const groupId = `${id}-group`;

  const valueStr =
    value !== undefined && value !== null ? String(value).trim() : "";
  const rawLabelStr = (label || "").trim();
  // Wrap long single-line labels cleanly at word/slash boundaries so circular nodes stay compact
  const labelStr =
    !rawLabelStr.includes("\n") && rawLabelStr.length > 16
      ? rawLabelStr.replace(
          /^(.{8,18}?(?:\s+|\/))(.+)$/,
          (_, a, b) => `${a.trimEnd()}\n${b.trimStart()}`,
        )
      : rawLabelStr;
  const hasDistinctValue =
    valueStr.length > 0 && valueStr.toLowerCase() !== rawLabelStr.toLowerCase();

  const lines = labelStr ? labelStr.split("\n") : [""];
  const maxLineLen = Math.max(...lines.map((l) => l.length), 0);
  const estTextW = Math.ceil(
    maxLineLen * (TOKENS.TYPOGRAPHY.NodePrimary.fontSize * 0.62),
  );
  const estTextH = Math.ceil(
    Math.max(1, lines.length) *
      (TOKENS.TYPOGRAPHY.NodePrimary.fontSize * 1.35),
  );
  const effectiveDiameter = Math.max(
    diameter,
    estTextW + 28,
    estTextH + (hasDistinctValue ? 38 : 24),
  );

  const circle = newElement({
    type: "ellipse",
    x,
    y,
    width: effectiveDiameter,
    height: effectiveDiameter,
    strokeColor: style.stroke,
    backgroundColor: style.fill,
    fillStyle: "solid",
    strokeWidth: style.strokeWidth,
    roughness: 0,
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      role: "graph-node",
      semanticType: "graph_node",
      label,
    },
  });

  const elements: ExcalidrawElement[] = [circle];

  // Primary Label (e.g. "A" or "Right Atrium")
  const primaryTextY = hasDistinctValue
    ? y + effectiveDiameter / 2 - 10
    : y + effectiveDiameter / 2;

  const primaryLabel = newTextElement({
    text: labelStr,
    x: x + effectiveDiameter / 2,
    y: primaryTextY,
    fontSize: TOKENS.TYPOGRAPHY.NodePrimary.fontSize,
    fontFamily: TOKENS.TYPOGRAPHY.NodePrimary.fontFamily,
    textAlign: "center",
    verticalAlign: "middle",
    strokeColor: style.textPrimary,
    groupIds: [groupId],
    customData: {
      dslId: `${id}-label`,
      semanticId: id,
      subRole: "label",
    },
  });
  elements.push(primaryLabel);

  // Secondary Value (e.g. "0" or "∞") — omitted when identical to label to prevent duplicate text
  if (hasDistinctValue) {
    const valueText = newTextElement({
      text: valueStr,
      x: x + effectiveDiameter / 2,
      y: y + effectiveDiameter / 2 + 12,
      fontSize: TOKENS.TYPOGRAPHY.NodeSecondary.fontSize,
      fontFamily: TOKENS.TYPOGRAPHY.NodeSecondary.fontFamily,
      textAlign: "center",
      verticalAlign: "middle",
      strokeColor: style.textSecondary,
      groupIds: [groupId],
      customData: {
        dslId: `${id}-val`,
        semanticId: id,
        subRole: "value",
        isSecondary: true,
      },
    });
    elements.push(valueText);
  }

  return {
    primaryElement: circle,
    allElements: elements,
  };
}
