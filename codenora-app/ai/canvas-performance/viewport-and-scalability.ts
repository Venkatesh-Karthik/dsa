/**
 * Canvas Viewport, Scalability & Performance Utilities — SMART ZERO Phase VII
 *
 * Provides:
 * - Zoom-to-Fit, Zoom-to-Selection, and Reset View viewport math & Excalidraw integration
 * - Spatial Bounds Index for fast O(1)/grid-accelerated queries on large compositions (500-2000+ elements)
 * - Responsive workspace panel sizing for desktop, laptop, and narrow viewports
 * - Batched scene update helper to avoid redundant React/Excalidraw rerenders
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";

export interface ViewportRect {
  width: number;
  height: number;
}

export interface ViewportTransform {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

export function computeBoundingBox(
  elements: readonly ExcalidrawElement[],
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const el of elements) {
    if (el.isDeleted) continue;
    count++;
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + (el.width || 0));
    maxY = Math.max(maxY, el.y + (el.height || 0));
  }

  if (count === 0) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function computeZoomToFitViewport(
  elements: readonly ExcalidrawElement[],
  viewport: ViewportRect,
  padding = 64,
): ViewportTransform {
  const bbox = computeBoundingBox(elements);
  if (!bbox) {
    return { scrollX: 0, scrollY: 0, zoom: 1 };
  }

  const effPad = Math.min(
    padding,
    Math.round(Math.min(viewport.width, viewport.height) * 0.14),
  );
  const availW = Math.max(120, viewport.width - effPad * 2);
  const availH = Math.max(120, viewport.height - effPad * 2);
  const rawZoom = Math.min(availW / bbox.width, availH / bbox.height);
  const zoom = Math.max(0.2, Math.min(1.5, Number(rawZoom.toFixed(3))));

  const centerX = (bbox.minX + bbox.maxX) / 2;
  const centerY = (bbox.minY + bbox.maxY) / 2;

  return {
    zoom,
    scrollX: Math.round(viewport.width / (2 * zoom) - centerX),
    scrollY: Math.round(viewport.height / (2 * zoom) - centerY),
  };
}

export function computeZoomToSelectionViewport(
  elements: readonly ExcalidrawElement[],
  selectedIds: Record<string, boolean>,
  viewport: ViewportRect,
  padding = 80,
): ViewportTransform {
  const selected = elements.filter((el) => !el.isDeleted && Boolean(selectedIds[el.id]));
  if (selected.length === 0) {
    return computeZoomToFitViewport(elements, viewport, padding);
  }
  return computeZoomToFitViewport(selected, viewport, padding);
}

export function applyZoomToFit(excalidrawAPI: any, padding = 64): boolean {
  if (!excalidrawAPI || typeof excalidrawAPI.getSceneElements !== "function") {
    return false;
  }
  const elements: readonly ExcalidrawElement[] = excalidrawAPI.getSceneElements();
  const appState = excalidrawAPI.getAppState?.() || {};
  const viewport: ViewportRect = {
    width: typeof appState.width === "number" ? appState.width : 1200,
    height: typeof appState.height === "number" ? appState.height : 760,
  };
  const next = computeZoomToFitViewport(elements, viewport, padding);
  excalidrawAPI.updateScene({
    appState: {
      scrollX: next.scrollX,
      scrollY: next.scrollY,
      zoom: { value: next.zoom },
    },
  });
  return true;
}

export function applyZoomToSelection(excalidrawAPI: any, padding = 80): boolean {
  if (!excalidrawAPI || typeof excalidrawAPI.getSceneElements !== "function") {
    return false;
  }
  const elements: readonly ExcalidrawElement[] = excalidrawAPI.getSceneElements();
  const appState = excalidrawAPI.getAppState?.() || {};
  const selectedIds: Record<string, boolean> = appState.selectedElementIds || {};
  const viewport: ViewportRect = {
    width: typeof appState.width === "number" ? appState.width : 1200,
    height: typeof appState.height === "number" ? appState.height : 760,
  };
  const next = computeZoomToSelectionViewport(elements, selectedIds, viewport, padding);
  excalidrawAPI.updateScene({
    appState: {
      scrollX: next.scrollX,
      scrollY: next.scrollY,
      zoom: { value: next.zoom },
    },
  });
  return true;
}

export function resetCanvasViewport(excalidrawAPI: any): boolean {
  if (!excalidrawAPI || typeof excalidrawAPI.updateScene !== "function") {
    return false;
  }
  excalidrawAPI.updateScene({
    appState: {
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
    },
  });
  return true;
}

// ============================================================================
// SPATIAL GRID INDEX FOR LARGE COMPOSITIONS
// ============================================================================

export interface SpatialGridIndex {
  cellSize: number;
  buckets: Map<string, ExcalidrawElement[]>;
  elementCount: number;
}

export function buildSpatialIndex(
  elements: readonly ExcalidrawElement[],
  cellSize = 256,
): SpatialGridIndex {
  const buckets = new Map<string, ExcalidrawElement[]>();
  let elementCount = 0;

  for (const el of elements) {
    if (el.isDeleted) continue;
    elementCount++;
    const x0 = Math.floor(el.x / cellSize);
    const y0 = Math.floor(el.y / cellSize);
    const x1 = Math.floor((el.x + (el.width || 0)) / cellSize);
    const y1 = Math.floor((el.y + (el.height || 0)) / cellSize);

    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const key = `${cx}:${cy}`;
        const list = buckets.get(key);
        if (list) list.push(el);
        else buckets.set(key, [el]);
      }
    }
  }

  return { cellSize, buckets, elementCount };
}

export function queryViewportElements(
  index: SpatialGridIndex,
  rect: { x: number; y: number; width: number; height: number },
): ExcalidrawElement[] {
  const x0 = Math.floor(rect.x / index.cellSize);
  const y0 = Math.floor(rect.y / index.cellSize);
  const x1 = Math.floor((rect.x + rect.width) / index.cellSize);
  const y1 = Math.floor((rect.y + rect.height) / index.cellSize);

  const seen = new Set<string>();
  const result: ExcalidrawElement[] = [];

  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      const list = index.buckets.get(`${cx}:${cy}`);
      if (!list) continue;
      for (const el of list) {
        if (seen.has(el.id)) continue;
        seen.add(el.id);
        if (
          el.x + (el.width || 0) >= rect.x &&
          el.x <= rect.x + rect.width &&
          el.y + (el.height || 0) >= rect.y &&
          el.y <= rect.y + rect.height
        ) {
          result.push(el);
        }
      }
    }
  }

  return result;
}

// ============================================================================
// RESPONSIVE WORKSPACE LAYOUT & BATCHED SCENE UPDATES
// ============================================================================

export interface ResponsiveWorkspaceMetrics {
  breakpoint: "large-desktop" | "desktop" | "laptop" | "compact";
  inspectorWidth: number;
  toolbarCompact: boolean;
  defaultPaletteMode: "centered" | "bottom-drawer";
  autoCollapseInspector: boolean;
}

export function getResponsiveWorkspaceLayout(
  viewportWidth: number,
): ResponsiveWorkspaceMetrics {
  if (viewportWidth >= 1440) {
    return {
      breakpoint: "large-desktop",
      inspectorWidth: 380,
      toolbarCompact: false,
      defaultPaletteMode: "centered",
      autoCollapseInspector: false,
    };
  }
  if (viewportWidth >= 1120) {
    return {
      breakpoint: "desktop",
      inspectorWidth: 340,
      toolbarCompact: false,
      defaultPaletteMode: "centered",
      autoCollapseInspector: false,
    };
  }
  if (viewportWidth >= 880) {
    return {
      breakpoint: "laptop",
      inspectorWidth: 300,
      toolbarCompact: true,
      defaultPaletteMode: "bottom-drawer",
      autoCollapseInspector: false,
    };
  }
  return {
    breakpoint: "compact",
    inspectorWidth: 280,
    toolbarCompact: true,
    defaultPaletteMode: "bottom-drawer",
    autoCollapseInspector: true,
  };
}

export function batchSceneUpdates(
  excalidrawAPI: any,
  buildPatch: (
    elements: readonly ExcalidrawElement[],
    appState: Record<string, any>,
  ) => { elements?: readonly ExcalidrawElement[]; appState?: Record<string, any> } | null,
): boolean {
  if (!excalidrawAPI || typeof excalidrawAPI.updateScene !== "function") {
    return false;
  }
  const elements = excalidrawAPI.getSceneElements?.() || [];
  const appState = excalidrawAPI.getAppState?.() || {};
  const patch = buildPatch(elements, appState);
  if (!patch) return false;
  excalidrawAPI.updateScene(patch);
  return true;
}
