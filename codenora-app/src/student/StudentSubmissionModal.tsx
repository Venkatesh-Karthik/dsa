/**
 * SMART ZERO Platform — Student Submission Flow Modal
 * Feature F-27: One-click work snapshot capture, preview dialog, and submission confirmation.
 */

import React, { useState, useRef } from "react";
import type { LessonActivityRecord, RubricCriterion } from "../platform/api/lessonApi";
import type { SubmissionData } from "../platform/api/submissionApi";
import { submissionApi } from "../platform/api/submissionApi";
import { IconClose } from "../components/icons/PlatformIcons";
import { resolveDomOwnership } from "../platform/utils/domOwnership";
import { SZ_LAYERS } from "../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../platform/constants/liquidGlass";
import { SmartZeroPortal } from "../platform/ui/SmartZeroPortal";

export interface StudentSubmissionModalProps {
  isOpen: boolean;
  sessionId: string;
  activity: LessonActivityRecord;
  studentId: string;
  studentName: string;
  token?: string;
  apiBaseUrl?: string;
  canvasElements: readonly any[];
  onSubmitted: (submission: SubmissionData) => void;
  onClose: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const StudentSubmissionModal: React.FC<StudentSubmissionModalProps> = ({
  isOpen,
  sessionId,
  activity,
  studentId,
  studentName,
  token,
  apiBaseUrl = "",
  canvasElements,
  onSubmitted,
  onClose,
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);
  const [reflectionNotes, setReflectionNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const rubric: RubricCriterion[] = React.useMemo(() => {
    if (!activity?.rubric) return [];
    if (Array.isArray(activity.rubric)) return activity.rubric as RubricCriterion[];
    if (typeof activity.rubric === "string") {
      try {
        const parsed = JSON.parse(activity.rubric);
        if (Array.isArray(parsed)) return parsed;
        if (parsed?.criteria && Array.isArray(parsed.criteria)) return parsed.criteria;
      } catch {
        return [];
      }
    }
    if ((activity.rubric as any)?.criteria && Array.isArray((activity.rubric as any).criteria)) {
      return (activity.rubric as any).criteria;
    }
    return [];
  }, [activity?.rubric]);

  if (!isOpen) return null;
  if (!doc?.body) return null;

  // Non-template, non-deleted element count
  const studentElementsCount = canvasElements.filter(
    (el) => !el.isDeleted && !el.customData?.isTemplate && !el.lockedTemplate,
  ).length;


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const sceneData = JSON.stringify(canvasElements);
      const notes = reflectionNotes.trim() || undefined;
      const submission = await submissionApi.createSubmission(
        {
          sessionId,
          activityId: activity.id,
          studentId,
          studentName,
          contentElements: canvasElements as any,
          sceneData,
          studentNotes: notes,
          reflectionText: notes,
        },
        token,
        apiBaseUrl,
      );

      onSubmitted(submission);
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Failed to submit assignment. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <SmartZeroPortal ownerDocument={doc}>
      <div
        ref={containerRef}
        className="smart-zero-submission-modal-overlay sz-glass-backdrop"
        data-testid="student-submission-modal-overlay"
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "var(--sz-glass-bg-backdrop, rgba(15, 23, 42, 0.45))",
          backdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
          WebkitBackdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: SZ_LAYERS.MODAL_BACKDROP,
          padding: "20px",
          pointerEvents: "auto",
        }}
      >
        <div
          className="smart-zero-submission-modal sz-glass-modal"
          data-testid="student-submission-modal"
          style={{
            ...glassSurfaceStyle("modal"),
            width: "100%",
            maxWidth: "520px",
            borderRadius: SZ_GLASS.radiusLg,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            maxHeight: "90vh",
            zIndex: SZ_LAYERS.MODAL_DIALOG,
          }}
        >
        {/* Header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: "18px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Submit Your Work
            </h3>
            <p
              style={{
                margin: "4px 0 0",
                fontSize: "13px",
                color: "#64748b",
              }}
            >
              Activity: {activity.title || "Interactive Whiteboard Exercise"}
            </p>
          </div>
          <button
            type="button"
            data-testid="submission-modal-close-btn"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: "#94a3b8",
              cursor: "pointer",
              padding: "4px 8px",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <IconClose size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
          {errorMessage && (
            <div
              data-testid="submission-error-alert"
              style={{
                padding: "10px 14px",
                borderRadius: "10px",
                backgroundColor: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#b91c1c",
                fontSize: "13px",
                marginBottom: "16px",
              }}
            >
              {errorMessage}
            </div>
          )}

          {/* Work Summary & Snapshot Preview Card */}
          <div
            data-testid="student-submission-work-preview"
            style={{
              padding: "14px 18px",
              backgroundColor: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              marginBottom: "20px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >

            <div>
              <span style={{ fontSize: "12px", color: "#64748b", display: "block" }}>
                Canvas Snapshot Ready
              </span>
              <span
                data-testid="student-elements-count"
                style={{ fontSize: "14px", fontWeight: 600, color: "#1e293b" }}
              >
                {studentElementsCount} student element{studentElementsCount === 1 ? "" : "s"} drawn
              </span>
            </div>
            <span
              style={{
                padding: "4px 10px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "#e0f2fe",
                color: "#0369a1",
                borderRadius: "20px",
              }}
            >
              Ready to submit
            </span>
          </div>

          {/* Rubric Overview */}
          {Array.isArray(rubric) && rubric.length > 0 && (
            <div style={{ marginBottom: "20px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#475569",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  marginBottom: "8px",
                }}
              >
                Grading Rubric
              </label>
              <div
                data-testid="submission-rubric-list"
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  overflow: "hidden",
                }}
              >
                {rubric.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    style={{
                      padding: "10px 14px",
                      borderBottom:
                        idx < rubric.length - 1 ? "1px solid #f1f5f9" : "none",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 600,
                          color: "#334155",
                        }}
                      >
                        {item.title}
                      </div>
                      {item.description && (
                        <div style={{ fontSize: "11px", color: "#64748b" }}>
                          {item.description}
                        </div>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "#2563eb",
                        backgroundColor: "#eff6ff",
                        padding: "2px 8px",
                        borderRadius: "8px",
                      }}
                    >
                      {item.maxPoints} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reflection Note */}
          <div>
            <label
              htmlFor="submission-reflection-input"
              style={{
                display: "block",
                fontSize: "12px",
                fontWeight: 600,
                color: "#475569",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "8px",
              }}
            >
              Reflection or Question for Teacher (Optional)
            </label>
            <textarea
              id="submission-reflection-input"
              data-testid="submission-reflection-input"
              value={reflectionNotes}
              onChange={(e) => setReflectionNotes(e.target.value)}
              placeholder="e.g. I worked through the two-pointer step. Could you check if my pointer movement is correct?"
              rows={3}
              style={{
                width: "100%",
                padding: "12px",
                fontSize: "13px",
                borderRadius: "12px",
                border: "1.5px solid #e2e8f0",
                outline: "none",
                fontFamily: "inherit",
                resize: "vertical",
                boxSizing: "border-box",
              }}
            />
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid #f1f5f9",
            backgroundColor: "#f8fafc",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "12px",
          }}
        >
          <button
            type="button"
            data-testid="submission-cancel-btn"
            onClick={onClose}
            disabled={isSubmitting}
            style={{
              padding: "10px 18px",
              fontSize: "14px",
              fontWeight: 600,
              color: "#64748b",
              backgroundColor: "transparent",
              border: "1px solid #cbd5e1",
              borderRadius: "10px",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="submission-confirm-btn"
            onClick={handleSubmit}
            disabled={isSubmitting}
            style={{
              padding: "10px 22px",
              fontSize: "14px",
              fontWeight: 600,
              color: "#ffffff",
              backgroundColor: "#2563eb",
              border: "none",
              borderRadius: "10px",
              cursor: isSubmitting ? "not-allowed" : "pointer",
              boxShadow: "0 2px 8px rgba(37, 99, 235, 0.25)",
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            {isSubmitting ? "Submitting..." : "Confirm & Submit"}
          </button>
        </div>
      </div>
      </div>
    </SmartZeroPortal>
  );
};
