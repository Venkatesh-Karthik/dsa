/**
 * SMART ZERO Platform — Interactive Rubric Grading Form (Feature F-24)
 */

import React, { useMemo } from "react";
import { QUICK_COMMENT_SNIPPETS } from "./QuickFeedbackPresets";
import type { RubricGradingFormProps, RubricCriterion } from "./types";
import {
  IconChat,
  IconSave,
  IconArrowRight,
} from "../../components/icons/PlatformIcons";

export const FALLBACK_CRITERIA: RubricCriterion[] = [
  {
    key: "crit_understanding",
    title: "Concept Understanding",
    description: "Accurate modeling and core theoretical understanding",
    maxPoints: 40,
  },
  {
    key: "crit_execution",
    title: "Execution & Rigor",
    description: "Detailed step-by-step derivation or implementation",
    maxPoints: 40,
  },
  {
    key: "crit_presentation",
    title: "Presentation & Clarity",
    description: "Legibility, organization, and clear labels/annotations",
    maxPoints: 20,
  },
];

export const RubricGradingForm: React.FC<RubricGradingFormProps> = ({
  rubric,
  scores,
  onScoresChange,
  qualitativeFeedback,
  onQualitativeFeedbackChange,
  studentNotes,
  onSaveGrade,
  onSaveAndNext,
  isSaving = false,
  ownerDocument,
}) => {
  const criteria: RubricCriterion[] = useMemo(() => {
    if (rubric?.criteria && rubric.criteria.length > 0) {
      return rubric.criteria;
    }
    return FALLBACK_CRITERIA;
  }, [rubric]);

  const maxTotalPoints = useMemo(() => {
    return criteria.reduce((sum, c) => sum + (c.maxPoints || 0), 0);
  }, [criteria]);

  const totalScore = useMemo(() => {
    return criteria.reduce((sum, c) => {
      const key = c.key || c.id || c.title || "";
      return sum + (scores[key] !== undefined ? scores[key] : c.maxPoints);
    }, 0);
  }, [criteria, scores]);

  const percentage = maxTotalPoints > 0 ? Math.round((totalScore / maxTotalPoints) * 100) : 0;

  const getProficiency = () => {
    if (percentage >= 90) return { label: "Exemplary", bg: "#dcfce7", color: "#15803d" };
    if (percentage >= 75) return { label: "Proficient", bg: "#eff6ff", color: "#1d4ed8" };
    if (percentage >= 60) return { label: "Developing", bg: "#fef3c7", color: "#b45309" };
    return { label: "Needs Support", bg: "#fee2e2", color: "#b91c1c" };
  };

  const proficiency = getProficiency();

  const handleScoreChange = (key: string, val: number, max: number) => {
    const clamped = Math.max(0, Math.min(max, val));
    onScoresChange({
      ...scores,
      [key]: clamped,
    });
  };

  const handleInsertSnippet = (snippet: string) => {
    if (!qualitativeFeedback) {
      onQualitativeFeedbackChange(snippet);
    } else {
      onQualitativeFeedbackChange(`${qualitativeFeedback}\n${snippet}`);
    }
  };

  return (
    <div
      className="rubric-grading-form sz-glass-elevated sz-glass-scrollbar"
      data-testid="rubric-grading-form"
      style={{
        width: "340px",
        minWidth: "300px",
        height: "100%",
        borderLeft: "1px solid var(--sz-glass-border-subtle)",
        borderRadius: 0,
        display: "flex",
        flexDirection: "column",
        overflowY: "auto",
      }}
    >
      {/* Grading Header & Score Summary */}
      <div
        className="sz-glass-primary"
        style={{
          padding: "16px 20px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", color: "#64748b" }}>
          Evaluation & Score
        </span>

        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div data-testid="rubric-total-score-display" style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
            <span style={{ fontSize: "32px", fontWeight: 900, color: "#0f172a" }}>
              {totalScore}
            </span>
            <span style={{ fontSize: "16px", color: "#64748b", fontWeight: 600 }}>
              / {maxTotalPoints} pts
            </span>
          </div>

          <div
            data-testid="proficiency-badge"
            style={{
              padding: "4px 10px",
              borderRadius: "999px",
              fontSize: "12px",
              fontWeight: 700,
              background: proficiency.bg,
              color: proficiency.color,
            }}
          >
            {percentage}% — {proficiency.label}
          </div>
        </div>
      </div>

      {/* Student Notes Card (if student attached a question/note) */}
      {studentNotes && (
        <div
          data-testid="student-notes-card"
          style={{
            margin: "12px 16px 0",
            padding: "10px 12px",
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: "8px",
            fontSize: "12px",
            color: "#1e40af",
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: "2px", display: "flex", alignItems: "center", gap: "6px" }}>
            <IconChat size={14} color="#1e40af" />
            <span>Student Note:</span>
          </div>
          <div style={{ fontStyle: "italic" }}>"{studentNotes}"</div>
        </div>
      )}

      {/* Criteria Sliders List */}
      <div
        style={{
          flex: 1,
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          overflowY: "auto",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "13px", color: "#334155" }}>
          Rubric Breakdown
        </div>

        {criteria.map((crit) => {
          const key = crit.key || crit.id || crit.title || "";
          const currentVal = scores[key] !== undefined ? scores[key] : crit.maxPoints;

          return (
            <div
              key={key}
              data-testid={`rubric-row-${key}`}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                padding: "10px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                background: "#fcfcfc",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontWeight: 600, fontSize: "13px", color: "#1e293b" }}>
                  {crit.title || crit.name || key}
                </span>
                <span
                  data-testid={`criterion-score-${key}`}
                  style={{ fontWeight: 700, fontSize: "13px", color: "#2563eb" }}
                >
                  {currentVal} / {crit.maxPoints} pts
                </span>
              </div>

              {crit.description && (
                <div style={{ fontSize: "11px", color: "#64748b" }}>{crit.description}</div>
              )}

              {/* Range Slider */}
              <input
                type="range"
                data-testid={`slider-${key}`}
                min={0}
                max={crit.maxPoints}
                value={currentVal}
                onChange={(e) => handleScoreChange(key, Number(e.target.value), crit.maxPoints)}
                style={{ width: "100%", accentColor: "#2563eb", cursor: "pointer" }}
              />

              {/* Quick Percentage Chips */}
              <div style={{ display: "flex", gap: "4px", marginTop: "2px" }}>
                {[0, 0.5, 0.75, 1].map((pct) => {
                  const pts = Math.round(crit.maxPoints * pct);
                  const isCur = currentVal === pts;
                  return (
                    <button
                      key={pct}
                      type="button"
                      data-testid={`chip-${key}-${pct * 100}`}
                      onClick={() => handleScoreChange(key, pts, crit.maxPoints)}
                      style={{
                        flex: 1,
                        padding: "2px 0",
                        fontSize: "10px",
                        fontWeight: 600,
                        border: "1px solid #cbd5e1",
                        borderRadius: "4px",
                        background: isCur ? "#2563eb" : "#ffffff",
                        color: isCur ? "#ffffff" : "#475569",
                        cursor: "pointer",
                      }}
                    >
                      {pct * 100}%
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Written Qualitative Feedback */}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontWeight: 700, fontSize: "13px", color: "#334155" }}>
              Written Feedback
            </span>
            <select
              data-testid="select-quick-snippet"
              onChange={(e) => {
                if (e.target.value) {
                  handleInsertSnippet(e.target.value);
                  e.target.value = "";
                }
              }}
              style={{
                fontSize: "11px",
                padding: "2px 6px",
                borderRadius: "4px",
                border: "1px solid #cbd5e1",
                color: "#64748b",
              }}
            >
              <option value="">+ Insert comment...</option>
              {QUICK_COMMENT_SNIPPETS.map((snippet, idx) => (
                <option key={idx} value={snippet}>
                  {snippet.slice(0, 36)}...
                </option>
              ))}
            </select>
          </div>

          <textarea
            data-testid="textarea-qualitative-feedback"
            rows={4}
            value={qualitativeFeedback}
            onChange={(e) => onQualitativeFeedbackChange(e.target.value)}
            placeholder="Detailed notes, praise, or areas for improvement..."
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              fontSize: "12px",
              fontFamily: "inherit",
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
        </div>
      </div>

      {/* Save Action Footer */}
      <div
        style={{
          padding: "16px",
          borderTop: "1px solid #e2e8f0",
          background: "#ffffff",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        <button
          type="button"
          data-testid="btn-save-grade"
          disabled={isSaving}
          onClick={onSaveGrade}
          style={{
            width: "100%",
            padding: "10px",
            borderRadius: "8px",
            background: "#2563eb",
            color: "#ffffff",
            border: "none",
            fontSize: "14px",
            fontWeight: 700,
            cursor: isSaving ? "not-allowed" : "pointer",
            boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
          }}
        >
          <IconSave size={16} color="#ffffff" />
          <span>{isSaving ? "Saving Grade..." : "Save Grade & Feedback"}</span>
        </button>

        {onSaveAndNext && (
          <button
            type="button"
            data-testid="btn-save-and-next"
            disabled={isSaving}
            onClick={onSaveAndNext}
            style={{
              width: "100%",
              padding: "8px",
              borderRadius: "8px",
              background: "#eff6ff",
              color: "#1d4ed8",
              border: "1px solid #bfdbfe",
              fontSize: "13px",
              fontWeight: 600,
              cursor: isSaving ? "not-allowed" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
            }}
          >
            <span>Save & Next Student</span>
            <IconArrowRight size={14} color="#1d4ed8" />
          </button>
        )}
      </div>
    </div>
  );
};
