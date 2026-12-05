/**
 * Structured Diagrams Library — SMART ZERO Phase III
 *
 * Implements:
 * - Mind Map System (radial & hierarchical layouts, expand/collapse, branch CRUD)
 * - Hierarchy & Tree Diagrams (top-down, bottom-up, left-right, collapse, path highlight)
 * - Relationship Diagrams (network, hierarchical, grid, directed/undirected, highlights)
 * - Comparison & Decision Diagrams (side-by-side blocks, conditional branches, outcomes)
 * - Cycle & Circular Diagrams (circular positioning, feedback loops, transition highlights)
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
import { computePerimeterPoint } from "../connector-renderer";

export interface StructuredDiagramResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
}

function measureStructuredNodeBox(
  label: string,
  minW = 124,
  minH = 44,
  maxLineChars = 22,
  fontSize = 12,
): { w: number; h: number; wrapped: string } {
  const clean = String(label || "").trim() || "Concept";
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let curr = "";
  for (const word of words) {
    if (!curr) {
      curr = word;
    } else if (curr.length + 1 + word.length <= maxLineChars) {
      curr = `${curr} ${word}`;
    } else {
      lines.push(curr);
      curr = word;
    }
  }
  if (curr) lines.push(curr);

  const longest = Math.max(...lines.map((l) => l.length), 6);
  const w = Math.max(minW, Math.min(260, Math.round(longest * (fontSize * 0.62) + 26)));
  const h = Math.max(minH, Math.round(lines.length * (fontSize * 1.4) + 20));
  return { w, h, wrapped: lines.join("\n") };
}

function buildBoundPerimeterArrow(params: {
  dslId: string;
  semanticId: string;
  subId: string;
  fromBounds: { x: number; y: number; width: number; height: number };
  toBounds: { x: number; y: number; width: number; height: number };
  fromElId: string;
  toElId: string;
  strokeColor: string;
  strokeWidth: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  startArrowhead?: "arrow" | null;
  endArrowhead?: "arrow" | null;
  groupId: string;
}): ExcalidrawElement {
  const startPt = computePerimeterPoint(
    params.fromBounds,
    {
      x: params.toBounds.x + params.toBounds.width / 2,
      y: params.toBounds.y + params.toBounds.height / 2,
    },
    "rectangle",
  );
  const endPt = computePerimeterPoint(
    params.toBounds,
    {
      x: params.fromBounds.x + params.fromBounds.width / 2,
      y: params.fromBounds.y + params.fromBounds.height / 2,
    },
    "rectangle",
  );
  const sx = Math.round(startPt.x);
  const sy = Math.round(startPt.y);
  const ex = Math.round(endPt.x);
  const ey = Math.round(endPt.y);

  const arrow = newArrowElement({
    type: "arrow",
    x: sx,
    y: sy,
    points: [pointFrom(0, 0), pointFrom(ex - sx, ey - sy)],
    strokeColor: params.strokeColor,
    strokeWidth: params.strokeWidth,
    strokeStyle: params.strokeStyle ?? "solid",
    roughness: 0,
    startArrowhead: params.startArrowhead ?? null,
    endArrowhead: params.endArrowhead !== undefined ? params.endArrowhead : "arrow",
    groupIds: [params.groupId],
    customData: {
      dslId: params.dslId,
      semanticId: params.semanticId,
      subId: params.subId,
      isAiTeaching: true,
    },
  });
  (arrow as any).startBinding = {
    elementId: params.fromElId,
    focus: 0,
    gap: 2,
    fixedPoint: null,
  };
  (arrow as any).endBinding = {
    elementId: params.toElId,
    focus: 0,
    gap: 2,
    fixedPoint: null,
  };
  return arrow;
}

function stampIds(elements: ExcalidrawElement[]): void {
  for (const el of elements) {
    if (el.customData?.dslId) (el as any).id = el.customData.dslId;
  }
}

// ============================================================================
// 1. MIND MAP SYSTEM
// ============================================================================

export interface MindMapNode {
  id: string;
  label: string;
  parentId?: string;
  collapsed?: boolean;
  highlight?: boolean;
  annotation?: string;
}

export interface MindMapProps {
  id: string;
  x: number;
  y: number;
  layout?: "radial" | "hierarchical";
  nodes?: MindMapNode[];
}

const DEFAULT_MINDMAP_NODES: MindMapNode[] = [
  { id: "root", label: "Central Concept" },
  { id: "b1", label: "Branch 1", parentId: "root" },
  { id: "b2", label: "Branch 2", parentId: "root" },
  { id: "b3", label: "Branch 3", parentId: "root" },
  { id: "b1a", label: "Sub-topic A", parentId: "b1" },
];

export function addMindMapBranch(
  props: MindMapProps,
  node: MindMapNode,
): MindMapProps {
  return { ...props, nodes: [...(props.nodes ?? DEFAULT_MINDMAP_NODES), node] };
}

export function removeMindMapBranch(
  props: MindMapProps,
  nodeId: string,
): MindMapProps {
  const nodes = props.nodes ?? DEFAULT_MINDMAP_NODES;
  const toRemove = new Set<string>([nodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of nodes) {
      if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
        toRemove.add(n.id);
        changed = true;
      }
    }
  }
  return { ...props, nodes: nodes.filter((n) => !toRemove.has(n.id)) };
}

export function toggleMindMapNodeCollapse(
  props: MindMapProps,
  nodeId: string,
): MindMapProps {
  const nodes = props.nodes ?? DEFAULT_MINDMAP_NODES;
  return {
    ...props,
    nodes: nodes.map((n) =>
      n.id === nodeId ? { ...n, collapsed: !n.collapsed } : n,
    ),
  };
}

export function updateMindMapNodeLabel(
  props: MindMapProps,
  nodeId: string,
  label: string,
): MindMapProps {
  const nodes = props.nodes ?? DEFAULT_MINDMAP_NODES;
  return {
    ...props,
    nodes: nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)),
  };
}

export function createMindMapPrimitive(
  props: MindMapProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    layout = "radial",
    nodes = DEFAULT_MINDMAP_NODES,
  } = props;

  const root = nodes.find((n) => !n.parentId) || nodes[0];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const collapsedSet = new Set(nodes.filter((n) => n.collapsed).map((n) => n.id));

  const isHidden = (n: MindMapNode): boolean => {
    let curr = n.parentId ? nodeMap.get(n.parentId) : undefined;
    while (curr) {
      if (collapsedSet.has(curr.id)) return true;
      curr = curr.parentId ? nodeMap.get(curr.parentId) : undefined;
    }
    return false;
  };

  const visibleNodes = nodes.filter((n) => !isHidden(n));
  const positions = new Map<string, { x: number; y: number; w: number; h: number; wrapped: string }>();

  const rootBox = measureStructuredNodeBox(
    root.collapsed ? `${root.label} (+)` : root.label,
    144,
    50,
    24,
    13,
  );
  const level1 = visibleNodes.filter((n) => n.parentId === root.id);
  const level1Boxes = new Map(
    level1.map((n) => [
      n.id,
      measureStructuredNodeBox(n.collapsed ? `${n.label} (+)` : n.label, 128, 44, 22, 12),
    ]),
  );
  const maxL1W = Math.max(128, ...Array.from(level1Boxes.values()).map((b) => b.w));
  const maxL1H = Math.max(44, ...Array.from(level1Boxes.values()).map((b) => b.h));
  const radialRx = Math.max(190, Math.round(rootBox.w / 2 + maxL1W / 2 + 72));
  const radialRy = Math.max(138, Math.round(rootBox.h / 2 + maxL1H / 2 + 64 + Math.max(0, level1.length - 4) * 14));

  const rootCx = x + radialRx + Math.round(maxL1W / 2) + 40;
  const rootCy = y + radialRy + Math.round(maxL1H / 2) + 30;
  positions.set(root.id, {
    x: Math.round(rootCx - rootBox.w / 2),
    y: Math.round(rootCy - rootBox.h / 2),
    w: rootBox.w,
    h: rootBox.h,
    wrapped: rootBox.wrapped,
  });

  if (layout === "radial") {
    level1.forEach((n, idx) => {
      const box = level1Boxes.get(n.id)!;
      const angle = (idx / Math.max(1, level1.length)) * Math.PI * 2 - Math.PI / 2;
      const nx = Math.round(rootCx + radialRx * Math.cos(angle) - box.w / 2);
      const ny = Math.round(rootCy + radialRy * Math.sin(angle) - box.h / 2);
      positions.set(n.id, { x: nx, y: ny, w: box.w, h: box.h, wrapped: box.wrapped });
    });
  } else {
    let cursorY = y + 32;
    level1.forEach((n) => {
      const box = level1Boxes.get(n.id)!;
      positions.set(n.id, {
        x: Math.round(x + rootBox.w + 96),
        y: cursorY,
        w: box.w,
        h: box.h,
        wrapped: box.wrapped,
      });
      cursorY += box.h + 24;
    });
    const rootPos = positions.get(root.id)!;
    positions.set(root.id, {
      ...rootPos,
      x: x + 28,
      y: Math.round(y + Math.max(32, (cursorY - y - 24 - rootBox.h) / 2)),
    });
  }

  // Level 2+
  const placed = new Set<string>([root.id, ...level1.map((n) => n.id)]);
  visibleNodes.forEach((n) => {
    if (placed.has(n.id)) return;
    const parentPos = n.parentId ? positions.get(n.parentId) : undefined;
    const siblings = visibleNodes.filter((s) => s.parentId === n.parentId);
    const sIdx = siblings.indexOf(n);
    const box = measureStructuredNodeBox(
      n.collapsed ? `${n.label} (+)` : n.label,
      118,
      40,
      20,
      12,
    );
    const px = parentPos ? parentPos.x : rootCx;
    const py = parentPos ? parentPos.y : rootCy;
    const pw = parentPos ? parentPos.w : 130;
    const dirX = layout === "hierarchical" || px >= rootCx - rootBox.w / 2 ? 1 : -1;
    const nx =
      dirX > 0 ? Math.round(px + pw + 44) : Math.round(px - box.w - 44);
    positions.set(n.id, {
      x: nx,
      y: Math.round(py + (sIdx - (siblings.length - 1) / 2) * (box.h + 20)),
      w: box.w,
      h: box.h,
      wrapped: box.wrapped,
    });
    placed.add(n.id);
  });

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of positions.values()) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + p.w);
    maxY = Math.max(maxY, p.y + p.h);
  }
  const shiftX = x + 24 - minX;
  const shiftY = y + 24 - minY;

  const groupId = `${id}-mindmap-group`;
  const allElements: ExcalidrawElement[] = [];

  const totalW = Math.max(360, Math.round(maxX - minX + 48));
  const totalH = Math.max(240, Math.round(maxY - minY + 48));
  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: totalW,
    height: totalH,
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
      role: "mind-map",
      layout,
      nodeCount: visibleNodes.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  // Perimeter-bound Edges
  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  visibleNodes.forEach((n) => {
    if (!n.parentId) return;
    const p1 = positions.get(n.parentId);
    const p2 = positions.get(n.id);
    if (!p1 || !p2) return;
    const fromBounds = { x: p1.x + shiftX, y: p1.y + shiftY, width: p1.w, height: p1.h };
    const toBounds = { x: p2.x + shiftX, y: p2.y + shiftY, width: p2.w, height: p2.h };
    const edgeId = `${id}__edge_${n.parentId}_${n.id}`;
    const fromNodeElId = `${id}__node_${n.parentId}`;
    const toNodeElId = `${id}__node_${n.id}`;

    allElements.push(
      buildBoundPerimeterArrow({
        dslId: edgeId,
        semanticId: id,
        subId: `edge_${n.parentId}_${n.id}`,
        fromBounds,
        toBounds,
        fromElId: fromNodeElId,
        toElId: toNodeElId,
        strokeColor: PALETTE.slate400,
        strokeWidth: 1.75,
        groupId,
      }),
    );
    nodeArrowBindings.set(fromNodeElId, [
      ...(nodeArrowBindings.get(fromNodeElId) ?? []),
      { id: edgeId, type: "arrow" },
    ]);
    nodeArrowBindings.set(toNodeElId, [
      ...(nodeArrowBindings.get(toNodeElId) ?? []),
      { id: edgeId, type: "arrow" },
    ]);
  });

  // Dynamically sized Nodes
  visibleNodes.forEach((n) => {
    const pos = positions.get(n.id)!;
    const isRoot = n.id === root.id;
    const nodeElId = `${id}__node_${n.id}`;
    const nx = Math.round(pos.x + shiftX);
    const ny = Math.round(pos.y + shiftY);
    const lineCount = pos.wrapped.split("\n").length;
    const fontSize = isRoot ? 13 : 12;
    const textH = Math.round(lineCount * fontSize * 1.35);

    allElements.push(
      newElement({
        type: "rectangle",
        x: nx,
        y: ny,
        width: pos.w,
        height: pos.h,
        strokeColor: n.highlight
          ? PALETTE.blue600
          : isRoot
          ? PALETTE.indigo600
          : PALETTE.slate400,
        backgroundColor: n.highlight
          ? PALETTE.blue50
          : isRoot
          ? PALETTE.indigo50
          : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: isRoot || n.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: {
          dslId: nodeElId,
          semanticId: id,
          subId: `node_${n.id}`,
          collapsed: Boolean(n.collapsed),
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: pos.wrapped,
        x: nx + 10,
        y: ny + Math.max(8, Math.round((pos.h - textH) / 2)),
        width: Math.max(40, pos.w - 20),
        textAlign: "center",
        fontSize,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__lbl_${n.id}`,
          semanticId: id,
          subId: `lbl_${n.id}`,
          isAiTeaching: true,
        },
      }),
    );
  });

  stampIds(allElements);
  return {
    primaryElement: container,
    allElements,
    bounds: { x, y, width: totalW, height: totalH },
  };
}

// ============================================================================
// 2. HIERARCHY & TREE VISUALIZATION SYSTEM
// ============================================================================

export type HierarchyOrientation =
  | "top_down"
  | "bottom_up"
  | "left_right"
  | "right_left";

export interface HierarchyNode {
  id: string;
  label: string;
  parentId?: string;
  collapsed?: boolean;
  highlight?: boolean;
}

export interface HierarchyProps {
  id: string;
  x: number;
  y: number;
  orientation?: HierarchyOrientation;
  nodes?: HierarchyNode[];
  highlightedPathIds?: string[];
}

const DEFAULT_HIERARCHY_NODES: HierarchyNode[] = [
  { id: "h_root", label: "Root" },
  { id: "h_a", label: "Division A", parentId: "h_root" },
  { id: "h_b", label: "Division B", parentId: "h_root" },
  { id: "h_a1", label: "Team A1", parentId: "h_a" },
  { id: "h_a2", label: "Team A2", parentId: "h_a" },
];

export function addHierarchyChild(
  props: HierarchyProps,
  node: HierarchyNode,
): HierarchyProps {
  return { ...props, nodes: [...(props.nodes ?? DEFAULT_HIERARCHY_NODES), node] };
}

export function highlightHierarchyPath(
  props: HierarchyProps,
  nodeIds: string[],
): HierarchyProps {
  return { ...props, highlightedPathIds: nodeIds };
}

export function createHierarchyPrimitive(
  props: HierarchyProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    orientation = "top_down",
    nodes = DEFAULT_HIERARCHY_NODES,
    highlightedPathIds = [],
  } = props;

  const hlSet = new Set(highlightedPathIds);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const collapsedSet = new Set(nodes.filter((n) => n.collapsed).map((n) => n.id));
  const visible = nodes.filter((n) => {
    let curr = n.parentId ? nodeMap.get(n.parentId) : undefined;
    while (curr) {
      if (collapsedSet.has(curr.id)) return false;
      curr = curr.parentId ? nodeMap.get(curr.parentId) : undefined;
    }
    return true;
  });

  // Compute depth for each visible node
  const depthMap = new Map<string, number>();
  const getDepth = (n: HierarchyNode): number => {
    if (depthMap.has(n.id)) return depthMap.get(n.id)!;
    const d = n.parentId && nodeMap.has(n.parentId) ? getDepth(nodeMap.get(n.parentId)!) + 1 : 0;
    depthMap.set(n.id, d);
    return d;
  };
  const byLevel = new Map<number, HierarchyNode[]>();
  let maxDepth = 0;
  visible.forEach((n) => {
    const d = getDepth(n);
    maxDepth = Math.max(maxDepth, d);
    const list = byLevel.get(d) || [];
    list.push(n);
    byLevel.set(d, list);
  });

  const gapX = 32;
  const gapY = 52;
  const measuredBoxes = new Map<string, { w: number; h: number; wrapped: string }>();
  visible.forEach((n) => {
    measuredBoxes.set(n.id, measureStructuredNodeBox(n.label, 124, 44, 22, 12));
  });

  const levelWidths = new Map<number, number>();
  const levelHeights = new Map<number, number>();
  for (const [lvl, lvlNodes] of byLevel.entries()) {
    const wSum = lvlNodes.reduce((s, n) => s + measuredBoxes.get(n.id)!.w, 0) + Math.max(0, lvlNodes.length - 1) * gapX;
    const hSum = lvlNodes.reduce((s, n) => s + measuredBoxes.get(n.id)!.h, 0) + Math.max(0, lvlNodes.length - 1) * gapX;
    levelWidths.set(lvl, wSum);
    levelHeights.set(lvl, hSum);
  }
  const maxLvlW = Math.max(124, ...Array.from(levelWidths.values()));
  const maxLvlH = Math.max(44, ...Array.from(levelHeights.values()));
  const maxNodeWPerLevel = new Map<number, number>();
  const maxNodeHPerLevel = new Map<number, number>();
  for (const [lvl, lvlNodes] of byLevel.entries()) {
    maxNodeWPerLevel.set(lvl, Math.max(124, ...lvlNodes.map((n) => measuredBoxes.get(n.id)!.w)));
    maxNodeHPerLevel.set(lvl, Math.max(44, ...lvlNodes.map((n) => measuredBoxes.get(n.id)!.h)));
  }

  const isHorizontal = orientation === "left_right" || orientation === "right_left";

  const lvlOffsetMap = new Map<number, number>();
  let depthSpan = 0;
  for (let d = 0; d <= maxDepth; d++) {
    const effIdx =
      orientation === "bottom_up" || orientation === "right_left"
        ? maxDepth - d
        : d;
    lvlOffsetMap.set(effIdx, 0);
  }
  let acc = 24;
  for (let eff = 0; eff <= maxDepth; eff++) {
    const origLvl =
      orientation === "bottom_up" || orientation === "right_left"
        ? maxDepth - eff
        : eff;
    lvlOffsetMap.set(eff, acc);
    const step = isHorizontal
      ? (maxNodeWPerLevel.get(origLvl) ?? 128) + gapY
      : (maxNodeHPerLevel.get(origLvl) ?? 44) + gapY;
    acc += step;
    depthSpan = acc - gapY + 24;
  }

  const totalW = isHorizontal ? Math.max(320, depthSpan) : Math.max(320, maxLvlW + 48);
  const totalH = isHorizontal ? Math.max(220, maxLvlH + 48) : Math.max(220, depthSpan);

  const positions = new Map<string, { x: number; y: number; w: number; h: number; wrapped: string }>();
  for (const [lvl, lvlNodes] of byLevel.entries()) {
    const effLvl =
      orientation === "bottom_up" || orientation === "right_left"
        ? maxDepth - lvl
        : lvl;
    const baseOffset = lvlOffsetMap.get(effLvl) ?? 24;
    if (isHorizontal) {
      const span = levelHeights.get(lvl) ?? 44;
      let ny = y + Math.round((totalH - span) / 2);
      lvlNodes.forEach((n) => {
        const box = measuredBoxes.get(n.id)!;
        positions.set(n.id, { x: x + baseOffset, y: ny, ...box });
        ny += box.h + gapX;
      });
    } else {
      const span = levelWidths.get(lvl) ?? 124;
      let nx = x + Math.round((totalW - span) / 2);
      lvlNodes.forEach((n) => {
        const box = measuredBoxes.get(n.id)!;
        positions.set(n.id, { x: nx, y: y + baseOffset, ...box });
        nx += box.w + gapX;
      });
    }
  }

  const groupId = `${id}-hierarchy-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: totalW,
    height: totalH,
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
      role: "hierarchy",
      orientation,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  visible.forEach((n) => {
    if (!n.parentId) return;
    const p1 = positions.get(n.parentId);
    const p2 = positions.get(n.id);
    if (!p1 || !p2) return;
    const isPath = hlSet.has(n.id) && hlSet.has(n.parentId);
    const edgeId = `${id}__edge_${n.parentId}_${n.id}`;
    const fromElId = `${id}__node_${n.parentId}`;
    const toElId = `${id}__node_${n.id}`;
    allElements.push(
      buildBoundPerimeterArrow({
        dslId: edgeId,
        semanticId: id,
        subId: `edge_${n.parentId}_${n.id}`,
        fromBounds: { x: p1.x, y: p1.y, width: p1.w, height: p1.h },
        toBounds: { x: p2.x, y: p2.y, width: p2.w, height: p2.h },
        fromElId,
        toElId,
        strokeColor: isPath ? PALETTE.blue600 : PALETTE.slate400,
        strokeWidth: isPath ? 2.5 : 1.5,
        groupId,
      }),
    );
    nodeArrowBindings.set(fromElId, [...(nodeArrowBindings.get(fromElId) ?? []), { id: edgeId, type: "arrow" }]);
    nodeArrowBindings.set(toElId, [...(nodeArrowBindings.get(toElId) ?? []), { id: edgeId, type: "arrow" }]);
  });

  visible.forEach((n) => {
    const pos = positions.get(n.id)!;
    const isHl = n.highlight || hlSet.has(n.id);
    const nodeElId = `${id}__node_${n.id}`;
    const lineCount = pos.wrapped.split("\n").length;
    const textH = Math.round(lineCount * 12 * 1.35);
    allElements.push(
      newElement({
        type: "rectangle",
        x: pos.x,
        y: pos.y,
        width: pos.w,
        height: pos.h,
        strokeColor: isHl ? PALETTE.blue600 : PALETTE.slate500,
        backgroundColor: isHl ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: isHl ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: {
          dslId: nodeElId,
          semanticId: id,
          subId: `node_${n.id}`,
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: pos.wrapped,
        x: pos.x + 12,
        y: Math.round(pos.y + Math.max(8, (pos.h - textH) / 2)),
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__lbl_${n.id}`,
          semanticId: id,
          subId: `lbl_${n.id}`,
          isAiTeaching: true,
        },
      }),
    );
  });

  stampIds(allElements);
  return {
    primaryElement: container,
    allElements,
    bounds: { x, y, width: totalW, height: totalH },
  };
}

// ============================================================================
// 3. RELATIONSHIP DIAGRAMS
// ============================================================================

export interface RelationshipNodeSpec {
  id: string;
  label: string;
  highlight?: boolean;
}

export interface RelationshipEdgeSpec {
  id?: string;
  from: string;
  to: string;
  label?: string;
  directed?: boolean;
  kind?: "association" | "dependency" | "bidirectional";
  highlight?: boolean;
}

export interface RelationshipDiagramProps {
  id: string;
  x: number;
  y: number;
  layout?: "network" | "hierarchical" | "grid";
  nodes?: RelationshipNodeSpec[];
  edges?: RelationshipEdgeSpec[];
}

export function highlightConnectedNodes(
  props: RelationshipDiagramProps,
  nodeId: string,
): RelationshipDiagramProps {
  const edges = props.edges || [];
  const connected = new Set<string>([nodeId]);
  edges.forEach((e) => {
    if (e.from === nodeId) connected.add(e.to);
    if (e.to === nodeId) connected.add(e.from);
  });
  return {
    ...props,
    nodes: (props.nodes || []).map((n) => ({
      ...n,
      highlight: connected.has(n.id),
    })),
    edges: edges.map((e) => ({
      ...e,
      highlight: e.from === nodeId || e.to === nodeId,
    })),
  };
}

export function createRelationshipDiagramPrimitive(
  props: RelationshipDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    layout = "network",
    nodes = [
      { id: "n1", label: "Service A" },
      { id: "n2", label: "Service B" },
      { id: "n3", label: "Database" },
    ],
    edges = [
      { from: "n1", to: "n2", label: "calls", directed: true },
      { from: "n2", to: "n3", label: "reads", directed: true },
    ],
  } = props;

  const measuredBoxes = new Map<string, { w: number; h: number; wrapped: string }>();
  let maxNodeW = 120;
  let maxNodeH = 44;
  nodes.forEach((n) => {
    const box = measureStructuredNodeBox(n.label, 120, 44, 22, 12);
    measuredBoxes.set(n.id, box);
    maxNodeW = Math.max(maxNodeW, box.w);
    maxNodeH = Math.max(maxNodeH, box.h);
  });

  const gapX = 56;
  const gapY = 48;
  const positions = new Map<string, { x: number; y: number; w: number; h: number; wrapped: string }>();
  let width = 420;
  let height = 280;

  if (layout === "grid") {
    const cols = Math.max(2, Math.ceil(Math.sqrt(nodes.length)));
    const rows = Math.max(1, Math.ceil(nodes.length / cols));
    const cellW = maxNodeW + gapX;
    const cellH = maxNodeH + gapY;
    width = Math.max(360, cols * cellW - gapX + 64);
    height = Math.max(240, rows * cellH - gapY + 64);
    nodes.forEach((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const box = measuredBoxes.get(n.id)!;
      positions.set(n.id, {
        x: x + 32 + col * cellW + Math.round((maxNodeW - box.w) / 2),
        y: y + 32 + row * cellH + Math.round((maxNodeH - box.h) / 2),
        ...box,
      });
    });
  } else {
    const minRadiusForNodes = Math.ceil(
      (Math.max(1, nodes.length) * (Math.hypot(maxNodeW, maxNodeH) + 32)) / (2 * Math.PI),
    );
    const rx = Math.max(135, minRadiusForNodes, Math.round(maxNodeW * 1.15));
    const ry = Math.max(105, Math.round(rx * 0.72));
    width = Math.max(420, Math.round(rx * 2 + maxNodeW + 64));
    height = Math.max(280, Math.round(ry * 2 + maxNodeH + 64));
    const cx = x + width / 2;
    const cy = y + height / 2;
    nodes.forEach((n, idx) => {
      const box = measuredBoxes.get(n.id)!;
      const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
      positions.set(n.id, {
        x: Math.round(cx + rx * Math.cos(angle) - box.w / 2),
        y: Math.round(cy + ry * Math.sin(angle) - box.h / 2),
        ...box,
      });
    });
  }

  const groupId = `${id}-rel-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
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
      role: "relationship-diagram",
      layout,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  edges.forEach((e, idx) => {
    const p1 = positions.get(e.from);
    const p2 = positions.get(e.to);
    if (!p1 || !p2) return;
    const edgeId = `${id}__edge_${idx}`;
    const fromElId = `${id}__node_${e.from}`;
    const toElId = `${id}__node_${e.to}`;
    const arrowEl = buildBoundPerimeterArrow({
      dslId: edgeId,
      semanticId: id,
      subId: `edge_${idx}`,
      fromBounds: { x: p1.x, y: p1.y, width: p1.w, height: p1.h },
      toBounds: { x: p2.x, y: p2.y, width: p2.w, height: p2.h },
      fromElId,
      toElId,
      strokeColor: e.highlight ? PALETTE.blue600 : PALETTE.slate500,
      strokeWidth: e.highlight ? 2.5 : 1.75,
      strokeStyle: e.kind === "dependency" ? "dashed" : "solid",
      startArrowhead: e.kind === "bidirectional" ? "arrow" : null,
      endArrowhead: e.directed === false ? null : "arrow",
      groupId,
    });
    allElements.push(arrowEl);
    nodeArrowBindings.set(fromElId, [...(nodeArrowBindings.get(fromElId) ?? []), { id: edgeId, type: "arrow" }]);
    nodeArrowBindings.set(toElId, [...(nodeArrowBindings.get(toElId) ?? []), { id: edgeId, type: "arrow" }]);

    if (e.label) {
      const pts = ((arrowEl as any).points as readonly (readonly [number, number])[]) ?? [[0, 0]];
      const endPt = pts[pts.length - 1] ?? [0, 0];
      const mx = arrowEl.x + endPt[0] / 2;
      const my = arrowEl.y + endPt[1] / 2;
      const dx = endPt[0];
      const dy = endPt[1];
      const len = Math.max(1, Math.hypot(dx, dy));
      // Offset label perpendicular to edge so it stays clear of the arrow stroke
      const nx = -dy / len;
      const ny = dx / len;
      allElements.push(
        newTextElement({
          text: e.label,
          x: Math.round(mx + nx * 12 - e.label.length * 3),
          y: Math.round(my + ny * 12 - 8),
          fontSize: 11,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: PALETTE.slate700,
          groupIds: [groupId],
          customData: { dslId: `${id}__edge_lbl_${idx}`, semanticId: id, subId: `edge_lbl_${idx}`, isAiTeaching: true },
        }),
      );
    }
  });

  nodes.forEach((n) => {
    const pos = positions.get(n.id)!;
    const nodeElId = `${id}__node_${n.id}`;
    const lineCount = pos.wrapped.split("\n").length;
    const textH = Math.round(lineCount * 12 * 1.35);
    allElements.push(
      newElement({
        type: "rectangle",
        x: pos.x,
        y: pos.y,
        width: pos.w,
        height: pos.h,
        strokeColor: n.highlight ? PALETTE.blue600 : PALETTE.slate500,
        backgroundColor: n.highlight ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: n.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: { dslId: nodeElId, semanticId: id, subId: `node_${n.id}`, isAiTeaching: true },
      }),
      newTextElement({
        text: pos.wrapped,
        x: pos.x + 12,
        y: Math.round(pos.y + Math.max(8, (pos.h - textH) / 2)),
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl_${n.id}`, semanticId: id, subId: `lbl_${n.id}`, isAiTeaching: true },
      }),
    );
  });

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

// ============================================================================
// 4. COMPARISON & DECISION VISUALIZATION
// ============================================================================

export interface ComparisonDiagramProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  leftTitle?: string;
  rightTitle?: string;
  leftItems?: string[];
  rightItems?: string[];
  similarities?: string[];
}

export function createComparisonDiagramPrimitive(
  props: ComparisonDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    title = "Side-by-Side Comparison",
    leftTitle = "Option A",
    rightTitle = "Option B",
    leftItems = ["Fast lookup", "Higher memory"],
    rightItems = ["Compact storage", "Linear scan"],
    similarities = ["Deterministic output"],
  } = props;

  const wrapBulletList = (heading: string, items: string[]): string[] => {
    const wrapped: string[] = [heading];
    for (const item of items) {
      const box = measureStructuredNodeBox(`• ${item}`, 180, 24, 30, 12);
      wrapped.push(...box.wrapped.split("\n"));
    }
    return wrapped;
  };
  const leftLines = wrapBulletList(leftTitle, leftItems);
  const rightLines = wrapBulletList(rightTitle, rightItems);
  const maxChars = Math.max(
    24,
    title.length,
    ...leftLines.map((l) => l.length),
    ...rightLines.map((l) => l.length),
  );
  const sideW = Math.max(196, Math.min(320, Math.round(maxChars * 7.2 + 28)));
  const maxLineCount = Math.max(leftLines.length, rightLines.length, 3);
  const sideH = Math.max(120, Math.round(maxLineCount * 18 + 24));
  const sharedText = similarities.length > 0 ? `Shared: ${similarities.join(" · ")}` : "";
  const sharedBox = sharedText ? measureStructuredNodeBox(sharedText, 200, 22, 56, 11) : null;
  const width = Math.max(440, sideW * 2 + 44);
  const height = Math.max(220, 42 + sideH + (sharedBox ? sharedBox.h + 12 : 20));
  const groupId = `${id}-compare-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: PALETTE.slate300,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "comparison-diagram",
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: title,
      x: x + 16,
      y: y + 10,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
    newElement({
      type: "rectangle",
      x: x + 16,
      y: y + 38,
      width: sideW,
      height: sideH,
      strokeColor: PALETTE.blue500,
      backgroundColor: PALETTE.blue50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: { dslId: `${id}__left_box`, semanticId: id, subId: "left_box", isAiTeaching: true },
    }),
    newElement({
      type: "rectangle",
      x: x + 28 + sideW,
      y: y + 38,
      width: sideW,
      height: sideH,
      strokeColor: PALETTE.emerald500,
      backgroundColor: PALETTE.emerald50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: { dslId: `${id}__right_box`, semanticId: id, subId: "right_box", isAiTeaching: true },
    }),
    newTextElement({
      text: leftLines.join("\n"),
      x: x + 28,
      y: y + 48,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__left_txt`, semanticId: id, subId: "left_txt", isAiTeaching: true },
    }),
    newTextElement({
      text: rightLines.join("\n"),
      x: x + 40 + sideW,
      y: y + 48,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__right_txt`, semanticId: id, subId: "right_txt", isAiTeaching: true },
    }),
  );

  if (sharedBox) {
    allElements.push(
      newTextElement({
        text: sharedBox.wrapped,
        x: x + 18,
        y: y + 48 + sideH,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
        customData: { dslId: `${id}__shared`, semanticId: id, subId: "shared", isAiTeaching: true },
      }),
    );
  }

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

export interface DecisionDiagramProps {
  id: string;
  x: number;
  y: number;
  condition?: string;
  branches?: Array<{ label: string; outcome: string; highlight?: boolean }>;
}

export function createDecisionDiagramPrimitive(
  props: DecisionDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    condition = "Condition?",
    branches = [
      { label: "Yes", outcome: "Proceed", highlight: true },
      { label: "No", outcome: "Fallback" },
    ],
  } = props;

  const condBox = measureStructuredNodeBox(condition, 150, 76, 20, 12);
  const diamondW = Math.max(160, Math.round(condBox.w * 1.2));
  const diamondH = Math.max(76, Math.round(condBox.h * 1.35));
  const outcomeBoxes = branches.map((b) =>
    measureStructuredNodeBox(b.outcome, 124, 44, 22, 12),
  );
  const maxOutcomeH = Math.max(44, ...outcomeBoxes.map((b) => b.h));
  const slotGap = 28;
  const slotsWidth =
    outcomeBoxes.reduce((s, b) => s + b.w, 0) +
    Math.max(0, outcomeBoxes.length - 1) * slotGap;
  const width = Math.max(340, slotsWidth + 64, diamondW + 64);
  const dy = y + 20;
  const oy = dy + diamondH + 56;
  const height = Math.max(220, oy - y + maxOutcomeH + 28);
  const groupId = `${id}-decision-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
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
      role: "decision-diagram",
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  const dcx = x + width / 2;
  const diamondBounds = {
    x: Math.round(dcx - diamondW / 2),
    y: dy,
    width: diamondW,
    height: diamondH,
  };
  const decisionElId = `${id}__decision`;
  const branchBindings: Array<{ id: string; type: "arrow" }> = [];
  const startX = x + Math.round((width - slotsWidth) / 2);

  let cursorX = startX;
  const branchElements: ExcalidrawElement[] = [];
  branches.forEach((b, idx) => {
    const oBox = outcomeBoxes[idx];
    const ox = cursorX;
    cursorX += oBox.w + slotGap;
    const outcomeBounds = { x: ox, y: oy, width: oBox.w, height: oBox.h };
    const outcomeElId = `${id}__outcome_${idx}`;
    const arrId = `${id}__branch_arr_${idx}`;
    const startPt = computePerimeterPoint(
      diamondBounds,
      { x: ox + oBox.w / 2, y: oy + oBox.h / 2 },
      "diamond",
    );
    const endPt = computePerimeterPoint(
      outcomeBounds,
      { x: dcx, y: dy + diamondH / 2 },
      "rectangle",
    );
    const sx = Math.round(startPt.x);
    const sy = Math.round(startPt.y);
    const ex = Math.round(endPt.x);
    const ey = Math.round(endPt.y);
    const arrowEl = newArrowElement({
      type: "arrow",
      x: sx,
      y: sy,
      points: [pointFrom(0, 0), pointFrom(ex - sx, ey - sy)],
      strokeColor: b.highlight ? PALETTE.blue600 : PALETTE.slate500,
      strokeWidth: b.highlight ? 2.5 : 1.75,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: arrId, semanticId: id, subId: `branch_arr_${idx}`, isAiTeaching: true },
    });
    (arrowEl as any).startBinding = { elementId: decisionElId, focus: 0, gap: 2, fixedPoint: null };
    (arrowEl as any).endBinding = { elementId: outcomeElId, focus: 0, gap: 2, fixedPoint: null };
    branchBindings.push({ id: arrId, type: "arrow" });

    const outLineCount = oBox.wrapped.split("\n").length;
    const outTextH = Math.round(outLineCount * 12 * 1.35);
    branchElements.push(
      arrowEl,
      newTextElement({
        text: b.label,
        x: Math.round((sx + ex) / 2 - Math.min(24, b.label.length * 3)),
        y: Math.round((sy + ey) / 2 - 14),
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: b.highlight ? PALETTE.blue600 : PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__branch_lbl_${idx}`, semanticId: id, subId: `branch_lbl_${idx}`, isAiTeaching: true },
      }),
      newElement({
        type: "rectangle",
        x: ox,
        y: oy,
        width: oBox.w,
        height: oBox.h,
        strokeColor: b.highlight ? PALETTE.blue600 : PALETTE.slate400,
        backgroundColor: b.highlight ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: b.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: [{ id: arrId, type: "arrow" }],
        customData: { dslId: outcomeElId, semanticId: id, subId: `outcome_${idx}`, isAiTeaching: true },
      }),
      newTextElement({
        text: oBox.wrapped,
        x: ox + 12,
        y: Math.round(oy + Math.max(8, (oBox.h - outTextH) / 2)),
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__outcome_lbl_${idx}`, semanticId: id, subId: `outcome_lbl_${idx}`, isAiTeaching: true },
      }),
    );
  });

  const condLineCount = condBox.wrapped.split("\n").length;
  const condTextH = Math.round(condLineCount * 12 * 1.35);
  allElements.push(
    newElement({
      type: "diamond",
      x: diamondBounds.x,
      y: diamondBounds.y,
      width: diamondBounds.width,
      height: diamondBounds.height,
      strokeColor: PALETTE.amber600,
      backgroundColor: PALETTE.amber50,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      groupIds: [groupId],
      boundElements: branchBindings,
      customData: { dslId: decisionElId, semanticId: id, subId: "decision", isAiTeaching: true },
    }),
    newTextElement({
      text: condBox.wrapped,
      x: Math.round(dcx - Math.min(diamondW * 0.34, condBox.w * 0.42)),
      y: Math.round(dy + Math.max(12, (diamondH - condTextH) / 2)),
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__cond_lbl`, semanticId: id, subId: "cond_lbl", isAiTeaching: true },
    }),
    ...branchElements,
  );

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

// ============================================================================
// 5. CYCLE & CIRCULAR VISUALIZATION
// ============================================================================

export interface CycleNodeSpec {
  id: string;
  label: string;
  highlight?: boolean;
}

export interface CycleDiagramProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  nodes?: CycleNodeSpec[];
  activeTransitionIndex?: number;
}

const DEFAULT_CYCLE_NODES: CycleNodeSpec[] = [
  { id: "c1", label: "Plan" },
  { id: "c2", label: "Execute" },
  { id: "c3", label: "Measure" },
  { id: "c4", label: "Refine" },
];

export function addCycleNode(
  props: CycleDiagramProps,
  node: CycleNodeSpec,
): CycleDiagramProps {
  return { ...props, nodes: [...(props.nodes ?? DEFAULT_CYCLE_NODES), node] };
}

export function removeCycleNode(
  props: CycleDiagramProps,
  nodeId: string,
): CycleDiagramProps {
  const nodes = props.nodes ?? DEFAULT_CYCLE_NODES;
  if (nodes.length <= 2) return props;
  return { ...props, nodes: nodes.filter((n) => n.id !== nodeId) };
}

export function reorderCycleNodes(
  props: CycleDiagramProps,
  fromIndex: number,
  toIndex: number,
): CycleDiagramProps {
  const nodes = [...(props.nodes ?? DEFAULT_CYCLE_NODES)];
  if (
    fromIndex < 0 ||
    fromIndex >= nodes.length ||
    toIndex < 0 ||
    toIndex >= nodes.length
  ) {
    return props;
  }
  const [moved] = nodes.splice(fromIndex, 1);
  nodes.splice(toIndex, 0, moved);
  return { ...props, nodes };
}

export function createCycleDiagramPrimitive(
  props: CycleDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    title = "Iterative Cycle",
    nodes = DEFAULT_CYCLE_NODES,
    activeTransitionIndex,
  } = props;

  const measuredBoxes = nodes.map((n) => measureStructuredNodeBox(n.label, 108, 42, 18, 12));
  const maxNodeW = Math.max(108, ...measuredBoxes.map((b) => b.w));
  const maxNodeH = Math.max(42, ...measuredBoxes.map((b) => b.h));
  const circumferenceNeeded = Math.max(1, nodes.length) * (Math.hypot(maxNodeW, maxNodeH) + 34);
  const rx = Math.max(115, Math.ceil(circumferenceNeeded / (2 * Math.PI)), Math.round(maxNodeW * 1.1));
  const ry = Math.max(96, Math.round(rx * 0.84));
  const width = Math.max(360, Math.round(rx * 2 + maxNodeW + 64));
  const height = Math.max(320, Math.round(ry * 2 + maxNodeH + 76));
  const cx = x + width / 2;
  const cy = y + 36 + Math.round((height - 48) / 2);

  const groupId = `${id}-cycle-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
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
      role: "cycle-diagram",
      nodeCount: nodes.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: title,
      x: x + 14,
      y: y + 10,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
  );

  const nodeRects = nodes.map((_, idx) => {
    const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
    const box = measuredBoxes[idx];
    const centerX = Math.round(cx + rx * Math.cos(angle));
    const centerY = Math.round(cy + ry * Math.sin(angle));
    return {
      x: Math.round(centerX - box.w / 2),
      y: Math.round(centerY - box.h / 2),
      w: box.w,
      h: box.h,
      wrapped: box.wrapped,
    };
  });

  // Perimeter-bound cycle transitions
  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  if (nodes.length >= 2) {
    nodes.forEach((n, idx) => {
      const nextIdx = (idx + 1) % nodes.length;
      const nextNode = nodes[nextIdx];
      const r1 = nodeRects[idx];
      const r2 = nodeRects[nextIdx];
      const isHl = activeTransitionIndex === idx;
      const edgeId = `${id}__trans_${idx}`;
      const fromElId = `${id}__node_${n.id}`;
      const toElId = `${id}__node_${nextNode.id}`;
      allElements.push(
        buildBoundPerimeterArrow({
          dslId: edgeId,
          semanticId: id,
          subId: `trans_${idx}`,
          fromBounds: { x: r1.x, y: r1.y, width: r1.w, height: r1.h },
          toBounds: { x: r2.x, y: r2.y, width: r2.w, height: r2.h },
          fromElId,
          toElId,
          strokeColor: isHl ? PALETTE.blue600 : PALETTE.slate400,
          strokeWidth: isHl ? 2.5 : 1.75,
          groupId,
        }),
      );
      nodeArrowBindings.set(fromElId, [...(nodeArrowBindings.get(fromElId) ?? []), { id: edgeId, type: "arrow" }]);
      nodeArrowBindings.set(toElId, [...(nodeArrowBindings.get(toElId) ?? []), { id: edgeId, type: "arrow" }]);
    });
  }

  // Cycle nodes
  nodes.forEach((n, idx) => {
    const r = nodeRects[idx];
    const nodeElId = `${id}__node_${n.id}`;
    const lineCount = r.wrapped.split("\n").length;
    const textH = Math.round(lineCount * 12 * 1.35);
    allElements.push(
      newElement({
        type: "rectangle",
        x: r.x,
        y: r.y,
        width: r.w,
        height: r.h,
        strokeColor: n.highlight ? PALETTE.blue600 : PALETTE.emerald600,
        backgroundColor: n.highlight ? PALETTE.blue50 : PALETTE.emerald50,
        fillStyle: "solid",
        strokeWidth: n.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: { dslId: nodeElId, semanticId: id, subId: `node_${n.id}`, isAiTeaching: true },
      }),
      newTextElement({
        text: r.wrapped,
        x: r.x + 12,
        y: Math.round(r.y + Math.max(8, (r.h - textH) / 2)),
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl_${n.id}`, semanticId: id, subId: `lbl_${n.id}`, isAiTeaching: true },
      }),
    );
  });

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

export function updateStructuredDiagram(
  existingElements: readonly ExcalidrawElement[],
  updates: { x?: number; y?: number },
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
