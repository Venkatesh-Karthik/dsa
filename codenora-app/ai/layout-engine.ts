/**
 * Pure layout computation module for DSA visualization.
 * Computes coordinates and bounds for various data structures without external dependencies.
 */

import type { SceneGraph, SemanticEntity } from "./scene-graph";
import {
  normalizeColumns,
  normalizeRows,
  computeTableColumnWidths,
} from "./visual-primitives/table-primitive";
import { computeGenericEntityDimensions } from "./visual-primitives/generic-entity";
import { TOKENS } from "./visual-primitives/design-tokens";
import { VisualElementRegistry } from "./visual-elements/element-registry";

export interface EntityVisualBounds {
  width: number;
  height: number;
}

/**
 * Content-aware bounds measurement for semantic entities before layout coordinates are committed.
 */
const ENTITY_BOUNDS_CACHE_MAX = 512;
const entityBoundsCache = new Map<string, EntityVisualBounds>();

function buildEntityBoundsCacheKey(entity: SemanticEntity): string {
  const props = entity.properties || {};
  const summarizeList = (val: unknown) =>
    Array.isArray(val)
      ? `${val.length}:${val
          .slice(0, 12)
          .map((item: any) =>
            typeof item === "string"
              ? item
              : item?.label || item?.title || item?.name || item?.symbol || item?.id || "",
          )
          .join("|")}`
      : "";
  return JSON.stringify([
    entity.id,
    entity.primitiveType,
    entity.semanticRole || "",
    entity.label || "",
    entity.value ?? "",
    entity.state || "",
    props.elementType ?? "",
    props.width ?? null,
    props.height ?? null,
    props.diameter ?? null,
    props.title ?? "",
    props.formula ?? "",
    props.kind ?? "",
    summarizeList(props.rows),
    summarizeList(props.columns),
    summarizeList(props.elements),
    summarizeList(props.nodes),
    summarizeList(props.items),
    summarizeList(props.lanes),
    summarizeList(props.edges),
    summarizeList(props.leftItems),
    summarizeList(props.rightItems),
    summarizeList(props.branches),
    summarizeList(props.atoms),
    summarizeList(props.forces),
    summarizeList(props.components),
    summarizeList(props.labels),
  ]);
}

export function invalidateEntityBoundsCache(entityId?: string): void {
  if (!entityId) {
    entityBoundsCache.clear();
    return;
  }
  const needle = `["${entityId}"`;
  for (const key of entityBoundsCache.keys()) {
    if (key.startsWith(needle)) {
      entityBoundsCache.delete(key);
    }
  }
}

export function measureEntityBounds(entity: SemanticEntity): EntityVisualBounds {
  const key = buildEntityBoundsCacheKey(entity);
  const cached = entityBoundsCache.get(key);
  if (cached) {
    return { ...cached };
  }
  const computed = measureEntityBoundsUncached(entity);
  if (entityBoundsCache.size >= ENTITY_BOUNDS_CACHE_MAX) {
    const oldest = entityBoundsCache.keys().next().value;
    if (oldest !== undefined) {
      entityBoundsCache.delete(oldest);
    }
  }
  entityBoundsCache.set(key, computed);
  return { ...computed };
}

function measureEntityBoundsUncached(entity: SemanticEntity): EntityVisualBounds {
  switch (entity.primitiveType) {
    case "Table": {
      const rawCols =
        (entity.properties?.columns as any) ||
        (entity.properties?.headers as any);
      const rawRows = entity.properties?.rows as any;
      const columns = normalizeColumns(rawCols, rawRows);
      const rows = normalizeRows(rawRows, columns);
      const colWidths = computeTableColumnWidths(columns, rows);
      const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
      const hasTitle = Boolean(
        entity.properties?.tableName ||
          (entity.label && !entity.label.startsWith("Component ")),
      );
      const titleHeight = hasTitle ? 30 : 0;
      const headerHeight = 32;
      const rowHeight = 30;
      const totalHeight =
        titleHeight + headerHeight + rows.length * rowHeight + 16;
      return {
        width: Math.max(260, Math.min(650, totalWidth)),
        height: Math.max(100, totalHeight),
      };
    }
    case "GraphNode": {
      const baseD = (entity.properties?.diameter as number) || 64;
      const rawLbl = String(entity.label || entity.value || "").trim();
      const lines = rawLbl ? rawLbl.split("\n") : [""];
      const maxChars = Math.max(...lines.map((l) => l.length), 0);
      const estW = Math.ceil(maxChars * (15 * 0.62)) + 28;
      const estH = Math.ceil(Math.max(1, lines.length) * (15 * 1.35)) + 24;
      const d = Math.max(baseD, estW, estH);
      return { width: d, height: d };
    }
    case "TreeNode":
    case "StateNode": {
      const diameter = (entity.properties?.diameter as number) || 64;
      return { width: diameter, height: diameter };
    }
    case "ArrayCell": {
      const rawText = String(entity.value ?? entity.label ?? "").trim();
      const textWidth = rawText.length > 4 ? Math.ceil(rawText.length * 10 + 24) : 64;
      const w = (entity.properties?.width as number) ?? Math.max(64, textWidth);
      const h = (entity.properties?.height as number) ?? 64;
      return { width: w, height: h };
    }
    case "QueueItem":
    case "QueueElement": {
      const rawLabel = String(entity.value ?? entity.label ?? "");
      const qState = String(
        entity.properties?.queueState || entity.state || "",
      ).toUpperCase();
      const suffixLen =
        qState === "STALE" || entity.properties?.isStale === true
          ? 8
          : qState === "NEW"
          ? 6
          : qState === "PROCESSED" || qState === "DONE"
          ? 2
          : 0;
      const lines = rawLabel ? rawLabel.split("\n") : [""];
      const maxChars = Math.max(...lines.map((l) => l.length), 0) + suffixLen;
      const estW = Math.ceil(maxChars * (16 * 0.62)) + 36;
      const estH = Math.ceil(Math.max(1, lines.length) * (16 * 1.35)) + 28;
      const w = Math.max((entity.properties?.width as number) ?? 70, estW);
      const h = Math.max((entity.properties?.height as number) ?? 38, estH);
      return { width: w, height: h };
    }
    case "LinkedListNode": {
      return { width: 80, height: 40 };
    }
    case "StackFrame":
    case "CallFrame": {
      return { width: 160, height: 40 };
    }
    case "EquationBlock": {
      return { width: 160, height: 44 };
    }
    case "DatabaseNode": {
      return { width: 130, height: 70 };
    }
    default: {
      const b = deriveEntityBounds(entity);
      return { width: b.width, height: b.height };
    }
  }
}

// ==========================================
// Types
// ==========================================

/** Represents a 2D point for layout positioning */
export interface LayoutPoint {
  x: number;
  y: number;
}

/** Represents an axis-aligned bounding box */
export interface LayoutBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// -- Tree Layout Types --

/** Input representation for a node in a tree layout */
export interface TreeNodeInput {
  id: string;
  value: string | number;
  left?: string; // ID of left child
  right?: string; // ID of right child
  children?: string[]; // For general trees
}

/** Output result of computing a tree layout */
export interface TreeLayoutResult {
  positions: Map<string, LayoutPoint>;
  bounds: LayoutBounds;
  levels: Map<string, number>; // node ID -> depth level
}

// -- Graph Layout Types --

/** Input representation for a node in a graph layout */
export interface GraphNodeInput {
  id: string;
  label: string;
  width?: number;
  height?: number;
}

/** Input representation for an edge in a graph layout */
export interface GraphEdgeInput {
  from: string;
  to: string;
  weight?: number;
  label?: string;
  directed?: boolean;
}

/** Output result of computing a graph layout */
export interface GraphLayoutResult {
  positions: Map<string, LayoutPoint>;
  bounds: LayoutBounds;
}

// -- Grid Layout Types --

/** Output result of computing a grid layout */
export interface GridLayoutResult {
  cellPositions: Map<string, LayoutPoint>; // key: `${row}-${col}`
  bounds: LayoutBounds;
  headerPositions?: {
    rows: Map<number, LayoutPoint>;
    cols: Map<number, LayoutPoint>;
  };
}

// ==========================================
// Constants
// ==========================================

export const TREE_LAYOUT = {
  NODE_RADIUS: 35,
  NODE_DIAMETER: 70,
  LEVEL_GAP: 100, // vertical gap between levels
  SIBLING_GAP: 25, // minimum horizontal gap between siblings
  SUBTREE_GAP: 50, // minimum horizontal gap between subtrees
} as const;

export const GRAPH_LAYOUT = {
  NODE_RADIUS: 30,
  NODE_DIAMETER: 60,
  CIRCLE_RADIUS: 200, // minimum radius for circular arrangement (was 120 — caused Dijkstra collapse)
  GRID_GAP: 140, // gap for grid fallback (was 100)
  MAX_CIRCLE_NODES: 12,
  NODE_SEPARATION_FACTOR: 2.5, // multiplier to ensure minimum arc spacing (was 1.5)
} as const;

export const GRID_LAYOUT = {
  CELL_WIDTH: 60,
  CELL_HEIGHT: 40,
  CELL_GAP: 2,
  HEADER_OFFSET: 30, // space for row/col headers
} as const;

// ==========================================
// Functions
// ==========================================

/**
 * Computes a Reingold-Tilford inspired layout for trees.
 *
 * @param nodes List of nodes in the tree
 * @param rootId ID of the root node
 * @param origin Starting coordinate for the layout
 * @returns TreeLayoutResult containing positions, bounds, and level assignments
 */
export function computeTreeLayout(
  nodes: TreeNodeInput[],
  rootId: string,
  origin: LayoutPoint,
): TreeLayoutResult {
  const nodeMap = new Map<string, TreeNodeInput>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  const positions = new Map<string, LayoutPoint>();
  const levels = new Map<string, number>();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  interface LayoutNode {
    id: string;
    width: number;
    children: LayoutNode[];
    isLeft?: boolean;
    isRight?: boolean;
  }

  // 1. Build tree structure and compute subtree widths (bottom-up)
  function buildTree(id: string, depth: number): LayoutNode | null {
    if (depth >= 15) {
      return null;
    } // Generous depth guard against cycles

    const node = nodeMap.get(id);
    if (!node) {
      return null;
    }

    levels.set(id, depth);

    const children: LayoutNode[] = [];
    let width = 0;

    if (node.left || node.right) {
      // Explicit binary tree handling
      let leftNode: LayoutNode | null = null;
      let rightNode: LayoutNode | null = null;

      if (node.left) {
        leftNode = buildTree(node.left, depth + 1);
        if (leftNode) {
          leftNode.isLeft = true;
          children.push(leftNode);
        }
      }
      if (node.right) {
        rightNode = buildTree(node.right, depth + 1);
        if (rightNode) {
          rightNode.isRight = true;
          children.push(rightNode);
        }
      }

      if (leftNode && rightNode) {
        width = leftNode.width + TREE_LAYOUT.SUBTREE_GAP + rightNode.width;
      } else if (leftNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          leftNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      } else if (rightNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          rightNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      }
    } else if (node.children && node.children.length === 2) {
      // Binary branching via 2-element children array
      const leftNode = buildTree(node.children[0], depth + 1);
      const rightNode = buildTree(node.children[1], depth + 1);
      if (leftNode) {
        leftNode.isLeft = true;
        children.push(leftNode);
      }
      if (rightNode) {
        rightNode.isRight = true;
        children.push(rightNode);
      }
      if (leftNode && rightNode) {
        width = leftNode.width + TREE_LAYOUT.SUBTREE_GAP + rightNode.width;
      } else if (leftNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          leftNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      } else if (rightNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          rightNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      }
    } else if (node.children && node.children.length === 1) {
      // Single child in binary tree / heap: assign as left child by default
      const singleChild = buildTree(node.children[0], depth + 1);
      if (singleChild) {
        if (!singleChild.isRight) {
          singleChild.isLeft = true;
        }
        children.push(singleChild);
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          singleChild.width +
            TREE_LAYOUT.SUBTREE_GAP +
            TREE_LAYOUT.NODE_DIAMETER,
        );
      }
    } else if (node.children && node.children.length > 0) {
      // General tree handling
      for (const childId of node.children) {
        const childNode = buildTree(childId, depth + 1);
        if (childNode) {
          children.push(childNode);
          width += childNode.width;
        }
      }
      if (children.length > 1) {
        width += (children.length - 1) * TREE_LAYOUT.SIBLING_GAP;
      }
    }

    return {
      id,
      width: Math.max(width, TREE_LAYOUT.NODE_DIAMETER),
      children,
    };
  }

  const root = buildTree(rootId, 0);

  // 2. Position nodes (top-down)
  function positionTree(node: LayoutNode, x: number, y: number) {
    positions.set(node.id, { x, y });

    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + TREE_LAYOUT.NODE_DIAMETER);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y + TREE_LAYOUT.NODE_DIAMETER);

    if (node.children.length === 0) {
      return;
    }

    if (
      node.children.length === 2 &&
      node.children[0].isLeft &&
      node.children[1].isRight
    ) {
      // Explicit binary placement (both left and right present)
      const left = node.children[0];
      const right = node.children[1];
      const totalWidth = left.width + TREE_LAYOUT.SUBTREE_GAP + right.width;

      const startX = x + TREE_LAYOUT.NODE_DIAMETER / 2 - totalWidth / 2;

      const leftX = startX + left.width / 2 - TREE_LAYOUT.NODE_DIAMETER / 2;
      positionTree(left, leftX, y + TREE_LAYOUT.LEVEL_GAP);

      const rightX =
        startX +
        left.width +
        TREE_LAYOUT.SUBTREE_GAP +
        right.width / 2 -
        TREE_LAYOUT.NODE_DIAMETER / 2;
      positionTree(right, rightX, y + TREE_LAYOUT.LEVEL_GAP);
    } else if (
      node.children.length === 1 &&
      (node.children[0].isLeft || !node.children[0].isRight)
    ) {
      // Single left child in binary tree/heap: position strictly to the left of parent
      const left = node.children[0];
      const offset = Math.max(
        TREE_LAYOUT.NODE_DIAMETER,
        left.width / 2 + TREE_LAYOUT.SUBTREE_GAP / 2,
      );
      const leftX = x - offset;
      positionTree(left, leftX, y + TREE_LAYOUT.LEVEL_GAP);
    } else if (node.children.length === 1 && node.children[0].isRight) {
      // Single right child in binary tree: position strictly to the right of parent
      const right = node.children[0];
      const offset = Math.max(
        TREE_LAYOUT.NODE_DIAMETER,
        right.width / 2 + TREE_LAYOUT.SUBTREE_GAP / 2,
      );
      const rightX = x + offset;
      positionTree(right, rightX, y + TREE_LAYOUT.LEVEL_GAP);
    } else {
      // Linear or general children placement
      let totalWidth = 0;
      for (const child of node.children) {
        totalWidth += child.width;
      }
      totalWidth +=
        Math.max(0, node.children.length - 1) * TREE_LAYOUT.SIBLING_GAP;

      let currentX = x + TREE_LAYOUT.NODE_DIAMETER / 2 - totalWidth / 2;
      for (const child of node.children) {
        const childX =
          currentX + child.width / 2 - TREE_LAYOUT.NODE_DIAMETER / 2;
        positionTree(child, childX, y + TREE_LAYOUT.LEVEL_GAP);
        currentX += child.width + TREE_LAYOUT.SIBLING_GAP;
      }
    }
  }

  if (root) {
    positionTree(root, origin.x, origin.y);
  }

  return {
    positions,
    bounds: {
      x: minX === Infinity ? origin.x : minX,
      y: minY === Infinity ? origin.y : minY,
      width: maxX === -Infinity ? 0 : maxX - minX,
      height: maxY === -Infinity ? 0 : maxY - minY,
    },
    levels,
  };
}

/**
 * Computes deterministic layouts for graphs.
 * Circles small numbers of nodes; uses grid for larger sets.
 *
 * @param nodes List of nodes in the graph
 * @param edges List of edges in the graph
 * @param origin Starting coordinate for the layout
 * @returns GraphLayoutResult containing positions and bounds
 */
export function computeGraphLayout(
  nodes: GraphNodeInput[],
  edges: GraphEdgeInput[],
  origin: LayoutPoint,
  focalNodeId?: string,
): GraphLayoutResult {
  const positions = new Map<string, LayoutPoint>();
  const n = nodes.length;

  if (n === 0) {
    return {
      positions,
      bounds: { x: origin.x, y: origin.y, width: 0, height: 0 },
    };
  }

  const nodeDiameter = GRAPH_LAYOUT.NODE_DIAMETER;

  if (n === 1) {
    positions.set(nodes[0].id, { x: origin.x, y: origin.y });
    return {
      positions,
      bounds: {
        x: origin.x,
        y: origin.y,
        width: nodeDiameter,
        height: nodeDiameter,
      },
    };
  }

  // 1. Build Adjacency & Degree structures with tolerant ID matching
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  const adj = new Map<string, string[]>(); // directed
  const undirectedAdj = new Map<string, string[]>(); // undirected for level assignment

  const nodeById = new Map<string, string>();
  for (const node of nodes) {
    inDegree.set(node.id, 0);
    outDegree.set(node.id, 0);
    adj.set(node.id, []);
    undirectedAdj.set(node.id, []);

    nodeById.set(node.id, node.id);
    nodeById.set(node.id.toLowerCase(), node.id);
    const stripped = node.id.replace(/^node-/, "");
    nodeById.set(stripped, node.id);
    nodeById.set(stripped.toLowerCase(), node.id);
    if (node.label) {
      nodeById.set(node.label, node.id);
      nodeById.set(node.label.toLowerCase(), node.id);
    }
  }

  const resolveNodeId = (rawId: string | undefined): string | undefined => {
    if (!rawId) return undefined;
    return (
      nodeById.get(rawId) ||
      nodeById.get(rawId.toLowerCase()) ||
      nodeById.get(rawId.replace(/^node-/, "")) ||
      nodeById.get(rawId.replace(/^node-/, "").toLowerCase())
    );
  };

  for (const edge of edges) {
    const rawSrc = edge.from || (edge as any).source;
    const rawTgt = edge.to || (edge as any).target;
    const src = resolveNodeId(rawSrc);
    const tgt = resolveNodeId(rawTgt);
    if (src && tgt && inDegree.has(tgt) && outDegree.has(src)) {
      inDegree.set(tgt, (inDegree.get(tgt) || 0) + 1);
      outDegree.set(src, (outDegree.get(src) || 0) + 1);
      adj.get(src)!.push(tgt);
      undirectedAdj.get(src)!.push(tgt);
      undirectedAdj.get(tgt)!.push(src);
    }
  }

  // 2. Identify Root / Source Node(s)
  const resolvedFocal = resolveNodeId(focalNodeId);
  let startNodeId: string | undefined =
    resolvedFocal && inDegree.has(resolvedFocal) ? resolvedFocal : undefined;

  if (!startNodeId) {
    let minIn = Infinity;
    let maxOut = -1;
    for (const node of nodes) {
      const inDeg = inDegree.get(node.id) || 0;
      const outDeg = outDegree.get(node.id) || 0;
      if (inDeg < minIn || (inDeg === minIn && outDeg > maxOut)) {
        minIn = inDeg;
        maxOut = outDeg;
        startNodeId = node.id;
      }
    }
  }

  if (!startNodeId) {
    startNodeId = nodes[0].id;
  }

  // 3. Assign Topological Levels via BFS
  const levels = new Map<string, number>();
  const visited = new Set<string>();
  const queue: string[] = [];

  // Seed with root
  levels.set(startNodeId, 0);
  visited.add(startNodeId);
  queue.push(startNodeId);

  // Also include any other nodes with 0 in-degree at level 0 (e.g. multi-source DAG)
  for (const node of nodes) {
    if (node.id !== startNodeId && (inDegree.get(node.id) || 0) === 0) {
      levels.set(node.id, 0);
      visited.add(node.id);
      queue.push(node.id);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLevel = levels.get(curr)!;
    const directedNeighbors = adj.get(curr) || [];
    for (const nxt of directedNeighbors) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        levels.set(nxt, currLevel + 1);
        queue.push(nxt);
      }
    }
  }

  // Expand through undirected neighbors of visited nodes before falling back to disconnected components,
  // preventing undirected or reverse-edge graphs from collapsing into 1-node vertical rows.
  let expandedUndirected = true;
  while (expandedUndirected) {
    expandedUndirected = false;
    for (const vId of Array.from(visited)) {
      const vLvl = levels.get(vId) ?? 0;
      for (const nxt of undirectedAdj.get(vId) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          levels.set(nxt, vLvl + 1);
          queue.push(nxt);
          expandedUndirected = true;
        }
      }
    }
    while (queue.length > 0) {
      const c = queue.shift()!;
      const cLvl = levels.get(c)!;
      for (const nxt of undirectedAdj.get(c) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          levels.set(nxt, cLvl + 1);
          queue.push(nxt);
        }
      }
    }
  }

  // Fallback for any disconnected components
  let currentMaxLevel = 0;
  for (const lvl of levels.values()) {
    currentMaxLevel = Math.max(currentMaxLevel, lvl);
  }
  for (const node of nodes) {
    if (!levels.has(node.id)) {
      currentMaxLevel += 1;
      levels.set(node.id, currentMaxLevel);
    }
  }

  // Group nodes by level
  const levelMap = new Map<number, string[]>();
  for (const [id, lvl] of levels.entries()) {
    const group = levelMap.get(lvl) || [];
    group.push(id);
    levelMap.set(lvl, group);
  }

  const sortedLevels = Array.from(levelMap.keys()).sort((a, b) => a - b);

  // 4. Crossing Minimization (Multi-Pass Barycenter Heuristic)
  for (let sweep = 0; sweep < 4; sweep++) {
    // Forward pass (level 1 to max)
    for (let idx = 1; idx < sortedLevels.length; idx++) {
      const prevLvl = sortedLevels[idx - 1];
      const currLvl = sortedLevels[idx];
      const prevNodes = levelMap.get(prevLvl)!;
      const currNodes = levelMap.get(currLvl)!;

      const prevPosMap = new Map<string, number>();
      prevNodes.forEach((id, pos) => prevPosMap.set(id, pos));

      const barycenters = new Map<string, number>();
      for (const u of currNodes) {
        const nbrs = (undirectedAdj.get(u) || []).filter((v) => prevPosMap.has(v));
        if (nbrs.length > 0) {
          const avg =
            nbrs.reduce((sum, v) => sum + prevPosMap.get(v)!, 0) / nbrs.length;
          barycenters.set(u, avg);
        } else {
          barycenters.set(u, currNodes.indexOf(u));
        }
      }

      currNodes.sort((a, b) => barycenters.get(a)! - barycenters.get(b)!);
    }

    // Backward pass (max - 1 down to 0)
    for (let idx = sortedLevels.length - 2; idx >= 0; idx--) {
      const nextLvl = sortedLevels[idx + 1];
      const currLvl = sortedLevels[idx];
      const nextNodes = levelMap.get(nextLvl)!;
      const currNodes = levelMap.get(currLvl)!;

      const nextPosMap = new Map<string, number>();
      nextNodes.forEach((id, pos) => nextPosMap.set(id, pos));

      const barycenters = new Map<string, number>();
      for (const u of currNodes) {
        const nbrs = (undirectedAdj.get(u) || []).filter((v) => nextPosMap.has(v));
        if (nbrs.length > 0) {
          const avg =
            nbrs.reduce((sum, v) => sum + nextPosMap.get(v)!, 0) / nbrs.length;
          barycenters.set(u, avg);
        } else {
          barycenters.set(u, currNodes.indexOf(u));
        }
      }

      currNodes.sort((a, b) => barycenters.get(a)! - barycenters.get(b)!);
    }
  }

  // Build per-node actual dimensions (defaults to nodeDiameter x nodeDiameter when omitted)
  const nodeSizeMap = new Map<string, { width: number; height: number }>();
  for (const node of nodes) {
    nodeSizeMap.set(node.id, {
      width: Math.max(nodeDiameter, node.width ?? nodeDiameter),
      height: Math.max(nodeDiameter, node.height ?? nodeDiameter),
    });
  }

  // 5. Compute 2D Coordinates with Dimension-Aware Spacing
  // Horizontal edge-to-edge gap between nodes in the same level:
  // For compact 60px nodes: horizontalGap >= 180px (240px center-to-center) for edge labels.
  // For wider cards: edge-to-edge gap >= 72px (or >= 120px when labeled edges exist).
  const hasLabeledEdges = edges.some((e) => Boolean(e.label && e.label.trim()));
  const baseCircularGap = Math.max(180, 240 - Math.min(n, 10) * 6);
  const maxCardW = Math.max(
    nodeDiameter,
    ...Array.from(nodeSizeMap.values()).map((d) => d.width),
  );
  const horizontalGap =
    maxCardW <= 90
      ? baseCircularGap
      : Math.max(72, hasLabeledEdges ? 110 : 72);
  // Vertical gap between levels (edge-to-edge)
  const verticalGap = maxCardW <= 90 ? 140 : 108;

  // Detect single-chain cyclic loops (e.g. 8-16 stage cycles like circulation, water cycle, state loops)
  // that would otherwise collapse into an overly tall 1D vertical strip forcing 20-30% zoom.
  let hasCycle = false;
  const colorMap = new Map<string, 0 | 1 | 2>();
  for (const node of nodes) colorMap.set(node.id, 0);
  const checkCycleDfs = (u: string): void => {
    colorMap.set(u, 1);
    for (const v of adj.get(u) || []) {
      const c = colorMap.get(v) ?? 0;
      if (c === 1) hasCycle = true;
      else if (c === 0) checkCycleDfs(v);
    }
    colorMap.set(u, 2);
  };
  for (const node of nodes) {
    if (colorMap.get(node.id) === 0) checkCycleDfs(node.id);
  }

  const isNarrowCyclicChain =
    hasCycle &&
    nodes.length >= 5 &&
    sortedLevels.length >= 5 &&
    nodes.length / sortedLevels.length <= 1.65;

  if (isNarrowCyclicChain) {
    const isolated = nodes.filter(
      (nd) => (inDegree.get(nd.id) ?? 0) === 0 && (outDegree.get(nd.id) ?? 0) === 0,
    );
    const cycleNodes = nodes.filter((nd) => !isolated.includes(nd));
    const ordered: GraphNodeInput[] = [];
    const seen = new Set<string>();
    const nodeLookup = new Map(cycleNodes.map((nd) => [nd.id, nd]));
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const item = nodeLookup.get(id);
      if (item) ordered.push(item);
      for (const nxt of adj.get(id) || []) {
        if (nodeLookup.has(nxt) && !seen.has(nxt)) walk(nxt);
      }
    };
    if (cycleNodes.length > 0) {
      walk(startNodeId && nodeLookup.has(startNodeId) ? startNodeId : cycleNodes[0].id);
      for (const nd of cycleNodes) {
        if (!seen.has(nd.id)) walk(nd.id);
      }
    }

    const estimateNodeSpan = (nd: GraphNodeInput): number => {
      const raw = String(nd.label || nd.id).trim();
      const wrapped =
        !raw.includes("\n") && raw.length > 16
          ? raw.replace(
              /^(.{8,18}?(?:\s+|\/))(.+)$/,
              (_, a, b) => `${a.trimEnd()}\n${b.trimStart()}`,
            )
          : raw;
      const lines = wrapped.split("\n");
      const maxCh = Math.max(...lines.map((l) => l.length), 1);
      const estW = Math.ceil(maxCh * (15 * 0.62)) + 28;
      const estH = Math.ceil(lines.length * (15 * 1.35)) + 24;
      return Math.max(nodeDiameter, estW, estH);
    };

    const nodeSpans = ordered.map(estimateNodeSpan);
    const maxNodeSpan = Math.max(...nodeSpans, nodeDiameter);
    const totalCircumference = nodeSpans.reduce((s, d) => s + d + 54, 0);
    const rx = Math.max(280, Math.round((totalCircumference / (2 * Math.PI)) * 1.15));
    const ry = Math.max(220, Math.round(rx * 0.74));
    const cx = origin.x + rx + Math.round(maxNodeSpan / 2);
    const cy = origin.y + ry + 50;

    ordered.forEach((nd, i) => {
      const theta = (2 * Math.PI * i) / ordered.length - Math.PI / 2;
      const d = nodeSpans[i];
      positions.set(nd.id, {
        x: Math.round(cx + rx * Math.cos(theta) - d / 2),
        y: Math.round(cy + ry * Math.sin(theta) - d / 2),
      });
    });

    let isoY = origin.y;
    for (const nd of isolated) {
      positions.set(nd.id, {
        x: Math.round(cx + rx + maxNodeSpan + 70),
        y: isoY,
      });
      isoY += 90;
    }

    const allX = Array.from(positions.values()).map((p) => p.x);
    const allY = Array.from(positions.values()).map((p) => p.y);
    return {
      positions,
      bounds: {
        x: Math.min(...allX),
        y: Math.min(...allY),
        width: Math.max(...allX) - Math.min(...allX) + maxNodeSpan,
        height: Math.max(...allY) - Math.min(...allY) + maxNodeSpan,
      },
    };
  }

  let maxLevelWidth = 0;
  const levelWidthMap = new Map<number, number>();
  const levelMaxHeightMap = new Map<number, number>();
  for (const lvl of sortedLevels) {
    const lvlNodes = levelMap.get(lvl)!;
    let wSum = 0;
    let maxH: number = nodeDiameter;
    for (let i = 0; i < lvlNodes.length; i++) {
      const dim = nodeSizeMap.get(lvlNodes[i]) ?? {
        width: nodeDiameter,
        height: nodeDiameter,
      };
      wSum += dim.width + (i > 0 ? horizontalGap : 0);
      maxH = Math.max(maxH, dim.height);
    }
    levelWidthMap.set(lvl, wSum);
    levelMaxHeightMap.set(lvl, maxH);
    maxLevelWidth = Math.max(maxLevelWidth, wSum);
  }

  const centerX = origin.x + maxLevelWidth / 2;

  let currentY = origin.y;
  for (const lvl of sortedLevels) {
    const lvlNodes = levelMap.get(lvl)!;
    const lvlWidth = levelWidthMap.get(lvl) ?? nodeDiameter;
    const lvlMaxH = levelMaxHeightMap.get(lvl) ?? nodeDiameter;
    let currentX = Math.max(origin.x, centerX - lvlWidth / 2);

    for (const nodeId of lvlNodes) {
      const dim = nodeSizeMap.get(nodeId) ?? {
        width: nodeDiameter,
        height: nodeDiameter,
      };
      const nodeY = currentY + Math.round((lvlMaxH - dim.height) / 2);
      positions.set(nodeId, { x: Math.round(currentX), y: Math.round(nodeY) });
      currentX += dim.width + horizontalGap;
    }

    currentY += lvlMaxH + verticalGap;
  }

  // 6. Dimension-Aware Collision Detection & Force Relaxation Pass
  const idealEdgeLength = maxCardW <= 90 ? 215 : Math.max(210, maxCardW + 60);
  const edgeSpringK = 0.035;
  const posArray = Array.from(positions.entries()).map(([id, p]) => {
    const dim = nodeSizeMap.get(id) ?? {
      width: nodeDiameter,
      height: nodeDiameter,
    };
    return {
      id,
      x: p.x,
      y: p.y,
      width: dim.width,
      height: dim.height,
    };
  });

  for (let iter = 0; iter < 24; iter++) {
    let moved = false;

    // Node-Node Repulsion / Overlap Prevention using actual per-pair AABB clearance
    for (let i = 0; i < posArray.length; i++) {
      for (let j = i + 1; j < posArray.length; j++) {
        const pA = posArray[i];
        const pB = posArray[j];
        const cxA = pA.x + pA.width / 2;
        const cyA = pA.y + pA.height / 2;
        const cxB = pB.x + pB.width / 2;
        const cyB = pB.y + pB.height / 2;
        const dx = cxB - cxA;
        const dy = cyB - cyA;

        const minPad = 40;
        const reqX = (pA.width + pB.width) / 2 + minPad;
        const reqY = (pA.height + pB.height) / 2 + minPad;
        const centerDist = Math.hypot(dx, dy);
        const minCircleDist =
          (Math.max(pA.width, pA.height) + Math.max(pB.width, pB.height)) / 2 +
          minPad;

        if (Math.abs(dx) < reqX && Math.abs(dy) < reqY) {
          // True AABB overlap or insufficient clearance
          const penX = reqX - Math.abs(dx);
          const penY = reqY - Math.abs(dy);
          // If nodes are at approximately the same vertical level, resolve purely along X
          if (Math.abs(dy) < 12 || penX <= penY) {
            const dirX = dx >= 0 ? 1 : -1;
            const shift = penX / 2;
            pA.x -= dirX * shift;
            pB.x += dirX * shift;
          } else {
            const dirY = dy >= 0 ? 1 : -1;
            const shift = penY / 2;
            pA.y -= dirY * shift;
            pB.y += dirY * shift;
          }
          moved = true;
        } else if (
          pA.width <= 90 &&
          pB.width <= 90 &&
          centerDist < minCircleDist &&
          centerDist > 0.001
        ) {
          const overlap = (minCircleDist - centerDist) / 2;
          const nx = dx / centerDist;
          const ny = dy / centerDist;
          pA.x -= nx * overlap;
          pA.y -= ny * overlap;
          pB.x += nx * overlap;
          pB.y += ny * overlap;
          moved = true;
        }
      }
    }

    // Edge Spring Attraction: Pull overly distant connected nodes toward ideal length
    // while strictly NEVER pulling nodes closer than their non-overlapping clearance!
    for (const [srcId, targets] of adj.entries()) {
      const pSrc = posArray.find((p) => p.id === srcId);
      if (!pSrc) continue;
      for (const tgtId of targets) {
        const pTgt = posArray.find((p) => p.id === tgtId);
        if (!pTgt) continue;
        const cxS = pSrc.x + pSrc.width / 2;
        const cyS = pSrc.y + pSrc.height / 2;
        const cxT = pTgt.x + pTgt.width / 2;
        const cyT = pTgt.y + pTgt.height / 2;
        const dx = cxT - cxS;
        const dy = cyT - cyS;
        const dist = Math.hypot(dx, dy);
        const isSameLevel = Math.abs(cyT - cyS) < 12;
        const minSafeX =
          (pSrc.width + pTgt.width) / 2 +
          (maxCardW <= 90 ? 185 : isSameLevel ? 72 : 48);
        const targetLen = isSameLevel
          ? Math.max(220, minSafeX)
          : Math.max(idealEdgeLength, minSafeX);
        if (dist > 0.001) {
          const force = (dist - targetLen) * edgeSpringK;
          if (force < 0) {
            // Never push nodes closer together via edge spring attraction
            continue;
          }
          // Only pull horizontally if doing so keeps horizontal separation safe
          if (isSameLevel && Math.abs(dx) - Math.abs((dx / dist) * force * 2) < minSafeX) {
            continue;
          }
          const fx = (dx / dist) * force;
          pSrc.x += fx;
          pTgt.x -= fx;
          moved = true;
        }
      }
    }

    if (!moved) break;
  }

  // Final strict AABB separation guarantee for all graph nodes
  const finalBoxes: CollisionBox[] = posArray.map((item) => ({
    id: item.id,
    x: Math.round(item.x),
    y: Math.round(item.y),
    width: item.width,
    height: item.height,
    fixed: false,
    priority: 5,
  }));
  const resolvedGraphBoxes = resolveLayoutCollisions(finalBoxes, 28);
  for (const item of posArray) {
    const rp = resolvedGraphBoxes.get(item.id);
    if (rp) {
      item.x = rp.x;
      item.y = rp.y;
    }
  }

  // Normalize so minX/minY stay at or right of origin
  const rawMinX = Math.min(...posArray.map((p) => p.x));
  const rawMinY = Math.min(...posArray.map((p) => p.y));
  const shiftOriginX = rawMinX < origin.x ? origin.x - rawMinX : 0;
  const shiftOriginY = rawMinY < origin.y ? origin.y - rawMinY : 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const item of posArray) {
    const finalX = Math.round(item.x + shiftOriginX);
    const finalY = Math.round(item.y + shiftOriginY);
    positions.set(item.id, { x: finalX, y: finalY });
    minX = Math.min(minX, finalX);
    maxX = Math.max(maxX, finalX + item.width);
    minY = Math.min(minY, finalY);
    maxY = Math.max(maxY, finalY + item.height);
  }

  return {
    positions,
    bounds: {
      x: minX === Infinity ? origin.x : minX,
      y: minY === Infinity ? origin.y : minY,
      width: maxX === -Infinity ? 0 : maxX - minX,
      height: maxY === -Infinity ? 0 : maxY - minY,
    },
  };
}

/**
 * Computes coordinates for a 2D grid matrix layout.
 *
 * @param rows Number of rows
 * @param cols Number of columns
 * @param origin Starting coordinate
 * @returns GridLayoutResult with positions for cells and optional headers
 */
export function computeGridLayout(
  rows: number,
  cols: number,
  origin: LayoutPoint,
): GridLayoutResult {
  const cellPositions = new Map<string, LayoutPoint>();
  const rowHeaders = new Map<number, LayoutPoint>();
  const colHeaders = new Map<number, LayoutPoint>();

  const minX = origin.x;
  const minY = origin.y;
  let maxX = origin.x;
  let maxY = origin.y;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x =
        origin.x +
        GRID_LAYOUT.HEADER_OFFSET +
        c * (GRID_LAYOUT.CELL_WIDTH + GRID_LAYOUT.CELL_GAP);
      const y =
        origin.y +
        GRID_LAYOUT.HEADER_OFFSET +
        r * (GRID_LAYOUT.CELL_HEIGHT + GRID_LAYOUT.CELL_GAP);
      cellPositions.set(`${r}-${c}`, { x, y });

      maxX = Math.max(maxX, x + GRID_LAYOUT.CELL_WIDTH);
      maxY = Math.max(maxY, y + GRID_LAYOUT.CELL_HEIGHT);
    }

    const ry =
      origin.y +
      GRID_LAYOUT.HEADER_OFFSET +
      r * (GRID_LAYOUT.CELL_HEIGHT + GRID_LAYOUT.CELL_GAP);
    rowHeaders.set(r, { x: origin.x, y: ry });
  }

  for (let c = 0; c < cols; c++) {
    const cx =
      origin.x +
      GRID_LAYOUT.HEADER_OFFSET +
      c * (GRID_LAYOUT.CELL_WIDTH + GRID_LAYOUT.CELL_GAP);
    colHeaders.set(c, { x: cx, y: origin.y });
  }

  return {
    cellPositions,
    bounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    },
    headerPositions: {
      rows: rowHeaders,
      cols: colHeaders,
    },
  };
}

// ==========================================
// Collision & Bounds Helpers
// ==========================================

/**
 * Checks if two bounding boxes overlap.
 * Touching edges do not count as overlap.
 */
export function doRectsOverlap(a: LayoutBounds, b: LayoutBounds): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Checks if two bounding boxes overlap with an additional clearance margin.
 */
export function doRectsOverlapWithMargin(
  a: LayoutBounds,
  b: LayoutBounds,
  marginX = 0,
  marginY = 0,
): boolean {
  return (
    a.x < b.x + b.width + marginX &&
    a.x + a.width + marginX > b.x &&
    a.y < b.y + b.height + marginY &&
    a.y + a.height + marginY > b.y
  );
}

export interface SceneLayoutNode {
  id: string;
  bounds: LayoutBounds;
  relativeTo?: string;
  placement?: "below" | "above" | "right_of" | "left_of";
}

export function estimateTextDimensions(
  text: string,
  fontSize = 16,
): { width: number; height: number; lineCount: number } {
  if (!text) {
    return { width: 0, height: 0, lineCount: 0 };
  }
  const lines = text.split("\n");
  const lineCount = lines.length;
  const maxLineLength = Math.max(...lines.map((l) => l.length));
  const charWidth = fontSize * 0.65;
  const lineHeight = fontSize * 1.5;
  const width = Math.ceil(maxLineLength * charWidth);
  const height = Math.ceil(lineCount * lineHeight);
  return { width, height, lineCount };
}

export function computeContainerDimensions(
  text: string,
  baseWidth: number,
  baseHeight: number,
  padding = 20,
): { width: number; height: number } {
  const textDims = estimateTextDimensions(text);
  const width = Math.max(baseWidth, textDims.width + padding * 2);
  const height = Math.max(baseHeight, textDims.height + padding * 2);
  return { width, height };
}

export class PlacementSlotTracker {
  private slots = new Map<string, LayoutBounds>();

  getNextPlacementBounds(
    anchorId: string,
    placement: "below" | "above" | "right_of" | "left_of",
    anchorBounds: LayoutBounds,
  ): LayoutBounds {
    const key = `${anchorId}-${placement}`;
    const recorded = this.slots.get(key);
    if (!recorded) {
      return { ...anchorBounds };
    }
    return { ...recorded };
  }

  record(
    anchorId: string,
    placement: "below" | "above" | "right_of" | "left_of",
    itemBounds: LayoutBounds,
  ): void {
    const key = `${anchorId}-${placement}`;
    const existing = this.slots.get(key);
    if (!existing) {
      const envelopeY =
        itemBounds.y >= 0
          ? Math.min(itemBounds.y, itemBounds.y - 120)
          : itemBounds.y;
      this.slots.set(key, {
        x: itemBounds.x,
        y: envelopeY,
        width: itemBounds.width,
        height: itemBounds.y + itemBounds.height - envelopeY,
      });
    } else {
      const topY = Math.min(existing.y, itemBounds.y);
      const bottomY = Math.max(
        existing.y + existing.height,
        itemBounds.y + itemBounds.height,
      );
      existing.y = topY;
      existing.height = bottomY - topY;
    }
  }
}

export function resolveSceneCollisions(
  nodes: SceneLayoutNode[],
  options?: { minGapY?: number },
): {
  nodes: SceneLayoutNode[];
  totalShifts: number;
  shifts: Map<string, { dx: number; dy: number }>;
} {
  const minGapY = options?.minGapY ?? 30;
  const cloned: SceneLayoutNode[] = nodes.map((n) => ({
    ...n,
    bounds: { ...n.bounds },
  }));
  let totalShifts = 0;
  const shiftMap = new Map<string, { dx: number; dy: number }>();
  for (const n of nodes) {
    shiftMap.set(n.id, { dx: 0, dy: 0 });
  }

  const childrenMap = new Map<string, string[]>();
  for (const n of cloned) {
    if (n.relativeTo) {
      const list = childrenMap.get(n.relativeTo) ?? [];
      list.push(n.id);
      childrenMap.set(n.relativeTo, list);
    }
  }

  const shiftNodeAndDescendants = (nodeId: string, dy: number) => {
    const node = cloned.find((n) => n.id === nodeId);
    if (!node) {
      return;
    }
    node.bounds.y += dy;
    totalShifts += Math.abs(dy);
    const curr = shiftMap.get(nodeId) ?? { dx: 0, dy: 0 };
    shiftMap.set(nodeId, { dx: curr.dx, dy: curr.dy + dy });
    const children = childrenMap.get(nodeId) ?? [];
    for (const childId of children) {
      shiftNodeAndDescendants(childId, dy);
    }
  };

  for (let iter = 0; iter < 20; iter++) {
    let hadCollision = false;
    for (let i = 0; i < cloned.length; i++) {
      for (let j = 0; j < cloned.length; j++) {
        if (i === j) {
          continue;
        }
        const a = cloned[i];
        const b = cloned[j];
        if (b.relativeTo === a.id && !doRectsOverlap(a.bounds, b.bounds)) {
          continue;
        }
        if (doRectsOverlapWithMargin(a.bounds, b.bounds, 0, minGapY)) {
          // If b is placed below a or b.y >= a.y
          if (b.bounds.y >= a.bounds.y) {
            const requiredY = a.bounds.y + a.bounds.height + minGapY;
            const shiftY = requiredY - b.bounds.y;
            if (shiftY > 0) {
              hadCollision = true;
              shiftNodeAndDescendants(b.id, shiftY);
            }
          }
        }
      }
    }
    if (!hadCollision) {
      break;
    }
  }

  return { nodes: cloned, totalShifts, shifts: shiftMap };
}

export function balanceElementPositions(
  elements: {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[],
): Map<string, LayoutPoint> {
  const boxes: CollisionBox[] = elements.map((el) => ({
    id: el.id,
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
  }));
  return resolveLayoutCollisions(boxes, 24);
}

/**
 * Computes the minimum bounding box containing an array of rectangles.
 */
export function computeSceneBounds(rects: LayoutBounds[]): LayoutBounds {
  if (rects.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

// ==========================================
// Vertical Multi-Step Lesson Layout
// ==========================================

export interface StepLayoutInput {
  stepId: string;
  stepIndex: number;
  diagramBounds: LayoutBounds;
  explanationHeight: number;
  headerHeight?: number;
}

export interface StepLayoutResult {
  stepId: string;
  stepIndex: number;
  bounds: LayoutBounds;
  headerY: number;
  diagramY: number;
  explanationY: number;
  dividerY?: number;
}

export interface VerticalLessonLayoutResult {
  steps: StepLayoutResult[];
  totalBounds: LayoutBounds;
}

export const STEP_LAYOUT = {
  START_X: 100,
  START_Y: 80,
  STEP_GAP: 120, // vertical gap between steps
  HEADER_HEIGHT: 40,
  DIAGRAM_GAP: 20,
  EXPLANATION_GAP: 32,
  DIVIDER_OFFSET: 55,
  MIN_STEP_WIDTH: 720,
} as const;

/**
 * Computes deterministic vertical layout regions for a multi-step lesson.
 * Each step is stacked vertically below the previous one with calculated bounds,
 * ensuring no steps overlap and ample reading room is preserved.
 */
export function computeStepVerticalLayout(
  steps: StepLayoutInput[],
  startX: number = STEP_LAYOUT.START_X,
  startY: number = STEP_LAYOUT.START_Y,
  stepGap: number = STEP_LAYOUT.STEP_GAP,
): VerticalLessonLayoutResult {
  const results: StepLayoutResult[] = [];
  let currentY = startY;

  const minX = startX;
  let maxX = startX + STEP_LAYOUT.MIN_STEP_WIDTH;
  const minY = startY;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const headerHeight = step.headerHeight ?? STEP_LAYOUT.HEADER_HEIGHT;
    const headerY = currentY;

    const diagramY = headerY + headerHeight + STEP_LAYOUT.DIAGRAM_GAP;
    const diagramH = Math.max(step.diagramBounds.height, 0);
    const diagramW = Math.max(step.diagramBounds.width, 0);

    const explanationY = diagramY + diagramH + STEP_LAYOUT.EXPLANATION_GAP;
    const explanationH = Math.max(step.explanationHeight, 100);

    const stepBottom = explanationY + explanationH;
    const stepHeight = stepBottom - currentY;
    const stepWidth = Math.max(
      diagramW,
      STEP_LAYOUT.MIN_STEP_WIDTH,
      step.diagramBounds.width,
    );

    const stepBounds: LayoutBounds = {
      x: startX,
      y: currentY,
      width: stepWidth,
      height: stepHeight,
    };

    maxX = Math.max(maxX, startX + stepWidth);

    const isLast = i === steps.length - 1;
    const dividerY = isLast
      ? undefined
      : stepBottom + STEP_LAYOUT.DIVIDER_OFFSET;

    results.push({
      stepId: step.stepId,
      stepIndex: step.stepIndex,
      bounds: stepBounds,
      headerY,
      diagramY,
      explanationY,
      dividerY,
    });

    currentY = stepBottom + stepGap;
  }

  const maxY = currentY - stepGap;

  return {
    steps: results,
    totalBounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: Math.max(0, maxY - minY),
    },
  };
}

export interface CanvasViewportConstraints {
  viewportWidth: number;
  viewportHeight: number;
  topInset?: number;
  bottomInset?: number;
  leftInset?: number;
  rightInset?: number;
}

export interface UsableCanvasRegion {
  origin: LayoutPoint;
  usableWidth: number;
  usableHeight: number;
  aspectRatio: number;
}

/**
 * Computes the usable free-space canvas rectangle inside active chrome constraints.
 */
export function resolveUsableCanvasRegion(
  viewport?: CanvasViewportConstraints,
  fallbackOrigin: LayoutPoint = { x: 100, y: 100 },
): UsableCanvasRegion {
  if (!viewport || !viewport.viewportWidth || !viewport.viewportHeight) {
    return {
      origin: fallbackOrigin,
      usableWidth: 1120,
      usableHeight: 620,
      aspectRatio: 1120 / 620,
    };
  }
  const topInset = viewport.topInset ?? 148;
  const bottomInset = viewport.bottomInset ?? 220;
  const leftInset = viewport.leftInset ?? 96;
  const rightInset = viewport.rightInset ?? 24;

  const usableWidth = Math.max(460, viewport.viewportWidth - leftInset - rightInset);
  const usableHeight = Math.max(300, viewport.viewportHeight - topInset - bottomInset);
  return {
    origin: {
      x: Math.round(leftInset + 24),
      y: Math.round(topInset + 20),
    },
    usableWidth,
    usableHeight,
    aspectRatio: usableWidth / usableHeight,
  };
}

/**
 * Universal layout computation for any canonical SceneGraph.
 * Dynamically identifies structure (Tree, Array, Graph, Linked List, Stack, or Generic Concept)
 * and computes deterministic positions with layout stability across transformations.
 */
const SCENE_LAYOUT_CACHE_MAX = 64;
const sceneLayoutCache = new Map<
  string,
  { positions: Map<string, LayoutPoint>; bounds: LayoutBounds }
>();

function buildSceneLayoutFingerprint(
  graph: SceneGraph,
  origin: LayoutPoint,
  viewport?: CanvasViewportConstraints,
): string {
  const ents = Array.from(graph.entities.values())
    .filter((e) => !e.properties?.isAliasOf)
    .map((e) => [
      e.id,
      e.primitiveType,
      e.semanticRole || "",
      e.label || "",
      Array.isArray(e.properties?.rows) ? e.properties.rows.length : 0,
      Array.isArray(e.properties?.elements) ? e.properties.elements.length : 0,
      e.properties?.relativeTo || "",
      e.properties?.placement || "",
    ])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const rels = Array.from(graph.relationships.values())
    .map((r) => `${r.id}:${r.sourceEntityId}->${r.targetEntityId}:${r.type || ""}`)
    .sort();
  return JSON.stringify({
    o: origin,
    v: viewport ? [viewport.viewportWidth, viewport.viewportHeight, viewport.rightInset || 0] : null,
    isPrimary: Boolean(graph.metadata?._isPrimarySubGraph),
    ents,
    rels,
  });
}

export function computeSceneGraphLayout(
  graph: SceneGraph,
  origin: LayoutPoint = { x: 100, y: 100 },
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
  const shouldCache =
    !previousLayout &&
    !graph.metadata?._isPrimarySubGraph &&
    graph.entities.size > 0 &&
    graph.entities.size <= 80;

  if (shouldCache) {
    const key = buildSceneLayoutFingerprint(graph, origin, viewport);
    const hit = sceneLayoutCache.get(key);
    if (hit) {
      const clonedPositions = new Map<string, LayoutPoint>();
      for (const [k, v] of hit.positions.entries()) {
        clonedPositions.set(k, { x: v.x, y: v.y });
      }
      return { positions: clonedPositions, bounds: { ...hit.bounds } };
    }
    const computed = _computeSceneGraphLayoutUncached(graph, origin, previousLayout, viewport);
    if (sceneLayoutCache.size >= SCENE_LAYOUT_CACHE_MAX) {
      const oldestKey = sceneLayoutCache.keys().next().value;
      if (oldestKey !== undefined) {
        sceneLayoutCache.delete(oldestKey);
      }
    }
    const storedPositions = new Map<string, LayoutPoint>();
    for (const [k, v] of computed.positions.entries()) {
      storedPositions.set(k, { x: v.x, y: v.y });
    }
    sceneLayoutCache.set(key, {
      positions: storedPositions,
      bounds: { ...computed.bounds },
    });
    return computed;
  }

  return _computeSceneGraphLayoutUncached(graph, origin, previousLayout, viewport);
}

function applyRelativePlacements(
  entityList: SemanticEntity[],
  positions: Map<string, LayoutPoint>,
  gap = 40,
): void {
  const resolveAnchorBounds = (refId: string): LayoutBounds | null => {
    const exact = entityList.find((e) => e.id === refId && positions.has(e.id));
    if (exact) {
      return deriveEntityBounds(exact, positions.get(exact.id)!);
    }
    const compoundMatches = entityList.filter(
      (e) =>
        positions.has(e.id) &&
        (e.id.startsWith(`${refId}-`) || e.properties?.groupId === refId),
    );
    if (compoundMatches.length > 0) {
      return computeSceneBounds(
        compoundMatches.map((m) => deriveEntityBounds(m, positions.get(m.id)!)),
      );
    }
    return null;
  };

  // Run 2 passes so chained relativeTo references (e.g. A -> B -> C) resolve cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const entity of entityList) {
      const relTargetId =
        typeof entity.properties?.relativeTo === "string"
          ? entity.properties.relativeTo
          : undefined;
      if (!relTargetId || relTargetId === entity.id) continue;
      if (entity.primitiveType === "Pointer") continue;

      const anchorBounds = resolveAnchorBounds(relTargetId);
      if (!anchorBounds) continue;

      const selfBounds = deriveEntityBounds(entity);
      const placement = String(entity.properties?.placement || "right_of").toLowerCase();

      if (placement === "right_of") {
        positions.set(entity.id, {
          x: anchorBounds.x + anchorBounds.width + gap,
          y: anchorBounds.y,
        });
      } else if (placement === "left_of") {
        positions.set(entity.id, {
          x: anchorBounds.x - selfBounds.width - gap,
          y: anchorBounds.y,
        });
      } else if (placement === "below") {
        positions.set(entity.id, {
          x: anchorBounds.x,
          y: anchorBounds.y + anchorBounds.height + gap,
        });
      } else if (placement === "above") {
        positions.set(entity.id, {
          x: anchorBounds.x,
          y: anchorBounds.y - selfBounds.height - gap,
        });
      } else if (placement === "inside") {
        positions.set(entity.id, {
          x: anchorBounds.x + 24,
          y: anchorBounds.y + 36,
        });
      }
    }
  }
}

/**
 * Shared collision-free pointer placement helper for arrays, linked lists, and hybrid trees.
 * Honors explicit `placement` ("above" | "below") first, enforces border clearance,
 * and staggers colliding adjacent pointers vertically so badges never overlap.
 */
function positionPointerEntities(
  entityList: SemanticEntity[],
  positions: Map<string, LayoutPoint>,
  graph: SceneGraph,
  targetW: number,
  targetH: number,
  belowRegex: RegExp = /^(high|right|j|tail|pivot)/i,
): void {
  const placedPointerBounds: LayoutBounds[] = [];
  const ptrW = 72;
  const ptrH = 34;
  const clearanceY = 24;

  for (const entity of entityList) {
    if (positions.has(entity.id)) continue;

    const isPointer =
      entity.semanticRole === "pointer" ||
      /^ptr-/i.test(entity.id) ||
      entity.primitiveType === "Pointer" ||
      /^(low|high|mid|left|right|i|j|k|head|tail|pivot|curr|prev|p|q)$/i.test(
        entity.label || "",
      );
    if (!isPointer) continue;

    let targetId: string | undefined =
      (entity.properties?.targetId as string) ||
      (entity.properties?.target as string) ||
      (entity.properties?.pointingTo as string);

    if (!targetId) {
      for (const rel of graph.relationships.values()) {
        if (rel.sourceEntityId === entity.id && positions.has(rel.targetEntityId)) {
          targetId = rel.targetEntityId;
          break;
        }
      }
    }

    if (!targetId || !positions.has(targetId)) continue;

    const targetPos = positions.get(targetId)!;
    const explicitPlacement = String(entity.properties?.placement || "").toLowerCase();
    const label = (entity.label || entity.id).toLowerCase();
    const placeBelow =
      explicitPlacement === "below"
        ? true
        : explicitPlacement === "above"
        ? false
        : belowRegex.test(label);

    const candX = Math.max(20, targetPos.x + (targetW - ptrW) / 2);
    let candY = placeBelow
      ? targetPos.y + targetH + clearanceY
      : targetPos.y - ptrH - clearanceY;

    // Stagger vertically outward if overlapping any sibling pointer badge
    let attempts = 0;
    while (
      attempts < 6 &&
      placedPointerBounds.some((other) =>
        checkAABBCollision(
          { x: candX, y: candY, width: ptrW, height: ptrH },
          other,
          10,
        ),
      )
    ) {
      candY += placeBelow ? ptrH + 12 : -(ptrH + 12);
      attempts++;
    }
    if (candY < 20) {
      candY = targetPos.y + targetH + clearanceY + attempts * (ptrH + 12);
    }

    positions.set(entity.id, { x: candX, y: candY });
    placedPointerBounds.push({ x: candX, y: candY, width: ptrW, height: ptrH });
  }
}

function _computeSceneGraphLayoutUncached(
  graph: SceneGraph,
  origin: LayoutPoint = { x: 100, y: 100 },
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
  const usableRegion = resolveUsableCanvasRegion(viewport, origin);
  const effectiveOrigin: LayoutPoint = viewport ? usableRegion.origin : origin;
  origin = effectiveOrigin;

  const positions = new Map<string, LayoutPoint>();
  const entityList = Array.from(graph.entities.values()).filter(
    (e) => !e.properties?.isAliasOf,
  );

  if (entityList.length === 0) {
    return {
      positions,
      bounds: { x: origin.x, y: origin.y, width: 0, height: 0 },
    };
  }

  // =========================================================================
  // GENERIC MULTI-REGION COMPOSITION PLANNER (Cognora Architecture Rule)
  // Classifies entities: PRIMARY vs SUPPORTING vs TEMPORARY/OVERLAY.
  // When both PRIMARY and SUPPORTING entities exist in the same scene
  // (e.g. Graph + Table, Tree + Table, Array + Table, Sequence + Table),
  // reserves non-overlapping regions so supporting objects (tables, etc.) NEVER
  // collide with or distort primary visualizations.
  // =========================================================================
  const isPrimarySubGraph = Boolean(graph.metadata?._isPrimarySubGraph);

  const isLegendOrSummaryEntity = (e: SemanticEntity): boolean => {
    const role = (e.semanticRole || "").toLowerCase();
    const idAndLabel = `${e.id} ${e.label || ""}`.toLowerCase();
    return (
      role === "legend" ||
      role === "summary" ||
      role === "complexity" ||
      /^(?:legend|key|complexity|summary)[-_]?/i.test(e.id) ||
      /\b(?:legend|color key)\b/i.test(idAndLabel)
    );
  };

  const isSupportingEntity = (e: SemanticEntity): boolean => {
    return (
      e.primitiveType === "Table" ||
      e.semanticRole === "table" ||
      e.primitiveType === "QueueItem" ||
      e.primitiveType === "QueueElement" ||
      e.primitiveType === "Metrics" ||
      e.properties?.isSupporting === true ||
      isLegendOrSummaryEntity(e) ||
      /^table[-_]|dist[-_]table|freq[-_]table|state[-_]table|[-_]queue$/i.test(
        e.id,
      )
    );
  };

  const isTemporaryOrAnnotation = (e: SemanticEntity): boolean => {
    if (isLegendOrSummaryEntity(e)) {
      return false;
    }
    return (
      e.primitiveType === "Annotation" ||
      e.primitiveType === "Callout" ||
      e.primitiveType === "Pointer" ||
      e.semanticRole === "pointer" ||
      /^(?:pointer|temp|marker|callout[-_]temp)/i.test(e.id) ||
      /^(low|high|mid|left|right|i|j|k|head|tail|pivot)$/i.test(e.label || "")
    );
  };

  const supportingEntities = entityList.filter(isSupportingEntity);
  const compositionPrimaryEntities = entityList.filter(
    (e) => !isSupportingEntity(e) && !isTemporaryOrAnnotation(e),
  );

  if (
    !isPrimarySubGraph &&
    supportingEntities.length > 0 &&
    compositionPrimaryEntities.length > 0
  ) {
    // 1. Primary Region: Run domain layout strictly on primary entities
    const primaryEntityMap = new Map<string, SemanticEntity>();
    for (const ent of compositionPrimaryEntities) {
      primaryEntityMap.set(ent.id, ent);
    }
    // Retain annotations and pointers associated with primary entities
    for (const ent of entityList.filter(isTemporaryOrAnnotation)) {
      primaryEntityMap.set(ent.id, ent);
    }
    const primaryRelMap = new Map<string, any>();
    for (const [rId, rel] of graph.relationships.entries()) {
      if (
        primaryEntityMap.has(rel.sourceEntityId) &&
        primaryEntityMap.has(rel.targetEntityId)
      ) {
        primaryRelMap.set(rId, rel);
      }
    }
    const primaryHasGraph = compositionPrimaryEntities.some(
      (e) => e.primitiveType === "GraphNode",
    );
    const primaryHasTree = compositionPrimaryEntities.some(
      (e) => e.primitiveType === "TreeNode",
    );
    const strippedStrategy =
      graph.metadata?.layoutStrategy === "tabular" ||
      graph.metadata?.layoutStrategy === "table" ||
      graph.metadata?.layoutStrategy === "memory"
        ? primaryHasGraph
          ? "graph"
          : primaryHasTree
          ? "tree"
          : undefined
        : graph.metadata?.layoutStrategy;

    const primaryGraph: SceneGraph = {
      ...graph,
      metadata: {
        ...graph.metadata,
        layoutStrategy: strippedStrategy,
        conceptType: primaryHasGraph
          ? "graph"
          : primaryHasTree
          ? "tree"
          : graph.metadata?.conceptType === "tabular"
          ? undefined
          : graph.metadata?.conceptType,
        _isPrimarySubGraph: true,
      },
      entities: primaryEntityMap,
      relationships: primaryRelMap,
    };

    const primaryLayout = computeSceneGraphLayout(
      primaryGraph,
      origin,
      previousLayout,
      viewport,
    );
    for (const [id, pt] of primaryLayout.positions.entries()) {
      positions.set(id, pt);
    }
    const pBounds = primaryLayout.bounds;

    // 2. Supporting Region: Content-aware placement
    // Group queue containers cleanly into horizontal strips while placing Tables & Legends without overlap
    const suppStartX = pBounds.x + pBounds.width + 80;
    const suppStartY = pBounds.y;
    let currentSuppX = suppStartX;
    let currentSuppY = suppStartY;
    let strategy = "SIDE_BY_SIDE";

    const maxAllowedRightEdge = viewport
      ? usableRegion.origin.x + usableRegion.usableWidth
      : 1450;

    // If placing side-by-side exceeds available viewport width or primary is very wide, stack below
    if (currentSuppX > maxAllowedRightEdge - 220 || pBounds.width > maxAllowedRightEdge * 0.72) {
      strategy = "STACKED";
      currentSuppX = Math.max(origin.x, pBounds.x);
      currentSuppY = pBounds.y + pBounds.height + 64;
    }

    const regionOriginX = currentSuppX;
    const regionOriginY = currentSuppY;
    let maxSuppX = currentSuppX;
    let maxSuppY = currentSuppY;

    // Group QueueItems by containerId so each queue renders horizontally left-to-right
    const queueGroups = new Map<string, SemanticEntity[]>();
    const standaloneSupporting: SemanticEntity[] = [];
    for (const suppEnt of supportingEntities) {
      if (
        suppEnt.primitiveType === "QueueItem" ||
        suppEnt.primitiveType === "QueueElement"
      ) {
        const cId =
          (suppEnt.properties?.containerId as string | undefined) || "queue";
        const arr = queueGroups.get(cId) || [];
        arr.push(suppEnt);
        queueGroups.set(cId, arr);
      } else {
        standaloneSupporting.push(suppEnt);
      }
    }

    // Place standalone tables/metrics first, then horizontal queues, then legends at bottom
    const tablesAndMetrics = standaloneSupporting.filter(
      (e) => !isLegendOrSummaryEntity(e),
    );
    const legendsAndSummaries = standaloneSupporting.filter(
      isLegendOrSummaryEntity,
    );

    const placedSupportingBounds: LayoutBounds[] = [];
    const overlapsExistingOrPrimary = (cand: LayoutBounds): boolean => {
      if (
        cand.x < pBounds.x + pBounds.width + 24 &&
        cand.x + cand.width + 24 > pBounds.x &&
        cand.y < pBounds.y + pBounds.height + 24 &&
        cand.y + cand.height + 24 > pBounds.y
      ) {
        return true;
      }
      return placedSupportingBounds.some(
        (other) =>
          cand.x < other.x + other.width + 20 &&
          cand.x + cand.width + 20 > other.x &&
          cand.y < other.y + other.height + 20 &&
          cand.y + cand.height + 20 > other.y,
      );
    };

    for (const suppEnt of tablesAndMetrics) {
      const b = measureEntityBounds(suppEnt);
      const prev = previousLayout?.get(suppEnt.id);
      const canUsePrev =
        Boolean(prev) &&
        !overlapsExistingOrPrimary({
          x: prev!.x,
          y: prev!.y,
          width: b.width,
          height: b.height,
        });
      const pos: LayoutPoint = canUsePrev ? prev! : { x: currentSuppX, y: currentSuppY };
      positions.set(suppEnt.id, pos);
      placedSupportingBounds.push({ x: pos.x, y: pos.y, width: b.width, height: b.height });

      maxSuppX = Math.max(maxSuppX, pos.x + b.width);
      maxSuppY = Math.max(maxSuppY, pos.y + b.height);

      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY = Math.max(currentSuppY + b.height + 32, pos.y + b.height + 32);
      } else {
        currentSuppX = Math.max(currentSuppX + b.width + 48, pos.x + b.width + 48);
      }
    }

    for (const [, qItems] of queueGroups.entries()) {
      qItems.sort(
        (a, b) =>
          Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
      );
      let qCursorX = strategy === "SIDE_BY_SIDE" ? regionOriginX : currentSuppX;
      const qY = strategy === "SIDE_BY_SIDE" ? currentSuppY : regionOriginY;
      let qMaxH = 0;
      for (const item of qItems) {
        const b = measureEntityBounds(item);
        positions.set(item.id, { x: qCursorX, y: qY });
        maxSuppX = Math.max(maxSuppX, qCursorX + b.width);
        maxSuppY = Math.max(maxSuppY, qY + b.height);
        qCursorX += b.width + 14;
        qMaxH = Math.max(qMaxH, b.height);
      }
      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY += qMaxH + 36;
      } else {
        currentSuppX = qCursorX + 40;
      }
    }

    for (const legEnt of legendsAndSummaries) {
      const b = deriveEntityBounds(legEnt);
      const pos: LayoutPoint = {
        x: strategy === "SIDE_BY_SIDE" ? regionOriginX : currentSuppX,
        y: strategy === "SIDE_BY_SIDE" ? currentSuppY : regionOriginY,
      };
      positions.set(legEnt.id, pos);
      maxSuppX = Math.max(maxSuppX, pos.x + b.width);
      maxSuppY = Math.max(maxSuppY, pos.y + b.height);
      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY += b.height + 28;
      } else {
        currentSuppX += b.width + 36;
      }
    }

    console.info(
      `[COGNORA][LAYOUT][COMPOSITION] primaryRegion=${JSON.stringify(pBounds)} supportingRegions=${JSON.stringify({ x: regionOriginX, y: regionOriginY, width: Math.max(0, maxSuppX - regionOriginX), height: Math.max(0, maxSuppY - regionOriginY) })} strategy=${strategy}`,
    );

    applyRelativePlacements(entityList, positions);

    // 3. Collision Resolution Safety Net across BOTH primary bounding box AND sibling supporting entities
    const suppCollisionBoxes: CollisionBox[] = [
      {
        id: "__primary_region_guard__",
        x: pBounds.x,
        y: pBounds.y,
        width: Math.max(10, pBounds.width),
        height: Math.max(10, pBounds.height),
        fixed: true,
        priority: 100,
      },
    ];
    for (const ent of entityList) {
      if (!positions.has(ent.id)) continue;
      const isSupporting = supportingEntities.some((s) => s.id === ent.id);
      if (!isSupporting && !ent.properties?.relativeTo) continue;
      const pos = positions.get(ent.id)!;
      const b = measureEntityBounds(ent);
      suppCollisionBoxes.push({
        id: ent.id,
        x: pos.x,
        y: pos.y,
        width: b.width,
        height: b.height,
        fixed: Boolean(ent.properties?.relativeTo),
        priority: ent.properties?.relativeTo ? 8 : 4,
      });
    }
    const resolvedSupp = resolveLayoutCollisions(suppCollisionBoxes, 28);
    for (const ent of entityList) {
      const rp = resolvedSupp.get(ent.id);
      if (rp) {
        const b = measureEntityBounds(ent);
        positions.set(ent.id, rp);
        maxSuppX = Math.max(maxSuppX, rp.x + b.width);
        maxSuppY = Math.max(maxSuppY, rp.y + b.height);
      }
    }

    const minX = Math.min(
      pBounds.x,
      ...Array.from(positions.values()).map((p) => p.x),
    );
    const minY = Math.min(
      pBounds.y,
      ...Array.from(positions.values()).map((p) => p.y),
    );
    const maxX = Math.max(pBounds.x + pBounds.width, maxSuppX);
    const maxY = Math.max(pBounds.y + pBounds.height, maxSuppY);

    return {
      positions,
      bounds: {
        x: minX,
        y: minY,
        width: Math.max(300, maxX - minX),
        height: Math.max(160, maxY - minY),
      },
    };
  }

  const conceptType = graph.metadata?.conceptType;
  const explicitStrategy = graph.metadata?.layoutStrategy;


  // 1. Universal Topological Analysis from Semantic Relationships & Entities
  const treeRelTypes = new Set([
    "parentOf",
    "leftOf",
    "rightOf",
    "left",
    "right",
    "childOf",
  ]);
  const treeRelatedIds = new Set<string>();
  for (const rel of graph.relationships.values()) {
    if (treeRelTypes.has(rel.type)) {
      treeRelatedIds.add(rel.sourceEntityId);
      treeRelatedIds.add(rel.targetEntityId);
    }
  }

  const treeEntities = entityList.filter(
    (e) =>
      e.primitiveType === "TreeNode" ||
      e.semanticRole === "root" ||
      e.semanticRole === "tree-node" ||
      treeRelatedIds.has(e.id),
  );

  const arrayCells = entityList.filter(
    (e) =>
      e.primitiveType === "ArrayCell" ||
      e.semanticRole === "array-element" ||
      (e.properties?.containerType === "array" &&
        e.properties?.index !== undefined &&
        !treeRelatedIds.has(e.id) &&
        e.primitiveType !== "TreeNode" &&
        e.primitiveType !== "LinkedListNode"),
  );

  const isCompositeTreeAndArray =
    treeEntities.length > 0 && arrayCells.length > 0;

  // 1b. Structural graph & tree topology analysis
  const topoInDegrees = new Map<string, number>();
  for (const ent of entityList) {
    topoInDegrees.set(ent.id, 0);
  }
  let bidirPairCount = 0;
  const edgePairSet = new Set<string>();
  for (const rel of graph.relationships.values()) {
    const src = rel.sourceEntityId;
    const tgt = rel.targetEntityId;
    if (topoInDegrees.has(tgt)) {
      topoInDegrees.set(tgt, (topoInDegrees.get(tgt) || 0) + 1);
    }
    const fwd = `${src}->${tgt}`;
    const rev = `${tgt}->${src}`;
    if (edgePairSet.has(rev)) {
      bidirPairCount++;
    }
    edgePairSet.add(fwd);
  }
  const multiParentNodes = Array.from(topoInDegrees.values()).filter((d) => d > 1).length;
  const hasWeightedRel = Array.from(graph.relationships.values()).some(
    (r) =>
      r.properties?.weight !== undefined ||
      Boolean(r.label && !isNaN(Number(r.label)) && r.label.trim() !== ""),
  );

  const hasTreePrimitivesOrEdges =
    entityList.some((e) => e.primitiveType === "TreeNode" || e.semanticRole === "tree-node") ||
    treeRelatedIds.size > 0;

  const isStrictTree =
    hasTreePrimitivesOrEdges &&
    treeEntities.length > 0 &&
    multiParentNodes === 0 &&
    bidirPairCount === 0;

  const hasStructuralGraphTopology =
    !isStrictTree &&
    entityList.length >= 3 &&
    graph.relationships.size >= 2 &&
    (bidirPairCount >= 1 ||
      hasWeightedRel ||
      (graph.relationships.size >= entityList.length && bidirPairCount >= 1));

  const isTableTopology =
    explicitStrategy === "table" ||
    explicitStrategy === "relational" ||
    conceptType === "table" ||
    conceptType === "relational" ||
    entityList.every(
      (e) =>
        e.primitiveType === "Table" ||
        e.primitiveType === "TableRecord" ||
        e.primitiveType === "MemoryBlock",
    );

  const isGraph =
    !isTableTopology &&
    (explicitStrategy === "graph" ||
      explicitStrategy === "network" ||
      explicitStrategy === "radial" ||
      conceptType === "graph" ||
      conceptType === "network" ||
      (!explicitStrategy &&
        entityList.some((e) => e.primitiveType === "GraphNode")) ||
      hasStructuralGraphTopology) &&
    explicitStrategy !== "dag" &&
    explicitStrategy !== "flow" &&
    explicitStrategy !== "pipeline" &&
    explicitStrategy !== "tree" &&
    explicitStrategy !== "hierarchical";

  const isTree =
    !isCompositeTreeAndArray &&
    !isGraph &&
    explicitStrategy !== "dag" &&
    explicitStrategy !== "flow" &&
    explicitStrategy !== "pipeline" &&
    explicitStrategy !== "graph" &&
    explicitStrategy !== "network" &&
    conceptType !== "pipeline" &&
    conceptType !== "ProcessPipeline" &&
    conceptType !== "graph" &&
    conceptType !== "network" &&
    (explicitStrategy === "tree" ||
      explicitStrategy === "hierarchy" ||
      explicitStrategy === "hierarchical" ||
      conceptType === "tree" ||
      isStrictTree);

  const isArray =
    !isCompositeTreeAndArray &&
    !isGraph &&
    explicitStrategy !== "dag" &&
    explicitStrategy !== "flow" &&
    (explicitStrategy === "array" ||
      conceptType === "array" ||
      arrayCells.length > 0);

  const isLinkedList =
    !isGraph &&
    ((explicitStrategy === "linear" &&
      entityList.some((e) => e.primitiveType === "LinkedListNode")) ||
      conceptType === "linked_list" ||
      entityList.some((e) => e.primitiveType === "LinkedListNode"));

  const isStack =
    (explicitStrategy === "memory" &&
      entityList.some(
        (e) =>
          e.primitiveType === "StackFrame" || e.primitiveType === "CallFrame",
      )) ||
    conceptType === "stack" ||
    entityList.some((e) => e.primitiveType === "StackFrame");

  // -------------------------------------------------------------
  // STRATEGY A: Multi-Region Composite Layout (Tree + Array, e.g. Heap)
  // -------------------------------------------------------------
  if (isCompositeTreeAndArray) {
    // 1. Primary Region: Hierarchical Tree Layout
    const childSet = new Set<string>();
    const treeInputs: TreeNodeInput[] = treeEntities.map((entity) => {
      let left: string | undefined = entity.properties?.left as
        | string
        | undefined;
      let right: string | undefined = entity.properties?.right as
        | string
        | undefined;
      let children: string[] | undefined = entity.properties?.children as
        | string[]
        | undefined;

      for (const rel of graph.relationships.values()) {
        if (rel.sourceEntityId === entity.id) {
          childSet.add(rel.targetEntityId);
          if (rel.type === "leftOf" || rel.type === "left") {
            left = rel.targetEntityId;
          } else if (rel.type === "rightOf" || rel.type === "right") {
            right = rel.targetEntityId;
          } else if (rel.type === "parentOf") {
            children = children
              ? [...children, rel.targetEntityId]
              : [rel.targetEntityId];
          }
        }
      }

      return {
        id: entity.id,
        value:
          typeof entity.value === "string" || typeof entity.value === "number"
            ? entity.value
            : String(entity.value ?? entity.label ?? ""),
        left,
        right,
        children,
      };
    });

    let rootId = graph.metadata?.rootEntityId;
    if (!rootId || !treeEntities.some((n) => n.id === rootId)) {
      const potentialRoot = treeEntities.find((n) => !childSet.has(n.id));
      rootId = potentialRoot ? potentialRoot.id : treeEntities[0]?.id || "root";
    }

    const treeOrigin: LayoutPoint = {
      x: Math.max(origin.x, 420),
      y: origin.y,
    };

    const rawTreeLayout = computeTreeLayout(treeInputs, rootId, treeOrigin);
    for (const [id, pos] of rawTreeLayout.positions) {
      positions.set(id, pos);
    }

    // 2. Secondary Region: Array Representation Layout
    const arrayGroups = new Map<string, typeof arrayCells>();
    for (const cell of arrayCells) {
      const containerId =
        (cell.properties?.containerId as string) ||
        (cell.properties?.arrayId as string) ||
        (cell.id.includes("-") ? cell.id.split("-")[0] : "main");
      if (!arrayGroups.has(containerId)) {
        arrayGroups.set(containerId, []);
      }
      arrayGroups.get(containerId)!.push(cell);
    }

    for (const groupCells of arrayGroups.values()) {
      groupCells.sort((a, b) => {
        const idxA = (a.properties?.index as number) ?? 0;
        const idxB = (b.properties?.index as number) ?? 0;
        return idxA - idxB;
      });
    }

    const cellW = 64;
    const cellH = 64;
    const gapX = 8;
    const gapY = 24;

    // Place secondary array comfortably below the primary tree
    let currentArrayY =
      rawTreeLayout.bounds.y + rawTreeLayout.bounds.height + 64;

    for (const [, groupCells] of arrayGroups) {
      const groupLen = groupCells.length;
      // Multi-row wrapping for 12+ elements
      const cols = groupLen > 12 ? Math.ceil(groupLen / 2) : groupLen;
      const groupRows = Math.ceil(groupLen / cols);
      const groupWidth = cols * cellW + Math.max(0, cols - 1) * gapX;
      const groupHeight = groupRows * cellH + Math.max(0, groupRows - 1) * gapY;

      // Center array horizontally relative to tree
      const arrayStartX = Math.max(
        origin.x,
        rawTreeLayout.bounds.x + (rawTreeLayout.bounds.width - groupWidth) / 2,
      );

      for (let i = 0; i < groupLen; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        positions.set(groupCells[i].id, {
          x: arrayStartX + c * (cellW + gapX),
          y: currentArrayY + r * (cellH + gapY),
        });
      }

      currentArrayY += groupHeight + 48;
    }

    // 3. Position pointers, annotations, and auxiliary entities
    positionPointerEntities(entityList, positions, graph, cellW, cellH);

    let overallMinX = Math.min(rawTreeLayout.bounds.x, origin.x);
    let overallMaxX = Math.max(
      rawTreeLayout.bounds.x + rawTreeLayout.bounds.width,
      origin.x + 300,
    );
    let overallMinY = rawTreeLayout.bounds.y;
    let overallMaxY = currentArrayY;

    for (const [, pos] of positions.entries()) {
      overallMinX = Math.min(overallMinX, pos.x);
      overallMaxX = Math.max(overallMaxX, pos.x + cellW);
      overallMinY = Math.min(overallMinY, pos.y);
      overallMaxY = Math.max(overallMaxY, pos.y + cellH);
    }

    const annotations = entityList.filter(
      (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
    );
    for (const ann of annotations) {
      const prevPos = previousLayout?.get(ann.id);
      if (prevPos) {
        positions.set(ann.id, prevPos);
      } else {
        const targetId = ann.properties?.targetEntityId as string | undefined;
        const targetPos = targetId ? positions.get(targetId) : null;
        if (targetPos) {
          positions.set(ann.id, {
            x: targetPos.x + 90,
            y: targetPos.y - 10,
          });
        } else {
          positions.set(ann.id, {
            x: overallMaxX + 40,
            y: overallMinY + 10,
          });
        }
      }
    }

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const prev = previousLayout?.get(entity.id);
        if (prev) {
          positions.set(entity.id, prev);
        } else {
          positions.set(entity.id, {
            x: overallMinX,
            y: overallMaxY + 24,
          });
          overallMaxY += 50;
        }
      }
    }

    for (const [, pos] of positions.entries()) {
      overallMinX = Math.min(overallMinX, pos.x);
      overallMaxX = Math.max(overallMaxX, pos.x + cellW);
      overallMinY = Math.min(overallMinY, pos.y);
      overallMaxY = Math.max(overallMaxY, pos.y + cellH);
    }

    return {
      positions,
      bounds: {
        x: overallMinX,
        y: overallMinY,
        width: Math.max(300, overallMaxX - overallMinX),
        height: Math.max(160, overallMaxY - overallMinY),
      },
    };
  }

  // -------------------------------------------------------------
  // STRATEGY B: Pure Hierarchical Tree Layout (AVL, BST, etc.)
  // -------------------------------------------------------------
  if (isTree) {
    const treeNodes =
      treeEntities.length > 0
        ? treeEntities
        : entityList.filter((e) => e.primitiveType === "TreeNode");
    if (treeNodes.length === 0) {
      return computeSceneGraphLayout(
        { ...graph, metadata: { ...graph.metadata, layoutStrategy: "dag" } },
        origin,
        previousLayout,
      );
    }
    const childSet = new Set<string>();

    const treeInputs: TreeNodeInput[] = treeNodes.map((entity) => {
      let left: string | undefined = entity.properties?.left as
        | string
        | undefined;
      let right: string | undefined = entity.properties?.right as
        | string
        | undefined;
      let children: string[] | undefined = entity.properties?.children as
        | string[]
        | undefined;

      for (const rel of graph.relationships.values()) {
        if (rel.sourceEntityId === entity.id) {
          childSet.add(rel.targetEntityId);
          const rawType = (
            (rel.properties?.originalType as string) ||
            rel.type ||
            ""
          ).toLowerCase();
          const branch = (
            (rel.properties?.branch as string) ||
            (rel.label === "L" ? "left" : rel.label === "R" ? "right" : "")
          ).toLowerCase();

          if (rawType === "leftof" || rawType === "left" || branch === "left") {
            left = rel.targetEntityId;
          } else if (
            rawType === "rightof" ||
            rawType === "right" ||
            branch === "right"
          ) {
            right = rel.targetEntityId;
          } else if (
            rawType === "parentof" ||
            rawType === "parent_child" ||
            rawType === "child"
          ) {
            children = children
              ? [...children, rel.targetEntityId]
              : [rel.targetEntityId];
          }
        }
      }

      // If binary branching was not explicitly designated as left/right, assign children to left/right
      if (!left && !right && children && children.length > 0) {
        if (children.length === 2) {
          left = children[0];
          right = children[1];
        } else if (children.length === 1) {
          left = children[0];
        }
      }

      return {
        id: entity.id,
        value:
          typeof entity.value === "string" || typeof entity.value === "number"
            ? entity.value
            : String(entity.value ?? entity.label ?? ""),
        left,
        right,
        children,
      };
    });

    let rootId = graph.metadata?.rootEntityId;
    if (!rootId || !treeNodes.some((n) => n.id === rootId)) {
      const potentialRoot = treeNodes.find((n) => !childSet.has(n.id));
      rootId = potentialRoot
        ? potentialRoot.id
        : treeNodes[0]?.id || entityList[0]?.id || "root";
    }

    const treeOrigin: LayoutPoint = {
      x: Math.max(origin.x, 420),
      y: origin.y,
    };

    const rawLayout = computeTreeLayout(treeInputs, rootId, treeOrigin);

    for (const [id, pos] of rawLayout.positions) {
      positions.set(id, pos);
    }

    // 1b. If there are other tree nodes not reached from primary rootId, layout each remaining subtree cleanly
    let nextSubtreeX = rawLayout.bounds.x + rawLayout.bounds.width + 100;
    for (const n of treeNodes) {
      if (!positions.has(n.id) && !childSet.has(n.id)) {
        const subLayout = computeTreeLayout(treeInputs, n.id, {
          x: nextSubtreeX,
          y: treeOrigin.y,
        });
        for (const [sId, sPos] of subLayout.positions) {
          positions.set(sId, sPos);
        }
        nextSubtreeX += subLayout.bounds.width + 80;
      }
    }

    // Also layout any remaining orphan nodes that might form cycles or isolated chains
    for (const n of treeNodes) {
      if (!positions.has(n.id)) {
        const orphanLayout = computeTreeLayout(treeInputs, n.id, {
          x: nextSubtreeX,
          y: treeOrigin.y,
        });
        for (const [oId, oPos] of orphanLayout.positions) {
          positions.set(oId, oPos);
        }
        nextSubtreeX += orphanLayout.bounds.width + 80;
      }
    }

    const allTreePositions: LayoutPoint[] = Array.from(positions.values());
    const minTreeX = allTreePositions.reduce(
      (min, p) => Math.min(min, p.x),
      rawLayout.bounds.x,
    );
    const maxTreeX = allTreePositions.reduce(
      (max, p) => Math.max(max, p.x + TREE_LAYOUT.NODE_DIAMETER),
      rawLayout.bounds.x + rawLayout.bounds.width,
    );
    const minTreeY = allTreePositions.reduce(
      (min, p) => Math.min(min, p.y),
      rawLayout.bounds.y,
    );
    const maxTreeY = allTreePositions.reduce(
      (max, p) => Math.max(max, p.y + TREE_LAYOUT.NODE_DIAMETER),
      rawLayout.bounds.y + rawLayout.bounds.height,
    );

    const bounds: LayoutBounds = {
      x: minTreeX,
      y: minTreeY,
      width: Math.max(0, maxTreeX - minTreeX),
      height: Math.max(0, maxTreeY - minTreeY),
    };

    const annotations = entityList.filter(
      (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
    );
    for (const ann of annotations) {
      const targetId = ann.properties?.targetEntityId as string | undefined;
      const targetPos = targetId ? positions.get(targetId) : null;
      if (targetPos) {
        positions.set(ann.id, {
          x: targetPos.x + 90,
          y: targetPos.y - 10,
        });
      } else {
        positions.set(ann.id, {
          x: bounds.x + bounds.width + 40,
          y: bounds.y + 10,
        });
      }
    }

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const prev = previousLayout?.get(entity.id);
        if (prev) {
          positions.set(entity.id, prev);
        } else {
          positions.set(entity.id, {
            x: bounds.x,
            y: bounds.y + bounds.height + 40,
          });
        }
      }
    }

    const collisionBoxes: CollisionBox[] = [];
    for (const entity of entityList) {
      const pos = positions.get(entity.id);
      if (!pos) {
        continue;
      }
      const isAnn =
        entity.primitiveType === "Annotation" ||
        entity.primitiveType === "Callout";
      const b = deriveEntityBounds(entity, pos);
      collisionBoxes.push({
        id: entity.id,
        x: pos.x,
        y: pos.y,
        width: b.width,
        height: b.height,
        fixed: !isAnn,
        priority: isAnn ? 1 : 10,
      });
    }
    const resolvedPos = resolveLayoutCollisions(collisionBoxes, 20);
    for (const [id, pos] of resolvedPos) {
      positions.set(id, pos);
    }

    return { positions, bounds };
  }

  if (isArray) {
    const cells =
      arrayCells.length > 0
        ? arrayCells
        : entityList.filter((e) => e.primitiveType === "ArrayCell");
    if (cells.length === 0) {
      return computeSceneGraphLayout(
        { ...graph, metadata: { ...graph.metadata, layoutStrategy: "dag" } },
        origin,
        previousLayout,
      );
    }

    // 1. Group cells by container/array identifier
    const arrayGroups = new Map<string, typeof cells>();
    for (const cell of cells) {
      const containerId =
        (cell.properties?.containerId as string) ||
        (cell.properties?.arrayId as string) ||
        (cell.id.includes("-") ? cell.id.split("-")[0] : "main");
      if (!arrayGroups.has(containerId)) {
        arrayGroups.set(containerId, []);
      }
      arrayGroups.get(containerId)!.push(cell);
    }

    // Sort cells within each group by index
    for (const groupCells of arrayGroups.values()) {
      groupCells.sort((a, b) => {
        const idxA = (a.properties?.index as number) ?? 0;
        const idxB = (b.properties?.index as number) ?? 0;
        return idxA - idxB;
      });
    }

    const startX = previousLayout?.get(cells[0].id)?.x ?? origin.x;
    const startY = previousLayout?.get(cells[0].id)?.y ?? origin.y;
    const cellW = 64;
    const cellH = 64;
    const gapX = 8;
    const gapY = 32;

    // Separate primary array from child/merged subarrays if multiple groups exist
    const groupEntries = Array.from(arrayGroups.entries());
    groupEntries.sort(([idA], [idB]) => {
      const isParentA = /^(main|orig|parent|input)/i.test(idA);
      const isParentB = /^(main|orig|parent|input)/i.test(idB);
      if (isParentA && !isParentB) {
        return -1;
      }
      if (!isParentA && isParentB) {
        return 1;
      }

      const isFinalA = /^(final|merged|sorted|result|output)/i.test(idA);
      const isFinalB = /^(final|merged|sorted|result|output)/i.test(idB);
      if (isFinalA && !isFinalB) {
        return 1;
      }
      if (!isFinalA && isFinalB) {
        return -1;
      }

      return idA.localeCompare(idB);
    });

    let tier0: typeof groupEntries = [];
    const tier1: typeof groupEntries = [];
    const tier2: typeof groupEntries = [];

    if (groupEntries.length === 1) {
      tier0 = [groupEntries[0]];
    } else {
      for (const entry of groupEntries) {
        const id = entry[0];
        if (/^(main|orig|parent|input)/i.test(id)) {
          tier0.push(entry);
        } else if (/^(final|merged|sorted|result|output)/i.test(id)) {
          tier2.push(entry);
        } else {
          tier1.push(entry);
        }
      }
      if (tier0.length === 0 && tier1.length > 0) {
        tier0 = [tier1.shift()!];
      }
    }

    const tiers = [tier0, tier1, tier2].filter((t) => t.length > 0);
    let currentTierY = startY;

    for (const tier of tiers) {
      let tierCursorX = startX;
      let maxTierHeight = 0;

      for (const [, groupCells] of tier) {
        const groupLen = groupCells.length;
        // Responsive multi-row wrapping for 8+ elements (e.g. 2 rows of 5 for 10 elements)
        const cols =
          groupLen >= 8
            ? groupLen >= 10
              ? Math.ceil(groupLen / 2)
              : 6
            : groupLen;

        const groupRows = Math.ceil(groupLen / cols);
        const groupWidth = cols * cellW + Math.max(0, cols - 1) * gapX;
        const groupHeight =
          groupRows * cellH + Math.max(0, groupRows - 1) * gapY;

        for (let i = 0; i < groupLen; i++) {
          const r = Math.floor(i / cols);
          const c = i % cols;
          positions.set(groupCells[i].id, {
            x: tierCursorX + c * (cellW + gapX),
            y: currentTierY + r * (cellH + gapY),
          });
        }

        tierCursorX += groupWidth + 48;
        maxTierHeight = Math.max(maxTierHeight, groupHeight);
      }

      currentTierY += maxTierHeight + 72;
    }

    // Position pointer entities (e.g. ptr-left, ptr-right, low, high, mid, i, j)
    positionPointerEntities(entityList, positions, graph, cellW, cellH);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const [, pos] of positions.entries()) {
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + cellW);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + cellH);
    }

    let auxY = (maxY === -Infinity ? origin.y : maxY) + 40;
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const pos = previousLayout?.get(entity.id) ?? {
          x: minX === Infinity ? origin.x : minX,
          y: auxY,
        };
        positions.set(entity.id, pos);
        auxY += 56;
        minX = Math.min(minX, pos.x);
        maxX = Math.max(maxX, pos.x + 120);
        minY = Math.min(minY, pos.y);
        maxY = Math.max(maxY, pos.y + 40);
      }
    }

    return {
      positions,
      bounds: {
        x: minX === Infinity ? origin.x : minX,
        y: minY === Infinity ? origin.y : minY,
        width: maxX === -Infinity ? 0 : maxX - minX,
        height: maxY === -Infinity ? 0 : maxY - minY,
      },
    };
  }

  if (isLinkedList) {
    const rawNodes = entityList.filter(
      (e) =>
        e.primitiveType === "LinkedListNode" ||
        e.semanticRole === "list-node" ||
        e.semanticRole === "head" ||
        e.semanticRole === "tail",
    );

    if (rawNodes.length === 0) {
      return computeSceneGraphLayout(
        { ...graph, metadata: { ...graph.metadata, layoutStrategy: "dag" } },
        origin,
        previousLayout,
      );
    }

    // Trace linked list sequence strictly from semantic relationships (next / points_to)
    const rawNodeIds = new Set(rawNodes.map((n) => n.id));
    const nextRelMap = new Map<string, string>();
    const hasIncomingNext = new Set<string>();
    for (const rel of graph.relationships.values()) {
      if (
        (rel.type === "next" || rel.type === "points_to") &&
        rawNodeIds.has(rel.sourceEntityId) &&
        rawNodeIds.has(rel.targetEntityId)
      ) {
        nextRelMap.set(rel.sourceEntityId, rel.targetEntityId);
        hasIncomingNext.add(rel.targetEntityId);
      }
    }

    const headNode =
      rawNodes.find(
        (n) => n.semanticRole === "head" || !hasIncomingNext.has(n.id),
      ) || rawNodes[0];

    const orderedNodes: typeof rawNodes = [];
    const visited = new Set<string>();
    let curr: typeof headNode | undefined = headNode;
    while (curr && !visited.has(curr.id)) {
      orderedNodes.push(curr);
      visited.add(curr.id);
      const nextId = nextRelMap.get(curr.id);
      curr = nextId ? rawNodes.find((n) => n.id === nextId) : undefined;
    }
    for (const n of rawNodes) {
      if (!visited.has(n.id)) {
        orderedNodes.push(n);
      }
    }

    const startX = previousLayout?.get(orderedNodes[0].id)?.x ?? origin.x;
    const startY = previousLayout?.get(orderedNodes[0].id)?.y ?? origin.y;
    const nodeW = 80;
    const gap = 60;
    const maxRowWidth = 840;

    let cursorX = startX;
    let cursorY = startY;
    let maxW = 0;

    for (let i = 0; i < orderedNodes.length; i++) {
      const node = orderedNodes[i];
      // Check for wrapping if row gets excessively wide
      if (i > 0 && cursorX + nodeW > startX + maxRowWidth) {
        cursorX = startX;
        cursorY += 100;
      }

      positions.set(node.id, {
        x: cursorX,
        y: cursorY,
      });

      maxW = Math.max(maxW, cursorX + nodeW - startX);
      cursorX += nodeW + gap;
    }

    // Position pointer entities (head, tail, curr, prev, ptr-*)
    positionPointerEntities(entityList, positions, graph, nodeW, 60, /^(tail|q)/i);

    let auxY = cursorY + 80;
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, {
          x: startX,
          y: auxY,
        });
        auxY += 50;
      }
    }

    return {
      positions,
      bounds: {
        x: startX,
        y: startY,
        width: Math.max(160, maxW),
        height: Math.max(60, auxY - startY),
      },
    };
  }

  if (isStack) {
    const frames = entityList.filter((e) => e.primitiveType === "StackFrame");
    const stackGroups = new Map<string, SemanticEntity[]>();
    for (const f of frames) {
      const cId =
        (f.properties?.containerId as string | undefined) || "stack";
      const list = stackGroups.get(cId) || [];
      list.push(f);
      stackGroups.set(cId, list);
    }

    const frameW = 140;
    const frameH = 40;
    const gap = 8;
    const colGap = 80;
    const baseStartX = origin.x;
    const baseStartY = origin.y;

    const groups = Array.from(stackGroups.values());
    const hasContainerHeaders = groups.some((groupFrames) =>
      groupFrames.some((f) => Boolean(f.properties?.stackLabel)),
    );
    const headerOffset = hasContainerHeaders ? 38 : 0;
    const maxFrames = Math.max(...groups.map((g) => g.length), 1);

    let cursorX = baseStartX;

    for (const groupFrames of groups) {
      groupFrames.sort(
        (a, b) =>
          Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
      );
      // Bottom-align each stack column on a shared horizontal base line
      const colTopY =
        baseStartY +
        headerOffset +
        (maxFrames - groupFrames.length) * (frameH + gap);
      for (let i = 0; i < groupFrames.length; i++) {
        positions.set(groupFrames[i].id, {
          x: cursorX,
          y: colTopY + i * (frameH + gap),
        });
      }
      cursorX += frameW + colGap;
    }

    const maxHeight = headerOffset + maxFrames * (frameH + gap);
    const totalStackWidth = Math.max(frameW, cursorX - baseStartX - colGap);

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, {
          x: baseStartX + totalStackWidth + 60,
          y: baseStartY,
        });
      }
    }

    return {
      positions,
      bounds: {
        x: baseStartX,
        y: baseStartY,
        width: totalStackWidth,
        height: Math.max(80, maxHeight),
      },
    };
  }

  const isQueueOnly =
    conceptType === "queue" ||
    entityList.every(
      (e) =>
        e.primitiveType === "QueueItem" ||
        e.primitiveType === "QueueElement" ||
        e.primitiveType === "Annotation",
    );

  if (isQueueOnly) {
    const qItems = entityList
      .filter(
        (e) =>
          e.primitiveType === "QueueItem" || e.primitiveType === "QueueElement",
      )
      .sort(
        (a, b) =>
          Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
      );
    const gap = 14;
    let cursorX = origin.x;
    let maxCellH = 48;
    for (const item of qItems) {
      const b = measureEntityBounds(item);
      positions.set(item.id, { x: cursorX, y: origin.y });
      cursorX += b.width + gap;
      maxCellH = Math.max(maxCellH, b.height);
    }
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, { x: origin.x, y: origin.y + maxCellH + 36 });
      }
    }
    return {
      positions,
      bounds: {
        x: origin.x,
        y: origin.y,
        width: Math.max(70, cursorX - origin.x - gap),
        height: maxCellH + 20,
      },
    };
  }

  if (isGraph) {
    // Include all primary structural entities participating in the graph (strictly excluding tables/supporting panels)
    const graphNodes = entityList.filter(
      (e) =>
        e.primitiveType !== "Annotation" &&
        e.primitiveType !== "Callout" &&
        e.primitiveType !== "Table" &&
        e.semanticRole !== "table" &&
        !isSupportingEntity(e) &&
        !e.properties?.isAliasOf,
    );
    const entityIdMap = new Map<string, string>();
    for (const ent of graphNodes) {
      entityIdMap.set(ent.id, ent.id);
      if (ent.label) {
        entityIdMap.set(ent.label, ent.id);
        entityIdMap.set(ent.label.toLowerCase(), ent.id);
      }
    }
    const resolveEntityId = (idOrLabel: string): string => {
      return (
        entityIdMap.get(idOrLabel) ||
        entityIdMap.get(idOrLabel.toLowerCase()) ||
        idOrLabel
      );
    };

    const graphEdges = Array.from(graph.relationships.values()).map((r) => ({
      from: resolveEntityId(r.sourceEntityId),
      to: resolveEntityId(r.targetEntityId),
      weight: r.properties?.weight as number | undefined,
      label: r.label,
      directed: r.properties?.directed !== false,
    }));

    const rawResult = computeGraphLayout(
      graphNodes.map((n) => {
        const b = deriveEntityBounds(n);
        return {
          id: n.id,
          label: n.label ?? String(n.value ?? ""),
          width: b.width,
          height: b.height,
        };
      }),
      graphEdges,
      origin,
      graph.metadata?.focalEntityId as string | undefined,
    );

    // Graph Layout Persistence: preserve previously assigned node positions ONLY if all current graph nodes
    // were already placed AND their current bounding boxes do not collide at those previous coordinates.
    let canReusePreviousLayout =
      previousLayout !== undefined &&
      graphNodes.length > 0 &&
      graphNodes.every((n) => previousLayout.has(n.id));
    if (canReusePreviousLayout && previousLayout) {
      const prevBoxes: LayoutBounds[] = [];
      for (const n of graphNodes) {
        const pp = previousLayout.get(n.id)!;
        prevBoxes.push(deriveEntityBounds(n, pp));
      }
      for (let i = 0; i < prevBoxes.length && canReusePreviousLayout; i++) {
        for (let j = i + 1; j < prevBoxes.length; j++) {
          if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 16)) {
            canReusePreviousLayout = false;
            break;
          }
        }
      }
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const node of graphNodes) {
      const pos =
        (canReusePreviousLayout ? previousLayout!.get(node.id) : undefined) ??
        rawResult.positions.get(node.id) ??
        origin;
      const b = deriveEntityBounds(node, pos);
      positions.set(node.id, pos);
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + b.width);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + b.height);
    }

    // Ensure auxiliary entities also have positions without occluding graph nodes or each other
    let auxRowX = minX === Infinity ? origin.x : minX;
    const auxRowY = (maxY === -Infinity ? origin.y : maxY) + 48;
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const targetId = entity.properties?.targetEntityId as
          | string
          | undefined;
        const targetPos = targetId ? positions.get(targetId) : undefined;
        if (targetPos) {
          const tEnt = graphNodes.find((n) => n.id === targetId);
          const tBounds = tEnt
            ? deriveEntityBounds(tEnt, targetPos)
            : { ...targetPos, width: GRAPH_LAYOUT.NODE_DIAMETER, height: GRAPH_LAYOUT.NODE_DIAMETER };
          positions.set(entity.id, {
            x: tBounds.x + tBounds.width + 16,
            y: tBounds.y - 8,
          });
        } else {
          const isTable =
            entity.primitiveType === "Table" ||
            entity.primitiveType === "table" ||
            entity.id.includes("table");

          if (isTable) {
            const tableX = (maxX === -Infinity ? origin.x : maxX) + 80;
            const tableY = minY === Infinity ? origin.y : minY;
            const pos =
              (canReusePreviousLayout ? previousLayout?.get(entity.id) : undefined) ?? {
                x: tableX,
                y: tableY,
              };
            positions.set(entity.id, pos);
          } else {
            const b = deriveEntityBounds(entity);
            const pos =
              (canReusePreviousLayout ? previousLayout?.get(entity.id) : undefined) ?? {
                x: auxRowX,
                y: auxRowY,
              };
            positions.set(entity.id, pos);
            auxRowX = pos.x + b.width + 28;
          }
        }
      }
    }

    // Run universal collision resolution safety net on all entities in isGraph
    const graphCollisionBoxes: CollisionBox[] = [];
    for (const entity of entityList) {
      const pos = positions.get(entity.id);
      if (!pos) continue;
      const isAnn =
        entity.primitiveType === "Annotation" ||
        entity.primitiveType === "Callout";
      const b = deriveEntityBounds(entity, pos);
      graphCollisionBoxes.push({
        id: entity.id,
        x: pos.x,
        y: pos.y,
        width: b.width,
        height: b.height,
        fixed: !isAnn && canReusePreviousLayout,
        priority: isAnn ? 1 : 10,
      });
    }
    const resolvedGraphAll = resolveLayoutCollisions(graphCollisionBoxes, 20);
    for (const [id, pos] of resolvedGraphAll) {
      positions.set(id, pos);
    }

    minX = Infinity;
    maxX = -Infinity;
    minY = Infinity;
    maxY = -Infinity;
    for (const entity of entityList) {
      const pos = positions.get(entity.id);
      if (!pos) continue;
      const b = deriveEntityBounds(entity, pos);
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + b.width);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + b.height);
    }

    return {
      positions,
      bounds: {
        x: minX === Infinity ? origin.x : minX,
        y: minY === Infinity ? origin.y : minY,
        width: maxX === -Infinity ? 0 : maxX - minX,
        height: maxY === -Infinity ? 0 : maxY - minY,
      },
    };
  }

  // 6. Universal Swimlane / Sequence / Multi-Actor Interaction Layout
  const isSwimlaneOrSequence =
    explicitStrategy === "swimlane" ||
    explicitStrategy === "sequence" ||
    explicitStrategy === "interaction";

  const actorEntities = entityList.filter((e) => {
    const pType = e.primitiveType;
    if (
      pType === "Actor" ||
      pType === "Client" ||
      pType === "ClientNode" ||
      pType === "Server" ||
      pType === "ServerNode" ||
      pType === "Device" ||
      pType === "Worker"
    ) {
      return true;
    }
    const idOrLabel = (e.label || e.id).toLowerCase();
    return (
      idOrLabel.includes("client") ||
      idOrLabel.includes("server") ||
      idOrLabel.includes("sender") ||
      idOrLabel.includes("receiver")
    );
  });

  if (
    (isSwimlaneOrSequence || actorEntities.length >= 2) &&
    actorEntities.length >= 2
  ) {
    const maxActorWidth = Math.max(
      140,
      ...actorEntities.map((a) => deriveEntityBounds(a).width),
    );
    const actorSpacing = Math.max(420, maxActorWidth + 240);
    const actorPositions: LayoutPoint[] = [];

    for (let i = 0; i < actorEntities.length; i++) {
      const actor = actorEntities[i];
      const prevPos = previousLayout?.get(actor.id);
      const pos = prevPos ?? { x: origin.x + i * actorSpacing, y: origin.y };
      positions.set(actor.id, pos);
      actorPositions.push(pos);
    }

    const nonActorEntities = entityList.filter(
      (e) => !actorEntities.some((a) => a.id === e.id),
    );
    const actorBottomY =
      origin.y + Math.max(...actorEntities.map((a) => deriveEntityBounds(a).height)) + 48;
    let currentY = actorBottomY;

    for (const entity of nonActorEntities) {
      const prevPos = previousLayout?.get(entity.id);
      const b = deriveEntityBounds(entity);
      if (prevPos) {
        positions.set(entity.id, prevPos);
      } else {
        const spanCenterX =
          (actorPositions[0].x +
            actorPositions[actorPositions.length - 1].x +
            maxActorWidth) /
          2;
        positions.set(entity.id, { x: spanCenterX - b.width / 2, y: currentY });
        currentY += b.height + 28;
      }
    }

    const seqBoxes: CollisionBox[] = entityList
      .filter((e) => positions.has(e.id))
      .map((e) => {
        const p = positions.get(e.id)!;
        const b = deriveEntityBounds(e, p);
        const isActor = actorEntities.some((a) => a.id === e.id);
        return {
          id: e.id,
          x: p.x,
          y: p.y,
          width: b.width,
          height: b.height,
          fixed: isActor,
          priority: isActor ? 10 : 3,
        };
      });
    const resolvedSeq = resolveLayoutCollisions(seqBoxes, 24);
    for (const [id, rp] of resolvedSeq.entries()) {
      positions.set(id, rp);
    }

    const allSeqBounds = entityList
      .filter((e) => positions.has(e.id))
      .map((e) => deriveEntityBounds(e, positions.get(e.id)!));
    const seqTotalBounds = computeSceneBounds(allSeqBounds);

    return {
      positions,
      bounds: {
        x: seqTotalBounds.x,
        y: seqTotalBounds.y,
        width: Math.max(420, seqTotalBounds.width),
        height: Math.max(180, seqTotalBounds.height),
      },
    };
  }

  // 7. Universal Table / Memory / Record Stack Layout
  const isTableOrMemory =
    explicitStrategy === "table" ||
    explicitStrategy === "tabular" ||
    explicitStrategy === "memory" ||
    explicitStrategy === "matrix" ||
    entityList.some(
      (e) =>
        e.primitiveType === "Table" ||
        e.primitiveType === "MemoryBlock" ||
        e.primitiveType === "Record",
    );

  if (isTableOrMemory && entityList.length > 0) {
    const memoryBlocks = entityList.filter(
      (e) => e.primitiveType !== "Annotation" && e.primitiveType !== "Callout",
    );

    const isAllTables =
      memoryBlocks.length > 0 &&
      memoryBlocks.every((e) => e.primitiveType === "Table");

    if (isAllTables && memoryBlocks.length >= 2) {
      // Coherent Multi-Table Layout (Relational Queries, Matrix operations, Comparisons)
      // Identify output/result tables (target of relationships or labeled 'result'/'joined'/'output')
      const targetTableIds = new Set<string>();
      for (const rel of graph.relationships.values()) {
        targetTableIds.add(rel.targetEntityId);
      }

      const inputTables: SemanticEntity[] = [];
      const resultTables: SemanticEntity[] = [];

      for (const t of memoryBlocks) {
        const idLower = t.id.toLowerCase();
        const labelLower = (t.label || "").toLowerCase();
        const isDerived =
          targetTableIds.has(t.id) ||
          idLower.includes("result") ||
          idLower.includes("output") ||
          idLower.includes("joined") ||
          labelLower.includes("result") ||
          labelLower.includes("output") ||
          labelLower.includes("joined");

        if (isDerived && memoryBlocks.length > 1) {
          resultTables.push(t);
        } else {
          inputTables.push(t);
        }
      }

      const activeInputs = inputTables.length > 0 ? inputTables : memoryBlocks;
      const activeResults = inputTables.length > 0 ? resultTables : [];

      let currentX = origin.x;
      let maxRow1Height = 0;
      const tableBoundsMap = new Map<string, LayoutBounds>();

      // Layout input tables side by side
      for (const table of activeInputs) {
        const b = deriveEntityBounds(table);
        tableBoundsMap.set(table.id, b);
        const prevPos = previousLayout?.get(table.id);
        if (prevPos) {
          positions.set(table.id, prevPos);
          maxRow1Height = Math.max(maxRow1Height, b.height);
          currentX = Math.max(currentX, prevPos.x + b.width + 48);
        } else {
          positions.set(table.id, { x: currentX, y: origin.y });
          maxRow1Height = Math.max(maxRow1Height, b.height);
          currentX += b.width + 48;
        }
      }

      const row1Width = Math.max(160, currentX - origin.x - 48);

      // Layout result tables centered below input tables
      if (activeResults.length > 0) {
        const row2Y = origin.y + maxRow1Height + 56;
        let resX = origin.x;
        let maxRow2Height = 0;

        for (const resTable of activeResults) {
          const b = deriveEntityBounds(resTable);
          tableBoundsMap.set(resTable.id, b);
          const prevPos = previousLayout?.get(resTable.id);
          if (prevPos) {
            positions.set(resTable.id, prevPos);
            maxRow2Height = Math.max(maxRow2Height, b.height);
          } else {
            const centeredX = Math.max(
              origin.x,
              origin.x + (row1Width - b.width) / 2,
            );
            const posX = activeResults.length === 1 ? centeredX : resX;
            positions.set(resTable.id, { x: posX, y: row2Y });
            resX += b.width + 48;
            maxRow2Height = Math.max(maxRow2Height, b.height);
          }
        }
      }

      // Position annotations relative to their target table
      const annotations = entityList.filter(
        (e) =>
          e.primitiveType === "Annotation" || e.primitiveType === "Callout",
      );
      for (const ann of annotations) {
        const prevPos = previousLayout?.get(ann.id);
        if (prevPos) {
          positions.set(ann.id, prevPos);
        } else {
          const targetId = ann.properties?.targetEntityId as string | undefined;
          const targetPos = targetId ? positions.get(targetId) : null;
          const targetBounds = targetId ? tableBoundsMap.get(targetId) : null;
          if (targetPos && targetBounds) {
            positions.set(ann.id, {
              x: targetPos.x + targetBounds.width + 24,
              y: targetPos.y + 10,
            });
          } else {
            positions.set(ann.id, {
              x: origin.x + Math.max(row1Width, 300) + 40,
              y: origin.y + 10,
            });
          }
        }
      }

      let maxX = origin.x;
      let maxY = origin.y;
      for (const [id, pos] of positions.entries()) {
        const b = tableBoundsMap.get(id) ?? { width: 140, height: 70 };
        maxX = Math.max(maxX, pos.x + b.width);
        maxY = Math.max(maxY, pos.y + b.height);
      }

      return {
        positions,
        bounds: {
          x: origin.x,
          y: origin.y,
          width: Math.max(160, maxX - origin.x),
          height: Math.max(80, maxY - origin.y),
        },
      };
    }

    // Default vertical stack layout for MemoryBlocks, single tables, or records
    let currentY = origin.y;
    let maxW = 160;

    for (const block of memoryBlocks) {
      const b = deriveEntityBounds(block);
      maxW = Math.max(maxW, b.width);
      const prevPos = previousLayout?.get(block.id);
      if (prevPos) {
        positions.set(block.id, prevPos);
      } else {
        positions.set(block.id, { x: origin.x, y: currentY });
        currentY += b.height + 24;
      }
    }

    const annotations = entityList.filter(
      (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
    );
    for (const ann of annotations) {
      const prevPos = previousLayout?.get(ann.id);
      if (prevPos) {
        positions.set(ann.id, prevPos);
      } else {
        positions.set(ann.id, { x: origin.x + maxW + 40, y: origin.y + 10 });
      }
    }

    return {
      positions,
      bounds: {
        x: origin.x,
        y: origin.y,
        width: maxW + (annotations.length > 0 ? 240 : 0),
        height: Math.max(80, currentY - origin.y),
      },
    };
  }

  // 8. Universal Generic Concept Layout (Flow, Pipeline, Cycle, Grid, or Multi-Rank DAG)
  // Handles completely arbitrary subjects (e.g. Rainbow, Photosynthesis, Refrigerator, HTTP, SQL, etc.)
  const annotations = entityList.filter(
    (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
  );
  const primaryEntities = entityList.filter(
    (e) => e.primitiveType !== "Annotation" && e.primitiveType !== "Callout",
  );
  const activeEntities =
    primaryEntities.length > 0 ? primaryEntities : entityList;

  // Normalized entity lookup for robust relationship endpoint matching
  const entityIdMap = new Map<string, string>(); // alias/label/normalized -> canonical entity id
  for (const ent of activeEntities) {
    entityIdMap.set(ent.id, ent.id);
    entityIdMap.set(ent.id.toLowerCase(), ent.id);
    if (ent.label) {
      entityIdMap.set(ent.label.trim().toLowerCase(), ent.id);
    }
    const rawId = ent.properties?.rawId as string | undefined;
    if (rawId) {
      entityIdMap.set(rawId.toLowerCase(), ent.id);
    }
  }

  const resolveEntityId = (idOrLabel: string): string => {
    return (
      entityIdMap.get(idOrLabel) ||
      entityIdMap.get(idOrLabel.toLowerCase()) ||
      idOrLabel
    );
  };

  const inDegrees = new Map<string, number>();
  const outDegrees = new Map<string, number>();

  for (const entity of activeEntities) {
    inDegrees.set(entity.id, 0);
    outDegrees.set(entity.id, 0);
  }

  for (const rel of graph.relationships.values()) {
    const src = resolveEntityId(rel.sourceEntityId);
    const tgt = resolveEntityId(rel.targetEntityId);
    if (inDegrees.has(tgt) && outDegrees.has(src)) {
      inDegrees.set(tgt, (inDegrees.get(tgt) ?? 0) + 1);
      outDegrees.set(src, (outDegrees.get(src) ?? 0) + 1);
    }
  }

  // Generalized cycle detection via 3-color DFS on activeEntities (supports cycles of any size,
  // including graphs with external trigger/source nodes like Sunlight or auxiliary sinks)
  const dirAdj = new Map<string, string[]>();
  for (const e of activeEntities) {
    dirAdj.set(e.id, []);
  }
  for (const rel of graph.relationships.values()) {
    const src = resolveEntityId(rel.sourceEntityId);
    const tgt = resolveEntityId(rel.targetEntityId);
    if (dirAdj.has(src) && dirAdj.has(tgt) && src !== tgt) {
      const list = dirAdj.get(src)!;
      if (!list.includes(tgt)) list.push(tgt);
    }
  }

  let hasDirectedCycle = false;
  const dfsColor = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  for (const e of activeEntities) dfsColor.set(e.id, 0);
  const dfsVisit = (u: string): void => {
    dfsColor.set(u, 1);
    for (const v of dirAdj.get(u) || []) {
      const col = dfsColor.get(v) ?? 0;
      if (col === 1) {
        hasDirectedCycle = true;
      } else if (col === 0) {
        dfsVisit(v);
      }
    }
    dfsColor.set(u, 2);
  };
  for (const e of activeEntities) {
    if (dfsColor.get(e.id) === 0) {
      dfsVisit(e.id);
    }
  }

  // Identify cycle participants (nodes with both in>0 and out>0 or inside a back-edge loop)
  // so a multi-stage feedforward pipeline with a single feedback loop edge is NOT flattened into a circle.
  const cycleCoreNodes = activeEntities.filter(
    (e) => (inDegrees.get(e.id) ?? 0) >= 1 && (outDegrees.get(e.id) ?? 0) >= 1,
  );
  const allNodesAreCycleParticipants =
    activeEntities.length >= 3 &&
    Array.from(inDegrees.values()).every((d) => d >= 1) &&
    Array.from(outDegrees.values()).every((d) => d >= 1);
  const explicitPipelineOrDag =
    explicitStrategy === "pipeline" ||
    explicitStrategy === "dag" ||
    explicitStrategy === "flow" ||
    conceptType === "pipeline" ||
    conceptType === "ProcessPipeline" ||
    conceptType === "dag" ||
    conceptType === "flow" ||
    (typeof conceptType === "string" &&
      conceptType.toLowerCase().includes("pipeline"));

  const isMostlyCyclic =
    !explicitPipelineOrDag &&
    (allNodesAreCycleParticipants ||
      (hasDirectedCycle &&
        cycleCoreNodes.length >= 3 &&
        cycleCoreNodes.length / activeEntities.length >= 0.6));

  const isLoop =
    explicitStrategy === "cycle" ||
    conceptType === "cycle" ||
    isMostlyCyclic;

  if (isLoop) {
    // Partition cycle ring nodes vs external source/trigger nodes (in=0) vs sink nodes (out=0)
    const externalSources = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) === 0 && (outDegrees.get(e.id) ?? 0) > 0,
    );
    const externalSinks = activeEntities.filter(
      (e) => (outDegrees.get(e.id) ?? 0) === 0 && (inDegrees.get(e.id) ?? 0) > 0,
    );
    const isolatedExtras = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) === 0 && (outDegrees.get(e.id) ?? 0) === 0,
    );

    const ringSet = activeEntities.filter(
      (e) =>
        !externalSources.includes(e) &&
        !externalSinks.includes(e) &&
        !isolatedExtras.includes(e),
    );
    const unorderedRing = ringSet.length >= 3 ? ringSet : activeEntities;

    // Order ring nodes sequentially along directed edges so consecutive cycle stages sit side-by-side clockwise
    const ringIdSet = new Set(unorderedRing.map((e) => e.id));
    const orderedRing: SemanticEntity[] = [];
    const ringVisited = new Set<string>();
    const entityById = new Map(unorderedRing.map((e) => [e.id, e]));

    const dfsOrder = (currId: string) => {
      if (ringVisited.has(currId)) return;
      ringVisited.add(currId);
      const ent = entityById.get(currId);
      if (ent) orderedRing.push(ent);
      for (const nxt of dirAdj.get(currId) || []) {
        if (ringIdSet.has(nxt) && !ringVisited.has(nxt)) {
          dfsOrder(nxt);
        }
      }
    };
    if (unorderedRing.length > 0) {
      dfsOrder(unorderedRing[0].id);
      for (const e of unorderedRing) {
        if (!ringVisited.has(e.id)) {
          dfsOrder(e.id);
        }
      }
    }

    // Only reuse previous ring positions if EVERY ring/external node was already placed without collisions
    let canReuseRing =
      previousLayout !== undefined &&
      activeEntities.length > 0 &&
      activeEntities.every((e) => previousLayout.has(e.id));
    if (canReuseRing && previousLayout) {
      const prevBoxes = activeEntities.map((e) =>
        deriveEntityBounds(e, previousLayout.get(e.id)!),
      );
      for (let i = 0; i < prevBoxes.length && canReuseRing; i++) {
        for (let j = i + 1; j < prevBoxes.length; j++) {
          if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 16)) {
            canReuseRing = false;
            break;
          }
        }
      }
    }

    // Dynamically size ring radius from circumference needed by all node bounding boxes + edge spacing
    const totalSpan = orderedRing.reduce((sum, e) => {
      const b = deriveEntityBounds(e);
      return sum + Math.max(b.width, b.height) + 64;
    }, 0);
    const radius = Math.max(210, Math.round(totalSpan / (2 * Math.PI)));
    const ringPadding = externalSources.length > 0 ? 150 : 60;
    const cx = origin.x + radius + ringPadding;
    const cy = origin.y + radius + 90;
    const n = orderedRing.length;
    const nodeAngles = new Map<string, number>();

    for (let i = 0; i < n; i++) {
      const ent = orderedRing[i];
      const angle = (2 * Math.PI * i) / n - Math.PI / 2;
      nodeAngles.set(ent.id, angle);
      if (canReuseRing && previousLayout?.has(ent.id)) {
        positions.set(ent.id, previousLayout.get(ent.id)!);
      } else {
        const b = deriveEntityBounds(ent);
        const x = Math.round(cx + radius * Math.cos(angle) - b.width / 2);
        const y = Math.round(cy + radius * Math.sin(angle) - b.height / 2);
        positions.set(ent.id, { x, y });
      }
    }

    // Position external sources (e.g. Sunlight) outside the ring near their primary target
    for (let sIdx = 0; sIdx < externalSources.length; sIdx++) {
      const src = externalSources[sIdx];
      const targets = dirAdj.get(src.id) || [];
      const targetAngle =
        (targets[0] ? nodeAngles.get(targets[0]) : undefined) ??
        -Math.PI * 0.75 + sIdx * 0.4;
      const b = deriveEntityBounds(src);
      const extRadius = radius + 165;
      const x = Math.round(cx + extRadius * Math.cos(targetAngle) - b.width / 2);
      const y = Math.round(cy + extRadius * Math.sin(targetAngle) - b.height / 2);
      positions.set(
        src.id,
        canReuseRing && previousLayout?.has(src.id)
          ? previousLayout.get(src.id)!
          : { x, y },
      );
    }

    // Position external sinks outside the ring near their feeder
    for (let kIdx = 0; kIdx < externalSinks.length; kIdx++) {
      const snk = externalSinks[kIdx];
      let feederId: string | undefined;
      for (const rel of graph.relationships.values()) {
        if (resolveEntityId(rel.targetEntityId) === snk.id) {
          feederId = resolveEntityId(rel.sourceEntityId);
          break;
        }
      }
      const feederAngle =
        (feederId ? nodeAngles.get(feederId) : undefined) ??
        Math.PI * 0.25 + kIdx * 0.4;
      const b = deriveEntityBounds(snk);
      const extRadius = radius + 165;
      const x = Math.round(cx + extRadius * Math.cos(feederAngle) - b.width / 2);
      const y = Math.round(cy + extRadius * Math.sin(feederAngle) - b.height / 2);
      positions.set(
        snk.id,
        canReuseRing && previousLayout?.has(snk.id)
          ? previousLayout.get(snk.id)!
          : { x, y },
      );
    }

    // Position isolated extras cleanly along the right margin outside the ring
    let extraY = cy - radius;
    for (const ext of isolatedExtras) {
      const b = deriveEntityBounds(ext);
      positions.set(
        ext.id,
        canReuseRing && previousLayout?.has(ext.id)
          ? previousLayout.get(ext.id)!
          : {
              x: Math.round(cx + radius + 160),
              y: extraY,
            },
      );
      extraY += b.height + 28;
    }

    // Guarantee zero AABB overlap among cycle ring/external cards of arbitrary dimensions
    const ringCollisionBoxes: CollisionBox[] = [];
    for (const ent of [
      ...orderedRing,
      ...externalSources,
      ...externalSinks,
      ...isolatedExtras,
    ]) {
      const p = positions.get(ent.id);
      if (!p) continue;
      const b = deriveEntityBounds(ent, p);
      ringCollisionBoxes.push({
        id: ent.id,
        x: p.x,
        y: p.y,
        width: b.width,
        height: b.height,
        fixed: false,
        priority: 5,
      });
    }
    const resolvedRing = resolveLayoutCollisions(ringCollisionBoxes, 28);
    for (const [id, rp] of resolvedRing.entries()) {
      positions.set(id, rp);
    }
  } else {
    // Multi-Rank DAG / Pipeline Layout (supports both acyclic DAGs and pipelines with feedback back-edges)
    const isLegendLikeBox = (e: SemanticEntity): boolean => {
      const role = (e.semanticRole || "").toLowerCase();
      const s = `${e.id} ${e.label || ""}`.toLowerCase();
      return (
        role === "legend" ||
        role === "summary" ||
        role === "complexity" ||
        /^(?:legend|key|complexity|summary|note)[-_]?/i.test(e.id) ||
        /\b(?:legend|color key|arrows\s*=)\b/i.test(s)
      );
    };

    const isSummaryBannerBox = (e: SemanticEntity): boolean => {
      const role = (e.semanticRole || "").toLowerCase();
      const s = `${e.id} ${e.label || ""}`.toLowerCase();
      return (
        role === "summary" ||
        role === "overview" ||
        role === "banner" ||
        /^(?:end[-_ ]to[-_ ]end|overview|flow[-_ ]summary|summary[-_ ]banner)/i.test(
          s.trim(),
        ) ||
        /\bend-to-end flow\b/i.test(s)
      );
    };

    const connectedEntities = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) > 0 || (outDegrees.get(e.id) ?? 0) > 0,
    );
    const disconnectedEntities = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) === 0 && (outDegrees.get(e.id) ?? 0) === 0,
    );

    const hasConnectedDag =
      connectedEntities.length >= 3 && disconnectedEntities.length > 0;
    const dagEntities = hasConnectedDag ? connectedEntities : activeEntities;
    const summaryBannerBoxes = hasConnectedDag
      ? disconnectedEntities.filter(isSummaryBannerBox)
      : [];
    const legendSideBoxes = hasConnectedDag
      ? disconnectedEntities.filter(
          (e) => !isSummaryBannerBox(e) && isLegendLikeBox(e),
        )
      : [];
    const tierHeaderBoxes = hasConnectedDag
      ? disconnectedEntities.filter(
          (e) => !isSummaryBannerBox(e) && !isLegendLikeBox(e),
        )
      : [];

    // Identify cycle back-edges via DFS so feedback edges don't distort rank layering
    const dagEntityIds = new Set(dagEntities.map((e) => e.id));
    const backEdges = new Set<string>();
    const rankDfsColor = new Map<string, 0 | 1 | 2>();
    for (const e of dagEntities) rankDfsColor.set(e.id, 0);
    const markBackEdges = (u: string) => {
      rankDfsColor.set(u, 1);
      for (const v of dirAdj.get(u) || []) {
        if (!dagEntityIds.has(v)) continue;
        const c = rankDfsColor.get(v) ?? 0;
        if (c === 1) {
          backEdges.add(`${u}->${v}`);
        } else if (c === 0) {
          markBackEdges(v);
        }
      }
      rankDfsColor.set(u, 2);
    };
    for (const e of dagEntities) {
      if ((inDegrees.get(e.id) ?? 0) === 0 && rankDfsColor.get(e.id) === 0) {
        markBackEdges(e.id);
      }
    }
    for (const e of dagEntities) {
      if (rankDfsColor.get(e.id) === 0) {
        markBackEdges(e.id);
      }
    }

    const dagInDegrees = new Map<string, number>();
    for (const e of dagEntities) dagInDegrees.set(e.id, 0);
    for (const rel of graph.relationships.values()) {
      const src = resolveEntityId(rel.sourceEntityId);
      const tgt = resolveEntityId(rel.targetEntityId);
      if (
        dagEntityIds.has(src) &&
        dagEntityIds.has(tgt) &&
        src !== tgt &&
        !backEdges.has(`${src}->${tgt}`)
      ) {
        dagInDegrees.set(tgt, (dagInDegrees.get(tgt) ?? 0) + 1);
      }
    }

    const ranks = new Map<string, number>();
    for (const entity of dagEntities) {
      if ((dagInDegrees.get(entity.id) ?? 0) === 0) {
        ranks.set(entity.id, 0);
      }
    }

    // Propagate ranks along forward (non-back-edge) relationships
    for (let iter = 0; iter < dagEntities.length; iter++) {
      let changed = false;
      for (const rel of graph.relationships.values()) {
        const src = resolveEntityId(rel.sourceEntityId);
        const tgt = resolveEntityId(rel.targetEntityId);
        if (backEdges.has(`${src}->${tgt}`)) continue;
        const srcRank = ranks.get(src);
        if (srcRank != null && dagInDegrees.has(tgt)) {
          const currTargetRank = ranks.get(tgt) ?? 0;
          if (srcRank + 1 > currTargetRank) {
            ranks.set(tgt, srcRank + 1);
            changed = true;
          }
        }
      }
      if (!changed) break;
    }

    // Fallback: any entity with unset rank defaults to 0
    for (const entity of dagEntities) {
      if (!ranks.has(entity.id)) {
        ranks.set(entity.id, 0);
      }
    }

    const dagRankCount = new Set(ranks.values()).size;
    const isAcyclicMultiLayerDag =
      !hasDirectedCycle &&
      Array.from(graph.relationships.values()).length > 0 &&
      dagRankCount >= 2;

    const relCount = Array.from(graph.relationships.values()).length;
    const n = dagEntities.length;
    const isDense = n >= 3 && relCount >= n;
    const edgePairs = new Set<string>();
    let bidirCount = 0;
    for (const rel of graph.relationships.values()) {
      const src = resolveEntityId(rel.sourceEntityId);
      const tgt = resolveEntityId(rel.targetEntityId);
      const fwd = `${src}→${tgt}`;
      const rev = `${tgt}→${src}`;
      if (edgePairs.has(rev)) {
        bidirCount++;
      }
      edgePairs.add(fwd);
    }
    const hasManyBidirEdges = bidirCount >= Math.ceil(n / 2);

    const isPipelineOrDag =
      explicitStrategy === "dag" ||
      explicitStrategy === "flow" ||
      explicitStrategy === "pipeline" ||
      conceptType === "pipeline" ||
      conceptType === "ProcessPipeline" ||
      conceptType === "dag" ||
      conceptType === "flow" ||
      isAcyclicMultiLayerDag ||
      dagRankCount >= 3 ||
      (typeof conceptType === "string" &&
        conceptType.toLowerCase().includes("pipeline"));

    // Only use circular network layout for dense undirected/bidirectional graphs, NEVER for multi-layer DAGs/pipelines
    const useNetworkLayout =
      (isDense || hasManyBidirEdges) &&
      !isPipelineOrDag &&
      !isAcyclicMultiLayerDag &&
      explicitStrategy !== "pipeline" &&
      explicitStrategy !== "sequence" &&
      explicitStrategy !== "swimlane" &&
      explicitStrategy !== "interaction" &&
      graph.metadata?.readingDirection !== "top_to_bottom";

    if (useNetworkLayout) {
      const graphNodeInputs: GraphNodeInput[] = dagEntities.map((e) => {
        const b = deriveEntityBounds(e);
        return {
          id: e.id,
          label: e.label || String(e.value ?? e.id),
          width: b.width,
          height: b.height,
        };
      });
      const graphEdgeInputs: GraphEdgeInput[] = Array.from(
        graph.relationships.values(),
      ).map((r) => ({
        from: resolveEntityId(r.sourceEntityId),
        to: resolveEntityId(r.targetEntityId),
        weight: r.properties?.weight as number | undefined,
        label: r.label,
        directed: r.properties?.directed !== false,
      }));

      const networkLayout = computeGraphLayout(
        graphNodeInputs,
        graphEdgeInputs,
        origin,
        graph.metadata?.focalEntityId as string | undefined,
      );

      let canReuseNet =
        previousLayout !== undefined &&
        dagEntities.every((e) => previousLayout.has(e.id));
      if (canReuseNet && previousLayout) {
        const prevBoxes = dagEntities.map((e) =>
          deriveEntityBounds(e, previousLayout.get(e.id)!),
        );
        for (let i = 0; i < prevBoxes.length && canReuseNet; i++) {
          for (let j = i + 1; j < prevBoxes.length; j++) {
            if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 16)) {
              canReuseNet = false;
              break;
            }
          }
        }
      }

      for (const entity of dagEntities) {
        const pos =
          (canReuseNet ? previousLayout!.get(entity.id) : undefined) ??
          networkLayout.positions.get(entity.id);
        if (pos) {
          positions.set(entity.id, pos);
        }
      }
    } else {
      // Group connected entities by rank
      const rankGroups = new Map<number, SemanticEntity[]>();
      for (const entity of dagEntities) {
        const rank = ranks.get(entity.id) ?? 0;
        const group = rankGroups.get(rank) ?? [];
        group.push(entity);
        rankGroups.set(rank, group);
      }

      const distinctRanks = Array.from(rankGroups.keys()).sort((a, b) => a - b);
      const allAtRankZero = distinctRanks.length === 1 && distinctRanks[0] === 0;

      // Multi-Pass Barycenter + Adjacent-Swap Crossing Minimization
      // Uses previousLayout only as a deterministic tie-breaker to preserve relative order stability.
      const undirectedNbrs = new Map<string, string[]>();
      for (const ent of dagEntities) undirectedNbrs.set(ent.id, []);
      for (const rel of graph.relationships.values()) {
        const s = resolveEntityId(rel.sourceEntityId);
        const t = resolveEntityId(rel.targetEntityId);
        if (undirectedNbrs.has(s) && undirectedNbrs.has(t) && s !== t) {
          undirectedNbrs.get(s)!.push(t);
          undirectedNbrs.get(t)!.push(s);
        }
      }

      const sortRankByNbrs = (currRankIdx: number, refRankIdx: number) => {
        const refList = rankGroups.get(refRankIdx) ?? [];
        const currList = rankGroups.get(currRankIdx) ?? [];
        if (refList.length === 0 || currList.length <= 1) return;
        const refPos = new Map<string, number>();
        refList.forEach((e, idx) => refPos.set(e.id, idx));
        const bary = new Map<string, number>();
        currList.forEach((e, origIdx) => {
          const matches = (undirectedNbrs.get(e.id) ?? []).filter((id) =>
            refPos.has(id),
          );
          if (matches.length > 0) {
            bary.set(
              e.id,
              matches.reduce((s, id) => s + refPos.get(id)!, 0) /
                matches.length,
            );
          } else {
            bary.set(e.id, origIdx);
          }
        });
        currList.sort((a, b) => {
          const diff = bary.get(a.id)! - bary.get(b.id)!;
          if (Math.abs(diff) > 1e-6) return diff;
          const prevA = previousLayout?.get(a.id);
          const prevB = previousLayout?.get(b.id);
          if (prevA && prevB) {
            return prevA.y - prevB.y || prevA.x - prevB.x;
          }
          return 0;
        });
      };

      for (let sweep = 0; sweep < 5; sweep++) {
        for (let i = 1; i < distinctRanks.length; i++) {
          sortRankByNbrs(distinctRanks[i], distinctRanks[i - 1]);
        }
        for (let i = distinctRanks.length - 2; i >= 0; i--) {
          sortRankByNbrs(distinctRanks[i], distinctRanks[i + 1]);
        }
      }

      // Adjacent-pair crossing reduction pass within each rank
      const countCrossingsBetween = (
        listA: SemanticEntity[],
        listB: SemanticEntity[],
      ): number => {
        const posA = new Map<string, number>();
        const posB = new Map<string, number>();
        listA.forEach((e, i) => posA.set(e.id, i));
        listB.forEach((e, i) => posB.set(e.id, i));
        const pairEdges: Array<[number, number]> = [];
        for (const eA of listA) {
          const idxA = posA.get(eA.id)!;
          for (const nbr of undirectedNbrs.get(eA.id) || []) {
            const idxB = posB.get(nbr);
            if (idxB !== undefined) {
              pairEdges.push([idxA, idxB]);
            }
          }
        }
        let crossings = 0;
        for (let i = 0; i < pairEdges.length; i++) {
          for (let j = i + 1; j < pairEdges.length; j++) {
            const [a1, b1] = pairEdges[i];
            const [a2, b2] = pairEdges[j];
            if ((a1 < a2 && b1 > b2) || (a1 > a2 && b1 < b2)) {
              crossings++;
            }
          }
        }
        return crossings;
      };

      for (let rIdx = 0; rIdx < distinctRanks.length; rIdx++) {
        const currList = rankGroups.get(distinctRanks[rIdx]) ?? [];
        if (currList.length <= 1) continue;
        const prevList =
          rIdx > 0 ? rankGroups.get(distinctRanks[rIdx - 1]) ?? [] : [];
        const nextList =
          rIdx < distinctRanks.length - 1
            ? rankGroups.get(distinctRanks[rIdx + 1]) ?? []
            : [];
        for (let pass = 0; pass < currList.length; pass++) {
          let swapped = false;
          for (let k = 0; k < currList.length - 1; k++) {
            const before =
              (prevList.length > 0 ? countCrossingsBetween(prevList, currList) : 0) +
              (nextList.length > 0 ? countCrossingsBetween(currList, nextList) : 0);
            const tmp = currList[k];
            currList[k] = currList[k + 1];
            currList[k + 1] = tmp;
            const after =
              (prevList.length > 0 ? countCrossingsBetween(prevList, currList) : 0) +
              (nextList.length > 0 ? countCrossingsBetween(currList, nextList) : 0);
            if (after < before) {
              swapped = true;
            } else {
              currList[k + 1] = currList[k];
              currList[k] = tmp;
            }
          }
          if (!swapped) break;
        }
      }

      // Check whether ALL primary DAG entities already have collision-free previous positions
      // AND belong to the exact same entity set & rank count (no newly added nodes or rank shifts)
      let canReuseAllDagPositions =
        previousLayout !== undefined &&
        dagEntities.length > 0 &&
        dagEntities.every((e) => previousLayout.has(e.id));

      if (canReuseAllDagPositions && previousLayout) {
        // Also ensure no entity from previousLayout was removed and current entities don't collide
        const prevBoxes: LayoutBounds[] = [];
        for (const ent of dagEntities) {
          const pp = previousLayout.get(ent.id)!;
          prevBoxes.push(deriveEntityBounds(ent, pp));
        }
        for (let i = 0; i < prevBoxes.length && canReuseAllDagPositions; i++) {
          for (let j = i + 1; j < prevBoxes.length; j++) {
            if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 20)) {
              canReuseAllDagPositions = false;
              break;
            }
          }
        }
        // Check if previousLayout still respects current rank progression direction
        if (canReuseAllDagPositions && distinctRanks.length >= 2) {
          for (const rel of graph.relationships.values()) {
            const src = resolveEntityId(rel.sourceEntityId);
            const tgt = resolveEntityId(rel.targetEntityId);
            if (backEdges.has(`${src}->${tgt}`)) continue;
            const rSrc = ranks.get(src);
            const rTgt = ranks.get(tgt);
            if (rSrc !== undefined && rTgt !== undefined && rSrc < rTgt) {
              const pS = previousLayout.get(src);
              const pT = previousLayout.get(tgt);
              if (pS && pT) {
                const sBounds = deriveEntityBounds(
                  dagEntities.find((e) => e.id === src)!,
                  pS,
                );
                const tBounds = deriveEntityBounds(
                  dagEntities.find((e) => e.id === tgt)!,
                  pT,
                );
                // If an earlier step placed them on the wrong side or too close (<24px), force clean relayout
                if (
                  pT.x < pS.x + sBounds.width * 0.5 &&
                  pT.y < pS.y + sBounds.height * 0.5
                ) {
                  canReuseAllDagPositions = false;
                  break;
                }
                if (checkAABBCollision(sBounds, tBounds, 24)) {
                  canReuseAllDagPositions = false;
                  break;
                }
              }
            }
          }
        }
      }

      if (canReuseAllDagPositions && previousLayout) {
        for (const ent of dagEntities) {
          positions.set(ent.id, previousLayout.get(ent.id)!);
        }
        for (const hdr of [...tierHeaderBoxes, ...summaryBannerBoxes, ...legendSideBoxes]) {
          if (previousLayout.has(hdr.id)) {
            positions.set(hdr.id, previousLayout.get(hdr.id)!);
          }
        }
      } else if (allAtRankZero && dagEntities.length > 4) {
        // Balanced 2D Grid Layout adapts columns to available canvas aspect ratio
        const targetCols = Math.max(
          2,
          Math.min(
            5,
            usableRegion.aspectRatio >= 1.35
              ? Math.ceil(Math.sqrt(dagEntities.length * 1.4))
              : Math.ceil(Math.sqrt(dagEntities.length)),
          ),
        );
        const cellGapX = Math.max(44, Math.round(usableRegion.usableWidth * 0.035));
        const cellGapY = Math.max(36, Math.round(usableRegion.usableHeight * 0.045));

        const colWidths: number[] = new Array(targetCols).fill(120);
        const rowHeights: number[] = [];

        for (let i = 0; i < dagEntities.length; i++) {
          const col = i % targetCols;
          const row = Math.floor(i / targetCols);
          const b = deriveEntityBounds(dagEntities[i]);
          colWidths[col] = Math.max(colWidths[col], b.width);
          rowHeights[row] = Math.max(rowHeights[row] ?? 0, b.height);
        }

        const bannerOffsetY =
          summaryBannerBoxes.length > 0
            ? summaryBannerBoxes.reduce(
                (acc, bEnt) => acc + deriveEntityBounds(bEnt).height + 24,
                0,
              )
            : 0;

        for (let i = 0; i < dagEntities.length; i++) {
          const ent = dagEntities[i];
          const col = i % targetCols;
          const row = Math.floor(i / targetCols);
          let x = origin.x;
          for (let c = 0; c < col; c++) {
            x += colWidths[c] + cellGapX;
          }
          let y = origin.y + bannerOffsetY;
          for (let r = 0; r < row; r++) {
            y += rowHeights[r] + cellGapY;
          }
          positions.set(ent.id, { x, y });
        }
      } else {
        // Analyze corridor edge density and inter-rank label widths for Dynamic Spacing Engine
        let maxCorridorEdges = 0;
        const corridorCounts = new Map<string, number>();
        let maxInterRankLabelWidth = 0;
        for (const rel of graph.relationships.values()) {
          const src = resolveEntityId(rel.sourceEntityId);
          const tgt = resolveEntityId(rel.targetEntityId);
          const rSrc = ranks.get(src);
          const rTgt = ranks.get(tgt);
          if (rSrc !== undefined && rTgt !== undefined && rSrc !== rTgt) {
            const key = `${Math.min(rSrc, rTgt)}-${Math.max(rSrc, rTgt)}`;
            const cnt = (corridorCounts.get(key) ?? 0) + 1;
            corridorCounts.set(key, cnt);
            maxCorridorEdges = Math.max(maxCorridorEdges, cnt);
            const lbl =
              rel.label || (rel.properties?.label as string | undefined) || "";
            if (lbl) {
              maxInterRankLabelWidth = Math.max(
                maxInterRankLabelWidth,
                Math.min(180, lbl.length * 7.5 + 32),
              );
            }
          }
        }

        const isVerticalSingleChain =
          distinctRanks.length >= 5 &&
          Array.from(rankGroups.values()).every((g) => g.length <= 1);
        const explicitVerticalOnly =
          explicitStrategy === "interaction" ||
          explicitStrategy === "swimlane" ||
          explicitStrategy === "memory";

        const maxNodesInAnyRank = Math.max(
          ...Array.from(rankGroups.values()).map((g) => g.length),
          1,
        );

        // Adaptive canvas orientation: landscape viewports prefer left_to_right layered progression
        // unless explicit vertical interaction/memory or strongly portrait viewport with manageable ranks
        const preferVertical =
          !isVerticalSingleChain &&
          (explicitVerticalOnly ||
            (graph.metadata?.readingDirection === "top_to_bottom" &&
              usableRegion.aspectRatio < 1.05 &&
              maxCorridorEdges < 4));

        const bannerAllowanceY =
          summaryBannerBoxes.length > 0
            ? summaryBannerBoxes.reduce(
                (acc, bEnt) => acc + deriveEntityBounds(bEnt).height + 32,
                0,
              )
            : 0;
        const tierHeaderAllowance = tierHeaderBoxes.length > 0 ? 64 : 0;

        if (preferVertical) {
          // Multi-Rank DAG Vertical Progression (Top to Bottom) with dedicated left header gutter
          const maxHeaderW =
            tierHeaderBoxes.length > 0
              ? Math.max(...tierHeaderBoxes.map((h) => deriveEntityBounds(h).width), 130) + 36
              : 0;
          const dagStartX = origin.x + maxHeaderW;
          let currentY = origin.y + bannerAllowanceY;

          const rowGap = Math.max(
            84,
            Math.min(
              180,
              Math.max(
                maxCorridorEdges * 18 + 48,
                maxInterRankLabelWidth > 0 ? Math.round(maxInterRankLabelWidth * 0.45 + 64) : 84,
              ),
            ),
          );
          const colGap = Math.max(
            56,
            Math.min(
              120,
              Math.round((usableRegion.usableWidth - maxHeaderW) / Math.max(maxNodesInAnyRank, 2) * 0.3),
            ),
          );

          const rankWidths = new Map<number, number>();
          const rankMaxHeights = new Map<number, number>();

          for (const [rank, ents] of rankGroups.entries()) {
            let maxH = 50;
            let totalW = 0;
            for (let i = 0; i < ents.length; i++) {
              const b = deriveEntityBounds(ents[i]);
              maxH = Math.max(maxH, b.height);
              totalW += b.width + (i > 0 ? colGap : 0);
            }
            rankMaxHeights.set(rank, maxH);
            rankWidths.set(rank, totalW);
          }

          const maxOverallWidth = Math.max(...Array.from(rankWidths.values()), 160);
          const targetAreaW = Math.max(maxOverallWidth, usableRegion.usableWidth - maxHeaderW - 40);
          const centerX = dagStartX + targetAreaW / 2;

          for (let rIdx = 0; rIdx < distinctRanks.length; rIdx++) {
            const rank = distinctRanks[rIdx];
            const ents = rankGroups.get(rank) ?? [];
            const rowH = rankMaxHeights.get(rank) ?? 60;
            const totalW = rankWidths.get(rank) ?? 140;
            let currentX = Math.max(dagStartX, centerX - totalW / 2);

            for (const ent of ents) {
              const b = deriveEntityBounds(ent);
              const nodeY = currentY + Math.round((rowH - b.height) / 2);
              positions.set(ent.id, { x: Math.round(currentX), y: Math.round(nodeY) });
              currentX += b.width + colGap;
            }

            // Place matching disconnected tier header cleanly in left gutter (zero node overlap)
            if (rIdx < tierHeaderBoxes.length) {
              const hdr = tierHeaderBoxes[rIdx];
              const hb = deriveEntityBounds(hdr);
              positions.set(hdr.id, {
                x: origin.x,
                y: Math.round(currentY + (rowH - hb.height) / 2),
              });
            }

            currentY += rowH + rowGap;
          }
        } else {
          // Adaptive Multi-Rank DAG / Layered Network (Left to Right)
          const densityColGap = Math.max(
            120,
            Math.min(260, maxCorridorEdges * 22 + 80),
            maxInterRankLabelWidth > 0 ? maxInterRankLabelWidth + 56 : 120,
          );
          const rankHeights = new Map<number, number>();
          const rankMaxWidths = new Map<number, number>();

          const rowGap = Math.max(
            48,
            Math.min(
              112,
              Math.round(
                (usableRegion.usableHeight - tierHeaderAllowance - bannerAllowanceY) /
                  Math.max(maxNodesInAnyRank * 2.1, 3),
              ),
            ),
          );

          for (const [rank, ents] of rankGroups.entries()) {
            let maxW = 80;
            let totalH = 0;
            for (let i = 0; i < ents.length; i++) {
              const b = deriveEntityBounds(ents[i]);
              maxW = Math.max(maxW, b.width);
              totalH += b.height + (i > 0 ? rowGap : 0);
            }
            rankMaxWidths.set(rank, maxW);
            rankHeights.set(rank, totalH);
          }

          // Compute Adaptive ColGap expanding naturally into usable canvas width
          const sumRankWidths = Array.from(rankMaxWidths.values()).reduce(
            (s, w) => s + w,
            0,
          );
          const gapSlots = Math.max(1, distinctRanks.length - 1);
          const adaptiveCanvasGap = Math.round(
            (usableRegion.usableWidth * 0.86 - sumRankWidths) / gapSlots,
          );
          const colGap = Math.max(
            densityColGap,
            Math.min(280, Number.isFinite(adaptiveCanvasGap) ? adaptiveCanvasGap : densityColGap),
          );

          const totalDagWidth = sumRankWidths + gapSlots * colGap;
          let currentX = Math.max(
            origin.x,
            origin.x + Math.round((usableRegion.usableWidth - totalDagWidth) / 2),
          );

          const maxOverallHeight = Math.max(
            ...Array.from(rankHeights.values()),
            120,
          );
          const dagStartY = origin.y + bannerAllowanceY + tierHeaderAllowance;
          const centerY =
            dagStartY +
            Math.max(
              maxOverallHeight / 2,
              Math.round(
                (usableRegion.usableHeight - tierHeaderAllowance - bannerAllowanceY) / 2,
              ),
            );

          for (let rIdx = 0; rIdx < distinctRanks.length; rIdx++) {
            const rank = distinctRanks[rIdx];
            const ents = rankGroups.get(rank) ?? [];
            const colW = rankMaxWidths.get(rank) ?? 120;
            const totalH = rankHeights.get(rank) ?? 100;
            let currentY = Math.max(dagStartY, Math.round(centerY - totalH / 2));
            const colTopY = currentY;

            for (const ent of ents) {
              const b = deriveEntityBounds(ent);
              const nodeX = currentX + Math.round((colW - b.width) / 2);
              positions.set(ent.id, { x: Math.round(nodeX), y: Math.round(currentY) });
              currentY += b.height + rowGap;
            }

            // Place matching tier header centered cleanly ABOVE its rank column
            if (rIdx < tierHeaderBoxes.length) {
              const hdr = tierHeaderBoxes[rIdx];
              const hb = deriveEntityBounds(hdr);
              positions.set(hdr.id, {
                x: Math.round(currentX + (colW - hb.width) / 2),
                y: Math.max(origin.y + bannerAllowanceY, colTopY - hb.height - 20),
              });
            }

            currentX += colW + colGap;
          }
        }
      }
    }

    // Place summary/overview banners cleanly centered ABOVE the primary scene bounds
    const currentBoxes: LayoutBounds[] = [];
    for (const [id, pt] of positions.entries()) {
      const ent = entityList.find((e) => e.id === id);
      if (ent) currentBoxes.push(deriveEntityBounds(ent, pt));
    }
    const primarySceneBounds = computeSceneBounds(currentBoxes);
    if (summaryBannerBoxes.length > 0) {
      let bannerY = origin.y;
      const dagCenterX =
        primarySceneBounds.width > 0
          ? primarySceneBounds.x + primarySceneBounds.width / 2
          : origin.x + usableRegion.usableWidth / 2;
      for (const banner of summaryBannerBoxes) {
        if (!positions.has(banner.id)) {
          const bb = deriveEntityBounds(banner);
          const bx = Math.max(origin.x, Math.round(dagCenterX - bb.width / 2));
          // Ensure banner sits strictly above primarySceneBounds if primary already reached origin.y
          const safeBannerY =
            primarySceneBounds.width > 0 &&
            bannerY + bb.height + 24 > primarySceneBounds.y
              ? Math.max(20, primarySceneBounds.y - bb.height - 28)
              : bannerY;
          positions.set(banner.id, { x: bx, y: safeBannerY });
          bannerY += bb.height + 20;
        }
      }
    }

    // Place any leftover unplaced header/legend boxes cleanly outside the primary bounds
    let sideCursorY = primarySceneBounds.y > 0 ? primarySceneBounds.y : origin.y;
    const sideX =
      primarySceneBounds.width > 0
        ? primarySceneBounds.x + primarySceneBounds.width + 48
        : origin.x;
    for (const box of [...tierHeaderBoxes, ...legendSideBoxes]) {
      if (!positions.has(box.id)) {
        const b = deriveEntityBounds(box);
        positions.set(box.id, { x: sideX, y: sideCursorY });
        sideCursorY += b.height + 24;
      }
    }
  }

  // Position annotations and callouts adaptively without occluding primary entities
  const placedPrimaryBounds: LayoutBounds[] = [];
  for (const ent of activeEntities) {
    const pos = positions.get(ent.id);
    if (pos) {
      placedPrimaryBounds.push(deriveEntityBounds(ent, pos));
    }
  }

  for (const ann of annotations) {
    const annBounds = deriveEntityBounds(ann);
    const prevPos = previousLayout?.get(ann.id);
    if (prevPos) {
      const prevBox = { ...annBounds, x: prevPos.x, y: prevPos.y };
      const collidesPrev = placedPrimaryBounds.some((obs) =>
        checkAABBCollision(prevBox, obs, 12),
      );
      if (!collidesPrev) {
        positions.set(ann.id, prevPos);
        placedPrimaryBounds.push(prevBox);
        continue;
      }
    }

    const targetId = ann.properties?.targetEntityId as string | undefined;
    const targetEntity = targetId
      ? activeEntities.find(
          (e) => e.id === targetId || e.id === resolveEntityId(targetId),
        )
      : null;

    if (targetEntity && positions.has(targetEntity.id)) {
      const anchorPos = positions.get(targetEntity.id)!;
      const anchorBounds = deriveEntityBounds(targetEntity, anchorPos);
      const bestPos = findBestAnnotationPosition(
        anchorBounds,
        annBounds,
        placedPrimaryBounds,
        "above",
        24,
      );
      positions.set(ann.id, bestPos);
      placedPrimaryBounds.push({ ...annBounds, x: bestPos.x, y: bestPos.y });
    } else {
      // Place cleanly alongside scene avoiding collisions
      const sceneB = computeSceneBounds(placedPrimaryBounds);
      const anchorB: LayoutBounds =
        sceneB.width > 0
          ? { x: sceneB.x + sceneB.width, y: sceneB.y, width: 1, height: 1 }
          : { x: origin.x, y: origin.y, width: 1, height: 1 };
      const bestPos = findBestAnnotationPosition(
        anchorB,
        annBounds,
        placedPrimaryBounds,
        "right_of",
        32,
      );
      positions.set(ann.id, bestPos);
      placedPrimaryBounds.push({ ...annBounds, x: bestPos.x, y: bestPos.y });
    }
  }

  applyRelativePlacements(entityList, positions);

  // Collision resolution pass across all entities
  const collisionBoxes: CollisionBox[] = [];
  for (const entity of entityList) {
    const pos = positions.get(entity.id);
    if (!pos) {
      continue;
    }
    const isAnn =
      entity.primitiveType === "Annotation" ||
      entity.primitiveType === "Callout";
    const isUserPinned = Boolean(
      entity.properties?.userPositioned || entity.properties?.fixed,
    );
    const priority = isUserPinned
      ? 100
      : isAnn
      ? 1
      : entity.semanticRole === "summary" || entity.semanticRole === "legend"
      ? 3
      : entity.semanticRole === "primary"
      ? 10
      : 6;
    const b = deriveEntityBounds(entity, pos);
    collisionBoxes.push({
      id: entity.id,
      x: pos.x,
      y: pos.y,
      width: b.width,
      height: b.height,
      fixed: isUserPinned,
      priority,
    });
  }

  const resolved = resolveLayoutCollisions(collisionBoxes, 20);
  for (const [id, pos] of resolved) {
    positions.set(id, pos);
  }

  // Compute total scene bounds
  const allFinalBounds: LayoutBounds[] = [];
  for (const entity of entityList) {
    const pos = positions.get(entity.id);
    if (pos) {
      allFinalBounds.push(deriveEntityBounds(entity, pos));
    }
  }

  // Sanitize positions and bounds to guarantee all coordinates are finite
  for (const [id, pos] of positions.entries()) {
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
      positions.set(id, {
        x: Number.isFinite(pos.x) ? pos.x : origin.x,
        y: Number.isFinite(pos.y) ? pos.y : origin.y,
      });
    }
  }

  const totalBounds = computeSceneBounds(allFinalBounds);

  const safeBounds: LayoutBounds = {
    x: Number.isFinite(totalBounds.x) ? totalBounds.x : origin.x,
    y: Number.isFinite(totalBounds.y) ? totalBounds.y : origin.y,
    width:
      Number.isFinite(totalBounds.width) && totalBounds.width >= 0
        ? totalBounds.width
        : 0,
    height:
      Number.isFinite(totalBounds.height) && totalBounds.height >= 0
        ? totalBounds.height
        : 0,
  };

  return {
    positions,
    bounds: safeBounds,
  };
}

// ==========================================
// Text Measurement & Collision Types
// ==========================================

export interface TextMeasurement {
  width: number;
  height: number;
  lines: string[];
  lineHeight: number;
}

export interface CollisionBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority?: number;
  fixed?: boolean;
}

/**
 * Wraps text into lines with word boundaries respecting maxCharsPerLine.
 */
export function wrapText(text: string, maxCharsPerLine = 36): string[] {
  if (!text) {
    return [];
  }
  const rawLines = text.split("\n");
  const result: string[] = [];

  for (const rawLine of rawLines) {
    if (rawLine.length <= maxCharsPerLine) {
      result.push(rawLine);
      continue;
    }
    const words = rawLine.split(" ");
    let currentLine = "";

    for (const word of words) {
      if (!currentLine) {
        currentLine = word;
      } else if (currentLine.length + 1 + word.length <= maxCharsPerLine) {
        currentLine += ` ${word}`;
      } else {
        result.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

/**
 * Estimates text dimensions based on font size and character width.
 */
export function measureTextBounds(
  text: string,
  fontSize = 14,
  maxCharWidth = 36,
): TextMeasurement {
  const lines = wrapText(text, maxCharWidth);
  const approxCharWidth = fontSize * 0.58;
  const lineHeight = Math.round(fontSize * 1.35);

  let maxLineWidth = 0;
  for (const line of lines) {
    const lineW = Math.round(line.length * approxCharWidth);
    if (lineW > maxLineWidth) {
      maxLineWidth = lineW;
    }
  }

  return {
    width: Math.max(60, maxLineWidth),
    height: Math.max(lineHeight, lines.length * lineHeight),
    lines,
    lineHeight,
  };
}

/**
 * Computes content-aware bounds for annotations / callouts so text never overflows.
 */
export function computeAdaptiveAnnotationBounds(
  text: string,
  title?: string,
  fontSize = 14,
): LayoutBounds {
  const textMeasurement = measureTextBounds(text, fontSize, 40);
  const titleMeasurement = title
    ? measureTextBounds(title, fontSize + 2, 35)
    : null;

  const hPadding = 24; // 12px on each side
  const vPadding = 20; // 10px on top and bottom

  const contentWidth = Math.max(
    textMeasurement.width,
    titleMeasurement ? titleMeasurement.width : 0,
  );
  const contentHeight =
    textMeasurement.height +
    (titleMeasurement ? titleMeasurement.height + 6 : 0);

  return {
    x: 0,
    y: 0,
    width: Math.min(380, Math.max(120, contentWidth + hPadding)),
    height: Math.max(48, contentHeight + vPadding),
  };
}

/**
 * Computes deterministic, content-aware bounds for a Table entity based on its
 * columns, rows, and cell text measurements so no clipping or wrapping occurs.
 */
export function computeTableEntityBounds(entity: SemanticEntity): LayoutBounds {
  const rawCols = entity.properties?.columns as any[] | undefined;
  const rawRows = entity.properties?.rows as any[] | undefined;
  const tableName = (entity.properties?.tableName as string) || entity.label;

  let colCount = 2;
  const colTitles: string[] = [];
  if (Array.isArray(rawCols) && rawCols.length > 0) {
    colCount = rawCols.length;
    for (const c of rawCols) {
      colTitles.push(typeof c === "string" ? c : c.title || c.key || "");
    }
  } else if (Array.isArray(rawRows) && rawRows.length > 0) {
    const first = rawRows[0];
    if (
      first &&
      typeof first === "object" &&
      !Array.isArray(first) &&
      !("values" in first)
    ) {
      const keys = Object.keys(first);
      colCount = keys.length;
      colTitles.push(...keys);
    } else if (Array.isArray(first)) {
      colCount = first.length;
    } else if (
      first &&
      typeof first === "object" &&
      "values" in first &&
      Array.isArray(first.values)
    ) {
      colCount = first.values.length;
    }
  }

  const rowCount = Array.isArray(rawRows) ? rawRows.length : 0;
  let totalW = 0;
  for (let c = 0; c < colCount; c++) {
    const title = colTitles[c] || `Col ${c + 1}`;
    let maxCellW = measureTextBounds(title, 12, 20).width;
    if (Array.isArray(rawRows)) {
      for (const r of rawRows) {
        let val = "";
        if (Array.isArray(r)) {
          val = String(r[c] ?? "");
        } else if (
          r &&
          typeof r === "object" &&
          "values" in r &&
          Array.isArray(r.values)
        ) {
          val = String(r.values[c] ?? "");
        } else if (r && typeof r === "object") {
          val = String(
            (r as any)[title] ?? (r as any)[Object.keys(r)[c]] ?? "",
          );
        }
        if (val) {
          const w = measureTextBounds(val, 12, 20).width;
          if (w > maxCellW) {
            maxCellW = w;
          }
        }
      }
    }
    totalW += Math.max(72, Math.min(260, Math.round(maxCellW + 24)));
  }

  const hasTitle = Boolean(tableName && tableName.trim().length > 0);
  const titleHeight = hasTitle ? 30 : 0;
  const headerHeight = 32;
  const rowHeight = 30;
  const totalH = titleHeight + headerHeight + Math.max(1, rowCount) * rowHeight;

  return {
    x: 0,
    y: 0,
    width: Math.max(160, totalW),
    height: Math.max(70, totalH),
  };
}

/**
 * Computes exact content-aware bounding box for any semantic entity based on its primitive type,
 * value length, role, and properties.
 */
export function deriveEntityBounds(
  entity: SemanticEntity,
  pos: LayoutPoint = { x: 0, y: 0 },
): LayoutBounds {
  const pType = entity.primitiveType;
  let w = 120;
  let h = 60;

  switch (pType) {
    case "TreeNode": {
      const baseDiameter = (entity.properties?.diameter as number) ?? 70;
      const label = entity.label || String(entity.value ?? "");
      if (label && label.length > 3) {
        const tm = measureTextBounds(label, TOKENS.TYPOGRAPHY.NodePrimary.fontSize, 20);
        w = Math.max(baseDiameter, tm.width + 24);
        h = Math.max(baseDiameter, tm.height + 20);
      } else {
        w = baseDiameter;
        h = baseDiameter;
      }
      break;
    }
    case "GraphNode": {
      const baseDiameter = (entity.properties?.diameter as number) ?? 60;
      const rawLabel = String(entity.label || entity.value || "").trim();
      const rawVal =
        entity.value !== undefined && entity.value !== null
          ? String(entity.value).trim()
          : "";
      const hasDistinctValue =
        rawVal.length > 0 && rawVal.toLowerCase() !== rawLabel.toLowerCase();
      const wrapped =
        !rawLabel.includes("\n") && rawLabel.length > 16
          ? rawLabel.replace(
              /^(.{8,18}?(?:\s+|\/))(.+)$/,
              (_, a, b) => `${a.trimEnd()}\n${b.trimStart()}`,
            )
          : rawLabel;
      if (wrapped && (wrapped.length > 3 || hasDistinctValue)) {
        const lines = wrapped.split("\n");
        const maxCh = Math.max(...lines.map((l) => l.length), 0);
        const fontSize = TOKENS.TYPOGRAPHY.NodePrimary.fontSize;
        const estW = Math.ceil(maxCh * (fontSize * 0.62));
        const estH = Math.ceil(Math.max(1, lines.length) * (fontSize * 1.35));
        const d = Math.max(
          baseDiameter,
          estW + 28,
          estH + (hasDistinctValue ? 38 : 24),
        );
        w = d;
        h = d;
      } else {
        w = baseDiameter;
        h = baseDiameter;
      }
      break;
    }
    case "Container":
    case "Box":
    case "Rectangle":
    case "Group":
    case "Card":
    case "Panel":
    case "Cluster": {
      const label = entity.label || String(entity.value ?? "");
      const baseW = (entity.properties?.width as number) ?? (pType === "Cluster" ? 240 : 200);
      const baseH = (entity.properties?.height as number) ?? (pType === "Cluster" ? 160 : 120);
      if (label) {
        const maxChars =
          entity.semanticRole === "summary" || entity.semanticRole === "legend"
            ? 52
            : 34;
        const dims = computeGenericEntityDimensions(label, baseW, baseH, maxChars);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
    case "ArrayCell":
      w = (entity.properties?.width as number) ?? 60;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "LinkedListNode":
      w = (entity.properties?.width as number) ?? 80;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "StackFrame":
    case "CallFrame":
      w = (entity.properties?.width as number) ?? 140;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "Client":
    case "ClientNode":
    case "ClientEndpoint":
    case "Server":
    case "ServerNode":
    case "ServerEndpoint":
    case "Actor":
    case "Packet":
    case "Message":
    case "MessagePacket":
    case "DatabaseNode":
    case "StateNode":
    case "ProcessNode":
    case "MemoryBlock":
    case "Ray":
    case "TrajectoryRay":
    case "Medium":
    case "Boundary":
    case "Decision":
    case "DecisionNode":
    case "ConditionNode":
    case "EquationBlock":
    case "FunctionNode":
    case "ReturnValue":
    case "BaseCase":
    case "Request":
    case "Response":
    case "Connection":
    case "Record":
    case "TableRecord":
    case "Header":
    case "Cell":
    case "StepInfo":
    case "Label":
    case "Pointer":
    case "Reference": {
      const defaultDims: Record<string, [number, number]> = {
        Client: [120, 60],
        ClientNode: [120, 60],
        ClientEndpoint: [120, 60],
        Server: [120, 60],
        ServerNode: [120, 60],
        ServerEndpoint: [120, 60],
        Actor: [110, 54],
        Packet: [90, 36],
        Message: [90, 36],
        MessagePacket: [90, 36],
        DatabaseNode: [130, 70],
        StateNode: [90, 50],
        ProcessNode: [130, 50],
        MemoryBlock: [120, 40],
        Ray: [160, 36],
        TrajectoryRay: [160, 36],
        Medium: [220, 140],
        Boundary: [180, 32],
        Decision: [100, 70],
        DecisionNode: [100, 70],
        ConditionNode: [110, 70],
        EquationBlock: [160, 44],
        FunctionNode: [140, 54],
        ReturnValue: [110, 40],
        BaseCase: [110, 40],
        Request: [100, 40],
        Response: [100, 40],
        Connection: [100, 40],
        Record: [140, 36],
        TableRecord: [140, 36],
        Header: [140, 32],
        Cell: [60, 36],
        StepInfo: [120, 32],
        Label: [120, 32],
        Pointer: [70, 32],
        Reference: [70, 32],
      };
      const [defW, defH] = defaultDims[pType] ?? [120, 60];
      const baseW = (entity.properties?.width as number) ?? defW;
      const baseH = (entity.properties?.height as number) ?? defH;
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const maxChars =
          entity.semanticRole === "summary" || entity.semanticRole === "legend"
            ? 52
            : 34;
        const dims = computeGenericEntityDimensions(label, baseW, baseH, maxChars);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
    case "Table":
    case "TablePrimitive":
    case "table": {
      const tb = computeTableEntityBounds(entity);
      w = (entity.properties?.width as number) ?? tb.width;
      h = (entity.properties?.height as number) ?? tb.height;
      break;
    }
    case "CircleNode": {
      const diameter = (entity.properties?.diameter as number) ?? 70;
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const dims = computeGenericEntityDimensions(label, diameter, diameter, 24);
        w = dims.width;
        h = dims.height;
      } else {
        w = diameter;
        h = diameter;
      }
      break;
    }
    case "QueueItem":
    case "QueueElement":
      w = (entity.properties?.width as number) ?? 64;
      h = (entity.properties?.height as number) ?? 64;
      break;
    case "Annotation":
    case "Callout": {
      const text =
        (entity.properties?.text as string) ||
        entity.label ||
        String(entity.value ?? "");
      const title = entity.properties?.title as string | undefined;
      const b = computeAdaptiveAnnotationBounds(text, title, 13);
      w = b.width;
      h = b.height;
      break;
    }
    case "Swimlane": {
      const lanes = (entity.properties?.lanes as unknown[]) || ["L1", "L2", "L3"];
      const isVertical = entity.properties?.orientation === "vertical";
      w = (entity.properties?.width as number) ?? (isVertical ? lanes.length * 210 : 560);
      h = (entity.properties?.height as number) ?? (isVertical ? 412 : lanes.length * 130 + 32);
      break;
    }
    case "Timeline": {
      const items = (entity.properties?.items as unknown[]) || [1, 2, 3];
      const isVertical = entity.properties?.variant === "timeline_vertical";
      w = (entity.properties?.width as number) ?? (isVertical ? 320 : items.length * 165 + 40);
      h = (entity.properties?.height as number) ?? (isVertical ? items.length * 96 + 48 : 140);
      break;
    }
    case "Shape":
    case "FlowchartNode": {
      const baseW = (entity.properties?.width as number) ?? 150;
      const baseH = (entity.properties?.height as number) ?? 78;
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const dims = computeGenericEntityDimensions(label, baseW, baseH, 30);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
    default: {
      const regDef =
        (typeof pType === "string" && VisualElementRegistry.get(pType)) ||
        (typeof entity.properties?.elementType === "string" &&
          VisualElementRegistry.get(entity.properties.elementType));
      if (regDef) {
        if (regDef.renderKind === "table") {
          const tb = computeTableEntityBounds(entity);
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, tb.width);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, tb.height);
        } else if (regDef.renderKind === "timeline") {
          const items = (entity.properties?.items as unknown[]) || [1, 2, 3];
          const isVertical = regDef.type === "timeline_vertical";
          w = (entity.properties?.width as number) ?? (isVertical ? regDef.defaultDimensions.width : Math.max(regDef.defaultDimensions.width, items.length * 165 + 40));
          h = (entity.properties?.height as number) ?? (isVertical ? Math.max(regDef.defaultDimensions.height, items.length * 96 + 48) : regDef.defaultDimensions.height);
        } else if (regDef.renderKind === "swimlane") {
          const lanes = (entity.properties?.lanes as unknown[]) || ["L1", "L2", "L3"];
          const isVertical = regDef.type === "swimlane_vertical";
          w = (entity.properties?.width as number) ?? (isVertical ? Math.max(regDef.defaultDimensions.width, lanes.length * 210) : regDef.defaultDimensions.width);
          h = (entity.properties?.height as number) ?? (isVertical ? regDef.defaultDimensions.height : Math.max(regDef.defaultDimensions.height, lanes.length * 130 + 32));
        } else if (regDef.renderKind === "mind_map") {
          const nodes = (entity.properties?.nodes as any[]) || [];
          const maxLblLen = Math.max(
            14,
            ...nodes.map((n) => String(n?.label || n?.title || n || "").length),
          );
          const count = Math.max(1, nodes.length);
          const nodeWEst = Math.min(260, Math.max(126, Math.round(Math.min(maxLblLen, 22) * 7.5 + 28)));
          const estW = Math.max(regDef.defaultDimensions.width, nodeWEst * 2 + 170);
          const estH = Math.max(regDef.defaultDimensions.height, Math.ceil(count / 2) * 74 + 120);
          w = (entity.properties?.width as number) ?? estW;
          h = (entity.properties?.height as number) ?? estH;
        } else if (regDef.renderKind === "hierarchy") {
          const nodes = (entity.properties?.nodes as any[]) || [];
          const maxLblLen = Math.max(12, ...nodes.map((n) => String(n?.label || n?.title || n || "").length));
          const leafEst = Math.max(2, Math.ceil(nodes.length * 0.65));
          const nodeWEst = Math.min(240, Math.max(128, Math.round(Math.min(maxLblLen, 22) * 7.5 + 26)));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, leafEst * (nodeWEst + 32) + 48);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.max(2, Math.ceil(Math.log2(nodes.length + 1))) * 96 + 48);
        } else if (regDef.renderKind === "relationship") {
          const nodes = (entity.properties?.nodes as any[]) || [];
          const maxLblLen = Math.max(12, ...nodes.map((n) => String(n?.label || n?.title || n || "").length));
          const nodeWEst = Math.min(240, Math.max(120, Math.round(Math.min(maxLblLen, 22) * 7.5 + 26)));
          const ringR = Math.max(135, Math.ceil((Math.max(3, nodes.length) * (nodeWEst + 48)) / (2 * Math.PI)));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, Math.round(ringR * 2 + nodeWEst + 64));
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.round(ringR * 1.44 + 110));
        } else if (regDef.renderKind === "comparison") {
          const leftItems = (entity.properties?.leftItems as any[]) || [];
          const rightItems = (entity.properties?.rightItems as any[]) || [];
          const sims = (entity.properties?.similarities as any[]) || [];
          const maxChars = Math.max(
            24,
            ...leftItems.map((i) => String(i || "").length + 2),
            ...rightItems.map((i) => String(i || "").length + 2),
          );
          const sideW = Math.max(196, Math.min(320, Math.round(Math.min(maxChars, 32) * 7.2 + 28)));
          const lines = Math.max(leftItems.length + 1, rightItems.length + 1, 3);
          const sideH = Math.max(120, Math.round(lines * 20 + 24));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, sideW * 2 + 44);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, 42 + sideH + (sims.length > 0 ? 36 : 20));
        } else if (regDef.renderKind === "decision") {
          const branches = (entity.properties?.branches as any[]) || [1, 2];
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, branches.length * 165 + 48);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, 240);
        } else if (regDef.renderKind === "cycle") {
          const nodes = (entity.properties?.nodes as any[]) || [1, 2, 3];
          const maxLblLen = Math.max(10, ...nodes.map((n) => String(n?.label || n?.title || n || "").length));
          const nodeWEst = Math.min(220, Math.max(108, Math.round(Math.min(maxLblLen, 18) * 7.5 + 26)));
          const ringR = Math.max(115, Math.ceil((Math.max(3, nodes.length) * (nodeWEst + 48)) / (2 * Math.PI)));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, Math.round(ringR * 2 + nodeWEst + 64));
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.round(ringR * 1.68 + 130));
        } else if (regDef.renderKind === "science") {
          const labels = (entity.properties?.labels as any[]) || [];
          const atoms = (entity.properties?.atoms as any[]) || [];
          const comps = (entity.properties?.components as any[]) || [];
          if (regDef.type === "science_bio_cell") {
            const maxLbl = Math.max(14, ...labels.map((l) => String(l || "").length));
            w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, Math.min(460, 220 + maxLbl * 7));
            h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.max(220, 96 + labels.length * 36));
          } else if (atoms.length > 0 || comps.length > 0) {
            w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, 320);
            h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, 220);
          } else {
            w = (entity.properties?.width as number) ?? regDef.defaultDimensions.width;
            h = (entity.properties?.height as number) ?? regDef.defaultDimensions.height;
          }
        } else {
          w = (entity.properties?.width as number) ?? regDef.defaultDimensions.width;
          h = (entity.properties?.height as number) ?? regDef.defaultDimensions.height;
        }
        break;
      }
      const label = entity.label || String(entity.value ?? "");
      const maxChars =
        entity.semanticRole === "summary" || entity.semanticRole === "legend"
          ? 52
          : 34;
      const baseW = (entity.properties?.width as number) ?? 140;
      const baseH = (entity.properties?.height as number) ?? 64;
      if (label) {
        const dims = computeGenericEntityDimensions(label, baseW, baseH, maxChars);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
  }

  return { x: pos.x, y: pos.y, width: w, height: h };
}

/**
 * Evaluates candidate positions for annotations/callouts (above, below, right, left, quadrants)
 * to guarantee that the annotation never occludes the primary entity or other canvas obstacles.
 */
export function findBestAnnotationPosition(
  anchorBounds: LayoutBounds,
  annotationBounds: LayoutBounds,
  existingObstacles: LayoutBounds[],
  preferredDirection: "above" | "below" | "right_of" | "left_of" = "above",
  margin = 20,
): LayoutPoint {
  const candidates: Array<{ dir: string; pos: LayoutPoint }> = [];

  const addCand = (dir: string, x: number, y: number) => {
    candidates.push({
      dir,
      pos: { x: Math.max(20, Math.round(x)), y: Math.max(20, Math.round(y)) },
    });
  };

  const cx = anchorBounds.x + (anchorBounds.width - annotationBounds.width) / 2;
  const cy =
    anchorBounds.y + (anchorBounds.height - annotationBounds.height) / 2;

  // 1. Primary cardinal directions
  if (preferredDirection === "above") {
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
  } else if (preferredDirection === "below") {
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
  } else if (preferredDirection === "right_of") {
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
  } else {
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
  }

  // 2. Diagonal quadrant fallbacks
  addCand(
    "top_right",
    anchorBounds.x + anchorBounds.width + margin,
    anchorBounds.y - annotationBounds.height / 2,
  );
  addCand(
    "top_left",
    anchorBounds.x - annotationBounds.width - margin,
    anchorBounds.y - annotationBounds.height / 2,
  );
  addCand(
    "bottom_right",
    anchorBounds.x + anchorBounds.width + margin,
    anchorBounds.y + anchorBounds.height / 2,
  );
  addCand(
    "bottom_left",
    anchorBounds.x - annotationBounds.width - margin,
    anchorBounds.y + anchorBounds.height / 2,
  );

  // Evaluate candidate with 0 collision against anchor and all obstacles
  const allObstacles = [anchorBounds, ...existingObstacles];

  for (const cand of candidates) {
    const candBounds: LayoutBounds = {
      x: cand.pos.x,
      y: cand.pos.y,
      width: annotationBounds.width,
      height: annotationBounds.height,
    };

    let hasCollision = false;
    for (const obs of allObstacles) {
      if (checkAABBCollision(candBounds, obs, 8)) {
        hasCollision = true;
        break;
      }
    }

    if (!hasCollision) {
      return cand.pos;
    }
  }

  // Fallback: place directly to the right or below anchor with clearance
  return {
    x: Math.max(20, anchorBounds.x + anchorBounds.width + margin),
    y: Math.max(20, anchorBounds.y),
  };
}

/**
 * Checks whether two axis-aligned bounding boxes collide or overlap within a margin.
 */
export function checkAABBCollision(
  a: LayoutBounds,
  b: LayoutBounds,
  margin = 16,
): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width + margin > b.x &&
    a.y < b.y + b.height + margin &&
    a.y + a.height + margin > b.y
  );
}

class SpatialGridIndex {
  private readonly cellSize: number;
  private readonly buckets = new Map<string, Set<number>>();

  constructor(cellSize = 180) {
    this.cellSize = cellSize;
  }

  private key(cx: number, cy: number): string {
    return `${cx}:${cy}`;
  }

  private range(box: LayoutBounds, margin: number): [number, number, number, number] {
    const minCx = Math.floor((box.x - margin) / this.cellSize);
    const maxCx = Math.floor((box.x + box.width + margin) / this.cellSize);
    const minCy = Math.floor((box.y - margin) / this.cellSize);
    const maxCy = Math.floor((box.y + box.height + margin) / this.cellSize);
    return [minCx, maxCx, minCy, maxCy];
  }

  insert(index: number, box: LayoutBounds, margin: number): void {
    const [minCx, maxCx, minCy, maxCy] = this.range(box, margin);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const k = this.key(cx, cy);
        let set = this.buckets.get(k);
        if (!set) {
          set = new Set<number>();
          this.buckets.set(k, set);
        }
        set.add(index);
      }
    }
  }

  remove(index: number, box: LayoutBounds, margin: number): void {
    const [minCx, maxCx, minCy, maxCy] = this.range(box, margin);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const set = this.buckets.get(this.key(cx, cy));
        if (set) set.delete(index);
      }
    }
  }

  query(box: LayoutBounds, margin: number): number[] {
    const [minCx, maxCx, minCy, maxCy] = this.range(box, margin);
    const seen = new Set<number>();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const set = this.buckets.get(this.key(cx, cy));
        if (set) {
          for (const idx of set) seen.add(idx);
        }
      }
    }
    return Array.from(seen);
  }
}

/**
 * Resolves layout collisions by shifting colliding non-fixed items with semantic clearance
 * using a uniform SpatialGridIndex broad-phase and minimum-displacement resolution.
 */
export function resolveLayoutCollisions(
  boxes: CollisionBox[],
  clearance = 20,
): Map<string, LayoutPoint> {
  const resolved = new Map<string, LayoutPoint>();
  const currentBoxes = boxes.map((b) => ({ ...b }));

  // Sort boxes by priority (higher priority/fixed stays first)
  currentBoxes.sort((a, b) => {
    if (a.fixed && !b.fixed) {
      return -1;
    }
    if (!a.fixed && b.fixed) {
      return 1;
    }
    return (b.priority ?? 0) - (a.priority ?? 0);
  });

  const grid = new SpatialGridIndex(Math.max(160, clearance * 4));
  for (let i = 0; i < currentBoxes.length; i++) {
    grid.insert(i, currentBoxes[i], clearance);
  }

  const maxPasses = 24;
  for (let pass = 0; pass < maxPasses; pass++) {
    let hadCollision = false;

    for (let i = 0; i < currentBoxes.length; i++) {
      const boxA = currentBoxes[i];
      const neighbors = grid.query(boxA, clearance);

      for (const j of neighbors) {
        if (j <= i) continue;
        const boxB = currentBoxes[j];
        if (boxA.fixed && boxB.fixed) continue;

        if (checkAABBCollision(boxA, boxB, clearance)) {
          hadCollision = true;
          const targetIdx = boxB.fixed && !boxA.fixed ? i : j;
          const targetBox = currentBoxes[targetIdx];
          const anchorBox = targetIdx === j ? boxA : boxB;

          const candMoves: Array<{ x: number; y: number; dist: number }> = [
            {
              x: targetBox.x,
              y: anchorBox.y + anchorBox.height + clearance,
              dist: Math.abs(anchorBox.y + anchorBox.height + clearance - targetBox.y),
            },
            {
              x: anchorBox.x + anchorBox.width + clearance,
              y: targetBox.y,
              dist: Math.abs(anchorBox.x + anchorBox.width + clearance - targetBox.x),
            },
            {
              x: targetBox.x,
              y: anchorBox.y - targetBox.height - clearance,
              dist: Math.abs(anchorBox.y - targetBox.height - clearance - targetBox.y),
            },
            {
              x: anchorBox.x - targetBox.width - clearance,
              y: targetBox.y,
              dist: Math.abs(anchorBox.x - targetBox.width - clearance - targetBox.x),
            },
          ].filter((m) => m.x >= 20 && m.y >= 20);

          let nextX = targetBox.x;
          let nextY = anchorBox.y + anchorBox.height + clearance;

          if (candMoves.length > 0) {
            let bestMove = candMoves[0];
            let bestScore = Infinity;
            for (const m of candMoves) {
              const probe: LayoutBounds = {
                x: m.x,
                y: m.y,
                width: targetBox.width,
                height: targetBox.height,
              };
              let hitCount = 0;
              const probeNeighbors = grid.query(probe, clearance);
              for (const k of probeNeighbors) {
                if (k === targetIdx) continue;
                if (checkAABBCollision(probe, currentBoxes[k], clearance)) {
                  hitCount++;
                }
              }
              const score = hitCount * 100000 + m.dist;
              if (score < bestScore) {
                bestScore = score;
                bestMove = m;
              }
            }
            nextX = bestMove.x;
            nextY = bestMove.y;
          }

          grid.remove(targetIdx, targetBox, clearance);
          targetBox.x = nextX;
          targetBox.y = nextY;
          grid.insert(targetIdx, targetBox, clearance);
        }
      }
    }

    if (!hadCollision) {
      break;
    }
  }

  for (const b of currentBoxes) {
    resolved.set(b.id, { x: b.x, y: b.y });
  }

  return resolved;
}

export interface LayoutQualityReport {
  isValid: boolean;
  overlapCount: number;
  edgeCrossingCount: number;
  offscreenCount: number;
  issues: string[];
}

/**
 * Validates layout geometry quality: checks for overlaps, negative offscreen coordinates, and clearance.
 */
export function validateSceneLayoutQuality(
  positions: Map<string, LayoutPoint>,
  bounds: LayoutBounds,
  entityDimensions?: Map<string, { width: number; height: number }>,
  minSeparation = 16,
): LayoutQualityReport {
  const issues: string[] = [];
  let overlapCount = 0;
  const entries = Array.from(positions.entries());

  for (let i = 0; i < entries.length; i++) {
    const [idA, posA] = entries[i];
    const dimA = entityDimensions?.get(idA) ?? { width: 60, height: 60 };
    const boxA: LayoutBounds = {
      x: posA.x,
      y: posA.y,
      width: dimA.width,
      height: dimA.height,
    };

    for (let j = i + 1; j < entries.length; j++) {
      const [idB, posB] = entries[j];
      const dimB = entityDimensions?.get(idB) ?? { width: 60, height: 60 };
      const boxB: LayoutBounds = {
        x: posB.x,
        y: posB.y,
        width: dimB.width,
        height: dimB.height,
      };

      if (checkAABBCollision(boxA, boxB, minSeparation)) {
        overlapCount++;
        issues.push(`Collision detected between entity '${idA}' and '${idB}'`);
      }
    }
  }

  const offscreenCount = entries.filter(([_, p]) => p.x < 0 || p.y < 0).length;
  if (offscreenCount > 0) {
    issues.push(`${offscreenCount} entities positioned at negative coordinates.`);
  }

  return {
    isValid: overlapCount === 0 && offscreenCount === 0,
    overlapCount,
    edgeCrossingCount: 0,
    offscreenCount,
    issues,
  };
}
