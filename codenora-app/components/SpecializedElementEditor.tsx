import React from "react";

import { VisualElementRegistry } from "../ai/visual-elements/element-registry";
import {
  addTableRow,
  removeTableRow,
  addTableColumn,
  removeTableColumn,
  updateTableCell,
  updateTableHeader,
  normalizeColumns,
  normalizeRows,
} from "../ai/visual-primitives/table-primitive";
import {
  addChartDataPoint,
  removeChartDataPoint,
  updateChartDataPoint,
} from "../ai/visual-primitives/chart-primitive";
import {
  addMindMapBranch,
  removeMindMapBranch,
  toggleMindMapNodeCollapse,
} from "../ai/visual-primitives/structured-diagrams";
import {
  addTimelineItem,
  removeTimelineItem,
} from "../ai/visual-primitives/timeline-primitive";

export interface SpecializedElementEditorData {
  semanticId: string;
  elementType: string;
  displayName: string;
  props: Record<string, any>;
}

export interface SpecializedElementEditorProps {
  editorData: SpecializedElementEditorData;
  onApplyEdit: (
    semanticId: string,
    elementType: string,
    nextProps: Record<string, any>,
  ) => void;
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "4px 6px",
  fontSize: "11px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  color: "#0f172a",
  boxSizing: "border-box",
};

const btnStyle: React.CSSProperties = {
  padding: "3px 8px",
  fontSize: "10px",
  fontWeight: 600,
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  background: "#f8fafc",
  color: "#1e293b",
  cursor: "pointer",
};

const labelStyle: React.CSSProperties = {
  fontSize: "10px",
  fontWeight: 700,
  color: "#475569",
  display: "block",
  marginBottom: "3px",
};

export const SpecializedElementEditor: React.FC<SpecializedElementEditorProps> = ({
  editorData,
  onApplyEdit,
}) => {
  const { semanticId, elementType, displayName, props } = editorData;
  const def = VisualElementRegistry.get(elementType);
  const category = def?.category;
  const renderKind = def?.renderKind;

  const commit = (nextProps: Record<string, any>) => {
    onApplyEdit(semanticId, elementType, { ...props, ...nextProps });
  };

  // 1. TABLES (all 12 table_* variants)
  if (category === "tables" || renderKind === "table" || elementType.startsWith("table_")) {
    const columns = normalizeColumns(props.columns, props.rows);
    const rows = normalizeRows(props.rows, columns);
    const tableProps: any = {
      id: semanticId,
      x: 0,
      y: 0,
      tableName: props.tableName || props.title || displayName,
      columns,
      rows,
      highlightRowIndex: props.highlightRowIndex,
      highlightColIndex: props.highlightColIndex,
      highlightCells: props.highlightCells,
    };

    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-table">
        <div style={{ fontSize: "11px", fontWeight: 700, color: "#0f172a", marginBottom: "8px" }}>
          Table Editor · {displayName}
        </div>
        <div style={{ marginBottom: "8px" }}>
          <label style={labelStyle}>Table Title</label>
          <input
            style={inputStyle}
            value={tableProps.tableName || ""}
            onChange={(e) => commit({ tableName: e.target.value, title: e.target.value })}
          />
        </div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              const next = addTableRow(tableProps, columns.map(() => "—"));
              commit({ columns: next.columns, rows: next.rows });
            }}
          >
            + Row
          </button>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              if (rows.length > 1) {
                const next = removeTableRow(tableProps, rows.length - 1);
                commit({ columns: next.columns, rows: next.rows });
              }
            }}
          >
            - Row
          </button>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              const next = addTableColumn(tableProps, `Col ${columns.length + 1}`, "—");
              commit({ columns: next.columns, rows: next.rows });
            }}
          >
            + Col
          </button>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              if (columns.length > 1) {
                const next = removeTableColumn(tableProps, columns.length - 1);
                commit({ columns: next.columns, rows: next.rows });
              }
            }}
          >
            - Col
          </button>
        </div>

        <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Highlight Row</label>
            <input
              type="number"
              style={inputStyle}
              placeholder="None"
              value={props.highlightRowIndex ?? ""}
              onChange={(e) =>
                commit({
                  highlightRowIndex: e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Highlight Col</label>
            <input
              type="number"
              style={inputStyle}
              placeholder="None"
              value={props.highlightColIndex ?? ""}
              onChange={(e) =>
                commit({
                  highlightColIndex: e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10px" }}>
            <thead>
              <tr>
                {columns.map((col, cIdx) => (
                  <th key={cIdx} style={{ padding: "2px" }}>
                    <input
                      style={{ ...inputStyle, fontWeight: 700, background: "#f1f5f9" }}
                      value={col.title}
                      onChange={(e) => {
                        const next = updateTableHeader(tableProps, cIdx, e.target.value);
                        commit({ columns: next.columns, rows: next.rows });
                      }}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.values.map((val, cIdx) => (
                    <td key={cIdx} style={{ padding: "2px" }}>
                      <input
                        style={inputStyle}
                        value={String(val ?? "")}
                        onChange={(e) => {
                          const next = updateTableCell(tableProps, rIdx, cIdx, e.target.value);
                          commit({ columns: next.columns, rows: next.rows });
                        }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 2. CHARTS (all 13 chart_* types)
  if (category === "charts" || renderKind === "chart" || elementType.startsWith("chart_")) {
    const categories: string[] = props.categories || ["Q1", "Q2", "Q3", "Q4"];
    const series: Array<{ id: string; name: string; values: any[] }> = props.series || [
      { id: "s1", name: "Series A", values: [25, 42, 38, 64] },
    ];
    const chartProps: any = {
      id: semanticId,
      x: 0,
      y: 0,
      chartType: props.chartType || elementType.replace(/^chart_/, ""),
      title: props.title || displayName,
      categories,
      series,
      xLabel: props.xLabel || "",
      yLabel: props.yLabel || "",
      unit: props.unit || "",
    };

    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-chart">
        <div style={{ fontSize: "11px", fontWeight: 700, color: "#0f172a", marginBottom: "8px" }}>
          Chart Editor · {displayName}
        </div>
        <div style={{ marginBottom: "6px" }}>
          <label style={labelStyle}>Title</label>
          <input
            style={inputStyle}
            value={chartProps.title}
            onChange={(e) => commit({ title: e.target.value })}
          />
        </div>
        <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>X Label</label>
            <input
              style={inputStyle}
              value={chartProps.xLabel}
              onChange={(e) => commit({ xLabel: e.target.value })}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Y Label</label>
            <input
              style={inputStyle}
              value={chartProps.yLabel}
              onChange={(e) => commit({ yLabel: e.target.value })}
            />
          </div>
          <div style={{ width: "60px" }}>
            <label style={labelStyle}>Unit</label>
            <input
              style={inputStyle}
              value={chartProps.unit}
              onChange={(e) => commit({ unit: e.target.value })}
            />
          </div>
        </div>
        <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              const vals: Record<string, number> = {};
              series.forEach((s) => {
                vals[s.id] = 20;
              });
              const next = addChartDataPoint(
                chartProps,
                `Item ${categories.length + 1}`,
                vals,
              );
              commit({ categories: next.categories, series: next.series });
            }}
          >
            + Data Point
          </button>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              if (categories.length > 1) {
                const next = removeChartDataPoint(chartProps, categories.length - 1);
                commit({ categories: next.categories, series: next.series });
              }
            }}
          >
            - Data Point
          </button>
        </div>

        {series.map((s, sIdx) => (
          <div key={s.id} style={{ marginBottom: "8px", padding: "6px", background: "#f8fafc", borderRadius: "6px" }}>
            <input
              style={{ ...inputStyle, fontWeight: 600, marginBottom: "4px" }}
              value={s.name}
              onChange={(e) => {
                const nextSeries = series.map((item, idx) =>
                  idx === sIdx ? { ...item, name: e.target.value } : item,
                );
                commit({ series: nextSeries });
              }}
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" }}>
              {categories.map((cat, idx) => {
                const rawVal = s.values[idx];
                const numVal = typeof rawVal === "number" ? rawVal : rawVal?.y ?? 0;
                return (
                  <div key={idx} style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                    <input
                      style={{ ...inputStyle, width: "55%" }}
                      value={cat}
                      onChange={(e) => {
                        const nextCats = categories.map((c, ci) =>
                          ci === idx ? e.target.value : c,
                        );
                        commit({ categories: nextCats });
                      }}
                    />
                    <input
                      type="number"
                      style={{ ...inputStyle, width: "45%" }}
                      value={numVal}
                      onChange={(e) => {
                        const next = updateChartDataPoint(
                          chartProps,
                          s.id,
                          idx,
                          Number(e.target.value) || 0,
                        );
                        commit({ series: next.series });
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 3. MATHEMATICS
  if (category === "mathematics" || renderKind === "math" || elementType.startsWith("math_")) {
    if (elementType === "math_formula") {
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-math-formula">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Formula Editor
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.title || ""}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <label style={labelStyle}>Equation / Expression</label>
          <input
            style={inputStyle}
            value={props.formula || ""}
            onChange={(e) => commit({ formula: e.target.value })}
          />
        </div>
      );
    }

    if (elementType === "math_function_graph" || elementType === "math_coordinate_plane") {
      const fns: Array<{ kind: string; a?: number; b?: number; c?: number; label?: string }> =
        props.functions || [{ kind: "quadratic", a: 0.4, b: 0, c: -1, label: "f(x) = 0.4x² - 1" }];
      const fn0 = fns[0] || { kind: "linear", a: 1, b: 0, c: 0 };
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-math-graph">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Math Graph Editor · {displayName}
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.title || ""}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px", marginBottom: "6px" }}>
            <div>
              <label style={labelStyle}>xMin</label>
              <input
                type="number"
                style={inputStyle}
                value={props.xMin ?? -5}
                onChange={(e) => commit({ xMin: Number(e.target.value) })}
              />
            </div>
            <div>
              <label style={labelStyle}>xMax</label>
              <input
                type="number"
                style={inputStyle}
                value={props.xMax ?? 5}
                onChange={(e) => commit({ xMax: Number(e.target.value) })}
              />
            </div>
            <div>
              <label style={labelStyle}>yMin</label>
              <input
                type="number"
                style={inputStyle}
                value={props.yMin ?? -5}
                onChange={(e) => commit({ yMin: Number(e.target.value) })}
              />
            </div>
            <div>
              <label style={labelStyle}>yMax</label>
              <input
                type="number"
                style={inputStyle}
                value={props.yMax ?? 5}
                onChange={(e) => commit({ yMax: Number(e.target.value) })}
              />
            </div>
          </div>
          {elementType === "math_function_graph" && (
            <>
              <label style={labelStyle}>Function Kind</label>
              <select
                style={{ ...inputStyle, marginBottom: "6px" }}
                value={fn0.kind}
                onChange={(e) =>
                  commit({ functions: [{ ...fn0, kind: e.target.value }] })
                }
              >
                <option value="linear">Linear (ax + b)</option>
                <option value="quadratic">Quadratic (ax² + bx + c)</option>
                <option value="polynomial">Cubic (ax³ + bx + c)</option>
                <option value="exponential">Exponential</option>
                <option value="logarithmic">Logarithmic</option>
                <option value="trigonometric">Trigonometric (sin)</option>
                <option value="piecewise">Piecewise</option>
              </select>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "4px" }}>
                <div>
                  <label style={labelStyle}>a</label>
                  <input
                    type="number"
                    step="0.2"
                    style={inputStyle}
                    value={fn0.a ?? 1}
                    onChange={(e) =>
                      commit({ functions: [{ ...fn0, a: Number(e.target.value) }] })
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>b</label>
                  <input
                    type="number"
                    step="0.5"
                    style={inputStyle}
                    value={fn0.b ?? 0}
                    onChange={(e) =>
                      commit({ functions: [{ ...fn0, b: Number(e.target.value) }] })
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>c</label>
                  <input
                    type="number"
                    step="0.5"
                    style={inputStyle}
                    value={fn0.c ?? 0}
                    onChange={(e) =>
                      commit({ functions: [{ ...fn0, c: Number(e.target.value) }] })
                    }
                  />
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    if (elementType === "math_number_line" || elementType === "math_number_line_vertical") {
      const points: Array<{ value: number; label?: string }> = props.points || [];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-math-numberline">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Number Line Editor
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "4px", marginBottom: "6px" }}>
            <div>
              <label style={labelStyle}>Min</label>
              <input
                type="number"
                style={inputStyle}
                value={props.min ?? -5}
                onChange={(e) => commit({ min: Number(e.target.value) })}
              />
            </div>
            <div>
              <label style={labelStyle}>Max</label>
              <input
                type="number"
                style={inputStyle}
                value={props.max ?? 5}
                onChange={(e) => commit({ max: Number(e.target.value) })}
              />
            </div>
            <div>
              <label style={labelStyle}>Step</label>
              <input
                type="number"
                step="0.5"
                style={inputStyle}
                value={props.step ?? 1}
                onChange={(e) => commit({ step: Math.max(0.1, Number(e.target.value) || 1) })}
              />
            </div>
          </div>
          <button
            type="button"
            style={{ ...btnStyle, marginBottom: "6px" }}
            onClick={() =>
              commit({ points: [...points, { value: 0, label: `P${points.length + 1}` }] })
            }
          >
            + Point
          </button>
          {points.map((pt, idx) => (
            <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
              <input
                style={inputStyle}
                value={pt.label || ""}
                onChange={(e) => {
                  const next = points.map((p, i) =>
                    i === idx ? { ...p, label: e.target.value } : p,
                  );
                  commit({ points: next });
                }}
              />
              <input
                type="number"
                step="0.5"
                style={{ ...inputStyle, width: "70px" }}
                value={pt.value}
                onChange={(e) => {
                  const next = points.map((p, i) =>
                    i === idx ? { ...p, value: Number(e.target.value) || 0 } : p,
                  );
                  commit({ points: next });
                }}
              />
            </div>
          ))}
        </div>
      );
    }

    if (elementType === "math_vector") {
      const vectors: Array<{ id: string; dx: number; dy: number; label?: string }> =
        props.vectors || [{ id: "v1", dx: 3, dy: 1, label: "u" }];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-math-vector">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Vector Editor
          </div>
          <label style={labelStyle}>Operation</label>
          <select
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.operation || "add"}
            onChange={(e) => commit({ operation: e.target.value })}
          >
            <option value="add">Vector Addition (Resultant)</option>
            <option value="subtract">Vector Subtraction</option>
            <option value="single">Individual Vectors</option>
          </select>
          {vectors.map((v, idx) => (
            <div key={v.id || idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
              <input
                style={inputStyle}
                value={v.label || `v${idx + 1}`}
                onChange={(e) =>
                  commit({
                    vectors: vectors.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item,
                    ),
                  })
                }
              />
              <input
                type="number"
                style={{ ...inputStyle, width: "54px" }}
                value={v.dx}
                onChange={(e) =>
                  commit({
                    vectors: vectors.map((item, i) =>
                      i === idx ? { ...item, dx: Number(e.target.value) || 0 } : item,
                    ),
                  })
                }
              />
              <input
                type="number"
                style={{ ...inputStyle, width: "54px" }}
                value={v.dy}
                onChange={(e) =>
                  commit({
                    vectors: vectors.map((item, i) =>
                      i === idx ? { ...item, dy: Number(e.target.value) || 0 } : item,
                    ),
                  })
                }
              />
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-math-generic">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Geometry Editor · {displayName}
        </div>
        <label style={labelStyle}>Label</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.label || ""}
          onChange={(e) => commit({ label: e.target.value })}
        />
        {elementType === "math_angle" && (
          <>
            <label style={labelStyle}>Angle (degrees)</label>
            <input
              type="number"
              style={inputStyle}
              value={props.angleDegrees ?? 45}
              onChange={(e) => commit({ angleDegrees: Number(e.target.value) || 45 })}
            />
          </>
        )}
      </div>
    );
  }

  // 4. SCIENCE
  if (category === "science" || renderKind === "science" || elementType.startsWith("science_")) {
    if (elementType === "science_molecule") {
      const atoms: Array<{ id: string; symbol: string; dx?: number; dy?: number }> =
        props.atoms || [
          { id: "o", symbol: "O", dx: 120, dy: 64 },
          { id: "h1", symbol: "H", dx: 48, dy: 128 },
          { id: "h2", symbol: "H", dx: 192, dy: 128 },
        ];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-science-molecule">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Molecule Editor
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.title || "Molecule (H₂O)"}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <button
            type="button"
            style={{ ...btnStyle, marginBottom: "6px" }}
            onClick={() =>
              commit({
                atoms: [
                  ...atoms,
                  {
                    id: `a${atoms.length + 1}`,
                    symbol: "C",
                    dx: 60 + atoms.length * 48,
                    dy: 96,
                  },
                ],
              })
            }
          >
            + Atom
          </button>
          {atoms.map((a, idx) => (
            <div key={a.id} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
              <input
                style={inputStyle}
                value={a.symbol}
                onChange={(e) =>
                  commit({
                    atoms: atoms.map((item, i) =>
                      i === idx ? { ...item, symbol: e.target.value } : item,
                    ),
                  })
                }
              />
              {atoms.length > 1 && (
                <button
                  type="button"
                  style={btnStyle}
                  onClick={() => commit({ atoms: atoms.filter((_, i) => i !== idx) })}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (elementType === "science_physics_forces") {
      const forces: Array<{
        id?: string;
        label: string;
        dx: number;
        dy: number;
        kind?: "force" | "velocity" | "acceleration";
      }> = props.forces || [
        { id: "f1", label: "N", dx: 0, dy: -80, kind: "force" },
        { id: "f2", label: "mg", dx: 0, dy: 80, kind: "force" },
        { id: "f3", label: "F_app", dx: 95, dy: 0, kind: "force" },
        { id: "f4", label: "v", dx: 70, dy: -36, kind: "velocity" },
      ];
      const energyLevels: Array<{
        label: string;
        value: number;
        max?: number;
        color?: string;
      }> = props.energyLevels || [];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-science-physics">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Physics Forces Editor
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.title ?? "Free-Body Diagram"}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <label style={labelStyle}>Body Label</label>
          <input
            style={{ ...inputStyle, marginBottom: "8px" }}
            value={props.bodyLabel ?? "m"}
            onChange={(e) => commit({ bodyLabel: e.target.value })}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Vectors ({forces.length})</span>
            <button
              type="button"
              style={btnStyle}
              onClick={() =>
                commit({
                  forces: [
                    ...forces,
                    {
                      id: `f${forces.length + 1}_${Date.now().toString(36).slice(-3)}`,
                      label: `F${forces.length + 1}`,
                      dx: 60,
                      dy: 0,
                      kind: "force",
                    },
                  ],
                })
              }
            >
              + Vector
            </button>
          </div>
          {forces.map((f, idx) => {
            const mag = Math.hypot(f.dx || 0, f.dy || 0).toFixed(1);
            const deg = Math.round((Math.atan2(-(f.dy || 0), f.dx || 0) * 180) / Math.PI);
            return (
              <div
                key={f.id || idx}
                style={{
                  border: "1px solid rgba(148,163,184,0.25)",
                  borderRadius: "6px",
                  padding: "6px",
                  marginBottom: "6px",
                }}
              >
                <div style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
                  <input
                    style={inputStyle}
                    aria-label={`Force ${idx + 1} label`}
                    value={f.label}
                    onChange={(e) =>
                      commit({
                        forces: forces.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      })
                    }
                  />
                  <select
                    style={inputStyle}
                    aria-label={`Force ${idx + 1} kind`}
                    value={f.kind || "force"}
                    onChange={(e) =>
                      commit({
                        forces: forces.map((item, i) =>
                          i === idx
                            ? { ...item, kind: e.target.value as "force" | "velocity" | "acceleration" }
                            : item,
                        ),
                      })
                    }
                  >
                    <option value="force">Force</option>
                    <option value="velocity">Velocity</option>
                    <option value="acceleration">Acceleration</option>
                  </select>
                  <button
                    type="button"
                    style={btnStyle}
                    aria-label={`Remove force ${idx + 1}`}
                    onClick={() => commit({ forces: forces.filter((_, i) => i !== idx) })}
                  >
                    ×
                  </button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px", marginBottom: "3px" }}>
                  <div>
                    <label style={labelStyle}>dx</label>
                    <input
                      type="number"
                      step="10"
                      style={inputStyle}
                      aria-label={`Force ${idx + 1} dx`}
                      value={f.dx}
                      onChange={(e) =>
                        commit({
                          forces: forces.map((item, i) =>
                            i === idx ? { ...item, dx: Number(e.target.value) || 0 } : item,
                          ),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>dy</label>
                    <input
                      type="number"
                      step="10"
                      style={inputStyle}
                      aria-label={`Force ${idx + 1} dy`}
                      value={f.dy}
                      onChange={(e) =>
                        commit({
                          forces: forces.map((item, i) =>
                            i === idx ? { ...item, dy: Number(e.target.value) || 0 } : item,
                          ),
                        })
                      }
                    />
                  </div>
                </div>
                <div style={{ fontSize: "10px", opacity: 0.7 }}>
                  |v| = {mag} · angle = {deg}°
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "6px", marginBottom: "4px" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Energy Bars ({energyLevels.length})</span>
            <button
              type="button"
              style={btnStyle}
              onClick={() =>
                commit({
                  energyLevels: [
                    ...energyLevels,
                    { label: `E${energyLevels.length + 1}`, value: 50, max: 100 },
                  ],
                })
              }
            >
              + Energy
            </button>
          </div>
          {energyLevels.map((lvl, idx) => (
            <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px", alignItems: "center" }}>
              <input
                style={inputStyle}
                aria-label={`Energy ${idx + 1} label`}
                value={lvl.label}
                onChange={(e) =>
                  commit({
                    energyLevels: energyLevels.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item,
                    ),
                  })
                }
              />
              <input
                type="number"
                style={{ ...inputStyle, width: "60px" }}
                aria-label={`Energy ${idx + 1} value`}
                value={lvl.value}
                onChange={(e) =>
                  commit({
                    energyLevels: energyLevels.map((item, i) =>
                      i === idx ? { ...item, value: Number(e.target.value) || 0 } : item,
                    ),
                  })
                }
              />
              <input
                type="number"
                min="1"
                style={{ ...inputStyle, width: "60px" }}
                aria-label={`Energy ${idx + 1} max`}
                value={lvl.max ?? 100}
                onChange={(e) =>
                  commit({
                    energyLevels: energyLevels.map((item, i) =>
                      i === idx ? { ...item, max: Math.max(1, Number(e.target.value) || 100) } : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                style={btnStyle}
                aria-label={`Remove energy ${idx + 1}`}
                onClick={() => commit({ energyLevels: energyLevels.filter((_, i) => i !== idx) })}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      );
    }

    if (elementType === "science_circuit") {
      const CIRCUIT_KINDS = [
        "battery",
        "voltage_source",
        "resistor",
        "capacitor",
        "inductor",
        "switch",
        "led",
        "ammeter",
        "voltmeter",
        "ground",
      ] as const;
      type CircuitKind = (typeof CIRCUIT_KINDS)[number];
      const components: Array<{
        id: string;
        kind: CircuitKind;
        label?: string;
        dx?: number;
        dy?: number;
      }> = props.components || [
        { id: "bat", kind: "battery", label: "9V", dx: 40, dy: 90 },
        { id: "r1", kind: "resistor", label: "R1 100Ω", dx: 180, dy: 40 },
        { id: "led1", kind: "led", label: "LED", dx: 300, dy: 90 },
      ];
      const wires: Array<{ from: string; to: string; label?: string }> =
        props.wires || [
          { from: "bat", to: "r1", label: "I" },
          { from: "r1", to: "led1" },
          { from: "led1", to: "bat" },
        ];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-science-circuit">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Circuit Diagram Editor
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "8px" }}
            value={props.title ?? "Series Circuit"}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Components ({components.length})</span>
            <button
              type="button"
              style={btnStyle}
              onClick={() => {
                const nextId = `c${components.length + 1}_${Date.now().toString(36).slice(-3)}`;
                commit({
                  components: [
                    ...components,
                    {
                      id: nextId,
                      kind: "resistor",
                      label: `R${components.length + 1}`,
                      dx: 40 + (components.length % 4) * 110,
                      dy: components.length % 2 === 0 ? 40 : 120,
                    },
                  ],
                });
              }}
            >
              + Component
            </button>
          </div>
          {components.map((comp, idx) => (
            <div
              key={comp.id}
              style={{
                border: "1px solid rgba(148,163,184,0.25)",
                borderRadius: "6px",
                padding: "6px",
                marginBottom: "6px",
              }}
            >
              <div style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
                <select
                  style={inputStyle}
                  aria-label={`Component ${idx + 1} kind`}
                  value={comp.kind}
                  onChange={(e) =>
                    commit({
                      components: components.map((item, i) =>
                        i === idx ? { ...item, kind: e.target.value as CircuitKind } : item,
                      ),
                    })
                  }
                >
                  {CIRCUIT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <input
                  style={inputStyle}
                  aria-label={`Component ${idx + 1} label`}
                  value={comp.label ?? comp.kind}
                  onChange={(e) =>
                    commit({
                      components: components.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      ),
                    })
                  }
                />
                {components.length > 1 && (
                  <button
                    type="button"
                    style={btnStyle}
                    aria-label={`Remove component ${idx + 1}`}
                    onClick={() => {
                      const nextComponents = components.filter((_, i) => i !== idx);
                      const nextWires = wires.filter(
                        (w) => w.from !== comp.id && w.to !== comp.id,
                      );
                      commit({ components: nextComponents, wires: nextWires });
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" }}>
                <div>
                  <label style={labelStyle}>dx</label>
                  <input
                    type="number"
                    step="20"
                    style={inputStyle}
                    aria-label={`Component ${idx + 1} dx`}
                    value={comp.dx ?? 40}
                    onChange={(e) =>
                      commit({
                        components: components.map((item, i) =>
                          i === idx ? { ...item, dx: Number(e.target.value) || 0 } : item,
                        ),
                      })
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>dy</label>
                  <input
                    type="number"
                    step="20"
                    style={inputStyle}
                    aria-label={`Component ${idx + 1} dy`}
                    value={comp.dy ?? 40}
                    onChange={(e) =>
                      commit({
                        components: components.map((item, i) =>
                          i === idx ? { ...item, dy: Number(e.target.value) || 0 } : item,
                        ),
                      })
                    }
                  />
                </div>
              </div>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "6px", marginBottom: "4px" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Wires ({wires.length})</span>
            {components.length >= 2 && (
              <button
                type="button"
                style={btnStyle}
                onClick={() =>
                  commit({
                    wires: [
                      ...wires,
                      {
                        from: components[0].id,
                        to: components[1].id,
                        label: "",
                      },
                    ],
                  })
                }
              >
                + Wire
              </button>
            )}
          </div>
          {wires.map((w, idx) => (
            <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px", alignItems: "center" }}>
              <select
                style={inputStyle}
                aria-label={`Wire ${idx + 1} from`}
                value={w.from}
                onChange={(e) =>
                  commit({
                    wires: wires.map((item, i) =>
                      i === idx ? { ...item, from: e.target.value } : item,
                    ),
                  })
                }
              >
                {components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label || c.id}
                  </option>
                ))}
              </select>
              <select
                style={inputStyle}
                aria-label={`Wire ${idx + 1} to`}
                value={w.to}
                onChange={(e) =>
                  commit({
                    wires: wires.map((item, i) =>
                      i === idx ? { ...item, to: e.target.value } : item,
                    ),
                  })
                }
              >
                {components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label || c.id}
                  </option>
                ))}
              </select>
              <input
                style={{ ...inputStyle, width: "54px" }}
                placeholder="Label"
                aria-label={`Wire ${idx + 1} label`}
                value={w.label || ""}
                onChange={(e) =>
                  commit({
                    wires: wires.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                style={btnStyle}
                aria-label={`Remove wire ${idx + 1}`}
                onClick={() => commit({ wires: wires.filter((_, i) => i !== idx) })}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      );
    }

    if (elementType === "science_bio_cell") {
      const BIO_KINDS = [
        "cell",
        "nucleus",
        "mitochondria",
        "membrane",
        "dna_helix",
        "enzyme_substrate",
      ] as const;
      type BioKind = (typeof BIO_KINDS)[number];
      const labels: string[] = props.labels || [
        "Nucleus",
        "Mitochondria",
        "Cytoplasm",
      ];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-science-bio">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Biological Structure Editor
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.title ?? "Eukaryotic Cell"}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <label style={labelStyle}>Structure Kind</label>
          <select
            style={{ ...inputStyle, marginBottom: "8px" }}
            aria-label="Structure Kind"
            value={props.kind || "cell"}
            onChange={(e) => commit({ kind: e.target.value as BioKind })}
          >
            {BIO_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Organelle Labels ({labels.length})</span>
            <button
              type="button"
              style={btnStyle}
              onClick={() =>
                commit({
                  labels: [...labels, `Structure ${labels.length + 1}`],
                })
              }
            >
              + Label
            </button>
          </div>
          {labels.map((lbl, idx) => (
            <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
              <input
                style={inputStyle}
                aria-label={`Organelle ${idx + 1}`}
                value={lbl}
                onChange={(e) =>
                  commit({
                    labels: labels.map((item, i) => (i === idx ? e.target.value : item)),
                  })
                }
              />
              <button
                type="button"
                style={btnStyle}
                aria-label={`Remove organelle ${idx + 1}`}
                onClick={() => commit({ labels: labels.filter((_, i) => i !== idx) })}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-science">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Science Editor · {displayName}
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={inputStyle}
          value={props.title || displayName}
          onChange={(e) => commit({ title: e.target.value })}
        />
      </div>
    );
  }

  // 5. MIND MAPS & HIERARCHIES
  if (
    category === "mind_maps" ||
    category === "hierarchies" ||
    elementType.startsWith("mind_map_") ||
    elementType.startsWith("hierarchy_")
  ) {
    const nodes: Array<{ id: string; label: string; parentId?: string; collapsed?: boolean }> =
      props.nodes || [{ id: "root", label: "Central Concept" }];
    const isMindMap = elementType.startsWith("mind_map_");
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-mindmap">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          {isMindMap ? "Mind Map" : "Hierarchy"} Editor
        </div>
        <button
          type="button"
          style={{ ...btnStyle, marginBottom: "6px" }}
          onClick={() => {
            const rootId = nodes[0]?.id || "root";
            const next = addMindMapBranch(
              { id: semanticId, x: 0, y: 0, nodes },
              { id: `n_${Date.now().toString(36)}`, label: `Node ${nodes.length + 1}`, parentId: rootId },
            );
            commit({ nodes: next.nodes });
          }}
        >
          + Add Branch
        </button>
        {nodes.map((n, idx) => (
          <div key={n.id} style={{ display: "flex", gap: "4px", marginBottom: "4px", alignItems: "center" }}>
            <input
              style={inputStyle}
              value={n.label}
              onChange={(e) =>
                commit({
                  nodes: nodes.map((item, i) =>
                    i === idx ? { ...item, label: e.target.value } : item,
                  ),
                })
              }
            />
            <button
              type="button"
              style={btnStyle}
              title={n.collapsed ? "Expand" : "Collapse"}
              onClick={() => {
                const next = toggleMindMapNodeCollapse(
                  { id: semanticId, x: 0, y: 0, nodes },
                  n.id,
                );
                commit({ nodes: next.nodes });
              }}
            >
              {n.collapsed ? "+" : "−"}
            </button>
            {idx > 0 && (
              <button
                type="button"
                style={btnStyle}
                onClick={() => {
                  const next = removeMindMapBranch(
                    { id: semanticId, x: 0, y: 0, nodes },
                    n.id,
                  );
                  commit({ nodes: next.nodes });
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  // 6. TIMELINES
  if (category === "timeline" || elementType.startsWith("timeline_")) {
    const items: Array<{ id?: string; timeLabel?: string; label: string; status?: any }> =
      props.items || [
        { id: "t1", timeLabel: "Phase 1", label: "Init", status: "completed" },
        { id: "t2", timeLabel: "Phase 2", label: "Process", status: "active" },
      ];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-timeline">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Timeline Editor · {displayName}
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || ""}
          onChange={(e) => commit({ title: e.target.value })}
        />
        {elementType === "timeline_progress" && (
          <div style={{ marginBottom: "6px" }}>
            <label style={labelStyle}>Progress (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              style={inputStyle}
              value={props.progress ?? 65}
              onChange={(e) => commit({ progress: Number(e.target.value) || 0 })}
            />
          </div>
        )}
        <button
          type="button"
          style={{ ...btnStyle, marginBottom: "6px" }}
          onClick={() => {
            const next = addTimelineItem(
              { id: semanticId, x: 0, y: 0, items },
              {
                id: `t_${items.length + 1}`,
                timeLabel: `Phase ${items.length + 1}`,
                label: "New Event",
                status: "upcoming",
              },
            );
            commit({ items: next.items });
          }}
        >
          + Event
        </button>
        {items.map((it, idx) => (
          <div key={it.id || idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={{ ...inputStyle, width: "40%" }}
              value={it.timeLabel || ""}
              onChange={(e) =>
                commit({
                  items: items.map((item, i) =>
                    i === idx ? { ...item, timeLabel: e.target.value } : item,
                  ),
                })
              }
            />
            <input
              style={{ ...inputStyle, width: "45%" }}
              value={it.label}
              onChange={(e) =>
                commit({
                  items: items.map((item, i) =>
                    i === idx ? { ...item, label: e.target.value } : item,
                  ),
                })
              }
            />
            {items.length > 1 && (
              <button
                type="button"
                style={btnStyle}
                onClick={() => {
                  const next = removeTimelineItem(
                    { id: semanticId, x: 0, y: 0, items },
                    idx,
                  );
                  commit({ items: next.items });
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  // 7. SWIMLANES
  if (category === "swimlanes" || elementType.startsWith("swimlane_")) {
    const lanes: string[] = props.lanes || ["Lane 1", "Lane 2", "Lane 3"];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-swimlane">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Swimlane Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || ""}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <button
          type="button"
          style={{ ...btnStyle, marginBottom: "6px" }}
          onClick={() => commit({ lanes: [...lanes, `Lane ${lanes.length + 1}`] })}
        >
          + Lane
        </button>
        {lanes.map((ln, idx) => (
          <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={ln}
              onChange={(e) =>
                commit({
                  lanes: lanes.map((l, i) => (i === idx ? e.target.value : l)),
                })
              }
            />
            {lanes.length > 1 && (
              <button
                type="button"
                style={btnStyle}
                onClick={() => commit({ lanes: lanes.filter((_, i) => i !== idx) })}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  // 8. COMPARISON & DECISION
  if (
    category === "comparison_decision" ||
    elementType === "comparison_side_by_side" ||
    elementType === "decision_branch"
  ) {
    if (elementType === "comparison_side_by_side") {
      const leftItems: string[] = props.leftItems || ["Feature A1", "Feature A2"];
      const rightItems: string[] = props.rightItems || ["Feature B1", "Feature B2"];
      return (
        <div className="sz-specialized-editor" data-testid="specialized-editor-comparison">
          <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
            Comparison Editor
          </div>
          <label style={labelStyle}>Title</label>
          <input
            style={{ ...inputStyle, marginBottom: "6px" }}
            value={props.title || ""}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
            <div>
              <label style={labelStyle}>Left Title</label>
              <input
                style={{ ...inputStyle, marginBottom: "4px" }}
                value={props.leftTitle || ""}
                onChange={(e) => commit({ leftTitle: e.target.value })}
              />
              {leftItems.map((it, i) => (
                <input
                  key={i}
                  style={{ ...inputStyle, marginBottom: "3px" }}
                  value={it}
                  onChange={(e) =>
                    commit({
                      leftItems: leftItems.map((v, idx) =>
                        idx === i ? e.target.value : v,
                      ),
                    })
                  }
                />
              ))}
            </div>
            <div>
              <label style={labelStyle}>Right Title</label>
              <input
                style={{ ...inputStyle, marginBottom: "4px" }}
                value={props.rightTitle || ""}
                onChange={(e) => commit({ rightTitle: e.target.value })}
              />
              {rightItems.map((it, i) => (
                <input
                  key={i}
                  style={{ ...inputStyle, marginBottom: "3px" }}
                  value={it}
                  onChange={(e) =>
                    commit({
                      rightItems: rightItems.map((v, idx) =>
                        idx === i ? e.target.value : v,
                      ),
                    })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      );
    }

    const branches: Array<{ label: string; outcome: string; highlight?: boolean }> =
      props.branches || [];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-decision">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Decision Editor
        </div>
        <label style={labelStyle}>Condition</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.condition || ""}
          onChange={(e) => commit({ condition: e.target.value })}
        />
        {branches.map((b, i) => (
          <div key={i} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={b.label}
              onChange={(e) =>
                commit({
                  branches: branches.map((br, idx) =>
                    idx === i ? { ...br, label: e.target.value } : br,
                  ),
                })
              }
            />
            <input
              style={inputStyle}
              value={b.outcome}
              onChange={(e) =>
                commit({
                  branches: branches.map((br, idx) =>
                    idx === i ? { ...br, outcome: e.target.value } : br,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
    );
  }

  // 9. CYCLES
  if (category === "cycles" || elementType === "cycle_diagram") {
    const nodes: Array<{ id: string; label: string }> = props.nodes || [];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-cycle">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Cycle Diagram Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || ""}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <button
          type="button"
          style={{ ...btnStyle, marginBottom: "6px" }}
          onClick={() =>
            commit({
              nodes: [...nodes, { id: `c${nodes.length + 1}`, label: `Stage ${nodes.length + 1}` }],
            })
          }
        >
          + Stage
        </button>
        {nodes.map((n, i) => (
          <div key={n.id} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={n.label}
              onChange={(e) =>
                commit({
                  nodes: nodes.map((nd, idx) =>
                    idx === i ? { ...nd, label: e.target.value } : nd,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
    );
  }

  // 10. RELATIONSHIPS
  if (category === "relationships" || elementType === "relationship_network") {
    const nodes: Array<{ id: string; label: string }> = props.nodes || [];
    const edges: Array<{ from: string; to: string; label?: string; directed?: boolean }> =
      props.edges || [];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-relationship">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Relationship Network Editor
        </div>
        {nodes.map((n, i) => (
          <div key={n.id} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={n.label}
              onChange={(e) =>
                commit({
                  nodes: nodes.map((nd, idx) =>
                    idx === i ? { ...nd, label: e.target.value } : nd,
                  ),
                })
              }
            />
          </div>
        ))}
        {edges.map((ed, i) => (
          <div key={i} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={ed.label || ""}
              placeholder="Relation label"
              onChange={(e) =>
                commit({
                  edges: edges.map((eItem, idx) =>
                    idx === i ? { ...eItem, label: e.target.value } : eItem,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-generic">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Properties · {displayName}
      </div>
      <label style={labelStyle}>Label / Title</label>
      <input
        style={inputStyle}
        value={props.title || props.label || ""}
        onChange={(e) => commit({ title: e.target.value, label: e.target.value })}
      />
    </div>
  );
};
