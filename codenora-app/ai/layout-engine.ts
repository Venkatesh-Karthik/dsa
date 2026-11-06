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

export interface EntityVisualBounds {
  width: number;
  height: number;
}

/**
 * Content-aware bounds measurement for semantic entities before layout coordinates are committed.
 */
export function measureEntityBounds(entity: SemanticEntity): EntityVisualBounds {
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
    case "GraphNode":
    case "TreeNode":
    case "StateNode": {
      const diameter = (entity.properties?.diameter as number) || 64;
      return { width: diameter, height: diameter };
    }
    case "ArrayCell": {
      const w = (entity.properties?.width as number) || 64;
      const h = (entity.properties?.height as number) || 64;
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
      return {
        width: (entity.properties?.width as number) || 64,
        height: (entity.properties?.height as number) || 64,
      };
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

  // If there are unvisited nodes, use undirected neighbors to connect them
  for (const node of nodes) {
    if (!visited.has(node.id)) {
      const uNeighbors = undirectedAdj.get(node.id) || [];
      const visitedNeighbor = uNeighbors.find((nbr) => visited.has(nbr));
      if (visitedNeighbor) {
        const neighborLevel = levels.get(visitedNeighbor)!;
        levels.set(node.id, neighborLevel + 1);
        visited.add(node.id);
        queue.push(node.id);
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

  // 4. Crossing Minimization (Barycenter Heuristic)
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

  // 5. Compute 2D Coordinates with Generous Spacing
  // Horizontal gap between nodes in the same level:
  // Must be >= 180px so horizontal edges (e.g. B---1---C) have ample room for weights
  const horizontalGap = Math.max(180, 240 - Math.min(n, 10) * 6);
  // Vertical gap between levels:
  // Must be >= 140px so diagonal corridors are clear and comfortable
  const verticalGap = 140;

  let maxLevelWidth = 0;
  for (const lvl of sortedLevels) {
    const count = levelMap.get(lvl)!.length;
    const width = count * nodeDiameter + Math.max(0, count - 1) * horizontalGap;
    maxLevelWidth = Math.max(maxLevelWidth, width);
  }

  const centerX = origin.x + maxLevelWidth / 2;

  let currentY = origin.y;
  for (const lvl of sortedLevels) {
    const lvlNodes = levelMap.get(lvl)!;
    const count = lvlNodes.length;
    const lvlWidth =
      count * nodeDiameter + Math.max(0, count - 1) * horizontalGap;
    let currentX = centerX - lvlWidth / 2;

    for (const nodeId of lvlNodes) {
      positions.set(nodeId, { x: currentX, y: currentY });
      currentX += nodeDiameter + horizontalGap;
    }

    currentY += nodeDiameter + verticalGap;
  }

  // 6. Deterministic Collision Detection & Force Relaxation Pass
  const minDistance = nodeDiameter + 40; // 100px center-to-center minimum
  const idealEdgeLength = 190;
  const edgeSpringK = 0.035;
  const posArray = Array.from(positions.entries()).map(([id, p]) => ({
    id,
    x: p.x,
    y: p.y,
  }));

  for (let iter = 0; iter < 20; iter++) {
    let moved = false;

    // Node-Node Repulsion / Overlap Prevention
    for (let i = 0; i < posArray.length; i++) {
      for (let j = i + 1; j < posArray.length; j++) {
        const pA = posArray[i];
        const pB = posArray[j];
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const dist = Math.hypot(dx, dy);

        if (dist < minDistance && dist > 0.001) {
          const overlap = (minDistance - dist) / 2;
          // If nodes are at approximately the same level, resolve purely along X to preserve horizontal tier alignment
          if (Math.abs(dy) < 5) {
            const dirX = dx >= 0 ? 1 : -1;
            pA.x -= dirX * overlap;
            pB.x += dirX * overlap;
          } else {
            const nx = dx / dist;
            const ny = dy / dist;
            pA.x -= nx * overlap;
            pA.y -= ny * overlap;
            pB.x += nx * overlap;
            pB.y += ny * overlap;
          }
          moved = true;
        } else if (dist <= 0.001) {
          pB.x += minDistance / 2;
          pA.x -= minDistance / 2;
          moved = true;
        }
      }
    }

    // Edge Spring Attraction: Pull connected nodes towards ideal distance horizontally while preserving level tiers
    for (const [srcId, targets] of adj.entries()) {
      const pSrc = posArray.find((p) => p.id === srcId);
      if (!pSrc) continue;
      for (const tgtId of targets) {
        const pTgt = posArray.find((p) => p.id === tgtId);
        if (!pTgt) continue;
        const dx = pTgt.x - pSrc.x;
        const dy = pTgt.y - pSrc.y;
        const dist = Math.hypot(dx, dy);
        const isSameLevel = Math.abs(pTgt.y - pSrc.y) < 5;
        const targetLen = isSameLevel ? 220 : idealEdgeLength;
        if (dist > 0.001) {
          const force = (dist - targetLen) * edgeSpringK;
          if (isSameLevel && dist <= 200 && force < 0) {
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

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const item of posArray) {
    positions.set(item.id, { x: Math.round(item.x), y: Math.round(item.y) });
    minX = Math.min(minX, item.x);
    maxX = Math.max(maxX, item.x + nodeDiameter);
    minY = Math.min(minY, item.y);
    maxY = Math.max(maxY, item.y + nodeDiameter);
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

/**
 * Universal layout computation for any canonical SceneGraph.
 * Dynamically identifies structure (Tree, Array, Graph, Linked List, Stack, or Generic Concept)
 * and computes deterministic positions with layout stability across transformations.
 */
export function computeSceneGraphLayout(
  graph: SceneGraph,
  origin: LayoutPoint = { x: 100, y: 100 },
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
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

  const isSupportingEntity = (e: SemanticEntity): boolean => {
    return (
      e.primitiveType === "Table" ||
      e.semanticRole === "table" ||
      e.primitiveType === "Metrics" ||
      e.properties?.isSupporting === true ||
      /^table[-_]|dist[-_]table|freq[-_]table|state[-_]table/i.test(e.id)
    );
  };

  const isTemporaryOrAnnotation = (e: SemanticEntity): boolean => {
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
    const primaryGraph: SceneGraph = {
      ...graph,
      metadata: { ...graph.metadata, _isPrimarySubGraph: true },
      entities: primaryEntityMap,
      relationships: primaryRelMap,
    };

    const primaryLayout = computeSceneGraphLayout(
      primaryGraph,
      origin,
      previousLayout,
    );
    for (const [id, pt] of primaryLayout.positions.entries()) {
      positions.set(id, pt);
    }
    const pBounds = primaryLayout.bounds;

    // 2. Supporting Region: Content-aware placement
    let currentSuppX = pBounds.x + pBounds.width + 80;
    let currentSuppY = pBounds.y;
    let strategy = "SIDE_BY_SIDE";

    // If placing side-by-side exceeds standard viewport width (1450px) or primary is very wide, stack below
    if (currentSuppX > 1450 || pBounds.width > 900) {
      strategy = "STACKED";
      currentSuppX = Math.max(origin.x, pBounds.x);
      currentSuppY = pBounds.y + pBounds.height + 64;
    }

    let maxSuppX = currentSuppX;
    let maxSuppY = currentSuppY;

    for (const suppEnt of supportingEntities) {
      const b = measureEntityBounds(suppEnt);
      const prev = previousLayout?.get(suppEnt.id);
      const pos: LayoutPoint = prev ?? { x: currentSuppX, y: currentSuppY };
      positions.set(suppEnt.id, pos);

      maxSuppX = Math.max(maxSuppX, pos.x + b.width);
      maxSuppY = Math.max(maxSuppY, pos.y + b.height);

      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY += b.height + 32;
      } else {
        currentSuppX += b.width + 48;
      }
    }

    console.info(
      `[COGNORA][LAYOUT][COMPOSITION] primaryRegion=${JSON.stringify(pBounds)} supportingRegions=${JSON.stringify({ x: currentSuppX, y: currentSuppY, width: maxSuppX - currentSuppX, height: maxSuppY - currentSuppY })} strategy=${strategy}`,
    );

    // 3. Collision Resolution Safety Net (AABB check against primary bounding box)
    for (const suppEnt of supportingEntities) {
      const pos = positions.get(suppEnt.id)!;
      const b = measureEntityBounds(suppEnt);
      const suppBox = {
        x1: pos.x,
        y1: pos.y,
        x2: pos.x + b.width,
        y2: pos.y + b.height,
      };
      const pBox = {
        x1: pBounds.x,
        y1: pBounds.y,
        x2: pBounds.x + pBounds.width,
        y2: pBounds.y + pBounds.height,
      };

      const overlaps = !(
        suppBox.x2 < pBox.x1 ||
        suppBox.x1 > pBox.x2 ||
        suppBox.y2 < pBox.y1 ||
        suppBox.y1 > pBox.y2
      );
      if (overlaps) {
        const shiftX = pBox.x2 + 80 - suppBox.x1;
        pos.x += shiftX;
        positions.set(suppEnt.id, pos);
        maxSuppX = Math.max(maxSuppX, pos.x + b.width);
        console.info(
          `[COGNORA][LAYOUT][COLLISION] componentA=primary componentB=${suppEnt.id} resolution=nudged_${shiftX}px`,
        );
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

  const isStrictTree =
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
    explicitStrategy !== "graph" &&
    explicitStrategy !== "network" &&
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
    for (const entity of entityList) {
      if (positions.has(entity.id)) {
        continue;
      }
      const isPointer =
        entity.semanticRole === "pointer" ||
        /^ptr-/i.test(entity.id) ||
        entity.primitiveType === "Pointer" ||
        /^(low|high|mid|left|right|i|j|k|head|tail|pivot)$/i.test(
          entity.label || "",
        );

      if (isPointer) {
        let targetCellId: string | undefined =
          (entity.properties?.targetId as string) ||
          (entity.properties?.target as string) ||
          (entity.properties?.pointingTo as string);

        if (!targetCellId) {
          for (const rel of graph.relationships.values()) {
            if (
              rel.sourceEntityId === entity.id &&
              positions.has(rel.targetEntityId)
            ) {
              targetCellId = rel.targetEntityId;
              break;
            }
          }
        }

        if (targetCellId && positions.has(targetCellId)) {
          const targetPos = positions.get(targetCellId)!;
          const label = (entity.label || entity.id).toLowerCase();
          const placeBelow = /^(high|right|j|tail|pivot)/i.test(label);
          const ptrY = placeBelow ? targetPos.y + cellH + 16 : targetPos.y - 44;
          positions.set(entity.id, {
            x: targetPos.x + (cellW - 40) / 2,
            y: ptrY,
          });
        }
      }
    }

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
      collisionBoxes.push({
        id: entity.id,
        x: pos.x,
        y: pos.y,
        width: isAnn ? 180 : 70,
        height: isAnn ? 60 : 70,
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
    for (const entity of entityList) {
      if (positions.has(entity.id)) {
        continue;
      }
      const isPointer =
        entity.semanticRole === "pointer" ||
        /^ptr-/i.test(entity.id) ||
        entity.primitiveType === "Pointer" ||
        /^(low|high|mid|left|right|i|j|k|head|tail|pivot)$/i.test(
          entity.label || "",
        );

      if (isPointer) {
        let targetCellId: string | undefined =
          (entity.properties?.targetId as string) ||
          (entity.properties?.target as string) ||
          (entity.properties?.pointingTo as string);

        if (!targetCellId) {
          for (const rel of graph.relationships.values()) {
            if (
              rel.sourceEntityId === entity.id &&
              positions.has(rel.targetEntityId)
            ) {
              targetCellId = rel.targetEntityId;
              break;
            }
          }
        }

        if (targetCellId && positions.has(targetCellId)) {
          const targetPos = positions.get(targetCellId)!;
          const label = (entity.label || entity.id).toLowerCase();
          const placeBelow = /^(high|right|j|tail|pivot)/i.test(label);
          const ptrY = placeBelow ? targetPos.y + cellH + 16 : targetPos.y - 44;
          positions.set(entity.id, {
            x: targetPos.x + (cellW - 40) / 2,
            y: ptrY,
          });
        }
      }
    }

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
    for (const entity of entityList) {
      if (positions.has(entity.id)) {
        continue;
      }
      const isPointer =
        entity.semanticRole === "pointer" ||
        /^ptr-/i.test(entity.id) ||
        entity.primitiveType === "Pointer" ||
        /^(head|tail|curr|prev|p|q)$/i.test(entity.label || "");

      if (isPointer) {
        let targetId =
          (entity.properties?.targetId as string) ||
          (entity.properties?.target as string) ||
          (entity.properties?.pointingTo as string);

        if (!targetId) {
          for (const rel of graph.relationships.values()) {
            if (
              rel.sourceEntityId === entity.id &&
              positions.has(rel.targetEntityId)
            ) {
              targetId = rel.targetEntityId;
              break;
            }
          }
        }

        if (targetId && positions.has(targetId)) {
          const tPos = positions.get(targetId)!;
          const label = (entity.label || entity.id).toLowerCase();
          const placeBelow = /^(tail|q)/i.test(label);
          positions.set(entity.id, {
            x: tPos.x + 20,
            y: placeBelow ? tPos.y + 60 + 16 : tPos.y - 44,
          });
        }
      }
    }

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
    const startX = previousLayout?.get(frames[0].id)?.x ?? origin.x;
    const startY = previousLayout?.get(frames[0].id)?.y ?? origin.y;
    const frameH = 40;
    const gap = 8;

    for (let i = 0; i < frames.length; i++) {
      positions.set(frames[i].id, {
        x: startX,
        y: startY + i * (frameH + gap),
      });
    }

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, {
          x: startX + 160,
          y: startY,
        });
      }
    }

    return {
      positions,
      bounds: {
        x: startX,
        y: startY,
        width: 140,
        height: frames.length * (frameH + gap),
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
      graphNodes.map((n) => ({
        id: n.id,
        label: n.label ?? String(n.value ?? ""),
      })),
      graphEdges,
      origin,
      graph.metadata?.focalEntityId as string | undefined,
    );

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    // Graph Layout Persistence: preserve previously assigned node positions ONLY if all current graph nodes were already placed
    const canReusePreviousLayout =
      previousLayout !== undefined &&
      graphNodes.length > 0 &&
      graphNodes.every((n) => previousLayout.has(n.id));

    for (const node of graphNodes) {
      const pos =
        (canReusePreviousLayout ? previousLayout.get(node.id) : undefined) ??
        rawResult.positions.get(node.id) ??
        origin;
      positions.set(node.id, pos);
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + GRAPH_LAYOUT.NODE_DIAMETER);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + GRAPH_LAYOUT.NODE_DIAMETER);
    }

    // Ensure auxiliary entities also have positions without occluding graph nodes
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const targetId = entity.properties?.targetEntityId as
          | string
          | undefined;
        const targetPos = targetId ? positions.get(targetId) : undefined;
        if (targetPos) {
          positions.set(entity.id, {
            x: targetPos.x + GRAPH_LAYOUT.NODE_DIAMETER + 16,
            y: targetPos.y - 8,
          });
        } else {
          // If entity is a table (e.g. dist-table, distance table), position side-by-side alongside the graph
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
            const pos = previousLayout?.get(entity.id) ?? {
              x: minX === Infinity ? origin.x : minX,
              y: (maxY === -Infinity ? origin.y : maxY) + 40,
            };
            positions.set(entity.id, pos);
          }
        }
      }
    }

    for (const [id, pos] of positions.entries()) {
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + GRAPH_LAYOUT.NODE_DIAMETER);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + GRAPH_LAYOUT.NODE_DIAMETER);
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
    const actorSpacing = 360;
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
    let currentY = origin.y + 70;

    for (const entity of nonActorEntities) {
      const prevPos = previousLayout?.get(entity.id);
      if (prevPos) {
        positions.set(entity.id, prevPos);
      } else {
        const b = deriveEntityBounds(entity);
        const midX =
          (actorPositions[0].x + actorPositions[actorPositions.length - 1].x) /
            2 -
          b.width / 2;
        positions.set(entity.id, { x: midX, y: currentY });
        currentY += b.height + 24;
      }
    }

    const minX = Math.min(...actorPositions.map((p) => p.x));
    const maxX = Math.max(...actorPositions.map((p) => p.x + 140));

    return {
      positions,
      bounds: {
        x: minX,
        y: origin.y,
        width: Math.max(380, maxX - minX),
        height: Math.max(160, currentY - origin.y + 40),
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

  // Check for closed loop / cycle (e.g. Thermodynamic / Metabolic cycle)
  const isLoop =
    explicitStrategy === "cycle" ||
    conceptType === "cycle" ||
    (activeEntities.length >= 3 &&
      activeEntities.length <= 8 &&
      Array.from(inDegrees.values()).every((d) => d >= 1) &&
      Array.from(outDegrees.values()).every((d) => d >= 1));

  if (isLoop) {
    // Dynamically size the cycle radius so circumference accommodates all node bounding boxes
    const totalSpan = activeEntities.reduce((sum, e) => {
      const b = deriveEntityBounds(e);
      return sum + Math.max(b.width, b.height) + 40;
    }, 0);
    const radius = Math.max(160, Math.round(totalSpan / (2 * Math.PI)));
    const cx = origin.x + radius + 40;
    const cy = origin.y + radius + 20;
    const n = activeEntities.length;

    for (let i = 0; i < n; i++) {
      const ent = activeEntities[i];
      const prevPos = previousLayout?.get(ent.id);
      if (prevPos) {
        positions.set(ent.id, prevPos);
      } else {
        const angle = (2 * Math.PI * i) / n - Math.PI / 2;
        const b = deriveEntityBounds(ent);
        const x = Math.round(cx + radius * Math.cos(angle) - b.width / 2);
        const y = Math.round(cy + radius * Math.sin(angle) - b.height / 2);
        positions.set(ent.id, { x, y });
      }
    }
  } else {
    // Multi-Rank DAG / Pipeline Layout
    const ranks = new Map<string, number>();
    for (const entity of activeEntities) {
      if ((inDegrees.get(entity.id) ?? 0) === 0) {
        ranks.set(entity.id, 0);
      }
    }

    // Propagate ranks along outgoing relationships
    for (let iter = 0; iter < activeEntities.length; iter++) {
      for (const rel of graph.relationships.values()) {
        const src = resolveEntityId(rel.sourceEntityId);
        const tgt = resolveEntityId(rel.targetEntityId);
        const srcRank = ranks.get(src);
        if (srcRank != null && inDegrees.has(tgt)) {
          const currTargetRank = ranks.get(tgt) ?? 0;
          ranks.set(tgt, Math.max(currTargetRank, srcRank + 1));
        }
      }
    }

    // Fallback: any entity with unset rank defaults to 0
    for (const entity of activeEntities) {
      if (!ranks.has(entity.id)) {
        ranks.set(entity.id, 0);
      }
    }

    // Topology classification: detect dense/cyclic network graphs that should NOT use rank layout.
    // A topology qualifies as a "network graph" (not a DAG/pipeline) when:
    //  1. It has many edges relative to nodes (dense connectivity), OR
    //  2. It has bidirectional edges (undirected network), OR
    //  3. After propagation, a large majority of nodes land at rank-0 in a connected graph with edges.
    // In these cases, a circular force-directed layout is vastly more readable than a rank column.
    const relCount = Array.from(graph.relationships.values()).length;
    const n = activeEntities.length;
    const isDense = n >= 3 && relCount >= n; // edges >= nodes ⟹ cycles likely
    // Count bidirectional pairs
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
      (typeof conceptType === "string" &&
        conceptType.toLowerCase().includes("pipeline"));

    // Use network-graph (circular) layout when topology is clearly non-DAG
    const useNetworkLayout =
      (isDense || hasManyBidirEdges) &&
      !isPipelineOrDag &&
      // Don't override explicit pipeline/sequence/swimlane strategies
      explicitStrategy !== "pipeline" &&
      explicitStrategy !== "sequence" &&
      explicitStrategy !== "swimlane" &&
      explicitStrategy !== "interaction" &&
      graph.metadata?.readingDirection !== "top_to_bottom";

    if (useNetworkLayout) {
      // Circular network-graph layout: uses same algorithm as computeGraphLayout
      // but operates directly on SemanticEntity list so no primitiveType filter is needed.
      const graphNodeInputs: GraphNodeInput[] = activeEntities.map((e) => ({
        id: e.id,
        label: e.label || String(e.value ?? e.id),
      }));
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

      for (const entity of activeEntities) {
        const prevPos = previousLayout?.get(entity.id);
        if (prevPos) {
          positions.set(entity.id, prevPos);
        } else {
          const pos = networkLayout.positions.get(entity.id);
          if (pos) {
            positions.set(entity.id, pos);
          }
        }
      }
    } else {

    // Group by rank
    const rankGroups = new Map<number, SemanticEntity[]>();
    for (const entity of activeEntities) {
      const rank = ranks.get(entity.id) ?? 0;
      const group = rankGroups.get(rank) ?? [];
      group.push(entity);
      rankGroups.set(rank, group);
    }

    const distinctRanks = Array.from(rankGroups.keys()).sort((a, b) => a - b);
    const allAtRankZero = distinctRanks.length === 1 && distinctRanks[0] === 0;

    if (allAtRankZero && activeEntities.length > 4) {
      // Balanced 2D Grid Layout for disconnected or parallel entities
      const cols = Math.min(4, Math.ceil(Math.sqrt(activeEntities.length)));
      const cellGapX = 40;
      const cellGapY = 32;

      // Compute column widths and row heights dynamically
      const colWidths: number[] = new Array(cols).fill(120);
      const rowHeights: number[] = [];

      for (let i = 0; i < activeEntities.length; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const b = deriveEntityBounds(activeEntities[i]);
        colWidths[col] = Math.max(colWidths[col], b.width);
        rowHeights[row] = Math.max(rowHeights[row] ?? 0, b.height);
      }

      for (let i = 0; i < activeEntities.length; i++) {
        const ent = activeEntities[i];
        const prevPos = previousLayout?.get(ent.id);
        if (prevPos) {
          positions.set(ent.id, prevPos);
        } else {
          const col = i % cols;
          const row = Math.floor(i / cols);
          let x = origin.x;
          for (let c = 0; c < col; c++) {
            x += colWidths[c] + cellGapX;
          }
          let y = origin.y;
          for (let r = 0; r < row; r++) {
            y += rowHeights[r] + cellGapY;
          }
          positions.set(ent.id, { x, y });
        }
      }
    } else if (graph.metadata?.readingDirection === "top_to_bottom") {
      // Multi-Rank DAG Vertical Progression (Top to Bottom)
      let currentY = origin.y;

      // Calculate dynamic clearance based on edge labels between ranks
      let maxInterRankLabelWidth = 0;
      for (const rel of graph.relationships.values()) {
        const src = resolveEntityId(rel.sourceEntityId);
        const tgt = resolveEntityId(rel.targetEntityId);
        const rSrc = ranks.get(src);
        const rTgt = ranks.get(tgt);
        if (rSrc !== undefined && rTgt !== undefined && rSrc !== rTgt) {
          const lbl =
            rel.label || (rel.properties?.label as string | undefined) || "";
          if (lbl) {
            maxInterRankLabelWidth = Math.max(
              maxInterRankLabelWidth,
              Math.min(220, lbl.length * 7.5 + 40),
            );
          }
        }
      }

      const rowGap = Math.max(
        70,
        maxInterRankLabelWidth > 0
          ? Math.round(maxInterRankLabelWidth / 2 + 50)
          : 70,
      );
      const colGap = 48;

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
      const centerX = origin.x + maxOverallWidth / 2;

      for (const rank of distinctRanks) {
        const ents = rankGroups.get(rank) ?? [];
        const rowH = rankMaxHeights.get(rank) ?? 60;
        const totalW = rankWidths.get(rank) ?? 140;
        let currentX = Math.max(origin.x, centerX - totalW / 2);

        for (const ent of ents) {
          const b = deriveEntityBounds(ent);
          const prevPos = previousLayout?.get(ent.id);
          if (prevPos) {
            positions.set(ent.id, prevPos);
          } else {
            const nodeY = currentY + Math.round((rowH - b.height) / 2);
            positions.set(ent.id, { x: currentX, y: nodeY });
          }
          currentX += b.width + colGap;
        }

        currentY += rowH + rowGap;
      }
    } else {
      // Multi-Rank DAG / Pipeline Layout (Left to Right)
      let currentX = origin.x;

      // Calculate dynamic clearance based on edge labels between ranks
      let maxInterRankLabelWidth = 0;
      for (const rel of graph.relationships.values()) {
        const src = resolveEntityId(rel.sourceEntityId);
        const tgt = resolveEntityId(rel.targetEntityId);
        const rSrc = ranks.get(src);
        const rTgt = ranks.get(tgt);
        if (rSrc !== undefined && rTgt !== undefined && rSrc !== rTgt) {
          const lbl =
            rel.label || (rel.properties?.label as string | undefined) || "";
          if (lbl) {
            maxInterRankLabelWidth = Math.max(
              maxInterRankLabelWidth,
              Math.min(220, lbl.length * 7.5 + 40),
            );
          }
        }
      }

      const colGap = Math.max(
        90,
        maxInterRankLabelWidth > 0 ? maxInterRankLabelWidth + 56 : 100,
      );
      const rowGap = 36;

      // Compute total height for each rank to vertically center groups
      const rankHeights = new Map<number, number>();
      const rankMaxWidths = new Map<number, number>();

      for (const [rank, ents] of rankGroups.entries()) {
        let maxW = 100;
        let totalH = 0;
        for (let i = 0; i < ents.length; i++) {
          const b = deriveEntityBounds(ents[i]);
          maxW = Math.max(maxW, b.width);
          totalH += b.height + (i > 0 ? rowGap : 0);
        }
        rankMaxWidths.set(rank, maxW);
        rankHeights.set(rank, totalH);
      }

      const maxOverallHeight = Math.max(
        ...Array.from(rankHeights.values()),
        120,
      );
      const centerY = origin.y + maxOverallHeight / 2;

      for (const rank of distinctRanks) {
        const ents = rankGroups.get(rank) ?? [];
        const colW = rankMaxWidths.get(rank) ?? 140;
        const totalH = rankHeights.get(rank) ?? 100;
        let currentY = Math.max(origin.y, centerY - totalH / 2);

        for (const ent of ents) {
          const b = deriveEntityBounds(ent);
          const prevPos = previousLayout?.get(ent.id);
          if (prevPos) {
            positions.set(ent.id, prevPos);
          } else {
            // Horizontally center node within column
            const nodeX = currentX + Math.round((colW - b.width) / 2);
            positions.set(ent.id, { x: nodeX, y: currentY });
          }
          currentY += b.height + rowGap;
        }

        currentX += colW + colGap;
      }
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
    const prevPos = previousLayout?.get(ann.id);
    if (prevPos) {
      positions.set(ann.id, prevPos);
      continue;
    }

    const annBounds = deriveEntityBounds(ann);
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
      // Place in top-right or lower-right region alongside scene
      const sceneB = computeSceneBounds(placedPrimaryBounds);
      const annX = sceneB.width > 0 ? sceneB.x + sceneB.width + 40 : origin.x;
      const annY = sceneB.y > 0 ? sceneB.y : origin.y;
      positions.set(ann.id, { x: annX, y: annY });
      placedPrimaryBounds.push({ ...annBounds, x: annX, y: annY });
    }
  }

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
        const tm = measureTextBounds(label, 14, 20);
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
      const label = entity.label || String(entity.value ?? "");
      if (label && label.length > 3) {
        const tm = measureTextBounds(label, 13, 20);
        w = Math.max(baseDiameter, tm.width + 24);
        h = Math.max(baseDiameter, tm.height + 20);
      } else {
        w = baseDiameter;
        h = baseDiameter;
      }
      break;
    }
    case "Container":
    case "Box":
    case "Rectangle":
    case "Group": {
      w = (entity.properties?.width as number) ?? 200;
      h = (entity.properties?.height as number) ?? 140;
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
      w = (entity.properties?.width as number) ?? 120;
      h = (entity.properties?.height as number) ?? 60;
      break;
    case "Actor":
      w = (entity.properties?.width as number) ?? 110;
      h = (entity.properties?.height as number) ?? 54;
      break;
    case "Packet":
    case "Message":
    case "MessagePacket":
      w = (entity.properties?.width as number) ?? 90;
      h = (entity.properties?.height as number) ?? 36;
      break;
    case "Table": {
      const tb = computeTableEntityBounds(entity);
      w = (entity.properties?.width as number) ?? tb.width;
      h = (entity.properties?.height as number) ?? tb.height;
      break;
    }
    case "DatabaseNode":
      w = (entity.properties?.width as number) ?? 140;
      h = (entity.properties?.height as number) ?? 70;
      break;
    case "StateNode":
      w = (entity.properties?.width as number) ?? 90;
      h = (entity.properties?.height as number) ?? 50;
      break;
    case "ProcessNode":
      w = (entity.properties?.width as number) ?? 130;
      h = (entity.properties?.height as number) ?? 56;
      break;
    case "MemoryBlock":
      w = (entity.properties?.width as number) ?? 120;
      h = (entity.properties?.height as number) ?? 48;
      break;
    case "Ray":
    case "TrajectoryRay":
      w = (entity.properties?.width as number) ?? 160;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "Medium":
      w = (entity.properties?.width as number) ?? 220;
      h = (entity.properties?.height as number) ?? 140;
      break;
    case "Boundary":
      w = (entity.properties?.width as number) ?? 180;
      h = (entity.properties?.height as number) ?? 32;
      break;
    case "Decision":
    case "DecisionNode":
      w = (entity.properties?.width as number) ?? 100;
      h = (entity.properties?.height as number) ?? 70;
      break;
    case "CircleNode": {
      const diameter = (entity.properties?.diameter as number) ?? 70;
      w = diameter;
      h = diameter;
      break;
    }
    case "QueueItem":
      w = (entity.properties?.width as number) ?? 60;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "EquationBlock":
      w = (entity.properties?.width as number) ?? 160;
      h = (entity.properties?.height as number) ?? 44;
      break;
    case "Card":
    case "Panel":
      w = (entity.properties?.width as number) ?? 200;
      h = (entity.properties?.height as number) ?? 120;
      break;
    case "Cluster":
      w = (entity.properties?.width as number) ?? 240;
      h = (entity.properties?.height as number) ?? 160;
      break;
    case "Record":
    case "TableRecord":
      w = (entity.properties?.width as number) ?? 140;
      h = (entity.properties?.height as number) ?? 36;
      break;
    case "Header":
      w = (entity.properties?.width as number) ?? 140;
      h = (entity.properties?.height as number) ?? 32;
      break;
    case "Cell":
      w = (entity.properties?.width as number) ?? 60;
      h = (entity.properties?.height as number) ?? 36;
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
    default: {
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const tm = measureTextBounds(label, 14, 28);
        w = Math.min(260, Math.max(100, tm.width + 36));
        h = Math.max(52, tm.height + 24);
      } else {
        w = 120;
        h = 56;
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

/**
 * Resolves layout collisions by shifting colliding non-fixed items with semantic clearance.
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

  const maxPasses = 5;
  for (let pass = 0; pass < maxPasses; pass++) {
    let hadCollision = false;

    for (let i = 0; i < currentBoxes.length; i++) {
      for (let j = i + 1; j < currentBoxes.length; j++) {
        const boxA = currentBoxes[i];
        const boxB = currentBoxes[j];

        if (checkAABBCollision(boxA, boxB, clearance)) {
          hadCollision = true;
          // Target box is non-fixed
          const targetBox = boxB.fixed && !boxA.fixed ? boxA : boxB;
          const anchorBox = targetBox === boxB ? boxA : boxB;

          // Displace primarily vertically downwards or horizontally to the right
          const overlapY =
            anchorBox.y + anchorBox.height + clearance - targetBox.y;
          const overlapX =
            anchorBox.x + anchorBox.width + clearance - targetBox.x;

          if (Math.abs(overlapY) <= Math.abs(overlapX)) {
            targetBox.y = anchorBox.y + anchorBox.height + clearance;
          } else {
            targetBox.x = anchorBox.x + anchorBox.width + clearance;
          }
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
