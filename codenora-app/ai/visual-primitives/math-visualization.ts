/**
 * Mathematical Visualization Library — SMART ZERO Phase III
 *
 * Reusable, structured, editable mathematical primitives:
 * - Coordinate Planes (Cartesian axes, gridlines, ticks, scaling, labels)
 * - Number Lines (horizontal/vertical, fractions/decimals, intervals, points, ranges)
 * - Function Graphs (linear, quadratic, polynomial, exp, log, trig, piecewise, tangents)
 * - Vector Visualization (components, magnitude, direction, add/subtract/resultant)
 * - Geometric Elements (points, segments, lines, rays, angles, circles, polygons, parallel/perp)
 * - Mathematical Annotations (formula blocks, equation containers, callouts, highlights)
 */

import {
  newElement,
  newLinearElement,
  newArrowElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "./design-tokens";

export interface MathBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MathPrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: MathBounds;
  worldToCanvas?: (wx: number, wy: number) => { x: number; y: number };
}

function stampIds(elements: ExcalidrawElement[]): void {
  for (const el of elements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) {
      (el as any).id = dslId;
    }
  }
}

// ============================================================================
// 1. COORDINATE PLANES
// ============================================================================

export interface CoordinatePlaneProps {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  gridStep?: number;
  showGrid?: boolean;
  showTicks?: boolean;
  xLabel?: string;
  yLabel?: string;
  title?: string;
  points?: Array<{ x: number; y: number; label?: string; color?: string }>;
}

export function createCoordinatePlane(
  props: CoordinatePlaneProps,
): MathPrimitiveResult & {
  worldToCanvas: (wx: number, wy: number) => { x: number; y: number };
  canvasToWorld: (cx: number, cy: number) => { x: number; y: number };
} {
  const {
    id,
    x,
    y,
    width = 360,
    height = 300,
    xMin = -5,
    xMax = 5,
    yMin = -5,
    yMax = 5,
    gridStep = 1,
    showGrid = true,
    showTicks = true,
    xLabel = "x",
    yLabel = "y",
    title,
    points = [],
  } = props;

  const pad = 28;
  const plotX = x + pad;
  const plotY = y + (title ? 34 : pad);
  const plotW = Math.max(80, width - pad * 2);
  const plotH = Math.max(80, height - (title ? 34 : pad) - pad);

  const xSpan = Math.max(1e-6, xMax - xMin);
  const ySpan = Math.max(1e-6, yMax - yMin);

  const worldToCanvas = (wx: number, wy: number) => ({
    x: Math.round(plotX + ((wx - xMin) / xSpan) * plotW),
    y: Math.round(plotY + ((yMax - wy) / ySpan) * plotH),
  });

  const canvasToWorld = (cx: number, cy: number) => ({
    x: xMin + ((cx - plotX) / plotW) * xSpan,
    y: yMax - ((cy - plotY) / plotH) * ySpan,
  });

  const groupId = `${id}-math-plane-group`;
  const allElements: ExcalidrawElement[] = [];

  const frame = newElement({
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
      role: "math-coordinate-plane",
      xMin,
      xMax,
      yMin,
      yMax,
      gridStep,
      isAiTeaching: true,
    },
  });
  allElements.push(frame);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 12,
        y: y + 8,
        fontSize: 13,
        fontFamily: FONT_FAMILY.SANS,
        textAlign: "left",
        verticalAlign: "top",
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  const step = Math.max(0.1, gridStep);
  if (showGrid) {
    for (let gx = Math.ceil(xMin / step) * step; gx <= xMax + 1e-6; gx += step) {
      const pTop = worldToCanvas(gx, yMax);
      const pBot = worldToCanvas(gx, yMin);
      allElements.push(
        newLinearElement({
          type: "line",
          x: pTop.x,
          y: pTop.y,
          points: [pointFrom(0, 0), pointFrom(0, pBot.y - pTop.y)],
          strokeColor: PALETTE.slate200,
          strokeWidth: 1,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__vgrid_${gx}`, semanticId: id, subId: `vgrid_${gx}`, isAiTeaching: true },
        }),
      );
    }
    for (let gy = Math.ceil(yMin / step) * step; gy <= yMax + 1e-6; gy += step) {
      const pLeft = worldToCanvas(xMin, gy);
      const pRight = worldToCanvas(xMax, gy);
      allElements.push(
        newLinearElement({
          type: "line",
          x: pLeft.x,
          y: pLeft.y,
          points: [pointFrom(0, 0), pointFrom(pRight.x - pLeft.x, 0)],
          strokeColor: PALETTE.slate200,
          strokeWidth: 1,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__hgrid_${gy}`, semanticId: id, subId: `hgrid_${gy}`, isAiTeaching: true },
        }),
      );
    }
  }

  // X and Y axes
  const yAxisWorldX = xMin <= 0 && xMax >= 0 ? 0 : xMin;
  const xAxisWorldY = yMin <= 0 && yMax >= 0 ? 0 : yMin;
  const xLeft = worldToCanvas(xMin, xAxisWorldY);
  const xRight = worldToCanvas(xMax, xAxisWorldY);
  const yTop = worldToCanvas(yAxisWorldX, yMax);
  const yBot = worldToCanvas(yAxisWorldX, yMin);

  allElements.push(
    newArrowElement({
      type: "arrow",
      x: xLeft.x,
      y: xLeft.y,
      points: [pointFrom(0, 0), pointFrom(xRight.x - xLeft.x, 0)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 2,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__xaxis`, semanticId: id, subId: "xaxis", isAiTeaching: true },
    }),
    newArrowElement({
      type: "arrow",
      x: yBot.x,
      y: yBot.y,
      points: [pointFrom(0, 0), pointFrom(0, yTop.y - yBot.y)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 2,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__yaxis`, semanticId: id, subId: "yaxis", isAiTeaching: true },
    }),
    newTextElement({
      text: xLabel,
      x: xRight.x + 6,
      y: xRight.y - 10,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__xlabel`, semanticId: id, subId: "xlabel", isAiTeaching: true },
    }),
    newTextElement({
      text: yLabel,
      x: yTop.x + 6,
      y: yTop.y - 16,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__ylabel`, semanticId: id, subId: "ylabel", isAiTeaching: true },
    }),
  );

  if (showTicks) {
    const labelStride = Math.max(1, Math.ceil((xMax - xMin) / (step * 10)));
    let idx = 0;
    for (let tx = Math.ceil(xMin / step) * step; tx <= xMax + 1e-6; tx += step) {
      if (Math.abs(tx) > 1e-6 && idx % labelStride === 0) {
        const pt = worldToCanvas(tx, xAxisWorldY);
        allElements.push(
          newTextElement({
            text: Number.isInteger(tx) ? String(tx) : tx.toFixed(1),
            x: pt.x - 6,
            y: pt.y + 4,
            fontSize: 10,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds: [groupId],
            customData: { dslId: `${id}__xtick_${idx}`, semanticId: id, subId: `xtick_${idx}`, isAiTeaching: true },
          }),
        );
      }
      idx++;
    }
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const cp = worldToCanvas(p.x, p.y);
    allElements.push(
      newElement({
        type: "ellipse",
        x: cp.x - 5,
        y: cp.y - 5,
        width: 10,
        height: 10,
        strokeColor: p.color || PALETTE.blue600,
        backgroundColor: p.color || PALETTE.blue500,
        fillStyle: "solid",
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__pt_${i}`, semanticId: id, subId: `pt_${i}`, isAiTeaching: true },
      }),
    );
    if (p.label) {
      allElements.push(
        newTextElement({
          text: p.label,
          x: cp.x + 8,
          y: cp.y - 12,
          fontSize: 11,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: p.color || PALETTE.blue600,
          groupIds: [groupId],
          customData: { dslId: `${id}__pt_lbl_${i}`, semanticId: id, subId: `pt_lbl_${i}`, isAiTeaching: true },
        }),
      );
    }
  }

  stampIds(allElements);
  return {
    primaryElement: frame,
    allElements,
    bounds: { x, y, width, height },
    worldToCanvas,
    canvasToWorld,
  };
}

// ============================================================================
// 2. NUMBER LINES
// ============================================================================

export interface NumberLineProps {
  id: string;
  x: number;
  y: number;
  orientation?: "horizontal" | "vertical";
  length?: number;
  min?: number;
  max?: number;
  step?: number;
  format?: "integer" | "decimal" | "fraction";
  title?: string;
  points?: Array<{ value: number; label?: string; color?: string }>;
  highlightRanges?: Array<{ from: number; to: number; color?: string; label?: string }>;
}

function formatTickValue(val: number, format: "integer" | "decimal" | "fraction"): string {
  if (Math.abs(val) < 1e-6) return "0";
  if (format === "decimal") return val.toFixed(1);
  if (format === "fraction") {
    const denom = 2;
    const num = Math.round(val * denom);
    if (num % denom === 0) return String(num / denom);
    return `${num}/${denom}`;
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function createNumberLine(props: NumberLineProps): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    orientation = "horizontal",
    length = 420,
    min = -5,
    max = 5,
    step = 1,
    format = "integer",
    title,
    points = [],
    highlightRanges = [],
  } = props;

  const isVertical = orientation === "vertical";
  const width = isVertical ? 140 : length;
  const height = isVertical ? length : 108;
  const span = Math.max(1e-6, max - min);
  const pad = 28;
  const axisLen = Math.max(60, length - pad * 2);

  const valueToCoord = (val: number) => {
    const ratio = (val - min) / span;
    return isVertical
      ? { x: x + 64, y: Math.round(y + pad + (1 - ratio) * axisLen) }
      : { x: Math.round(x + pad + ratio * axisLen), y: y + 54 };
  };

  const groupId = `${id}-number-line-group`;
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
      role: "math-number-line",
      orientation,
      min,
      max,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 12,
        y: y + 6,
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  const pStart = valueToCoord(min);
  const pEnd = valueToCoord(max);

  allElements.push(
    newArrowElement({
      type: "arrow",
      x: pStart.x,
      y: pStart.y,
      points: [pointFrom(0, 0), pointFrom(pEnd.x - pStart.x, pEnd.y - pStart.y)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 2,
      roughness: 0,
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__axis`, semanticId: id, subId: "axis", isAiTeaching: true },
    }),
  );

  // Highlight ranges
  for (let r = 0; r < highlightRanges.length; r++) {
    const rng = highlightRanges[r];
    const c1 = valueToCoord(rng.from);
    const c2 = valueToCoord(rng.to);
    allElements.push(
      newElement({
        type: "rectangle",
        x: Math.min(c1.x, c2.x),
        y: isVertical ? Math.min(c1.y, c2.y) : c1.y - 6,
        width: isVertical ? 12 : Math.max(6, Math.abs(c2.x - c1.x)),
        height: isVertical ? Math.max(6, Math.abs(c2.y - c1.y)) : 12,
        strokeColor: rng.color || PALETTE.blue600,
        backgroundColor: PALETTE.blue100,
        fillStyle: "solid",
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__range_${r}`, semanticId: id, subId: `range_${r}`, isAiTeaching: true },
      }),
    );
  }

  const effStep = Math.max(0.1, step);
  let tIdx = 0;
  for (let v = min; v <= max + 1e-6; v += effStep) {
    const c = valueToCoord(v);
    allElements.push(
      newLinearElement({
        type: "line",
        x: isVertical ? c.x - 5 : c.x,
        y: isVertical ? c.y : c.y - 5,
        points: isVertical
          ? [pointFrom(0, 0), pointFrom(10, 0)]
          : [pointFrom(0, 0), pointFrom(0, 10)],
        strokeColor: PALETTE.slate700,
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__tick_${tIdx}`, semanticId: id, subId: `tick_${tIdx}`, isAiTeaching: true },
      }),
      newTextElement({
        text: formatTickValue(v, format),
        x: isVertical ? c.x + 12 : c.x - 6,
        y: isVertical ? c.y - 7 : c.y + 10,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__tick_lbl_${tIdx}`, semanticId: id, subId: `tick_lbl_${tIdx}`, isAiTeaching: true },
      }),
    );
    tIdx++;
  }

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const c = valueToCoord(pt.value);
    allElements.push(
      newElement({
        type: "ellipse",
        x: c.x - 6,
        y: c.y - 6,
        width: 12,
        height: 12,
        strokeColor: pt.color || PALETTE.rose600,
        backgroundColor: pt.color || PALETTE.rose500,
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__pt_${i}`, semanticId: id, subId: `pt_${i}`, isAiTeaching: true },
      }),
    );
    if (pt.label) {
      allElements.push(
        newTextElement({
          text: pt.label,
          x: isVertical ? c.x - 42 : c.x - 10,
          y: isVertical ? c.y - 8 : c.y - 24,
          fontSize: 11,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: pt.color || PALETTE.rose600,
          groupIds: [groupId],
          customData: { dslId: `${id}__pt_lbl_${i}`, semanticId: id, subId: `pt_lbl_${i}`, isAiTeaching: true },
        }),
      );
    }
  }

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

// ============================================================================
// 3. FUNCTION GRAPHS
// ============================================================================

export type MathFunctionKind =
  | "linear"
  | "quadratic"
  | "polynomial"
  | "exponential"
  | "logarithmic"
  | "trigonometric"
  | "piecewise";

export interface FunctionCurveSpec {
  id?: string;
  kind: MathFunctionKind;
  label?: string;
  color?: string;
  a?: number;
  b?: number;
  c?: number;
  evaluate?: (x: number) => number;
  tangentAt?: number;
}

export interface FunctionGraphProps extends CoordinatePlaneProps {
  functions?: FunctionCurveSpec[];
}

export function evaluateMathFunction(spec: FunctionCurveSpec, x: number): number {
  if (spec.evaluate) return spec.evaluate(x);
  const a = spec.a ?? 1;
  const b = spec.b ?? 0;
  const c = spec.c ?? 0;
  switch (spec.kind) {
    case "linear":
      return a * x + b;
    case "quadratic":
      return a * x * x + b * x + c;
    case "polynomial":
      return a * x * x * x + b * x + c;
    case "exponential":
      return a * Math.exp(0.5 * x) + c;
    case "logarithmic":
      return x > 0.05 ? a * Math.log(x) + b : NaN;
    case "trigonometric":
      return a * Math.sin((b || 1) * x) + c;
    case "piecewise":
      return x < 0 ? -x : a * x;
    default:
      return x;
  }
}

export function createFunctionGraph(props: FunctionGraphProps): MathPrimitiveResult {
  const {
    id,
    xMin = -5,
    xMax = 5,
    yMin = -5,
    yMax = 5,
    functions = [{ kind: "quadratic", a: 0.4, b: 0, c: -1, label: "f(x) = 0.4x² - 1" }],
  } = props;

  const plane = createCoordinatePlane({ ...props, xMin, xMax, yMin, yMax });
  const allElements = [...plane.allElements];
  const groupId = plane.primaryElement.groupIds[0];
  const samples = 28;

  functions.forEach((fn, fIdx) => {
    const color = fn.color || (fIdx % 2 === 0 ? PALETTE.blue600 : PALETTE.purple600);
    const canvasPts: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= samples; s++) {
      const wx = xMin + (s / samples) * (xMax - xMin);
      const wy = evaluateMathFunction(fn, wx);
      if (Number.isFinite(wy) && wy >= yMin - 0.5 && wy <= yMax + 0.5) {
        const clampedY = Math.max(yMin, Math.min(yMax, wy));
        canvasPts.push(plane.worldToCanvas(wx, clampedY));
      }
    }

    if (canvasPts.length >= 2) {
      const origin = canvasPts[0];
      const localPts: LocalPoint[] = canvasPts.map((pt) =>
        pointFrom(pt.x - origin.x, pt.y - origin.y),
      );
      allElements.push(
        newLinearElement({
          type: "line",
          x: origin.x,
          y: origin.y,
          points: localPts,
          strokeColor: color,
          strokeWidth: 2.5,
          roughness: 0,
          roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
          groupIds: [groupId],
          customData: {
            dslId: `${id}__fn_${fIdx}`,
            semanticId: id,
            subId: `fn_${fIdx}`,
            functionKind: fn.kind,
            isAiTeaching: true,
          },
        }),
      );

      if (fn.label) {
        const last = canvasPts[canvasPts.length - 1];
        allElements.push(
          newTextElement({
            text: fn.label,
            x: Math.min(plane.bounds.x + plane.bounds.width - 90, last.x - 40),
            y: Math.max(plane.bounds.y + 8, last.y - 22),
            fontSize: 12,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: color,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__fn_lbl_${fIdx}`,
              semanticId: id,
              subId: `fn_lbl_${fIdx}`,
              isAiTeaching: true,
            },
          }),
        );
      }
    }

    if (typeof fn.tangentAt === "number") {
      const x0 = fn.tangentAt;
      const y0 = evaluateMathFunction(fn, x0);
      const eps = 0.01;
      const slope =
        (evaluateMathFunction(fn, x0 + eps) - evaluateMathFunction(fn, x0 - eps)) /
        (2 * eps);
      if (Number.isFinite(y0) && Number.isFinite(slope)) {
        const p1 = plane.worldToCanvas(x0 - 1.5, y0 - 1.5 * slope);
        const p2 = plane.worldToCanvas(x0 + 1.5, y0 + 1.5 * slope);
        allElements.push(
          newLinearElement({
            type: "line",
            x: p1.x,
            y: p1.y,
            points: [pointFrom(0, 0), pointFrom(p2.x - p1.x, p2.y - p1.y)],
            strokeColor: PALETTE.amber600,
            strokeWidth: 1.75,
            strokeStyle: "dashed",
            roughness: 0,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__tangent_${fIdx}`,
              semanticId: id,
              subId: `tangent_${fIdx}`,
              isAiTeaching: true,
            },
          }),
        );
      }
    }
  });

  stampIds(allElements);
  return {
    primaryElement: plane.primaryElement,
    allElements,
    bounds: plane.bounds,
    worldToCanvas: plane.worldToCanvas,
  };
}

// ============================================================================
// 4. VECTOR VISUALIZATION
// ============================================================================

export interface VectorSpec {
  id?: string;
  dx: number;
  dy: number;
  label?: string;
  color?: string;
  originX?: number;
  originY?: number;
}

export interface VectorVisualizationProps {
  id: string;
  x: number;
  y: number;
  vectors?: VectorSpec[];
  showComponents?: boolean;
  operation?: "none" | "add" | "subtract";
  scale?: number;
  title?: string;
}

export function createVectorVisualization(
  props: VectorVisualizationProps,
): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    vectors = [
      { label: "v₁", dx: 4, dy: 2, color: PALETTE.blue600 },
      { label: "v₂", dx: 1, dy: 3, color: PALETTE.emerald600 },
    ],
    showComponents = true,
    operation = "add",
    scale = 32,
    title = "Vector Space",
  } = props;

  const width = 340;
  const height = 260;
  const origin = { x: x + 70, y: y + height - 55 };
  const groupId = `${id}-vector-group`;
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
      role: "math-vector",
      operation,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 12,
        y: y + 8,
        fontSize: 13,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  vectors.forEach((vec, idx) => {
    const startX = origin.x + (vec.originX ?? 0) * scale;
    const startY = origin.y - (vec.originY ?? 0) * scale;
    const endDx = Math.round(vec.dx * scale);
    const endDy = Math.round(-vec.dy * scale);
    const color = vec.color || PALETTE.blue600;
    const mag = Math.hypot(vec.dx, vec.dy).toFixed(2);

    allElements.push(
      newArrowElement({
        type: "arrow",
        x: startX,
        y: startY,
        points: [pointFrom(0, 0), pointFrom(endDx, endDy)],
        strokeColor: color,
        strokeWidth: 2.5,
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: {
          dslId: `${id}__vec_${idx}`,
          semanticId: id,
          subId: `vec_${idx}`,
          magnitude: Number(mag),
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: `${vec.label || `v${idx + 1}`} (${vec.dx}, ${vec.dy}) |${mag}|`,
        x: startX + Math.round(endDx / 2) + 6,
        y: startY + Math.round(endDy / 2) - 14,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: color,
        groupIds: [groupId],
        customData: { dslId: `${id}__vec_lbl_${idx}`, semanticId: id, subId: `vec_lbl_${idx}`, isAiTeaching: true },
      }),
    );

    if (showComponents && idx === 0) {
      allElements.push(
        newLinearElement({
          type: "line",
          x: startX,
          y: startY,
          points: [pointFrom(0, 0), pointFrom(endDx, 0)],
          strokeColor: PALETTE.slate400,
          strokeWidth: 1.25,
          strokeStyle: "dashed",
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__vx_${idx}`, semanticId: id, subId: `vx_${idx}`, isAiTeaching: true },
        }),
        newLinearElement({
          type: "line",
          x: startX + endDx,
          y: startY,
          points: [pointFrom(0, 0), pointFrom(0, endDy)],
          strokeColor: PALETTE.slate400,
          strokeWidth: 1.25,
          strokeStyle: "dashed",
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__vy_${idx}`, semanticId: id, subId: `vy_${idx}`, isAiTeaching: true },
        }),
      );
    }
  });

  if (operation !== "none" && vectors.length >= 2) {
    const rdx =
      operation === "add"
        ? vectors[0].dx + vectors[1].dx
        : vectors[0].dx - vectors[1].dx;
    const rdy =
      operation === "add"
        ? vectors[0].dy + vectors[1].dy
        : vectors[0].dy - vectors[1].dy;
    const px = Math.round(rdx * scale);
    const py = Math.round(-rdy * scale);
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: origin.x,
        y: origin.y,
        points: [pointFrom(0, 0), pointFrom(px, py)],
        strokeColor: PALETTE.rose600,
        strokeWidth: 2.5,
        strokeStyle: "dashed",
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__resultant`, semanticId: id, subId: "resultant", isAiTeaching: true },
      }),
      newTextElement({
        text: `R (${rdx}, ${rdy})`,
        x: origin.x + px + 6,
        y: origin.y + py - 10,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.rose600,
        groupIds: [groupId],
        customData: { dslId: `${id}__resultant_lbl`, semanticId: id, subId: "resultant_lbl", isAiTeaching: true },
      }),
    );
  }

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

// ============================================================================
// 5. GEOMETRIC ELEMENTS & 6. MATHEMATICAL ANNOTATIONS
// ============================================================================

export type GeometricKind =
  | "point"
  | "segment"
  | "line"
  | "ray"
  | "angle"
  | "circle_geometry"
  | "triangle"
  | "polygon_geometry"
  | "perpendicular"
  | "parallel";

export interface GeometricElementProps {
  id: string;
  x: number;
  y: number;
  kind: GeometricKind;
  width?: number;
  height?: number;
  label?: string;
  measurement?: string;
  angleDegrees?: number;
  strokeColor?: string;
}

export function createGeometricElement(
  props: GeometricElementProps,
): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    kind,
    width = 160,
    height = 120,
    label,
    measurement,
    angleDegrees = 45,
    strokeColor = PALETTE.indigo600,
  } = props;

  const groupId = `${id}-geom-group`;
  const allElements: ExcalidrawElement[] = [];

  const frame = newElement({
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
      role: "math-geometry",
      geometricKind: kind,
      isAiTeaching: true,
    },
  });
  allElements.push(frame);

  if (kind === "point") {
    allElements.push(
      newElement({
        type: "ellipse",
        x: x + width / 2 - 6,
        y: y + height / 2 - 6,
        width: 12,
        height: 12,
        strokeColor,
        backgroundColor: strokeColor,
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__pt`, semanticId: id, subId: "pt", isAiTeaching: true },
      }),
    );
  } else if (kind === "segment" || kind === "line" || kind === "ray") {
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: x + 20,
        y: y + height / 2,
        points: [pointFrom(0, 0), pointFrom(width - 40, 0)],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        startArrowhead: kind === "line" ? "arrow" : "circle",
        endArrowhead: kind === "segment" ? "circle" : "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__geom`, semanticId: id, subId: "geom", isAiTeaching: true },
      }),
    );
  } else if (kind === "angle") {
    const rad = (angleDegrees * Math.PI) / 180;
    const vx = x + 30;
    const vy = y + height - 28;
    const rayLen = Math.min(width - 50, height - 40);
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: vx,
        y: vy,
        points: [pointFrom(0, 0), pointFrom(rayLen, 0)],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__ray1`, semanticId: id, subId: "ray1", isAiTeaching: true },
      }),
      newArrowElement({
        type: "arrow",
        x: vx,
        y: vy,
        points: [
          pointFrom(0, 0),
          pointFrom(Math.round(rayLen * Math.cos(rad)), Math.round(-rayLen * Math.sin(rad))),
        ],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__ray2`, semanticId: id, subId: "ray2", isAiTeaching: true },
      }),
      newTextElement({
        text: `${angleDegrees}°`,
        x: vx + 26,
        y: vy - 26,
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor,
        groupIds: [groupId],
        customData: { dslId: `${id}__ang_lbl`, semanticId: id, subId: "ang_lbl", isAiTeaching: true },
      }),
    );
  } else if (kind === "circle_geometry") {
    const r = Math.min(width, height) * 0.34;
    const cx = x + width / 2;
    const cy = y + height / 2;
    allElements.push(
      newElement({
        type: "ellipse",
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        strokeColor,
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__circle`, semanticId: id, subId: "circle", isAiTeaching: true },
      }),
      newLinearElement({
        type: "line",
        x: cx,
        y: cy,
        points: [pointFrom(0, 0), pointFrom(r, 0)],
        strokeColor: PALETTE.rose600,
        strokeWidth: 1.75,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__radius`, semanticId: id, subId: "radius", isAiTeaching: true },
      }),
    );
  } else if (kind === "triangle" || kind === "polygon_geometry") {
    const padX = 24;
    const padY = 20;
    const pts: LocalPoint[] =
      kind === "triangle"
        ? [
            pointFrom((width - padX * 2) / 2, 0),
            pointFrom(width - padX * 2, height - padY * 2),
            pointFrom(0, height - padY * 2),
            pointFrom((width - padX * 2) / 2, 0),
          ]
        : [
            pointFrom((width - padX * 2) * 0.25, 0),
            pointFrom((width - padX * 2) * 0.75, 0),
            pointFrom(width - padX * 2, (height - padY * 2) * 0.5),
            pointFrom((width - padX * 2) * 0.75, height - padY * 2),
            pointFrom((width - padX * 2) * 0.25, height - padY * 2),
            pointFrom(0, (height - padY * 2) * 0.5),
            pointFrom((width - padX * 2) * 0.25, 0),
          ];
    allElements.push(
      newLinearElement({
        type: "line",
        x: x + padX,
        y: y + padY,
        points: pts,
        strokeColor,
        backgroundColor: PALETTE.indigo50,
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        polygon: true,
        groupIds: [groupId],
        customData: { dslId: `${id}__poly`, semanticId: id, subId: "poly", isAiTeaching: true },
      }),
    );
  } else {
    // perpendicular or parallel
    allElements.push(
      newLinearElement({
        type: "line",
        x: x + 24,
        y: y + height * 0.35,
        points: [pointFrom(0, 0), pointFrom(width - 48, 0)],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__l1`, semanticId: id, subId: "l1", isAiTeaching: true },
      }),
      newLinearElement({
        type: "line",
        x: kind === "parallel" ? x + 24 : x + width / 2,
        y: kind === "parallel" ? y + height * 0.65 : y + 20,
        points:
          kind === "parallel"
            ? [pointFrom(0, 0), pointFrom(width - 48, 0)]
            : [pointFrom(0, 0), pointFrom(0, height - 40)],
        strokeColor: PALETTE.blue600,
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__l2`, semanticId: id, subId: "l2", isAiTeaching: true },
      }),
    );
  }

  if (label || measurement) {
    allElements.push(
      newTextElement({
        text: [label, measurement].filter(Boolean).join(" · "),
        x: x + 12,
        y: y + 8,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl`, semanticId: id, subId: "lbl", isAiTeaching: true },
      }),
    );
  }

  stampIds(allElements);
  return { primaryElement: frame, allElements, bounds: { x, y, width, height } };
}

export interface MathAnnotationProps {
  id: string;
  x: number;
  y: number;
  formula: string;
  label?: string;
  highlight?: boolean;
  width?: number;
  height?: number;
}

export function createMathAnnotation(
  props: MathAnnotationProps,
): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    formula,
    label,
    highlight = false,
    width = Math.max(200, formula.length * 10 + 40),
    height = label ? 76 : 54,
  } = props;

  const groupId = `${id}-formula-group`;
  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: highlight ? PALETTE.blue600 : PALETTE.indigo500,
    backgroundColor: highlight ? PALETTE.blue50 : PALETTE.indigo50,
    fillStyle: "solid",
    strokeWidth: highlight ? 2.5 : 1.75,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "math-formula",
      formula,
      isAiTeaching: true,
    },
  });

  const allElements: ExcalidrawElement[] = [container];
  if (label) {
    allElements.push(
      newTextElement({
        text: label,
        x: x + 12,
        y: y + 8,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl`, semanticId: id, subId: "lbl", isAiTeaching: true },
      }),
    );
  }

  allElements.push(
    newTextElement({
      text: formula,
      x: x + 14,
      y: y + (label ? 30 : 16),
      fontSize: 15,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__formula`, semanticId: id, subId: "formula", isAiTeaching: true },
    }),
  );

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

export function updateMathVisualization(
  existingElements: readonly ExcalidrawElement[],
  updates: { x?: number; y?: number; highlight?: boolean },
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
