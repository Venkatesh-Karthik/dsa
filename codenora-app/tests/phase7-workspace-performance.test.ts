import { describe, it, expect } from "vitest";

import {
  computeBoundingBox,
  computeZoomToFitViewport,
  computeZoomToSelectionViewport,
  applyZoomToFit,
  applyZoomToSelection,
  resetCanvasViewport,
  buildSpatialIndex,
  queryViewportElements,
  getResponsiveWorkspaceLayout,
  batchSceneUpdates,
} from "../ai/canvas-performance/viewport-and-scalability";
import { createShapePrimitive } from "../ai/visual-primitives/shape-library";

describe("Phase VII: Canvas Experience, Performance & Workspace UX", () => {
  it("computes and applies Zoom-to-Fit, Zoom-to-Selection, and Reset Viewport accurately", () => {
    const s1 = createShapePrimitive({
      id: "vp_1",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
      shapeKind: "rectangle",
    }).primaryElement;
    const s2 = createShapePrimitive({
      id: "vp_2",
      x: 900,
      y: 600,
      width: 200,
      height: 100,
      shapeKind: "ellipse",
    }).primaryElement;

    const bbox = computeBoundingBox([s1, s2])!;
    expect(bbox.minX).toBe(100);
    expect(bbox.maxX).toBe(1100);
    expect(bbox.width).toBe(1000);

    const fit = computeZoomToFitViewport([s1, s2], {
      width: 1200,
      height: 800,
    });
    expect(fit.zoom).toBeGreaterThan(0.5);
    expect(fit.zoom).toBeLessThanOrEqual(2.0);

    const sel = computeZoomToSelectionViewport(
      [s1, s2],
      { [s2.id]: true },
      { width: 1200, height: 800 },
    );
    expect(sel.zoom).toBeGreaterThan(fit.zoom);

    let lastAppState: any = {
      width: 1200,
      height: 800,
      selectedElementIds: { [s1.id]: true },
    };
    const mockApi = {
      getSceneElements: () => [s1, s2],
      getAppState: () => lastAppState,
      updateScene: (patch: any) => {
        if (patch.appState) {
          lastAppState = { ...lastAppState, ...patch.appState };
        }
      },
    };

    expect(applyZoomToFit(mockApi)).toBe(true);
    expect(lastAppState.zoom.value).toBeCloseTo(fit.zoom, 2);

    expect(applyZoomToSelection(mockApi)).toBe(true);
    expect(lastAppState.zoom.value).toBeGreaterThan(fit.zoom);

    expect(resetCanvasViewport(mockApi)).toBe(true);
    expect(lastAppState.zoom.value).toBe(1);
    expect(lastAppState.scrollX).toBe(0);
  });

  it("scales SpatialGridIndex to 1,200 elements with fast viewport culling", () => {
    const manyElements = Array.from({ length: 1200 }, (_, i) => {
      const col = i % 40;
      const row = Math.floor(i / 40);
      return createShapePrimitive({
        id: `bulk_${i}`,
        x: col * 180,
        y: row * 120,
        width: 120,
        height: 70,
        shapeKind: "rectangle",
      }).primaryElement;
    });

    const t0 = performance.now();
    const index = buildSpatialIndex(manyElements, 256);
    const visible = queryViewportElements(index, {
      x: 0,
      y: 0,
      width: 700,
      height: 450,
    });
    const elapsedMs = performance.now() - t0;

    expect(index.elementCount).toBe(1200);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length).toBeLessThan(60);
    expect(elapsedMs).toBeLessThan(250);
  });

  it("provides responsive workspace breakpoints and batched scene updates", () => {
    expect(getResponsiveWorkspaceLayout(1600).breakpoint).toBe("large-desktop");
    expect(getResponsiveWorkspaceLayout(1200).breakpoint).toBe("desktop");
    expect(getResponsiveWorkspaceLayout(960).toolbarCompact).toBe(true);
    expect(getResponsiveWorkspaceLayout(760).autoCollapseInspector).toBe(true);

    let updateCalls = 0;
    const mockApi = {
      getSceneElements: () => [],
      getAppState: () => ({}),
      updateScene: () => {
        updateCalls += 1;
      },
    };
    const ok = batchSceneUpdates(mockApi, () => ({
      appState: { zoom: { value: 1.25 } },
    }));
    expect(ok).toBe(true);
    expect(updateCalls).toBe(1);
  });
});
