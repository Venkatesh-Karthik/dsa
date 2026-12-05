/**
 * Cognora Contextual Overlay Placement Engine
 *
 * Mathematically determines the optimal screen position for teaching/explanation cards
 * so they NEVER obscure primary visual content (nodes, connectors, labels, pointers,
 * highlighted items) or application UI controls (Navbar, Inspector, Composer, Toolbar).
 *
 * Strict Architecture:
 * - Operates purely in Application UI / Screen coordinate space.
 * - Does NOT mutate canvas elements or semantic scene state.
 * - Deterministic, pure, and testable.
 */

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ProtectedSceneElement {
  id: string;
  rect: ScreenRect;
  type: "target" | "node" | "connector" | "label" | "other";
  isHighlighted?: boolean;
}

export interface UIObstacles {
  navbar: ScreenRect;
  inspector?: ScreenRect | null;
  studio?: ScreenRect | null;
  composer?: ScreenRect | null;
  playbackBar?: ScreenRect | null;
  toolbar?: ScreenRect | null;
  zoomControls?: ScreenRect | null;
  tutor?: ScreenRect | null;
}

export interface OverlayPlacementInput {
  containerRect: { width: number; height: number };
  cardDimensions: { width: number; height: number };
  targetElementId?: string | null;
  resolvedTargetElementId?: string | null;
  containerOffset?: { left: number; top: number } | null;
  sceneElements?: readonly {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    type: string;
    points?: readonly (readonly [number, number])[];
    isDeleted?: boolean;
    customData?: Record<string, any>;
  }[];
  appState: {
    scrollX: number;
    scrollY: number;
    zoom: { value: number };
    offsetLeft?: number;
    offsetTop?: number;
  };
  isInspectorOpen?: boolean;
  isStudioOpen?: boolean;
  manualOffset?: { x: number; y: number } | null;
  previousPosition?: { x: number; y: number } | null;
}

export interface OverlayPlacementResult {
  x: number;
  y: number;
  placement: "above" | "below" | "left" | "right" | "floating";
  score: number;
  targetRect?: ScreenRect | null;
}

/**
 * Calculates overlap area between two screen rectangles.
 */
export function getRectOverlapArea(a: ScreenRect, b: ScreenRect): number {
  const xOverlap = Math.max(
    0,
    Math.min(a.right, b.right) - Math.max(a.left, b.left),
  );
  const yOverlap = Math.max(
    0,
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
  );
  return xOverlap * yOverlap;
}

/**
 * Creates a ScreenRect from x, y, width, height.
 */
export function makeScreenRect(
  x: number,
  y: number,
  width: number,
  height: number,
): ScreenRect {
  return {
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    width,
    height,
  };
}

/**
 * Computes default UI obstacles based on viewport dimensions.
 */
export function getUIObstacles(
  containerWidth: number,
  containerHeight: number,
  isInspectorOpen: boolean,
  isStudioOpen: boolean = false,
): UIObstacles {
  const activeAreaW = isInspectorOpen ? containerWidth - 410 : containerWidth;
  const centerX = activeAreaW / 2;

  return {
    // Top Navbar + guest/notebook toolbar safe zone
    navbar: makeScreenRect(0, 0, containerWidth, 148),
    // Right Inspector Panel (384px + margins)
    inspector: isInspectorOpen
      ? makeScreenRect(containerWidth - 410, 76, 410, containerHeight - 90)
      : null,
    // Canvas Studio (when open, left: 84, top: 96, width: 320, height bounded)
    studio: isStudioOpen
      ? makeScreenRect(76, 84, 345, Math.min(640, containerHeight - 170))
      : null,
    // Bottom Composer, Suggestion Chips & Playback Region (tracks actual playback + prompt chrome top at containerHeight - 266)
    composer: makeScreenRect(
      Math.max(40, centerX - 420),
      containerHeight - 172,
      Math.min(840, containerWidth - 80),
      172,
    ),
    playbackBar: makeScreenRect(
      Math.max(40, centerX - 400),
      containerHeight - 266,
      Math.min(800, Math.max(360, activeAreaW - 80)),
      118,
    ),
    // Floating Left Toolbar
    toolbar: makeScreenRect(16, 90, 68, 380),
    // Bottom-left Zoom & Pages Controls
    zoomControls: makeScreenRect(16, containerHeight - 120, 260, 110),
  };
}

/**
 * Extracts and maps protected scene elements from Excalidraw scene into screen coordinates.
 */
export function extractProtectedSceneElements(
  sceneElements: OverlayPlacementInput["sceneElements"],
  appState: OverlayPlacementInput["appState"],
  targetElementId?: string | null,
  resolvedTargetElementId?: string | null,
  containerOffset?: { left: number; top: number } | null,
): ProtectedSceneElement[] {
  if (!sceneElements || sceneElements.length === 0) {
    return [];
  }

  const zoom = appState.zoom.value;
  const scrollX = appState.scrollX;
  const scrollY = appState.scrollY;
  const offsetLeft = (appState.offsetLeft ?? 0) - (containerOffset?.left ?? 0);
  const offsetTop = (appState.offsetTop ?? 0) - (containerOffset?.top ?? 0);

  const protectedElements: ProtectedSceneElement[] = [];

  for (const el of sceneElements) {
    if (el.isDeleted) {
      continue;
    }

    // Skip existing explanation cards or background dividers so they don't block repositioning
    const role = el.customData?.role;
    if (role === "explanation-card" || role === "step-divider") {
      continue;
    }

    // Compute accurate bounding box in scene space (handles arrows/lines with negative deltas)
    let sceneX = el.x;
    let sceneY = el.y;
    let sceneW = el.width;
    let sceneH = el.height;
    if (
      (el.type === "arrow" || el.type === "line") &&
      Array.isArray(el.points) &&
      el.points.length > 0
    ) {
      let minPx = Infinity;
      let minPy = Infinity;
      let maxPx = -Infinity;
      let maxPy = -Infinity;
      for (const pt of el.points) {
        if (pt[0] < minPx) minPx = pt[0];
        if (pt[1] < minPy) minPy = pt[1];
        if (pt[0] > maxPx) maxPx = pt[0];
        if (pt[1] > maxPy) maxPy = pt[1];
      }
      if (isFinite(minPx)) {
        sceneX = el.x + minPx;
        sceneY = el.y + minPy;
        sceneW = Math.max(4, maxPx - minPx);
        sceneH = Math.max(4, maxPy - minPy);
      }
    }

    const screenX = (sceneX + scrollX) * zoom + offsetLeft;
    const screenY = (sceneY + scrollY) * zoom + offsetTop;
    const screenW = Math.abs(sceneW) * zoom;
    const screenH = Math.abs(sceneH) * zoom;

    const isPrimaryShape =
      el.type === "rectangle" ||
      el.type === "ellipse" ||
      el.type === "diamond";
    const subRole = el.customData?.subRole;
    const isSecondarySubEl =
      subRole === "badge" || subRole === "value" || subRole === "index";

    const isTarget = resolvedTargetElementId
      ? el.id === resolvedTargetElementId
      : Boolean(
          targetElementId &&
            !isSecondarySubEl &&
            el.type !== "arrow" &&
            el.type !== "line" &&
            (el.id === targetElementId ||
              el.customData?.dslId === targetElementId ||
              el.customData?.nodeId === targetElementId ||
              (isPrimaryShape &&
                el.customData?.dslId?.endsWith(`-${targetElementId}`))),
        );

    let type: ProtectedSceneElement["type"] = "other";
    if (isTarget) {
      type = "target";
    } else if (
      el.type === "rectangle" ||
      el.type === "ellipse" ||
      el.type === "diamond"
    ) {
      type = "node";
    } else if (el.type === "arrow" || el.type === "line") {
      type = "connector";
    } else if (el.type === "text") {
      type = "label";
    }

    protectedElements.push({
      id: el.id,
      rect: makeScreenRect(screenX, screenY, screenW, screenH),
      type,
      isHighlighted: isTarget,
    });
  }

  return protectedElements;
}

/**
 * Computes an intelligent, collision-free position for the contextual overlay.
 * Enforces a strict Hard Collision Gate: callouts NEVER overlap target nodes,
 * adjacent nodes, connectors/arrows, labels, or UI obstacles.
 */
export function computeIntelligentOverlayPosition(
  input: OverlayPlacementInput,
): OverlayPlacementResult {
  const {
    containerRect,
    cardDimensions,
    targetElementId,
    resolvedTargetElementId,
    containerOffset,
    sceneElements,
    appState,
    isInspectorOpen = false,
    isStudioOpen = false,
    manualOffset,
  } = input;

  const containerW = containerRect.width;
  const containerH = containerRect.height;
  const cardW = Math.min(
    Math.max(cardDimensions.width || 280, 280),
    containerW - 48,
  );
  const cardH = Math.max(cardDimensions.height || 96, 96);

  // 1. Determine usable screen margins (accommodate Canvas Studio, floating left toolbar, navbar, and bottom composer)
  const minSafeX = isStudioOpen ? 435 : 96;
  const maxSafeX = isInspectorOpen ? containerW - 420 : containerW - 24;
  const minSafeY = 148; // Below top navbar + guest/notebook toolbar
  const maxSafeY = containerH - 268; // Strictly above playback bar, chips & bottom composer

  // 2. Identify UI obstacles
  const uiObstacles = getUIObstacles(
    containerW,
    containerH,
    isInspectorOpen,
    isStudioOpen,
  );

  // 3. Extract and map primary visual elements
  const protectedElements = extractProtectedSceneElements(
    sceneElements,
    appState,
    targetElementId,
    resolvedTargetElementId,
    containerOffset,
  );

  // Find target element rect if available
  const targetElement = protectedElements.find((e) => e.type === "target");
  const targetRect = targetElement ? targetElement.rect : null;

  // Compute scene bounding box across all protected elements
  let sceneMinX = Infinity;
  let sceneMinY = Infinity;
  let sceneMaxX = -Infinity;
  let sceneMaxY = -Infinity;

  for (const p of protectedElements) {
    if (p.rect.left < sceneMinX) {
      sceneMinX = p.rect.left;
    }
    if (p.rect.top < sceneMinY) {
      sceneMinY = p.rect.top;
    }
    if (p.rect.right > sceneMaxX) {
      sceneMaxX = p.rect.right;
    }
    if (p.rect.bottom > sceneMaxY) {
      sceneMaxY = p.rect.bottom;
    }
  }
  const hasSceneElements = protectedElements.length > 0 && isFinite(sceneMinX);

  const availableCanvasW = maxSafeX - minSafeX;
  const targetCenterX = targetRect
    ? targetRect.left + targetRect.width / 2
    : minSafeX + availableCanvasW / 2;
  const targetCenterY = targetRect
    ? targetRect.top + targetRect.height / 2
    : minSafeY + (maxSafeY - minSafeY) / 2;

  // 4. Generate candidate placement positions
  interface Candidate {
    x: number;
    y: number;
    placement: OverlayPlacementResult["placement"];
    preferenceBonus: number;
  }

  const candidates: Candidate[] = [];

  if (targetRect) {
    // Gap distances must strictly exceed the 24px target buffer
    const gaps = [28, 48, 72, 108];

    // Above candidates (pedagogically preferred for horizontally-aligned structures)
    for (const gap of gaps) {
      const candY = targetRect.top - cardH - gap;
      if (candY >= minSafeY) {
        candidates.push({
          x: Math.max(
            minSafeX,
            Math.min(targetCenterX - cardW / 2, maxSafeX - cardW),
          ),
          y: candY,
          placement: "above",
          preferenceBonus: gap === 28 ? -120 : -80,
        });
      }
    }

    // Below candidates (only if candidate fits above bottom composer/playback)
    const composerTop = uiObstacles.composer?.top ?? containerH - 160;
    for (const gap of gaps) {
      const candY = targetRect.bottom + gap;
      if (candY + cardH <= composerTop) {
        candidates.push({
          x: Math.max(
            minSafeX,
            Math.min(targetCenterX - cardW / 2, maxSafeX - cardW),
          ),
          y: candY,
          placement: "below",
          preferenceBonus: gap === 28 ? -100 : -70,
        });
      }
    }

    // Right candidates
    for (const gap of [32, 56, 88]) {
      const candX = targetRect.right + gap;
      if (candX + cardW <= maxSafeX) {
        candidates.push({
          x: candX,
          y: Math.max(
            minSafeY,
            Math.min(targetCenterY - cardH / 2, maxSafeY - cardH),
          ),
          placement: "right",
          preferenceBonus: -60,
        });
      }
    }

    // Left candidates
    for (const gap of [32, 56, 88]) {
      const candX = targetRect.left - cardW - gap;
      if (candX >= minSafeX) {
        candidates.push({
          x: candX,
          y: Math.max(
            minSafeY,
            Math.min(targetCenterY - cardH / 2, maxSafeY - cardH),
          ),
          placement: "left",
          preferenceBonus: -60,
        });
      }
    }

    // Corner / diagonal candidates (safe buffers >= 28)
    if (targetRect.top - cardH - 28 >= minSafeY) {
      if (targetRect.right + 28 + cardW <= maxSafeX) {
        candidates.push({
          x: targetRect.right + 28,
          y: targetRect.top - cardH - 28,
          placement: "above",
          preferenceBonus: -40,
        });
      }
      if (targetRect.left - cardW - 28 >= minSafeX) {
        candidates.push({
          x: targetRect.left - cardW - 28,
          y: targetRect.top - cardH - 28,
          placement: "above",
          preferenceBonus: -40,
        });
      }
    }

    if (targetRect.bottom + 28 + cardH <= composerTop) {
      if (targetRect.right + 28 + cardW <= maxSafeX) {
        candidates.push({
          x: targetRect.right + 28,
          y: targetRect.bottom + 28,
          placement: "below",
          preferenceBonus: -40,
        });
      }
      if (targetRect.left - cardW - 28 >= minSafeX) {
        candidates.push({
          x: targetRect.left - cardW - 28,
          y: targetRect.bottom + 28,
          placement: "below",
          preferenceBonus: -40,
        });
      }
    }
  }

  // Scene-Adaptive Free Space candidates
  const composerTop = uiObstacles.composer?.top ?? containerH - 160;
  if (hasSceneElements) {
    // Dynamic Above Scene
    if (sceneMinY - minSafeY >= cardH + 28) {
      candidates.push({
        x: Math.max(
          minSafeX + 16,
          Math.min(targetCenterX - cardW / 2, maxSafeX - cardW - 16),
        ),
        y: Math.max(minSafeY + 12, sceneMinY - cardH - 28),
        placement: "above",
        preferenceBonus: -50,
      });
    }

    // Dynamic Below Scene
    if (composerTop - sceneMaxY >= cardH + 28) {
      candidates.push({
        x: Math.max(
          minSafeX + 16,
          Math.min(targetCenterX - cardW / 2, maxSafeX - cardW - 16),
        ),
        y: sceneMaxY + 28,
        placement: "below",
        preferenceBonus: -40,
      });
    }

    // Dynamic Right of Scene
    if (maxSafeX - sceneMaxX >= cardW + 32) {
      candidates.push({
        x: sceneMaxX + 32,
        y: Math.max(
          minSafeY + 16,
          Math.min(targetCenterY - cardH / 2, composerTop - cardH),
        ),
        placement: "right",
        preferenceBonus: -30,
      });
    }

    // Dynamic Left of Scene
    if (sceneMinX - minSafeX >= cardW + 32) {
      candidates.push({
        x: minSafeX + 32,
        y: Math.max(
          minSafeY + 16,
          Math.min(targetCenterY - cardH / 2, composerTop - cardH),
        ),
        placement: "left",
        preferenceBonus: -30,
      });
    }
  }

  // Stable Peripheral Quadrants + Adaptive Free-Space Grid (ensures zero overlap even on horizontal/flat or vertical rows)
  const usableW = Math.max(cardW, maxSafeX - minSafeX - cardW);
  const usableH = Math.max(cardH, maxSafeY - minSafeY - cardH);
  const bandXs = [
    minSafeX + 8,
    minSafeX + usableW * 0.5,
    maxSafeX - cardW - 12,
  ];
  const bandYs = [
    minSafeY + 8,
    minSafeY + usableH * 0.35,
    minSafeY + usableH * 0.7,
    maxSafeY - cardH - 8,
  ];

  candidates.push(
    // Top-Right Free Space (left of inspector)
    {
      x: maxSafeX - cardW - 16,
      y: minSafeY + 12,
      placement: "floating",
      preferenceBonus: 0,
    },
    // Top-Left Free Space
    {
      x: minSafeX + 12,
      y: minSafeY + 12,
      placement: "floating",
      preferenceBonus: 0,
    },
    // Top-Center Free Space (ideal above flat horizontal rows)
    {
      x: minSafeX + usableW * 0.5,
      y: minSafeY + 12,
      placement: "floating",
      preferenceBonus: 2,
    },
    // Middle-Left Free Space (right of toolbar / studio)
    {
      x: minSafeX + 12,
      y: Math.max(minSafeY + 12, containerH / 2 - cardH / 2),
      placement: "floating",
      preferenceBonus: 5,
    },
    // Middle-Right Free Space
    {
      x: maxSafeX - cardW - 16,
      y: Math.max(minSafeY + 12, containerH / 2 - cardH / 2),
      placement: "floating",
      preferenceBonus: 5,
    },
    // Bottom-Left (above zoom controls & composer)
    {
      x: minSafeX + 12,
      y: maxSafeY - cardH - 8,
      placement: "floating",
      preferenceBonus: 4,
    },
    // Bottom-Right (above tools button, left of inspector)
    {
      x: maxSafeX - cardW - 16,
      y: maxSafeY - cardH - 8,
      placement: "floating",
      preferenceBonus: 4,
    },
  );

  // Full 5x5 free-space grid across usable canvas for congested mid-screen layouts
  const gridSteps = [0, 0.25, 0.5, 0.75, 1];
  for (const fx of gridSteps) {
    for (const fy of gridSteps) {
      const gx = minSafeX + 8 + Math.max(0, usableW - 16) * fx;
      const gy = minSafeY + 8 + Math.max(0, usableH - 16) * fy;
      candidates.push({
        x: gx,
        y: gy,
        placement: "floating",
        preferenceBonus: 12,
      });
    }
  }

  // Helper: tests whether the callout->target leader stem crosses a protected rect
  const segmentIntersectsScreenRect = (
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    rect: ScreenRect,
    padding = 4,
  ): boolean => {
    const minX = rect.left - padding;
    const maxX = rect.right + padding;
    const minY = rect.top - padding;
    const maxY = rect.bottom + padding;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const p = [-dx, dx, -dy, dy];
    const q = [p1.x - minX, maxX - p1.x, p1.y - minY, maxY - p1.y];
    let u1 = 0;
    let u2 = 1;
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] < 0) return false;
      } else {
        const t = q[i] / p[i];
        if (p[i] < 0 && u1 < t) u1 = t;
        else if (p[i] > 0 && u2 > t) u2 = t;
      }
    }
    return u1 <= u2 && u1 < 0.99 && u2 > 0.01;
  };

  const countLeaderCrossings = (
    candRect: ScreenRect,
  ): { crossedNodes: number; crossedLabels: number } => {
    if (!targetRect) return { crossedNodes: 0, crossedLabels: 0 };
    const candCx = candRect.left + candRect.width / 2;
    const candCy = candRect.top + candRect.height / 2;
    // Clamp leader anchor to closest point on card perimeter
    const startPt = {
      x: Math.max(candRect.left, Math.min(targetCenterX, candRect.right)),
      y: Math.max(candRect.top, Math.min(targetCenterY, candRect.bottom)),
    };
    const endPt = { x: targetCenterX, y: targetCenterY };
    if (
      Math.hypot(candCx - targetCenterX, candCy - targetCenterY) < 1
    ) {
      return { crossedNodes: 0, crossedLabels: 0 };
    }
    let crossedNodes = 0;
    let crossedLabels = 0;
    for (const prot of protectedElements) {
      if (prot.type === "node") {
        if (segmentIntersectsScreenRect(startPt, endPt, prot.rect, 4)) {
          crossedNodes++;
        }
      } else if (prot.type === "label") {
        if (segmentIntersectsScreenRect(startPt, endPt, prot.rect, 2)) {
          crossedLabels++;
        }
      }
    }
    return { crossedNodes, crossedLabels };
  };

  // Previous position candidate (only anchor if reasonably close to target so
  // progressive steps don't stay pinned on the opposite side of the diagram)
  if (input.previousPosition) {
    const prevCenterX = input.previousPosition.x + cardW / 2;
    const prevCenterY = input.previousPosition.y + cardH / 2;
    const prevDistToTarget = Math.hypot(
      prevCenterX - targetCenterX,
      prevCenterY - targetCenterY,
    );
    const prevRect = makeScreenRect(
      input.previousPosition.x,
      input.previousPosition.y,
      cardW,
      cardH,
    );
    const prevCrossings = countLeaderCrossings(prevRect);
    if (
      (!targetRect || prevDistToTarget < 340) &&
      prevCrossings.crossedNodes === 0
    ) {
      candidates.push({
        x: input.previousPosition.x,
        y: input.previousPosition.y,
        placement: "floating",
        preferenceBonus: -25,
      });
    }
  }

  // 5. Score candidates with HARD COLLISION GATE
  interface ScoredCandidate {
    x: number;
    y: number;
    placement: OverlayPlacementResult["placement"];
    score: number;
    isColliding: boolean;
  }

  const scoredCandidates: ScoredCandidate[] = [];

  for (const cand of candidates) {
    let score = cand.preferenceBonus;

    // Clamp candidate rect to screen boundaries
    const candLeft = Math.max(minSafeX, Math.min(cand.x, maxSafeX - cardW));
    const candTop = Math.max(minSafeY, Math.min(cand.y, maxSafeY - cardH));

    const candRect = makeScreenRect(candLeft, candTop, cardW, cardH);

    // Check UI Obstacles Overlap
    const navOverlap = getRectOverlapArea(candRect, uiObstacles.navbar);
    const inspOverlap = uiObstacles.inspector
      ? getRectOverlapArea(candRect, uiObstacles.inspector)
      : 0;
    const studioOverlap = uiObstacles.studio
      ? getRectOverlapArea(candRect, uiObstacles.studio)
      : 0;
    const compOverlap = uiObstacles.composer
      ? getRectOverlapArea(candRect, uiObstacles.composer)
      : 0;
    const playbackOverlap = uiObstacles.playbackBar
      ? getRectOverlapArea(candRect, uiObstacles.playbackBar)
      : 0;
    const toolOverlap = uiObstacles.toolbar
      ? getRectOverlapArea(candRect, uiObstacles.toolbar)
      : 0;
    const zoomOverlap = uiObstacles.zoomControls
      ? getRectOverlapArea(candRect, uiObstacles.zoomControls)
      : 0;

    const bottomOverlap = Math.max(0, candTop + cardH - (containerH - 268));

    const totalUIOverlap =
      navOverlap +
      inspOverlap +
      studioOverlap +
      compOverlap +
      playbackOverlap +
      toolOverlap +
      zoomOverlap +
      (bottomOverlap > 0 ? bottomOverlap * 10 : 0);

    // Check Protected Scene Elements Overlap
    let totalElementOverlap = 0;
    let hasTargetCollision = false;
    let hasNodeCollision = false;
    let hasConnectorCollision = false;
    let hasLabelCollision = false;

    for (const prot of protectedElements) {
      const buffer =
        prot.type === "target"
          ? 24
          : prot.type === "node"
          ? 20
          : prot.type === "connector"
          ? 12
          : 8;

      const bufferedRect: ScreenRect = {
        left: prot.rect.left - buffer,
        top: prot.rect.top - buffer,
        right: prot.rect.right + buffer,
        bottom: prot.rect.bottom + buffer,
        width: prot.rect.width + buffer * 2,
        height: prot.rect.height + buffer * 2,
      };

      const overlap = getRectOverlapArea(candRect, bufferedRect);
      if (overlap > 0) {
        totalElementOverlap += overlap;
        if (prot.type === "target") {
          hasTargetCollision = true;
        } else if (prot.type === "node") {
          hasNodeCollision = true;
        } else if (prot.type === "connector") {
          hasConnectorCollision = true;
        } else if (prot.type === "label") {
          hasLabelCollision = true;
        }
      }
    }

    const isColliding = totalUIOverlap > 0 || totalElementOverlap > 0;

    // Hard Collision Gate: insurmountable penalty for any collision
    if (isColliding) {
      score +=
        100_000_000 +
        (hasTargetCollision ? 50_000_000 : 0) +
        (hasNodeCollision ? 20_000_000 : 0) +
        (hasConnectorCollision ? 10_000_000 : 0) +
        (hasLabelCollision ? 5_000_000 : 0) +
        (totalUIOverlap + totalElementOverlap) * 10_000;
    } else {
      // Distance reward + leader-stem clarity penalty: closest collision-free,
      // non-crossing candidate wins
      const candCenterX = candRect.left + candRect.width / 2;
      const candCenterY = candRect.top + candRect.height / 2;
      const distToTarget = Math.hypot(
        candCenterX - targetCenterX,
        candCenterY - targetCenterY,
      );
      const { crossedNodes, crossedLabels } = countLeaderCrossings(candRect);
      score +=
        distToTarget * 0.15 + crossedNodes * 350 + crossedLabels * 120;

      // Temporal continuity bonus (only when clean and near target)
      if (input.previousPosition && crossedNodes === 0 && distToTarget < 340) {
        const distToPrev = Math.hypot(
          candRect.left - input.previousPosition.x,
          candRect.top - input.previousPosition.y,
        );
        if (distToPrev < 90) {
          score -= 15;
        }
      }
    }

    scoredCandidates.push({
      x: candRect.left,
      y: candRect.top,
      placement: cand.placement,
      score,
      isColliding,
    });
  }

  // Prefer collision-free candidates first
  const collisionFreeCandidates = scoredCandidates.filter(
    (c) => !c.isColliding,
  );

  let bestCandidate: ScoredCandidate;
  if (collisionFreeCandidates.length > 0) {
    collisionFreeCandidates.sort((a, b) => a.score - b.score);
    bestCandidate = collisionFreeCandidates[0];
  } else {
    // If no candidate is completely collision-free, pick candidate with lowest penalty
    scoredCandidates.sort((a, b) => a.score - b.score);
    bestCandidate = scoredCandidates[0] || {
      x: minSafeX + 80,
      y: minSafeY + 20,
      placement: "floating",
      score: 0,
      isColliding: false,
    };
  }

  // 6. Apply manual directional offset if user overrode position
  let finalX = bestCandidate.x;
  let finalY = bestCandidate.y;

  if (manualOffset) {
    finalX += manualOffset.x;
    finalY += manualOffset.y;
  }

  // Final clamp to keep within screen viewport
  finalX = Math.max(minSafeX, Math.min(finalX, maxSafeX - cardW));
  finalY = Math.max(minSafeY, Math.min(finalY, maxSafeY - cardH));

  return {
    x: Math.round(finalX),
    y: Math.round(finalY),
    placement: bestCandidate.placement,
    score: bestCandidate.score,
    targetRect,
  };
}
