/**
 * SMART ZERO Platform — Dynamic Rubric Criteria Editor (Feature F-21)
 */

import React, { useState } from "react";
import type { ActivityRubric, RubricCriterion, RubricEditorProps } from "./types";
import { IconChart } from "../../components/icons/PlatformIcons";

const RUBRIC_PRESETS: Array<{
  name: string;
  description: string;
  rubric: ActivityRubric;
}> = [
  {
    name: "Coding Challenge",
    description: "Standard algorithmic challenge rubric",
    rubric: {
      totalMaxPoints: 25,
      criteria: [
        {
          id: "crit_algo_correctness",
          title: "Algorithmic Correctness",
          description: "Produces correct outputs for base and edge test cases",
          maxPoints: 10,
        },
        {
          id: "crit_time_complexity",
          title: "Time & Space Efficiency",
          description: "Meets Big-O requirements without unnecessary overhead",
          maxPoints: 10,
        },
        {
          id: "crit_code_clarity",
          title: "Code Style & Readability",
          description: "Clean variable naming, comments, and structure",
          maxPoints: 5,
        },
      ],
      guidanceNotes: "Focus on edge case handling and clear variable names.",
    },
  },
  {
    name: "Math & Geometry Proof",
    description: "Derivation, plotting accuracy, and proof rigor",
    rubric: {
      totalMaxPoints: 30,
      criteria: [
        {
          id: "crit_math_rigor",
          title: "Mathematical Rigor & Accuracy",
          description: "All algebraic steps and proof statements are correct",
          maxPoints: 15,
        },
        {
          id: "crit_graph_plotting",
          title: "Coordinate Graphing & Labeling",
          description: "Axes, intercepts, and critical points labeled accurately",
          maxPoints: 10,
        },
        {
          id: "crit_units_notation",
          title: "Units & Standard Notation",
          description: "Correct mathematical symbols and appropriate units",
          maxPoints: 5,
        },
      ],
      guidanceNotes: "Verify step-by-step reasoning rather than just the final answer.",
    },
  },
  {
    name: "System Architecture & Diagram",
    description: "Component connectivity, flow arrows, and modularity",
    rubric: {
      totalMaxPoints: 20,
      criteria: [
        {
          id: "crit_architecture_completeness",
          title: "Completeness & Component Inclusion",
          description: "All required microservices, databases, and clients included",
          maxPoints: 10,
        },
        {
          id: "crit_data_flow",
          title: "Data Flow & Protocols",
          description: "Clear unidirectional or bidirectional communication paths",
          maxPoints: 10,
        },
      ],
    },
  },
];

export const RubricEditor: React.FC<RubricEditorProps> = ({
  rubric,
  onChange,
  ownerDocument,
}) => {
  const currentRubric: ActivityRubric = rubric || {
    totalMaxPoints: 0,
    criteria: [],
  };

  const handleAddCriterion = () => {
    const newCrit: RubricCriterion = {
      id: `crit_${Date.now()}`,
      title: "New Evaluation Criterion",
      description: "Describe what is expected for full credit",
      maxPoints: 10,
    };
    const updatedCriteria = [...currentRubric.criteria, newCrit];
    const totalMax = updatedCriteria.reduce((sum, c) => sum + (Number(c.maxPoints) || 0), 0);
    onChange({
      ...currentRubric,
      criteria: updatedCriteria,
      totalMaxPoints: totalMax,
    });
  };

  const handleUpdateCriterion = (
    id: string,
    field: keyof RubricCriterion,
    value: any,
  ) => {
    const updatedCriteria = currentRubric.criteria.map((crit) => {
      if (crit.id === id) {
        return {
          ...crit,
          [field]: field === "maxPoints" ? Math.max(0, Number(value) || 0) : value,
        };
      }
      return crit;
    });

    const totalMax = updatedCriteria.reduce((sum, c) => sum + (Number(c.maxPoints) || 0), 0);
    onChange({
      ...currentRubric,
      criteria: updatedCriteria,
      totalMaxPoints: totalMax,
    });
  };

  const handleDeleteCriterion = (id: string) => {
    const updatedCriteria = currentRubric.criteria.filter((c) => c.id !== id);
    const totalMax = updatedCriteria.reduce((sum, c) => sum + (Number(c.maxPoints) || 0), 0);
    onChange({
      ...currentRubric,
      criteria: updatedCriteria,
      totalMaxPoints: totalMax,
    });
  };

  const handleApplyPreset = (presetRubric: ActivityRubric) => {
    onChange(presetRubric);
  };

  return (
    <div
      className="rubric-editor"
      data-testid="rubric-editor"
      style={{
        padding: "20px",
        background: "transparent",
        height: "100%",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
      }}
    >
      {/* Header and Summary */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
          borderBottom: "1px solid #e2e8f0",
          paddingBottom: "16px",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
            <IconChart size={20} color="#2563eb" />
            <span>Rubric & Scoring Criteria</span>
          </h3>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
            Configure criteria and point weights used by teachers during visual grading.
          </p>
        </div>

        <div
          data-testid="rubric-total-badge"
          style={{
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            padding: "8px 16px",
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span style={{ fontSize: "13px", color: "#1e40af", fontWeight: 600 }}>Total Points:</span>
          <span
            data-testid="rubric-total-points"
            style={{ fontSize: "20px", fontWeight: 800, color: "#1d4ed8" }}
          >
            {currentRubric.totalMaxPoints}
          </span>
        </div>
      </div>

      {/* Preset Pickers */}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>Quick Presets:</span>
        {RUBRIC_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            data-testid={`btn-preset-${preset.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`}
            onClick={() => handleApplyPreset(preset.rubric)}
            className="sz-glass-control"
            style={{
              padding: "5px 10px",
              borderRadius: "8px",
              fontSize: "12px",
              color: "#334155",
              cursor: "pointer",
            }}
          >
            {preset.name} ({preset.rubric.totalMaxPoints} pts)
          </button>
        ))}
      </div>

      {/* Criteria List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {currentRubric.criteria.length === 0 ? (
          <div
            className="sz-glass-elevated"
            style={{
              padding: "32px",
              textAlign: "center",
              borderRadius: "12px",
              border: "1px dashed var(--sz-glass-border-strong)",
              color: "#64748b",
            }}
          >
            No rubric criteria defined yet. Click "Add Criterion" or apply a preset above.
          </div>
        ) : (
          currentRubric.criteria.map((criterion, idx) => (
            <div
              key={criterion.id}
              data-testid={`rubric-criterion-${criterion.id}`}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                padding: "16px",
                background: "#fafafa",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: "14px",
                    color: "#475569",
                    width: "24px",
                  }}
                >
                  #{idx + 1}
                </span>

                <input
                  type="text"
                  aria-label={`Criterion ${idx + 1} Title`}
                  data-testid={`crit-title-${criterion.id}`}
                  value={criterion.title}
                  onChange={(e) => handleUpdateCriterion(criterion.id, "title", e.target.value)}
                  placeholder="Criterion Title (e.g. Algorithmic Correctness)"
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                />

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <label
                    htmlFor={`crit-pts-${criterion.id}`}
                    style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}
                  >
                    Points:
                  </label>
                  <input
                    id={`crit-pts-${criterion.id}`}
                    type="number"
                    min={0}
                    max={100}
                    data-testid={`crit-points-${criterion.id}`}
                    value={criterion.maxPoints}
                    onChange={(e) =>
                      handleUpdateCriterion(criterion.id, "maxPoints", e.target.value)
                    }
                    style={{
                      width: "70px",
                      padding: "8px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "14px",
                      fontWeight: 700,
                      textAlign: "center",
                    }}
                  />
                </div>

                <button
                  type="button"
                  data-testid={`btn-delete-crit-${criterion.id}`}
                  onClick={() => handleDeleteCriterion(criterion.id)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #fecaca",
                    background: "#fef2f2",
                    color: "#b91c1c",
                    fontSize: "13px",
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  Delete
                </button>
              </div>

              <textarea
                aria-label={`Criterion ${idx + 1} Description`}
                data-testid={`crit-desc-${criterion.id}`}
                value={criterion.description}
                onChange={(e) =>
                  handleUpdateCriterion(criterion.id, "description", e.target.value)
                }
                rows={2}
                placeholder="Description of expectations and standards for full credit..."
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  color: "#334155",
                  fontFamily: "inherit",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
            </div>
          ))
        )}
      </div>

      {/* Add Criterion Button */}
      <div>
        <button
          type="button"
          data-testid="btn-add-criterion"
          onClick={handleAddCriterion}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #3b82f6",
            background: "#eff6ff",
            color: "#1d4ed8",
            fontSize: "14px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          + Add Criterion
        </button>
      </div>
    </div>
  );
};
