/**
 * Universal Table Visual Primitive — Cognora
 *
 * First-class compound visual primitive representing structured tabular data,
 * relational schemas, database result sets, matrices, and records.
 *
 * Guarantees:
 * 1. Single authoritative bounding box enclosing all headers, rows, and cells.
 * 2. Deterministic, collision-free sub-IDs for every child element:
 *    - Container: `${tableId}`
 *    - Title: `${tableId}__title`
 *    - Column Header: `${tableId}__col_${c}`
 *    - Row Highlight: `${tableId}__row_bg_${r}`
 *    - Row Divider: `${tableId}__row_line_${r}`
 *    - Cell: `${tableId}__cell_${r}_${c}`
 * 3. Geometry calculated strictly top-down:
 *    Parent position & bounds -> Column widths -> Cell coordinates.
 * 4. Text measurement prevents clipping, text overflow, or unnatural wrapping.
 */

import {
  newElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";

import { ROUNDNESS } from "@excalidraw/common";

import type { ExcalidrawElement, FillStyle } from "@excalidraw/element/types";

import { measureTextBounds } from "../layout-engine";

import { TOKENS, PALETTE, FONT_FAMILY } from "./design-tokens";

export type TableVariant =
  | "standard"
  | "comparison"
  | "matrix"
  | "decision"
  | "truth"
  | "frequency"
  | "trace"
  | "state_transition"
  | "io"
  | "summary"
  | "ranking"
  | "timeline";

export interface TableCellHighlight {
  row: number;
  col: number;
  color?: string;
}

export interface TableColumn {
  key: string;
  title: string;
  width?: number;
  align?: "left" | "center" | "right";
}

export interface TableRow {
  key?: string;
  values: (string | number)[];
  highlight?:
    | "active"
    | "matched"
    | "filtered"
    | "danger"
    | "success"
    | "warning"
    | "default"
    | string;
}

export interface TablePrimitiveProps {
  id: string;
  x: number;
  y: number;
  variant?: TableVariant;
  tableName?: string;
  columns?: (string | TableColumn)[];
  rows?: (TableRow | (string | number)[] | Record<string, any>)[];
  highlightRowIndex?: number;
  highlightColIndex?: number;
  highlightCells?: TableCellHighlight[];
  highlight?: string;
  textAlign?: "left" | "center" | "right";
  width?: number;
  height?: number;
  rowHeight?: number;
  headerHeight?: number;
  strokeColor?: string;
  backgroundColor?: string;
  headerBackgroundColor?: string;
  headerTextColor?: string;
}

export interface TablePrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
  columnWidths: number[];
  headerHeight: number;
  rowHeight: number;
  variant: TableVariant;
}

/**
 * Normalizes input column specifications.
 */
export function normalizeColumns(
  rawColumns?: (string | TableColumn)[],
  rows?: (TableRow | (string | number)[] | Record<string, any>)[],
): TableColumn[] {
  if (rawColumns && rawColumns.length > 0) {
    return rawColumns.map((col, idx) => {
      if (typeof col === "string") {
        return { key: `col_${idx}`, title: col };
      }
      return {
        key: col.key || `col_${idx}`,
        title: col.title || col.key || `Col ${idx + 1}`,
        width: col.width,
        align: col.align,
      };
    });
  }

  // If no explicit columns, infer from first row if object
  if (rows && rows.length > 0) {
    const first = rows[0];
    if (
      first &&
      typeof first === "object" &&
      !Array.isArray(first) &&
      !("values" in first)
    ) {
      return Object.keys(first).map((k) => ({ key: k, title: k }));
    }
    if (Array.isArray(first)) {
      return first.map((_, i) => ({ key: `col_${i}`, title: `Col ${i + 1}` }));
    }
    if ("values" in first && Array.isArray(first.values)) {
      return first.values.map((_, i) => ({
        key: `col_${i}`,
        title: `Col ${i + 1}`,
      }));
    }
  }

  return [
    { key: "col_0", title: "ID" },
    { key: "col_1", title: "Value" },
  ];
}

/**
 * Normalizes input row specifications.
 */
export function normalizeRows(
  rawRows?: (TableRow | (string | number)[] | Record<string, any>)[],
  columns?: TableColumn[],
): TableRow[] {
  if (!rawRows || rawRows.length === 0) {
    return [];
  }

  return rawRows.map((row, rIdx) => {
    if (Array.isArray(row)) {
      return { key: `row_${rIdx}`, values: row };
    }
    if ("values" in row && Array.isArray(row.values)) {
      return {
        key: row.key || `row_${rIdx}`,
        values: row.values,
        highlight: row.highlight,
      };
    }
    if (typeof row === "object" && row !== null && columns) {
      const vals = columns.map(
        (c) => (row as Record<string, any>)[c.key] ?? "",
      );
      return {
        key: `row_${rIdx}`,
        values: vals,
        highlight: (row as any).highlight,
      };
    }
    return { key: `row_${rIdx}`, values: [String(row)] };
  });
}

/**
 * Computes deterministic, collision-free geometry for table columns based on text measurement.
 */
export function computeTableColumnWidths(
  columns: TableColumn[],
  rows: TableRow[],
  minColWidth = 76,
  padding = 28,
): number[] {
  const colWidths: number[] = [];

  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    if (col.width && col.width > 0) {
      colWidths.push(col.width);
      continue;
    }

    // Measure column title
    const titleBounds = measureTextBounds(col.title || "", 12, 16);
    let maxW = titleBounds.width;

    // Measure each row's cell value for this column
    for (const r of rows) {
      const val = String(r.values[c] ?? "");
      if (val) {
        const valBounds = measureTextBounds(val, 12, 16);
        if (valBounds.width > maxW) {
          maxW = valBounds.width;
        }
      }
    }

    colWidths.push(
      Math.max(minColWidth, Math.min(260, Math.round(maxW + padding))),
    );
  }

  return colWidths;
}

const VARIANT_DEFAULT_STYLES: Record<
  TableVariant,
  {
    headerBg: string;
    headerText: string;
    strokeColor: string;
    defaultAlign: "left" | "center" | "right";
  }
> = {
  standard: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate700,
    strokeColor: PALETTE.slate300,
    defaultAlign: "left",
  },
  comparison: {
    headerBg: PALETTE.blue50,
    headerText: PALETTE.blue600,
    strokeColor: PALETTE.blue400,
    defaultAlign: "center",
  },
  matrix: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.slate400,
    defaultAlign: "center",
  },
  decision: {
    headerBg: PALETTE.amber50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.amber500,
    defaultAlign: "center",
  },
  truth: {
    headerBg: PALETTE.indigo50,
    headerText: PALETTE.indigo600,
    strokeColor: PALETTE.indigo500,
    defaultAlign: "center",
  },
  frequency: {
    headerBg: PALETTE.emerald50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.emerald500,
    defaultAlign: "center",
  },
  trace: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.blue500,
    defaultAlign: "left",
  },
  state_transition: {
    headerBg: PALETTE.violet50,
    headerText: PALETTE.violet600,
    strokeColor: PALETTE.violet500,
    defaultAlign: "center",
  },
  io: {
    headerBg: PALETTE.cyan50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.cyan500,
    defaultAlign: "center",
  },
  summary: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.slate400,
    defaultAlign: "left",
  },
  ranking: {
    headerBg: PALETTE.amber50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.amber500,
    defaultAlign: "left",
  },
  timeline: {
    headerBg: PALETTE.blue50,
    headerText: PALETTE.blue600,
    strokeColor: PALETTE.blue500,
    defaultAlign: "left",
  },
};

function computeAlignedTextX(
  cellX: number,
  colWidth: number,
  text: string,
  fontSize: number,
  align: "left" | "center" | "right",
): number {
  if (align === "left") return cellX + 10;
  const textW = measureTextBounds(text, fontSize, 16).width;
  if (align === "center") {
    return Math.max(cellX + 6, Math.round(cellX + (colWidth - textW) / 2));
  }
  return Math.max(cellX + 6, Math.round(cellX + colWidth - textW - 10));
}

/**
 * Creates an authoritative, compound Table visual primitive on Excalidraw canvas.
 */
export function createTablePrimitive(
  props: TablePrimitiveProps,
): TablePrimitiveResult {
  const {
    id,
    x,
    y,
    variant = "standard",
    tableName,
    columns: rawCols,
    rows: rawRows,
    highlightRowIndex,
    highlightColIndex,
    highlightCells = [],
    highlight,
    textAlign,
    width: requestedWidth,
    height: requestedHeight,
    rowHeight: customRowHeight,
    headerHeight: customHeaderHeight,
    strokeColor,
    backgroundColor = PALETTE.white,
    headerBackgroundColor,
    headerTextColor,
  } = props;

  const variantStyle = VARIANT_DEFAULT_STYLES[variant] || VARIANT_DEFAULT_STYLES.standard;
  const effectiveStroke = strokeColor ?? variantStyle.strokeColor;
  const effectiveHeaderBg = headerBackgroundColor ?? variantStyle.headerBg;
  const effectiveHeaderText = headerTextColor ?? variantStyle.headerText;
  const defaultAlign = textAlign ?? variantStyle.defaultAlign;

  const columns = normalizeColumns(rawCols, rawRows);
  const rows = normalizeRows(rawRows, columns);
  const baseColWidths = computeTableColumnWidths(columns, rows);
  const baseTotalWidth = baseColWidths.reduce((sum, w) => sum + w, 0);
  const colWidths =
    requestedWidth && requestedWidth > baseTotalWidth && baseColWidths.length > 0
      ? baseColWidths.map((w) =>
          Math.round((w / baseTotalWidth) * requestedWidth),
        )
      : baseColWidths;

  const totalTableWidth = colWidths.reduce((sum, w) => sum + w, 0);
  const hasTitle = Boolean(tableName && tableName.trim().length > 0);
  const titleHeight = hasTitle ? 30 : 0;
  const headerHeight = customHeaderHeight ?? 32;
  const rowCount = Math.max(1, rows.length);
  const naturalRowHeight = customRowHeight ?? 30;
  const rowHeight =
    requestedHeight && requestedHeight > titleHeight + headerHeight + rowCount * naturalRowHeight
      ? Math.round((requestedHeight - titleHeight - headerHeight) / rowCount)
      : naturalRowHeight;
  const totalTableHeight = titleHeight + headerHeight + rowCount * rowHeight;

  const groupId = `${id}-table-group`;
  const allElements: ExcalidrawElement[] = [];

  // 1. Outer Container Box (The authoritative parent element)
  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: totalTableWidth,
    height: totalTableHeight,
    strokeColor: highlight ? PALETTE.blue500 : effectiveStroke,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth: highlight ? 2 : 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "table",
      tableVariant: variant,
      tableName,
      columns,
      rows,
      highlightRowIndex,
      highlightColIndex,
      highlightCells,
      rowCount: rows.length,
      colCount: columns.length,
      visualElementType: `table_${variant}`,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  let currentY = y;

  // 2. Title Bar (if present)
  if (hasTitle) {
    const titleText = newTextElement({
      text: tableName!,
      x: x + 12,
      y: currentY + 6,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__title`,
        semanticId: id,
        subId: "title",
        role: "table-title",
        isAiTeaching: true,
      },
    });
    allElements.push(titleText);
    currentY += titleHeight;
  }

  // 3. Header Background Strip
  const headerBg = newElement({
    type: "rectangle",
    x,
    y: currentY,
    width: totalTableWidth,
    height: headerHeight,
    strokeColor: "transparent",
    backgroundColor: effectiveHeaderBg,
    fillStyle: "solid",
    strokeWidth: 0,
    roughness: 0,
    roundness: null,
    groupIds: [groupId],
    customData: {
      dslId: `${id}__header_bg`,
      semanticId: id,
      subId: "header_bg",
      role: "table-header-bg",
      isAiTeaching: true,
    },
  });
  allElements.push(headerBg);

  // 3b. Column Highlight Strips (for column selection/highlighting)
  let hlColX = x;
  for (let c = 0; c < columns.length; c++) {
    const w = colWidths[c];
    const isColHighlighted = highlightColIndex === c;
    const colBg = newElement({
      type: "rectangle",
      x: hlColX,
      y: currentY,
      width: w,
      height: totalTableHeight - (currentY - y),
      strokeColor: "transparent",
      backgroundColor: PALETTE.blue50,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      roundness: null,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__col_bg_${c}`,
        semanticId: id,
        subId: `col_bg_${c}`,
        colIdx: c,
        role: "col-highlight",
        isAiTeaching: true,
      },
    });
    if (!isColHighlighted) {
      (colBg as any).isDeleted = true;
    }
    allElements.push(colBg);
    hlColX += w;
  }

  // 4. Header Columns
  let colX = x;
  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    const w = colWidths[c];
    const colAlign = col.align ?? defaultAlign;

    const colTitleEl = newTextElement({
      text: col.title,
      x: computeAlignedTextX(colX, w, col.title, 12, colAlign),
      y: currentY + 8,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: colAlign,
      verticalAlign: "middle",
      strokeColor: effectiveHeaderText,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__col_${c}`,
        semanticId: id,
        subId: `col_${c}`,
        colKey: col.key,
        role: "column-header",
        isAiTeaching: true,
      },
    });
    allElements.push(colTitleEl);

    // Vertical column separator (internal dividers only)
    if (c > 0) {
      const vLine = newElement({
        type: "rectangle",
        x: colX,
        y: currentY,
        width: 1,
        height: totalTableHeight - (currentY - y),
        strokeColor: PALETTE.slate200,
        backgroundColor: PALETTE.slate200,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__vline_${c}`,
          semanticId: id,
          subId: `vline_${c}`,
          role: "table-vdivider",
          isAiTeaching: true,
        },
      });
      allElements.push(vLine);
    }

    colX += w;
  }

  currentY += headerHeight;

  // Header bottom divider line
  const headerDivider = newElement({
    type: "rectangle",
    x,
    y: currentY,
    width: totalTableWidth,
    height: 1,
    strokeColor: PALETTE.slate300,
    backgroundColor: PALETTE.slate300,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    groupIds: [groupId],
    customData: {
      dslId: `${id}__header_line`,
      semanticId: id,
      subId: "header_line",
      role: "table-hdivider",
      isAiTeaching: true,
    },
  });
  allElements.push(headerDivider);

  // 5. Data Rows and Cells
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const isRowActive =
      r === highlightRowIndex ||
      row.highlight === "active" ||
      row.highlight === "matched" ||
      row.highlight === "match";

    const isRowDanger =
      row.highlight === "danger" || row.highlight === "eliminated";
    const isRowSuccess = row.highlight === "success";

    // Row background highlight element (instantiated for all rows for stable identity)
    const isHighlighted = isRowActive || isRowDanger || isRowSuccess;
    const rowBgColor = isRowDanger
      ? PALETTE.rose50
      : isRowSuccess
      ? PALETTE.green50
      : PALETTE.blue50;

    const rowBg = newElement({
      type: "rectangle",
      x: x + 1,
      y: currentY,
      width: totalTableWidth - 2,
      height: rowHeight,
      strokeColor: "transparent",
      backgroundColor: rowBgColor,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      roundness: null,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__row_bg_${r}`,
        semanticId: id,
        subId: `row_bg_${r}`,
        rowIdx: r,
        role: "row-highlight",
        isAiTeaching: true,
      },
    });
    if (!isHighlighted) {
      (rowBg as any).isDeleted = true;
    }
    allElements.push(rowBg);

    // Cells in this row
    let cellX = x;
    for (let c = 0; c < columns.length; c++) {
      const cellVal = String(row.values[c] ?? "");
      const w = colWidths[c];
      const colAlign = columns[c]?.align ?? defaultAlign;
      const cellHl = highlightCells.find((hc) => hc.row === r && hc.col === c);

      const cellBg = newElement({
        type: "rectangle",
        x: cellX + 1,
        y: currentY + 1,
        width: Math.max(4, w - 2),
        height: Math.max(4, rowHeight - 2),
        strokeColor: "transparent",
        backgroundColor: cellHl?.color || PALETTE.amber100,
        fillStyle: "solid",
        strokeWidth: 0,
        roughness: 0,
        roundness: null,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__cell_bg_${r}_${c}`,
          semanticId: id,
          subId: `cell_bg_${r}_${c}`,
          rowIdx: r,
          colIdx: c,
          role: "cell-highlight",
          isAiTeaching: true,
        },
      });
      if (!cellHl) {
        (cellBg as any).isDeleted = true;
      }
      allElements.push(cellBg);

      const textColor = isRowDanger
        ? PALETTE.rose600
        : isRowActive || highlightColIndex === c
        ? PALETTE.blue600
        : PALETTE.slate800;

      const cellText = newTextElement({
        text: cellVal,
        x: computeAlignedTextX(cellX, w, cellVal, 12, colAlign),
        y: currentY + 7,
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        textAlign: colAlign,
        verticalAlign: "middle",
        strokeColor: textColor,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__cell_${r}_${c}`,
          semanticId: id,
          subId: `cell_${r}_${c}`,
          rowIdx: r,
          colIdx: c,
          value: cellVal,
          role: "cell",
          isAiTeaching: true,
        },
      });
      allElements.push(cellText);
      cellX += w;
    }

    currentY += rowHeight;

    // Row bottom divider line (between rows, omit for last row to keep bottom rounded border clean)
    if (r < rows.length - 1) {
      const rowLine = newElement({
        type: "rectangle",
        x,
        y: currentY,
        width: totalTableWidth,
        height: 1,
        strokeColor: PALETTE.slate200,
        backgroundColor: PALETTE.slate200,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__row_line_${r}`,
          semanticId: id,
          subId: `row_line_${r}`,
          rowIdx: r,
          role: "table-hdivider",
          isAiTeaching: true,
        },
      });
      allElements.push(rowLine);
    }
  }

  // Authoritative deterministic ID stamping
  for (const el of allElements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) {
      (el as any).id = dslId;
    }
  }

  return {
    primaryElement: container,
    allElements,
    bounds: {
      x,
      y,
      width: totalTableWidth,
      height: totalTableHeight,
    },
    columnWidths: colWidths,
    headerHeight,
    rowHeight,
    variant,
  };
}

/**
 * Updates an existing Table primitive in place without regenerating random element IDs.
 * Translates all child elements coherently by (dx, dy).
 * Updates cell text values, row highlights, and handles row insertion / deletion.
 */
export function updateTablePrimitive(
  existingElements: readonly ExcalidrawElement[],
  propsOrEntity: TablePrimitiveProps | any,
  pos?: { x: number; y: number },
): ExcalidrawElement[] {
  let props: TablePrimitiveProps;
  if ("primitiveType" in propsOrEntity) {
    const entity = propsOrEntity;
    props = {
      id: entity.id,
      x: pos?.x ?? 0,
      y: pos?.y ?? 0,
      variant: (entity.properties?.variant as TableVariant) || undefined,
      tableName:
        (entity.properties?.tableName as string) ||
        (entity.properties?.title as string) ||
        entity.label,
      columns:
        (entity.properties?.columns as any) ||
        (entity.properties?.headers as any),
      rows: entity.properties?.rows as any,
      highlightRowIndex: entity.properties?.highlightRowIndex as
        | number
        | undefined,
      highlightColIndex: entity.properties?.highlightColIndex as
        | number
        | undefined,
      highlightCells: entity.properties?.highlightCells as
        | TableCellHighlight[]
        | undefined,
      highlight: entity.properties?.isHighlighted ? "active" : undefined,
    };
  } else {
    props = { ...propsOrEntity };
    if (pos) {
      props.x = pos.x;
      props.y = pos.y;
    }
  }

  if (existingElements.length === 0) {
    return createTablePrimitive(props).allElements;
  }

  // Find container
  const container =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];

  const targetX = props.x ?? container.x;
  const targetY = props.y ?? container.y;
  const dx = Math.round(targetX - container.x);
  const dy = Math.round(targetY - container.y);

  // Index existing elements by subId for precise in-place updates
  const existingBySubId = new Map<string, ExcalidrawElement>();
  for (const el of existingElements) {
    const subId = el.customData?.subId as string | undefined;
    if (subId) {
      existingBySubId.set(subId, el);
    }
  }

  const prevRows = (container.customData?.rowCount as number | undefined) ?? -1;
  const prevCols = (container.customData?.colCount as number | undefined) ?? -1;
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const newCols = columns.length;
  const newRows = rows.length;
  const neededColWidths = computeTableColumnWidths(columns, rows);
  const neededTotalWidth = neededColWidths.reduce((sum, w) => sum + w, 0);
  const widthChanged = Math.abs(neededTotalWidth - container.width) > 4;

  if (prevRows !== newRows || prevCols !== newCols || widthChanged) {
    // Structure or required column width changed: rebuild geometry while safely updating existing element IDs & versions
    const fresh = createTablePrimitive(props);
    const result: ExcalidrawElement[] = [];
    const usedSubIds = new Set<string>();

    for (const freshEl of fresh.allElements) {
      const subId = freshEl.customData?.subId as string | undefined;
      if (subId && existingBySubId.has(subId)) {
        const existingEl = existingBySubId.get(subId)!;
        usedSubIds.add(subId);
        const patch: Record<string, any> = {
          x: freshEl.x,
          y: freshEl.y,
          width: freshEl.width,
          height: freshEl.height,
          strokeColor: freshEl.strokeColor,
          backgroundColor: freshEl.backgroundColor,
          strokeWidth: freshEl.strokeWidth,
          isDeleted: Boolean(freshEl.isDeleted),
          customData: freshEl.customData,
        };
        if ("text" in freshEl && typeof (freshEl as any).text === "string") {
          patch.text = (freshEl as any).text;
          patch.originalText = (freshEl as any).text;
        }
        result.push(newElementWith(existingEl as any, patch));
      } else {
        result.push(freshEl);
      }
    }

    // Mark removed sub-elements as deleted
    for (const [subId, existingEl] of existingBySubId.entries()) {
      if (!usedSubIds.has(subId) && !existingEl.isDeleted) {
        result.push(newElementWith(existingEl as any, { isDeleted: true }));
      }
    }

    return result;
  }

  // Same structure: Update cell text values, highlights, and perform coherent lockstep translation
  return existingElements.map((el) => {
    const subId = el.customData?.subId as string | undefined;
    const updates: any = {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    };

    if (subId && subId.startsWith("cell_")) {
      const match = subId.match(/^cell_(\d+)_(\d+)$/);
      if (match) {
        const r = parseInt(match[1], 10);
        const c = parseInt(match[2], 10);
        const cellVal = rows[r]?.values?.[c];
        if (cellVal !== undefined) {
          const txt = String(cellVal);
          updates.text = txt;
          updates.originalText = txt;
        }
      }
    }

    if (subId && subId.startsWith("col_") && !subId.startsWith("col_bg_")) {
      const match = subId.match(/^col_(\d+)$/);
      if (match) {
        const c = parseInt(match[1], 10);
        if (columns[c]) {
          updates.text = columns[c].title;
          updates.originalText = columns[c].title;
        }
      }
    }

    if (subId && subId.startsWith("cell_bg_")) {
      const match = subId.match(/^cell_bg_(\d+)_(\d+)$/);
      if (match) {
        const r = parseInt(match[1], 10);
        const c = parseInt(match[2], 10);
        const cellHl = props.highlightCells?.find(
          (hc) => hc.row === r && hc.col === c,
        );
        updates.isDeleted = !cellHl;
        if (cellHl?.color) {
          updates.backgroundColor = cellHl.color;
        }
      }
    }

    if (subId && subId.startsWith("col_bg_")) {
      const match = subId.match(/^col_bg_(\d+)$/);
      if (match) {
        const c = parseInt(match[1], 10);
        updates.isDeleted = props.highlightColIndex !== c;
      }
    }

    if (subId && subId.startsWith("row_bg_")) {
      const match = subId.match(/^row_bg_(\d+)$/);
      if (match) {
        const r = parseInt(match[1], 10);
        const isHl =
          props.highlightRowIndex === r || Boolean(rows[r]?.highlight);
        updates.isDeleted = !isHl;
      }
    }

    return newElementWith(el as any, updates);
  });
}

// ============================================================================
// STRUCTURED TABLE EDITING & 12 TABLE VARIANT PRESETS
// ============================================================================

export function addTableRow(
  props: TablePrimitiveProps,
  row?: TableRow | (string | number)[],
  index?: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const newRow: TableRow = row
    ? Array.isArray(row)
      ? { key: `row_${rows.length}`, values: row }
      : row
    : {
        key: `row_${rows.length}`,
        values: columns.map((_, idx) => (idx === 0 ? `Row ${rows.length + 1}` : "—")),
      };

  const nextRows = [...rows];
  if (typeof index === "number" && index >= 0 && index <= nextRows.length) {
    nextRows.splice(index, 0, newRow);
  } else {
    nextRows.push(newRow);
  }

  return { ...props, columns, rows: nextRows };
}

export function removeTableRow(
  props: TablePrimitiveProps,
  rowIndex: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  if (rowIndex < 0 || rowIndex >= rows.length) return props;
  const nextRows = rows.filter((_, idx) => idx !== rowIndex);
  return { ...props, columns, rows: nextRows };
}

export function addTableColumn(
  props: TablePrimitiveProps,
  column: string | TableColumn,
  defaultValue: string | number = "—",
  index?: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const nextCol: TableColumn =
    typeof column === "string"
      ? { key: `col_${columns.length}`, title: column }
      : { ...column, key: column.key || `col_${columns.length}` };

  const insertAt =
    typeof index === "number" && index >= 0 && index <= columns.length
      ? index
      : columns.length;

  const nextColumns = [...columns];
  nextColumns.splice(insertAt, 0, nextCol);

  const nextRows = rows.map((r) => {
    const vals = [...r.values];
    vals.splice(insertAt, 0, defaultValue);
    return { ...r, values: vals };
  });

  return { ...props, columns: nextColumns, rows: nextRows };
}

export function removeTableColumn(
  props: TablePrimitiveProps,
  colIndex: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  if (columns.length <= 1 || colIndex < 0 || colIndex >= columns.length) {
    return props;
  }
  const nextColumns = columns.filter((_, idx) => idx !== colIndex);
  const nextRows = rows.map((r) => ({
    ...r,
    values: r.values.filter((_, idx) => idx !== colIndex),
  }));
  return { ...props, columns: nextColumns, rows: nextRows };
}

export function updateTableCell(
  props: TablePrimitiveProps,
  rowIndex: number,
  colIndex: number,
  value: string | number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  if (
    rowIndex < 0 ||
    rowIndex >= rows.length ||
    colIndex < 0 ||
    colIndex >= columns.length
  ) {
    return props;
  }
  const nextRows = rows.map((r, rIdx) => {
    if (rIdx !== rowIndex) return r;
    const vals = [...r.values];
    vals[colIndex] = value;
    return { ...r, values: vals };
  });
  return { ...props, columns, rows: nextRows };
}

export function updateTableHeader(
  props: TablePrimitiveProps,
  colIndex: number,
  title: string,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  if (colIndex < 0 || colIndex >= columns.length) return props;
  const nextColumns = columns.map((c, idx) =>
    idx === colIndex ? { ...c, title } : c,
  );
  return { ...props, columns: nextColumns };
}

export const TABLE_VARIANT_PRESETS: Record<
  TableVariant,
  Pick<TablePrimitiveProps, "tableName" | "columns" | "rows" | "textAlign">
> = {
  standard: {
    tableName: "Data Table",
    columns: ["ID", "Name", "Value"],
    rows: [
      ["1", "Item A", "100"],
      ["2", "Item B", "200"],
    ],
    textAlign: "left",
  },
  comparison: {
    tableName: "Comparison Table",
    columns: ["Feature", "Option A", "Option B"],
    rows: [
      ["Speed", "Fast", "Moderate"],
      ["Memory", "O(n)", "O(1)"],
    ],
    textAlign: "center",
  },
  matrix: {
    tableName: "Matrix Table",
    columns: ["", "Col 1", "Col 2", "Col 3"],
    rows: [
      ["Row 1", "1", "0", "0"],
      ["Row 2", "0", "1", "0"],
      ["Row 3", "0", "0", "1"],
    ],
    textAlign: "center",
  },
  decision: {
    tableName: "Decision Table",
    columns: ["Condition A", "Condition B", "Action"],
    rows: [
      ["True", "True", "Execute X"],
      ["True", "False", "Execute Y"],
      ["False", "—", "Skip"],
    ],
    textAlign: "center",
  },
  truth: {
    tableName: "Truth Table",
    columns: ["A", "B", "A AND B", "A OR B"],
    rows: [
      ["0", "0", "0", "0"],
      ["0", "1", "0", "1"],
      ["1", "0", "0", "1"],
      ["1", "1", "1", "1"],
    ],
    textAlign: "center",
  },
  frequency: {
    tableName: "Frequency Table",
    columns: ["Category", "Count", "Relative %"],
    rows: [
      ["Group A", "12", "40%"],
      ["Group B", "18", "60%"],
    ],
    textAlign: "center",
  },
  trace: {
    tableName: "Trace Table",
    columns: ["Step", "i", "sum", "Output"],
    rows: [
      ["1", "0", "0", "—"],
      ["2", "1", "1", "1"],
      ["3", "2", "3", "3"],
    ],
    textAlign: "left",
  },
  state_transition: {
    tableName: "State Transition Table",
    columns: ["Current State", "Input", "Next State", "Output"],
    rows: [
      ["IDLE", "start", "RUNNING", "ack"],
      ["RUNNING", "stop", "IDLE", "done"],
    ],
    textAlign: "center",
  },
  io: {
    tableName: "Input / Output Table",
    columns: ["Input (x)", "Process", "Output (y)"],
    rows: [
      ["2", "f(x) = x²", "4"],
      ["3", "f(x) = x²", "9"],
    ],
    textAlign: "center",
  },
  summary: {
    tableName: "Summary Table",
    columns: ["Metric", "Value", "Notes"],
    rows: [
      ["Total", "42", "Verified"],
      ["Average", "14.0", "Normal"],
    ],
    textAlign: "left",
  },
  ranking: {
    tableName: "Ranking Table",
    columns: ["Rank", "Candidate", "Score"],
    rows: [
      ["#1", "Alpha", "98.5"],
      ["#2", "Beta", "91.0"],
    ],
    textAlign: "left",
  },
  timeline: {
    tableName: "Timeline Table",
    columns: ["Phase", "Start", "End", "Milestone"],
    rows: [
      ["Phase 1", "T0", "T1", "Design"],
      ["Phase 2", "T1", "T2", "Build"],
    ],
    textAlign: "left",
  },
};

export function createPresetTable(
  variant: TableVariant,
  id: string,
  x: number,
  y: number,
  overrides: Partial<TablePrimitiveProps> = {},
): TablePrimitiveResult {
  const preset = TABLE_VARIANT_PRESETS[variant] || TABLE_VARIANT_PRESETS.standard;
  const definedOverrides: Partial<TablePrimitiveProps> = {};
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) {
      (definedOverrides as any)[k] = v;
    }
  }
  return createTablePrimitive({
    id,
    x,
    y,
    variant,
    tableName: preset.tableName,
    columns: preset.columns,
    rows: preset.rows,
    textAlign: preset.textAlign,
    ...definedOverrides,
  });
}
