/**
 * Structured Chart & Data Visualization Library — SMART ZERO Phase III
 *
 * Supports 13 chart types:
 * bar, bar_horizontal, bar_vertical, line, pie, donut, scatter, histogram,
 * area, stacked_bar, grouped_bar, stacked_area, multi_line
 *
 * Provides structured data validation, data/series editing helpers,
 * data-point/series selection & highlighting, and Excalidraw rendering.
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

export type ChartType =
  | "bar"
  | "bar_horizontal"
  | "bar_vertical"
  | "line"
  | "pie"
  | "donut"
  | "scatter"
  | "histogram"
  | "area"
  | "stacked_bar"
  | "grouped_bar"
  | "stacked_area"
  | "multi_line";

export interface ChartDataPoint {
  x?: number;
  y: number;
  label?: string;
}

export interface ChartSeries {
  id: string;
  name: string;
  color?: string;
  values: Array<number | ChartDataPoint>;
}

export interface ChartPrimitiveProps {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  chartType: ChartType;
  title?: string;
  categories?: string[];
  series: ChartSeries[];
  xLabel?: string;
  yLabel?: string;
  unit?: string;
  showGrid?: boolean;
  showLegend?: boolean;
  showDataLabels?: boolean;
  selectedSeriesId?: string;
  selectedPoint?: { seriesId: string; index: number };
}

export interface ChartPrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
}

const SERIES_COLORS = [
  PALETTE.blue600,
  PALETTE.emerald600,
  PALETTE.amber600,
  PALETTE.purple600,
  PALETTE.rose600,
  PALETTE.cyan600,
];

function getNumericY(val: number | ChartDataPoint | undefined): number {
  if (typeof val === "number") return val;
  if (val && typeof val.y === "number") return val.y;
  return 0;
}

export function validateChartData(props: ChartPrimitiveProps): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!Array.isArray(props.series) || props.series.length === 0) {
    errors.push("Chart must contain at least one series.");
  } else {
    for (const s of props.series) {
      if (!s.id || !s.name) {
        errors.push("Each chart series must have an id and name.");
      }
      if (!Array.isArray(s.values) || s.values.length === 0) {
        errors.push(`Series '${s.id}' must contain at least one data point.`);
      } else {
        for (let i = 0; i < s.values.length; i++) {
          const y = getNumericY(s.values[i]);
          if (!Number.isFinite(y)) {
            errors.push(`Series '${s.id}' has non-finite value at index ${i}.`);
          }
        }
      }
    }
  }
  if (
    props.selectedSeriesId &&
    !props.series.some((s) => s.id === props.selectedSeriesId)
  ) {
    errors.push(`selectedSeriesId '${props.selectedSeriesId}' does not match any series.`);
  }
  if (props.selectedPoint) {
    const targetSeries = props.series.find(
      (s) => s.id === props.selectedPoint!.seriesId,
    );
    if (
      !targetSeries ||
      props.selectedPoint.index < 0 ||
      props.selectedPoint.index >= targetSeries.values.length
    ) {
      errors.push("selectedPoint references an invalid series or index.");
    }
  }
  return { valid: errors.length === 0, errors };
}

// ============================================================================
// CHART EDITING HELPERS
// ============================================================================

export function addChartDataPoint(
  props: ChartPrimitiveProps,
  category: string,
  valuesBySeries: Record<string, number | ChartDataPoint>,
): ChartPrimitiveProps {
  const categories = [...(props.categories || []), category];
  const series = props.series.map((s) => ({
    ...s,
    values: [...s.values, valuesBySeries[s.id] ?? 0],
  }));
  return { ...props, categories, series };
}

export function removeChartDataPoint(
  props: ChartPrimitiveProps,
  index: number,
): ChartPrimitiveProps {
  const categories = (props.categories || []).filter((_, i) => i !== index);
  const series = props.series.map((s) => ({
    ...s,
    values: s.values.filter((_, i) => i !== index),
  }));
  return { ...props, categories, series };
}

export function updateChartDataPoint(
  props: ChartPrimitiveProps,
  seriesId: string,
  index: number,
  value: number | ChartDataPoint,
): ChartPrimitiveProps {
  return {
    ...props,
    series: props.series.map((s) =>
      s.id !== seriesId
        ? s
        : {
            ...s,
            values: s.values.map((v, i) => (i === index ? value : v)),
          },
    ),
  };
}

export function addChartSeries(
  props: ChartPrimitiveProps,
  newSeries: ChartSeries,
): ChartPrimitiveProps {
  return { ...props, series: [...props.series, newSeries] };
}

export function removeChartSeries(
  props: ChartPrimitiveProps,
  seriesId: string,
): ChartPrimitiveProps {
  if (props.series.length <= 1) return props;
  return {
    ...props,
    series: props.series.filter((s) => s.id !== seriesId),
  };
}

// ============================================================================
// CHART RENDERER
// ============================================================================

export function createChartPrimitive(
  props: ChartPrimitiveProps,
): ChartPrimitiveResult {
  const {
    id,
    x,
    y,
    width = 420,
    height = 280,
    chartType,
    title = "Data Chart",
    categories = [],
    series,
    xLabel,
    yLabel,
    unit = "",
    showGrid = true,
    showLegend = true,
    showDataLabels = true,
    selectedSeriesId,
    selectedPoint,
  } = props;

  const groupId = `${id}-chart-group`;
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
      role: "chart",
      chartType,
      seriesCount: series.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 16,
        y: y + 10,
        fontSize: 14,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  // Pie & Donut charts
  if (chartType === "pie" || chartType === "donut") {
    const s0 = series[0];
    const values = s0?.values.map(getNumericY) || [40, 35, 25];
    const total = Math.max(1e-6, values.reduce((a, b) => a + Math.max(0, b), 0));
    const cx = x + width * 0.36;
    const cy = y + height * 0.54;
    const radius = Math.min(width, height) * 0.3;

    let startAngle = -Math.PI / 2;
    values.forEach((val, idx) => {
      const sliceAngle = (Math.max(0, val) / total) * Math.PI * 2;
      const midAngle = startAngle + sliceAngle / 2;
      const endAngle = startAngle + sliceAngle;
      const color = SERIES_COLORS[idx % SERIES_COLORS.length];
      const steps = 8;
      const pts: LocalPoint[] = [pointFrom(0, 0)];
      for (let k = 0; k <= steps; k++) {
        const a = startAngle + (k / steps) * sliceAngle;
        pts.push(pointFrom(Math.round(radius * Math.cos(a)), Math.round(radius * Math.sin(a))));
      }
      pts.push(pointFrom(0, 0));

      const isSelected =
        selectedPoint?.seriesId === s0.id && selectedPoint?.index === idx;

      allElements.push(
        newLinearElement({
          type: "line",
          x: cx,
          y: cy,
          points: pts,
          strokeColor: isSelected ? PALETTE.slate900 : PALETTE.white,
          backgroundColor: color,
          fillStyle: "solid",
          strokeWidth: isSelected ? 2.5 : 1.5,
          roughness: 0,
          polygon: true,
          groupIds: [groupId],
          customData: {
            dslId: `${id}__slice_${idx}`,
            semanticId: id,
            subId: `slice_${idx}`,
            value: val,
            isAiTeaching: true,
          },
        }),
      );

      if (showLegend) {
        const lbl = categories[idx] || `Slice ${idx + 1}`;
        allElements.push(
          newElement({
            type: "rectangle",
            x: x + width * 0.68,
            y: y + 54 + idx * 24,
            width: 12,
            height: 12,
            strokeColor: color,
            backgroundColor: color,
            fillStyle: "solid",
            roughness: 0,
            groupIds: [groupId],
            customData: { dslId: `${id}__leg_sw_${idx}`, semanticId: id, subId: `leg_sw_${idx}`, isAiTeaching: true },
          }),
          newTextElement({
            text: `${lbl}: ${val}${unit}`,
            x: x + width * 0.68 + 18,
            y: y + 52 + idx * 24,
            fontSize: 11,
            fontFamily: FONT_FAMILY.SANS,
            strokeColor: PALETTE.slate800,
            groupIds: [groupId],
            customData: { dslId: `${id}__leg_txt_${idx}`, semanticId: id, subId: `leg_txt_${idx}`, isAiTeaching: true },
          }),
        );
      }

      if (showDataLabels && sliceAngle > 0.25) {
        const pct = Math.round((val / total) * 100);
        allElements.push(
          newTextElement({
            text: `${pct}%`,
            x: Math.round(cx + radius * 0.62 * Math.cos(midAngle) - 10),
            y: Math.round(cy + radius * 0.62 * Math.sin(midAngle) - 8),
            fontSize: 11,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.white,
            groupIds: [groupId],
            customData: { dslId: `${id}__pct_${idx}`, semanticId: id, subId: `pct_${idx}`, isAiTeaching: true },
          }),
        );
      }

      startAngle = endAngle;
    });

    if (chartType === "donut") {
      const innerR = radius * 0.48;
      allElements.push(
        newElement({
          type: "ellipse",
          x: cx - innerR,
          y: cy - innerR,
          width: innerR * 2,
          height: innerR * 2,
          strokeColor: PALETTE.white,
          backgroundColor: PALETTE.white,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__donut_hole`, semanticId: id, subId: "donut_hole", isAiTeaching: true },
        }),
      );
    }

    for (const el of allElements) {
      if (el.customData?.dslId) (el as any).id = el.customData.dslId;
    }
    return { primaryElement: container, allElements, bounds: { x, y, width, height } };
  }

  // Cartesian Charts (bar, line, area, scatter, histogram, stacked/grouped/multi_line)
  const plotLeft = x + 54;
  const plotTop = y + 46;
  const plotRight = x + width - (showLegend && series.length > 1 ? 110 : 24);
  const plotBottom = y + height - 42;
  const plotW = Math.max(80, plotRight - plotLeft);
  const plotH = Math.max(80, plotBottom - plotTop);

  const pointCount = Math.max(1, ...series.map((s) => s.values.length));
  const isStacked = chartType === "stacked_bar" || chartType === "stacked_area";

  let maxVal = 1;
  if (isStacked) {
    for (let i = 0; i < pointCount; i++) {
      const sum = series.reduce((acc, s) => acc + Math.max(0, getNumericY(s.values[i])), 0);
      maxVal = Math.max(maxVal, sum);
    }
  } else {
    for (const s of series) {
      for (const v of s.values) {
        maxVal = Math.max(maxVal, getNumericY(v));
      }
    }
  }
  maxVal = Math.ceil(maxVal * 1.15);

  // Axes & Grid
  if (showGrid) {
    for (let g = 1; g <= 4; g++) {
      const gy = Math.round(plotBottom - (g / 4) * plotH);
      allElements.push(
        newLinearElement({
          type: "line",
          x: plotLeft,
          y: gy,
          points: [pointFrom(0, 0), pointFrom(plotW, 0)],
          strokeColor: PALETTE.slate200,
          strokeWidth: 1,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__grid_${g}`, semanticId: id, subId: `grid_${g}`, isAiTeaching: true },
        }),
      );
    }
  }

  allElements.push(
    newArrowElement({
      type: "arrow",
      x: plotLeft,
      y: plotBottom,
      points: [pointFrom(0, 0), pointFrom(plotW, 0)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 1.75,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__xaxis`, semanticId: id, subId: "xaxis", isAiTeaching: true },
    }),
    newArrowElement({
      type: "arrow",
      x: plotLeft,
      y: plotBottom,
      points: [pointFrom(0, 0), pointFrom(0, -plotH)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 1.75,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__yaxis`, semanticId: id, subId: "yaxis", isAiTeaching: true },
    }),
  );

  if (xLabel) {
    allElements.push(
      newTextElement({
        text: xLabel,
        x: Math.round(plotLeft + plotW / 2 - 20),
        y: plotBottom + 22,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
        customData: { dslId: `${id}__xlabel`, semanticId: id, subId: "xlabel", isAiTeaching: true },
      }),
    );
  }
  if (yLabel) {
    allElements.push(
      newTextElement({
        text: yLabel,
        x: x + 8,
        y: plotTop - 16,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
        customData: { dslId: `${id}__ylabel`, semanticId: id, subId: "ylabel", isAiTeaching: true },
      }),
    );
  }

  // Category labels
  for (let i = 0; i < pointCount; i++) {
    const lbl = categories[i] ?? String(i + 1);
    const slotW = plotW / pointCount;
    if (chartType === "bar_horizontal") {
      const slotH = plotH / pointCount;
      allElements.push(
        newTextElement({
          text: lbl,
          x: x + 10,
          y: Math.round(plotTop + i * slotH + slotH / 2 - 7),
          fontSize: 10,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: PALETTE.slate700,
          groupIds: [groupId],
          customData: { dslId: `${id}__cat_${i}`, semanticId: id, subId: `cat_${i}`, isAiTeaching: true },
        }),
      );
    } else {
      allElements.push(
        newTextElement({
          text: lbl,
          x: Math.round(plotLeft + i * slotW + slotW / 2 - 10),
          y: plotBottom + 6,
          fontSize: 10,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: PALETTE.slate700,
          groupIds: [groupId],
          customData: { dslId: `${id}__cat_${i}`, semanticId: id, subId: `cat_${i}`, isAiTeaching: true },
        }),
      );
    }
  }

  // Plot data
  const cumulativeBottom = new Array<number>(pointCount).fill(0);

  series.forEach((s, sIdx) => {
    const color = s.color || SERIES_COLORS[sIdx % SERIES_COLORS.length];
    const isSeriesSelected = selectedSeriesId === s.id;

    if (
      chartType === "bar" ||
      chartType === "bar_vertical" ||
      chartType === "histogram" ||
      chartType === "stacked_bar" ||
      chartType === "grouped_bar"
    ) {
      const slotW = plotW / pointCount;
      const gap = chartType === "histogram" ? 2 : 10;
      const barsPerSlot = chartType === "grouped_bar" ? series.length : 1;
      const barW = Math.max(8, Math.round((slotW - gap) / barsPerSlot));

      s.values.forEach((v, i) => {
        const yVal = Math.max(0, getNumericY(v));
        const barH = Math.max(2, Math.round((yVal / maxVal) * plotH));
        const baseOffset = isStacked
          ? Math.round((cumulativeBottom[i] / maxVal) * plotH)
          : 0;
        if (isStacked) cumulativeBottom[i] += yVal;

        const bx = Math.round(
          plotLeft +
            i * slotW +
            gap / 2 +
            (chartType === "grouped_bar" ? sIdx * barW : 0),
        );
        const by = plotBottom - baseOffset - barH;
        const isPtSelected =
          selectedPoint?.seriesId === s.id && selectedPoint?.index === i;

        allElements.push(
          newElement({
            type: "rectangle",
            x: bx,
            y: by,
            width: barW,
            height: barH,
            strokeColor: isPtSelected || isSeriesSelected ? PALETTE.slate900 : color,
            backgroundColor: color,
            fillStyle: "solid",
            strokeWidth: isPtSelected || isSeriesSelected ? 2.5 : 1,
            roughness: 0,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__bar_${sIdx}_${i}`,
              semanticId: id,
              subId: `bar_${sIdx}_${i}`,
              seriesId: s.id,
              pointIndex: i,
              value: yVal,
              isAiTeaching: true,
            },
          }),
        );

        if (showDataLabels && !isStacked) {
          allElements.push(
            newTextElement({
              text: `${yVal}${unit}`,
              x: bx + Math.max(0, Math.round(barW / 2 - 8)),
              y: by - 14,
              fontSize: 10,
              fontFamily: FONT_FAMILY.MONO,
              strokeColor: PALETTE.slate700,
              groupIds: [groupId],
              customData: { dslId: `${id}__val_${sIdx}_${i}`, semanticId: id, subId: `val_${sIdx}_${i}`, isAiTeaching: true },
            }),
          );
        }
      });
    } else if (chartType === "bar_horizontal") {
      const slotH = plotH / pointCount;
      const barH = Math.max(8, Math.round(slotH - 8));
      s.values.forEach((v, i) => {
        const yVal = Math.max(0, getNumericY(v));
        const barW = Math.max(2, Math.round((yVal / maxVal) * plotW));
        const by = Math.round(plotTop + i * slotH + 4);
        allElements.push(
          newElement({
            type: "rectangle",
            x: plotLeft,
            y: by,
            width: barW,
            height: barH,
            strokeColor: color,
            backgroundColor: color,
            fillStyle: "solid",
            strokeWidth: 1,
            roughness: 0,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__hbar_${sIdx}_${i}`,
              semanticId: id,
              subId: `hbar_${sIdx}_${i}`,
              value: yVal,
              isAiTeaching: true,
            },
          }),
        );
      });
    } else {
      // line, multi_line, area, stacked_area, scatter
      const slotW = plotW / Math.max(1, pointCount - (pointCount > 1 ? 1 : 0));
      const pts: Array<{ x: number; y: number; val: number }> = s.values.map((v, i) => {
        const yVal = getNumericY(v);
        const stackedVal = isStacked ? cumulativeBottom[i] + yVal : yVal;
        if (isStacked) cumulativeBottom[i] += yVal;
        const px =
          typeof v === "object" && v.x !== undefined
            ? Math.round(plotLeft + (v.x / Math.max(1, pointCount)) * plotW)
            : Math.round(plotLeft + (pointCount === 1 ? plotW / 2 : i * slotW));
        const py = Math.round(plotBottom - (stackedVal / maxVal) * plotH);
        return { x: px, y: py, val: yVal };
      });

      if (chartType !== "scatter" && pts.length >= 2) {
        const origin = pts[0];
        const linePts: LocalPoint[] = pts.map((p) =>
          pointFrom<LocalPoint>(p.x - origin.x, p.y - origin.y),
        );
        allElements.push(
          newLinearElement({
            type: "line",
            x: origin.x,
            y: origin.y,
            points: linePts,
            strokeColor: color,
            strokeWidth: isSeriesSelected ? 3.5 : 2.25,
            roughness: 0,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__line_${sIdx}`,
              semanticId: id,
              subId: `line_${sIdx}`,
              seriesId: s.id,
              isAiTeaching: true,
            },
          }),
        );

        if (chartType === "area" || chartType === "stacked_area") {
          const areaPts: LocalPoint[] = [
            ...linePts,
            pointFrom<LocalPoint>(
              pts[pts.length - 1].x - origin.x,
              plotBottom - origin.y,
            ),
            pointFrom<LocalPoint>(0, plotBottom - origin.y),
            pointFrom<LocalPoint>(0, 0),
          ];
          allElements.push(
            newLinearElement({
              type: "line",
              x: origin.x,
              y: origin.y,
              points: areaPts,
              strokeColor: "transparent",
              backgroundColor: color,
              fillStyle: "hachure",
              strokeWidth: 0,
              roughness: 0,
              polygon: true,
              groupIds: [groupId],
              customData: { dslId: `${id}__area_${sIdx}`, semanticId: id, subId: `area_${sIdx}`, isAiTeaching: true },
            }),
          );
        }
      }

      pts.forEach((p, i) => {
        const isPtSelected =
          selectedPoint?.seriesId === s.id && selectedPoint?.index === i;
        allElements.push(
          newElement({
            type: "ellipse",
            x: p.x - (isPtSelected ? 6 : 4),
            y: p.y - (isPtSelected ? 6 : 4),
            width: isPtSelected ? 12 : 8,
            height: isPtSelected ? 12 : 8,
            strokeColor: isPtSelected ? PALETTE.slate900 : color,
            backgroundColor: color,
            fillStyle: "solid",
            strokeWidth: isPtSelected ? 2 : 1.5,
            roughness: 0,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__point_${sIdx}_${i}`,
              semanticId: id,
              subId: `point_${sIdx}_${i}`,
              seriesId: s.id,
              pointIndex: i,
              value: p.val,
              isAiTeaching: true,
            },
          }),
        );
      });
    }

    if (showLegend && series.length > 1) {
      const lx = plotRight + 12;
      const ly = plotTop + sIdx * 22;
      allElements.push(
        newElement({
          type: "rectangle",
          x: lx,
          y: ly + 2,
          width: 10,
          height: 10,
          strokeColor: color,
          backgroundColor: color,
          fillStyle: "solid",
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__legend_sw_${sIdx}`, semanticId: id, subId: `legend_sw_${sIdx}`, isAiTeaching: true },
        }),
        newTextElement({
          text: s.name,
          x: lx + 15,
          y: ly,
          fontSize: 11,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: PALETTE.slate800,
          groupIds: [groupId],
          customData: { dslId: `${id}__legend_${sIdx}`, semanticId: id, subId: `legend_${sIdx}`, isAiTeaching: true },
        }),
      );
    }
  });

  for (const el of allElements) {
    if (el.customData?.dslId) (el as any).id = el.customData.dslId;
  }

  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

export function updateChartPrimitive(
  existingElements: readonly ExcalidrawElement[],
  props: Partial<ChartPrimitiveProps> & { id: string; series?: ChartSeries[]; chartType?: ChartType },
): ExcalidrawElement[] {
  if (existingElements.length === 0) {
    if (props.series && props.chartType) {
      return createChartPrimitive({
        x: props.x ?? 0,
        y: props.y ?? 0,
        ...props,
        id: props.id,
        series: props.series,
        chartType: props.chartType,
      }).allElements;
    }
    return [];
  }

  const primary =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];

  if (props.series && props.chartType) {
    return createChartPrimitive({
      x: props.x ?? primary.x,
      y: props.y ?? primary.y,
      width: props.width ?? primary.width,
      height: props.height ?? primary.height,
      ...props,
      id: props.id,
      series: props.series,
      chartType: props.chartType,
    }).allElements;
  }

  const dx = Math.round((props.x ?? primary.x) - primary.x);
  const dy = Math.round((props.y ?? primary.y) - primary.y);
  return existingElements.map((el) =>
    newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    }),
  );
}
