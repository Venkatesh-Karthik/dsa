/**
 * Cognora Leader Line Geometry Engine
 *
 * Mathematically calculates the dynamic stem / leader line connecting a floating
 * teaching callout card to its target visual entity on the canvas.
 *
 * Invariants:
 * - Operates purely in Screen Coordinate Space (pixels).
 * - Connects the nearest appropriate edge of the callout to the target.
 * - Produces smooth SVG cubic Bezier paths.
 * - Avoids drawing through the callout or obscuring the target.
 * - Suppresses lines when callout and target are overlapping or overly tight.
 */

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface LeaderLineGeometry {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  path: string;
  side: "top" | "bottom" | "left" | "right";
  length: number;
  arrowAngle: number;
}

function clamp(val: number, min: number, max: number): number {
  if (min > max) {
    return (min + max) / 2;
  }
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes dynamic leader line geometry between callout bounds and target visual bounds.
 */
export function computeLeaderLineGeometry(
  calloutRect: ScreenRect,
  targetRect: ScreenRect,
  placement?: "above" | "below" | "left" | "right" | "floating",
  obstacles?: ScreenRect[],
): LeaderLineGeometry | null {
  // Suppress leader line if callout and target are overlapping
  const isOverlapping = !(
    calloutRect.right <= targetRect.left ||
    calloutRect.left >= targetRect.right ||
    calloutRect.bottom <= targetRect.top ||
    calloutRect.top >= targetRect.bottom
  );
  if (isOverlapping) {
    return null;
  }

  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;
  const calloutCenterX = calloutRect.left + calloutRect.width / 2;
  const calloutCenterY = calloutRect.top + calloutRect.height / 2;

  // Determine effective side if placement is "floating" or ambiguous
  let effectivePlacement: "above" | "below" | "left" | "right" = "above";

  if (placement && placement !== "floating") {
    effectivePlacement = placement;
  } else {
    const dx = calloutCenterX - targetCenterX;
    const dy = calloutCenterY - targetCenterY;

    if (Math.abs(dy) >= Math.abs(dx)) {
      effectivePlacement = dy < 0 ? "above" : "below";
    } else {
      effectivePlacement = dx < 0 ? "left" : "right";
    }
  }

  let startX = 0;
  let startY = 0;
  let endX = 0;
  let endY = 0;
  let side: LeaderLineGeometry["side"] = "bottom";

  const CALLOUT_MARGIN = 14;
  const TARGET_GAP = 5; // distance from target boundary so arrow tip is clearly visible

  switch (effectivePlacement) {
    case "above": {
      // Callout is above target -> stem exits bottom of callout
      side = "bottom";
      startY = calloutRect.bottom;
      startX = clamp(
        targetCenterX,
        calloutRect.left + CALLOUT_MARGIN,
        calloutRect.right - CALLOUT_MARGIN,
      );

      endX = clamp(targetCenterX, targetRect.left + 6, targetRect.right - 6);
      endY = targetRect.top - TARGET_GAP;
      break;
    }
    case "below": {
      // Callout is below target -> stem exits top of callout
      side = "top";
      startY = calloutRect.top;
      startX = clamp(
        targetCenterX,
        calloutRect.left + CALLOUT_MARGIN,
        calloutRect.right - CALLOUT_MARGIN,
      );

      endX = clamp(targetCenterX, targetRect.left + 6, targetRect.right - 6);
      endY = targetRect.bottom + TARGET_GAP;
      break;
    }
    case "left": {
      // Callout is to left of target -> stem exits right of callout
      side = "right";
      startX = calloutRect.right;
      startY = clamp(
        targetCenterY,
        calloutRect.top + CALLOUT_MARGIN,
        calloutRect.bottom - CALLOUT_MARGIN,
      );

      endX = targetRect.left - TARGET_GAP;
      endY = clamp(targetCenterY, targetRect.top + 6, targetRect.bottom - 6);
      break;
    }
    case "right": {
      // Callout is to right of target -> stem exits left of callout
      side = "left";
      startX = calloutRect.left;
      startY = clamp(
        targetCenterY,
        calloutRect.top + CALLOUT_MARGIN,
        calloutRect.bottom - CALLOUT_MARGIN,
      );

      endX = targetRect.right + TARGET_GAP;
      endY = clamp(targetCenterY, targetRect.top + 6, targetRect.bottom - 6);
      break;
    }
  }

  // Calculate Euclidean length
  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.sqrt(dx * dx + dy * dy);

  // Suppress if too close or overlapping
  if (length < 8) {
    return null;
  }

  // Angle in degrees towards target
  const arrowAngle = (Math.atan2(dy, dx) * 180) / Math.PI;

  // Generate smooth obstacle-aware cubic Bezier path
  let cp1X = startX;
  let cp1Y = startY;
  let cp2X = endX;
  let cp2Y = endY;

  if (effectivePlacement === "above" || effectivePlacement === "below") {
    const deltaY = endY - startY;
    cp1X = startX;
    cp1Y = startY + deltaY * 0.55;
    cp2X = endX;
    cp2Y = startY + deltaY * 0.45;
  } else {
    const deltaX = endX - startX;
    cp1X = startX + deltaX * 0.55;
    cp1Y = startY;
    cp2X = startX + deltaX * 0.45;
    cp2Y = endY;
  }

  // Check if intermediate obstacles intersect the chord; if so, arch smoothly around outside the obstacle envelope
  if (obstacles && obstacles.length > 0) {
    const hitObstacles = obstacles.filter((r) => {
      const segMinX = Math.min(startX, endX) - 6;
      const segMaxX = Math.max(startX, endX) + 6;
      const segMinY = Math.min(startY, endY) - 6;
      const segMaxY = Math.max(startY, endY) + 6;
      return (
        r.right >= segMinX &&
        r.left <= segMaxX &&
        r.bottom >= segMinY &&
        r.top <= segMaxY
      );
    });
    if (hitObstacles.length > 0) {
      let minTop = Infinity;
      let maxBot = -Infinity;
      for (const r of hitObstacles) {
        minTop = Math.min(minTop, r.top);
        maxBot = Math.max(maxBot, r.bottom);
      }
      const archAboveY = Math.max(24, minTop - 44);
      const archBelowY = maxBot + 44;
      const distAbove = Math.abs(archAboveY - (startY + endY) / 2);
      const distBelow = Math.abs(archBelowY - (startY + endY) / 2);
      const archY = distAbove <= distBelow ? archAboveY : archBelowY;
      cp1X = startX + (endX - startX) * 0.25;
      cp2X = startX + (endX - startX) * 0.75;
      cp1Y = archY;
      cp2Y = archY;
    }
  }

  const path = `M ${Math.round(startX)} ${Math.round(startY)} C ${Math.round(
    cp1X,
  )} ${Math.round(cp1Y)}, ${Math.round(cp2X)} ${Math.round(
    cp2Y,
  )}, ${Math.round(endX)} ${Math.round(endY)}`;

  return {
    startX,
    startY,
    endX,
    endY,
    path,
    side,
    length,
    arrowAngle,
  };
}
