/**
 * Universal Obstacle-Aware Connector Router — Cognora 5.0
 *
 * Computes collision-free, readable connector paths between semantic entities.
 * Features:
 * 1. Multi-candidate routing (direct, top/bottom/left/right flanks, multi-track corridors).
 * 2. Parallel connector track separation (avoids stacking lines between the same nodes).
 * 3. Obstacle avoidance (never cuts through primary entities).
 * 4. Cost-based evaluation selecting the cleanest visual path.
 * 5. Normalized Euclidean cost metric across all candidates (no Manhattan/Euclidean mismatch).
 */

import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type { BoundingBox } from "../connector-renderer";

export interface CandidateRoute {
  name: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  points: LocalPoint[];
  isElbowed: boolean;
  cost: number;
}

export interface RouteOptions {
  sourceShape?: "rectangle" | "ellipse";
  targetShape?: "rectangle" | "ellipse";
  laneIndex?: number; // For parallel connectors: 0, 1, 2...
  totalLanes?: number;
  /** Perpendicular port offset (px) along source edge for multi-fan-out separation */
  sourcePortOffset?: number;
  /** Perpendicular port offset (px) along target edge for multi-fan-in separation */
  targetPortOffset?: number;
  preferredRouting?: "direct" | "elbowed" | "auto";
  /** Already-routed connector polylines (world coordinates) for crossing avoidance */
  existingRoutes?: ReadonlyArray<{
    points: ReadonlyArray<{ x: number; y: number }>;
  }>;
  /** Placed edge-label boxes (world coordinates) to avoid routing over */
  labelObstacles?: ReadonlyArray<BoundingBox>;
}

/**
 * Tests whether two 2D segments [a1, a2] and [b1, b2] intersect in their interiors.
 */
export function segmentsIntersect(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number },
): boolean {
  const ccw = (
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    p3: { x: number; y: number },
  ) => (p3.y - p1.y) * (p2.x - p1.x) - (p2.y - p1.y) * (p3.x - p1.x);

  const eps = 1e-6;
  const minAx = Math.min(a1.x, a2.x) + 1;
  const maxAx = Math.max(a1.x, a2.x) - 1;
  const minAy = Math.min(a1.y, a2.y) + 1;
  const maxAy = Math.max(a1.y, a2.y) - 1;
  const minBx = Math.min(b1.x, b2.x) + 1;
  const maxBx = Math.max(b1.x, b2.x) - 1;
  const minBy = Math.min(b1.y, b2.y) + 1;
  const maxBy = Math.max(b1.y, b2.y) - 1;

  if (maxAx < minBx || maxBx < minAx || maxAy < minBy || maxBy < minAy) {
    return false;
  }

  const d1 = ccw(a1, a2, b1);
  const d2 = ccw(a1, a2, b2);
  const d3 = ccw(b1, b2, a1);
  const d4 = ccw(b1, b2, a2);

  return (
    ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
    ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))
  );
}

function polylineCrossingPenalty(
  worldPts: ReadonlyArray<{ x: number; y: number }>,
  existingRoutes?: ReadonlyArray<{
    points: ReadonlyArray<{ x: number; y: number }>;
  }>,
  labelObstacles?: ReadonlyArray<BoundingBox>,
): number {
  let penalty = 0;
  if (existingRoutes && existingRoutes.length > 0) {
    for (const other of existingRoutes) {
      let crossedThisRoute = false;
      for (let i = 0; i < worldPts.length - 1 && !crossedThisRoute; i++) {
        for (let j = 0; j < other.points.length - 1; j++) {
          if (
            segmentsIntersect(
              worldPts[i],
              worldPts[i + 1],
              other.points[j],
              other.points[j + 1],
            )
          ) {
            penalty += 350;
            crossedThisRoute = true;
            break;
          }
        }
      }
    }
  }
  if (labelObstacles && labelObstacles.length > 0) {
    for (const lbl of labelObstacles) {
      if (polylineIntersectsBox([...worldPts], lbl, 4)) {
        penalty += 400;
      }
    }
  }
  return penalty;
}

/**
 * Tests whether a 2D line segment intersects a box with padding.
 */
export function segmentIntersectsBox(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  box: BoundingBox,
  padding = 12,
): boolean {
  const minX = box.x - padding;
  const maxX = box.x + box.width + padding;
  const minY = box.y - padding;
  const maxY = box.y + box.height + padding;

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  const p = [-dx, dx, -dy, dy];
  const q = [p1.x - minX, maxX - p1.x, p1.y - minY, maxY - p1.y];

  let u1 = 0;
  let u2 = 1;

  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) {
        return false;
      }
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0 && u1 < t) {
        u1 = t;
      } else if (p[i] > 0 && u2 > t) {
        u2 = t;
      }
    }
  }

  return u1 <= u2 && u1 < 0.99 && u2 > 0.01;
}

/**
 * Checks if a polyline (series of segments) intersects a box.
 */
export function polylineIntersectsBox(
  points: { x: number; y: number }[],
  box: BoundingBox,
  padding = 10,
): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    if (segmentIntersectsBox(points[i], points[i + 1], box, padding)) {
      return true;
    }
  }
  return false;
}

function computeShapePerimeterPoint(
  bounds: BoundingBox,
  targetCenter: { x: number; y: number },
  isEllipse: boolean,
): { x: number; y: number } {
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const dx = targetCenter.x - cx;
  const dy = targetCenter.y - cy;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: cx, y: cy };
  }
  const rx = Math.max(bounds.width / 2, 1);
  const ry = Math.max(bounds.height / 2, 1);
  if (isEllipse) {
    const theta = Math.atan2(dy, dx);
    return {
      x: cx + rx * Math.cos(theta),
      y: cy + ry * Math.sin(theta),
    };
  }
  const tx = Math.abs(dx) > 0.0001 ? rx / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 0.0001 ? ry / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return {
    x: cx + t * dx,
    y: cy + t * dy,
  };
}

/**
 * Computes Euclidean length of a polyline through world-coordinate points.
 */
function polylineLength(points: { x: number; y: number }[]): number {
  let len = 0;
  for (let i = 0; i < points.length - 1; i++) {
    len += Math.hypot(
      points[i + 1].x - points[i].x,
      points[i + 1].y - points[i].y,
    );
  }
  return len;
}

/**
 * Computes the optimal, lowest-cost obstacle-avoiding route for a connector.
 *
 * Routing candidates (all evaluated, lowest cost wins):
 *   1. direct       — straight line from source perimeter to target perimeter
 *   2. top-flank    — detour above all obstacles in the horizontal span
 *   3. bottom-flank — detour below all obstacles in the horizontal span
 *   4. right-flank  — detour right of all obstacles in the vertical span
 *   5. left-flank   — detour left of all obstacles in the vertical span
 *
 * Cost model: Euclidean polyline length + 120 per 90° bend + 50000 per obstacle intersection.
 * All candidates use the same metric so there is no systematic bias toward direct routes.
 */
export function computeOptimalRoute(
  sourceBounds: BoundingBox,
  targetBounds: BoundingBox,
  obstacles: BoundingBox[],
  options?: RouteOptions,
): CandidateRoute {
  const laneIdx = options?.laneIndex ?? 0;
  const totalLanes = options?.totalLanes ?? 1;
  // laneOffset: perpendicular displacement for parallel connectors (signed, centered at 0)
  const laneOffset = totalLanes > 1 ? (laneIdx - (totalLanes - 1) / 2) * 34 : 0;

  const srcCx = sourceBounds.x + sourceBounds.width / 2;
  const srcCy = sourceBounds.y + sourceBounds.height / 2;
  const tgtCx = targetBounds.x + targetBounds.width / 2;
  const tgtCy = targetBounds.y + targetBounds.height / 2;

  const dx = tgtCx - srcCx;
  const dy = tgtCy - srcCy;
  const isHorizontal = Math.abs(dx) >= Math.abs(dy);

  // Exclude obstacles that overlap with source or target bounds (use generous 8px tolerance
  // so compound child elements of entities are not treated as foreign obstacles).
  const relevantObstacles = obstacles.filter((obs) => {
    const srcOverlap =
      obs.x < sourceBounds.x + sourceBounds.width + 8 &&
      obs.x + obs.width > sourceBounds.x - 8 &&
      obs.y < sourceBounds.y + sourceBounds.height + 8 &&
      obs.y + obs.height > sourceBounds.y - 8;
    const tgtOverlap =
      obs.x < targetBounds.x + targetBounds.width + 8 &&
      obs.x + obs.width > targetBounds.x - 8 &&
      obs.y < targetBounds.y + targetBounds.height + 8 &&
      obs.y + obs.height > targetBounds.y - 8;
    return !srcOverlap && !tgtOverlap;
  });

  const BEND_PENALTY = 120; // Added per 90° turn
  const OBSTACLE_PENALTY = 50000; // Per obstacle intersection

  const candidates: CandidateRoute[] = [];

  // =========================================================================
  // 1. Direct Candidate Route
  // =========================================================================
  let directStartX: number;
  let directStartY: number;
  let directEndX: number;
  let directEndY: number;

  const isSourceEllipse = options?.sourceShape === "ellipse";
  const isTargetEllipse = options?.targetShape === "ellipse";

  if (isSourceEllipse || isTargetEllipse) {
    const pStart = computeShapePerimeterPoint(
      sourceBounds,
      { x: tgtCx, y: tgtCy },
      isSourceEllipse,
    );
    const pEnd = computeShapePerimeterPoint(
      targetBounds,
      { x: srcCx, y: srcCy },
      isTargetEllipse,
    );
    const srcPort = options?.sourcePortOffset ?? 0;
    const tgtPort = options?.targetPortOffset ?? 0;
    if (laneOffset !== 0 || srcPort !== 0 || tgtPort !== 0) {
      let canDx = tgtCx - srcCx;
      let canDy = tgtCy - srcCy;
      if (canDx < 0 || (canDx === 0 && canDy < 0)) {
        canDx = -canDx;
        canDy = -canDy;
      }
      const canLen = Math.hypot(canDx, canDy) || 1;
      const normX = -canDy / canLen;
      const normY = canDx / canLen;
      directStartX = pStart.x + normX * (laneOffset + srcPort);
      directStartY = pStart.y + normY * (laneOffset + srcPort);
      directEndX = pEnd.x + normX * (laneOffset + tgtPort);
      directEndY = pEnd.y + normY * (laneOffset + tgtPort);
    } else {
      directStartX = pStart.x;
      directStartY = pStart.y;
      directEndX = pEnd.x;
      directEndY = pEnd.y;
    }
  } else if (isHorizontal) {
    const srcOff = Math.max(
      -sourceBounds.height * 0.34,
      Math.min(sourceBounds.height * 0.34, laneOffset + (options?.sourcePortOffset ?? 0)),
    );
    const tgtOff = Math.max(
      -targetBounds.height * 0.34,
      Math.min(targetBounds.height * 0.34, laneOffset + (options?.targetPortOffset ?? 0)),
    );
    if (dx > 0) {
      directStartX = sourceBounds.x + sourceBounds.width;
      directStartY = srcCy + srcOff;
      directEndX = targetBounds.x;
      directEndY = tgtCy + tgtOff;
    } else {
      directStartX = sourceBounds.x;
      directStartY = srcCy + srcOff;
      directEndX = targetBounds.x + targetBounds.width;
      directEndY = tgtCy + tgtOff;
    }
  } else if (dy > 0) {
    const srcOff = Math.max(
      -sourceBounds.width * 0.34,
      Math.min(sourceBounds.width * 0.34, laneOffset + (options?.sourcePortOffset ?? 0)),
    );
    const tgtOff = Math.max(
      -targetBounds.width * 0.34,
      Math.min(targetBounds.width * 0.34, laneOffset + (options?.targetPortOffset ?? 0)),
    );
    directStartX = srcCx + srcOff;
    directStartY = sourceBounds.y + sourceBounds.height;
    directEndX = tgtCx + tgtOff;
    directEndY = targetBounds.y;
  } else {
    const srcOff = Math.max(
      -sourceBounds.width * 0.34,
      Math.min(sourceBounds.width * 0.34, laneOffset + (options?.sourcePortOffset ?? 0)),
    );
    const tgtOff = Math.max(
      -targetBounds.width * 0.34,
      Math.min(targetBounds.width * 0.34, laneOffset + (options?.targetPortOffset ?? 0)),
    );
    directStartX = srcCx + srcOff;
    directStartY = sourceBounds.y;
    directEndX = tgtCx + tgtOff;
    directEndY = targetBounds.y + targetBounds.height;
  }

  const directWorldPts = [
    { x: directStartX, y: directStartY },
    { x: directEndX, y: directEndY },
  ];

  if (options?.preferredRouting === "direct") {
    return {
      name: "direct",
      startX: directStartX,
      startY: directStartY,
      endX: directEndX,
      endY: directEndY,
      points: [
        pointFrom(0, 0) as LocalPoint,
        pointFrom(
          directEndX - directStartX,
          directEndY - directStartY,
        ) as LocalPoint,
      ],
      isElbowed: false,
      cost: 0,
    };
  }

  let directCost = polylineLength(directWorldPts);
  for (const obs of relevantObstacles) {
    if (segmentIntersectsBox(directWorldPts[0], directWorldPts[1], obs, 6)) {
      directCost += OBSTACLE_PENALTY;
    }
  }
  directCost += polylineCrossingPenalty(
    directWorldPts,
    options?.existingRoutes,
    options?.labelObstacles,
  );
  if (options?.preferredRouting === "elbowed") {
    directCost += 800;
  }

  candidates.push({
    name: "direct",
    startX: directStartX,
    startY: directStartY,
    endX: directEndX,
    endY: directEndY,
    points: [
      pointFrom(0, 0) as LocalPoint,
      pointFrom(
        directEndX - directStartX,
        directEndY - directStartY,
      ) as LocalPoint,
    ],
    isElbowed: false,
    cost: directCost,
  });

  // Precompute bounding spans for flank & corridor clearance calculations
  const hSpanMin = Math.min(sourceBounds.x, targetBounds.x);
  const hSpanMax = Math.max(
    sourceBounds.x + sourceBounds.width,
    targetBounds.x + targetBounds.width,
  );
  const vSpanMin = Math.min(sourceBounds.y, targetBounds.y);
  const vSpanMax = Math.max(
    sourceBounds.y + sourceBounds.height,
    targetBounds.y + targetBounds.height,
  );
  const flankLaneSpread = laneIdx * 18 + Math.abs(laneOffset);

  const registerElbowCandidate = (
    name: string,
    worldPts: Array<{ x: number; y: number }>,
    bends: number,
  ) => {
    const startPt = worldPts[0];
    const endPt = worldPts[worldPts.length - 1];
    let cost = polylineLength(worldPts) + bends * BEND_PENALTY;
    for (const obs of relevantObstacles) {
      if (polylineIntersectsBox(worldPts, obs, 12)) {
        cost += OBSTACLE_PENALTY;
      }
    }
    // Never allow middle segments of multi-segment routes to pass through source or target interiors
    if (worldPts.length > 2) {
      const innerSource: BoundingBox = {
        x: sourceBounds.x + 8,
        y: sourceBounds.y + 8,
        width: Math.max(4, sourceBounds.width - 16),
        height: Math.max(4, sourceBounds.height - 16),
      };
      const innerTarget: BoundingBox = {
        x: targetBounds.x + 8,
        y: targetBounds.y + 8,
        width: Math.max(4, targetBounds.width - 16),
        height: Math.max(4, targetBounds.height - 16),
      };
      for (let i = 1; i < worldPts.length - 2; i++) {
        if (
          segmentIntersectsBox(worldPts[i], worldPts[i + 1], innerSource, 0) ||
          segmentIntersectsBox(worldPts[i], worldPts[i + 1], innerTarget, 0)
        ) {
          cost += OBSTACLE_PENALTY;
        }
      }
    }
    cost += polylineCrossingPenalty(
      worldPts,
      options?.existingRoutes,
      options?.labelObstacles,
    );
    candidates.push({
      name,
      startX: startPt.x,
      startY: startPt.y,
      endX: endPt.x,
      endY: endPt.y,
      points: worldPts.map(
        (p) => pointFrom(p.x - startPt.x, p.y - startPt.y) as LocalPoint,
      ),
      isElbowed: true,
      cost,
    });
  };

  // =========================================================================
  // 1b. Orthogonal S-Bend & L-Bend Corridor Routes
  // Ideal for ranked layers, staggered nodes, and avoiding crossing direct edges.
  // =========================================================================
  if (Math.abs(dx) > 24 && Math.abs(dy) > 24) {
    const srcPortOff = options?.sourcePortOffset ?? 0;
    const tgtPortOff = options?.targetPortOffset ?? 0;

    // Horizontal S-bend (exit side -> vertical corridor -> enter side)
    const hSrcX =
      dx >= 0 ? sourceBounds.x + sourceBounds.width : sourceBounds.x;
    const hTgtX =
      dx >= 0 ? targetBounds.x : targetBounds.x + targetBounds.width;
    const hSrcY =
      srcCy +
      Math.max(
        -sourceBounds.height * 0.34,
        Math.min(sourceBounds.height * 0.34, laneOffset + srcPortOff),
      );
    const hTgtY =
      tgtCy +
      Math.max(
        -targetBounds.height * 0.34,
        Math.min(targetBounds.height * 0.34, laneOffset + tgtPortOff),
      );
    const midX = (hSrcX + hTgtX) / 2 + laneOffset;
    if ((dx >= 0 && hTgtX > hSrcX + 16) || (dx < 0 && hSrcX > hTgtX + 16)) {
      registerElbowCandidate(
        "h-sbend",
        [
          { x: hSrcX, y: hSrcY },
          { x: midX, y: hSrcY },
          { x: midX, y: hTgtY },
          { x: hTgtX, y: hTgtY },
        ],
        2,
      );
    }

    // Vertical S-bend (exit top/bottom -> horizontal corridor -> enter top/bottom)
    const vSrcY =
      dy >= 0 ? sourceBounds.y + sourceBounds.height : sourceBounds.y;
    const vTgtY =
      dy >= 0 ? targetBounds.y : targetBounds.y + targetBounds.height;
    const vSrcX =
      srcCx +
      Math.max(
        -sourceBounds.width * 0.34,
        Math.min(sourceBounds.width * 0.34, laneOffset + srcPortOff),
      );
    const vTgtX =
      tgtCx +
      Math.max(
        -targetBounds.width * 0.34,
        Math.min(targetBounds.width * 0.34, laneOffset + tgtPortOff),
      );
    const midY = (vSrcY + vTgtY) / 2 + laneOffset;
    if ((dy >= 0 && vTgtY > vSrcY + 16) || (dy < 0 && vSrcY > vTgtY + 16)) {
      registerElbowCandidate(
        "v-sbend",
        [
          { x: vSrcX, y: vSrcY },
          { x: vSrcX, y: midY },
          { x: vTgtX, y: midY },
          { x: vTgtX, y: vTgtY },
        ],
        2,
      );
    }

    // HV L-bend (exit side horizontally to target X center, then vertically into target)
    registerElbowCandidate(
      "hv-elbow",
      [
        { x: hSrcX, y: hSrcY },
        { x: vTgtX, y: hSrcY },
        { x: vTgtX, y: vTgtY },
      ],
      1,
    );

    // VH L-bend (exit vertically to target Y center, then horizontally into target)
    registerElbowCandidate(
      "vh-elbow",
      [
        { x: vSrcX, y: vSrcY },
        { x: vSrcX, y: hTgtY },
        { x: hTgtX, y: hTgtY },
      ],
      1,
    );
  }

  // =========================================================================
  // 2. Top Flank Route
  // Detours upward. Lane offset applied horizontally (perpendicular to up/down direction).
  // =========================================================================
  let minTop = Math.min(sourceBounds.y, targetBounds.y);
  for (const obs of relevantObstacles) {
    if (obs.x + obs.width >= hSpanMin && obs.x <= hSpanMax) {
      minTop = Math.min(minTop, obs.y);
    }
  }
  const topFlankY = minTop - 36 - flankLaneSpread;
  const topStartX = srcCx + laneOffset;
  const topStartY = sourceBounds.y;
  const topEndX = tgtCx + laneOffset;
  const topEndY = targetBounds.y;

  const topWorldPoints = [
    { x: topStartX, y: topStartY },
    { x: topStartX, y: topFlankY },
    { x: topEndX, y: topFlankY },
    { x: topEndX, y: topEndY },
  ];
  registerElbowCandidate("top-flank", topWorldPoints, 2);

  // =========================================================================
  // 3. Bottom Flank Route
  // =========================================================================
  let maxBottom = Math.max(
    sourceBounds.y + sourceBounds.height,
    targetBounds.y + targetBounds.height,
  );
  for (const obs of relevantObstacles) {
    if (obs.x + obs.width >= hSpanMin && obs.x <= hSpanMax) {
      maxBottom = Math.max(maxBottom, obs.y + obs.height);
    }
  }
  const bottomFlankY = maxBottom + 36 + flankLaneSpread;
  const botStartX = srcCx + laneOffset;
  const botStartY = sourceBounds.y + sourceBounds.height;
  const botEndX = tgtCx + laneOffset;
  const botEndY = targetBounds.y + targetBounds.height;

  const botWorldPoints = [
    { x: botStartX, y: botStartY },
    { x: botStartX, y: bottomFlankY },
    { x: botEndX, y: bottomFlankY },
    { x: botEndX, y: botEndY },
  ];
  registerElbowCandidate("bottom-flank", botWorldPoints, 2);

  // =========================================================================
  // 4. Right Flank Route
  // Detours rightward. Lane offset applied vertically (perpendicular to right direction).
  // =========================================================================
  let maxRight = Math.max(
    sourceBounds.x + sourceBounds.width,
    targetBounds.x + targetBounds.width,
  );
  for (const obs of relevantObstacles) {
    if (obs.y + obs.height >= vSpanMin && obs.y <= vSpanMax) {
      maxRight = Math.max(maxRight, obs.x + obs.width);
    }
  }
  const rightFlankX = maxRight + 36 + flankLaneSpread;
  const rStartX = sourceBounds.x + sourceBounds.width;
  const rStartY = srcCy + laneOffset;
  const rEndX = targetBounds.x + targetBounds.width;
  const rEndY = tgtCy + laneOffset;

  const rightWorldPoints = [
    { x: rStartX, y: rStartY },
    { x: rightFlankX, y: rStartY },
    { x: rightFlankX, y: rEndY },
    { x: rEndX, y: rEndY },
  ];
  registerElbowCandidate("right-flank", rightWorldPoints, 2);

  // =========================================================================
  // 5. Left Flank Route
  // Detours leftward past all obstacles in the vertical span.
  // Lane offset applied vertically (perpendicular to left direction).
  // =========================================================================
  let minLeft = Math.min(sourceBounds.x, targetBounds.x);
  for (const obs of relevantObstacles) {
    if (obs.y + obs.height >= vSpanMin && obs.y <= vSpanMax) {
      minLeft = Math.min(minLeft, obs.x);
    }
  }
  const leftFlankX = minLeft - 36 - flankLaneSpread;
  const lStartX = sourceBounds.x;
  const lStartY = srcCy + laneOffset;
  const lEndX = targetBounds.x;
  const lEndY = tgtCy + laneOffset;

  const leftWorldPoints = [
    { x: lStartX, y: lStartY },
    { x: leftFlankX, y: lStartY },
    { x: leftFlankX, y: lEndY },
    { x: lEndX, y: lEndY },
  ];
  registerElbowCandidate("left-flank", leftWorldPoints, 2);

  // =========================================================================
  // Pick the candidate with lowest cost
  // =========================================================================
  candidates.sort((a, b) => a.cost - b.cost);
  return candidates[0];
}

export type ConnectorVariant =
  | "straight"
  | "elbow"
  | "orthogonal"
  | "curved"
  | "bezier"
  | "arc"
  | "bidirectional"
  | "dashed"
  | "dotted"
  | "branching";

/**
 * Snaps a free-form point to the nearest connection anchor on a target bounding box
 * when within `snapRadius` pixels.
 */
export function snapPointToElementAnchors(
  point: { x: number; y: number },
  bounds: { id?: string; x: number; y: number; width: number; height: number },
  snapRadius = 24,
): { snapped: boolean; x: number; y: number; side?: "top" | "right" | "bottom" | "left" } {
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const anchors: Array<{ side: "top" | "right" | "bottom" | "left"; x: number; y: number }> = [
    { side: "top", x: cx, y: bounds.y },
    { side: "right", x: bounds.x + bounds.width, y: cy },
    { side: "bottom", x: cx, y: bounds.y + bounds.height },
    { side: "left", x: bounds.x, y: cy },
  ];

  let best: (typeof anchors)[number] | null = null;
  let bestDist = Infinity;
  for (const a of anchors) {
    const d = Math.hypot(point.x - a.x, point.y - a.y);
    if (d <= snapRadius && d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  if (!best) return { snapped: false, x: point.x, y: point.y };
  return { snapped: true, x: best.x, y: best.y, side: best.side };
}

/**
 * Generates local control points for curved, bezier, and arc connector variants.
 */
export function computeCurveRoutePoints(
  dx: number,
  dy: number,
  variant: "curved" | "bezier" | "arc",
): LocalPoint[] {
  if (variant === "bezier") {
    return [
      pointFrom(0, 0),
      pointFrom(Math.round(dx * 0.45), 0),
      pointFrom(Math.round(dx * 0.55), dy),
      pointFrom(dx, dy),
    ];
  }
  if (variant === "arc") {
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const lift = Math.max(36, Math.round(len * 0.28));
    return [
      pointFrom(0, 0),
      pointFrom(Math.round(dx * 0.5 + nx * lift), Math.round(dy * 0.5 + ny * lift)),
      pointFrom(dx, dy),
    ];
  }
  // "curved"
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const offset = Math.max(20, Math.round(len * 0.14));
  return [
    pointFrom(0, 0),
    pointFrom(Math.round(dx * 0.5 + nx * offset), Math.round(dy * 0.5 + ny * offset)),
    pointFrom(dx, dy),
  ];
}
