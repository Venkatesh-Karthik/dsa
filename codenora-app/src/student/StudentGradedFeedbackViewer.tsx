/**
 * SMART ZERO Platform — Student Graded Feedback Viewer
 * Feature F-28: Student view for reviewing teacher score, rubric comments, and visual markup.
 */

import React, { useMemo, useRef } from "react";
import type { SubmissionData } from "../platform/api/submissionApi";
import type { LessonActivityRecord, RubricCriterion } from "../platform/api/lessonApi";
import { SharedWhiteboardCanvas } from "../components/whiteboard/SharedWhiteboardCanvas";
import { SZ_LAYERS } from "../platform/constants/layers";
import { SZ_GLASS } from "../platform/constants/liquidGlass";

export interface StudentGradedFeedbackViewerProps {
  submission: SubmissionData;
  activity?: LessonActivityRecord | null;
  onBackToClass: () => void;
  className?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const StudentGradedFeedbackViewer: React.FC<
  StudentGradedFeedbackViewerProps
> = ({ submission, activity, onBackToClass, className = "", ownerDocument, ownerWindow }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const resolvedOwnerDoc =
    ownerDocument ||
    containerRef.current?.ownerDocument ||
    (typeof document !== "undefined" ? document : undefined);

  // Normalize student elements across SubmissionData and Submission schemas
  const studentElements = useMemo(() => {
    const sub = submission as any;
    if (Array.isArray(sub.contentElements)) return sub.contentElements;
    if (typeof sub.contentElements === "string") {
      try {
        return JSON.parse(sub.contentElements);
      } catch {
        return [];
      }
    }
    if (sub.sceneData) {
      try {
        const parsed = typeof sub.sceneData === "string" ? JSON.parse(sub.sceneData) : sub.sceneData;
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return [];
      }
    }
    return [];
  }, [submission]);

  // Normalize teacher feedback annotations across schemas
  const feedbackElements = useMemo(() => {
    const sub = submission as any;
    if (Array.isArray(sub.teacherAnnotationElements)) return sub.teacherAnnotationElements;
    if (typeof sub.teacherAnnotationElements === "string") {
      try {
        return JSON.parse(sub.teacherAnnotationElements);
      } catch {
        return [];
      }
    }
    if (Array.isArray(sub.feedback?.feedbackElements)) return sub.feedback.feedbackElements;
    if (sub.feedback?.annotationSceneData) {
      try {
        const parsed =
          typeof sub.feedback.annotationSceneData === "string"
            ? JSON.parse(sub.feedback.annotationSceneData)
            : sub.feedback.annotationSceneData;
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return [];
      }
    }
    return [];
  }, [submission]);

  // Parse rubric criteria supporting array, JSON string, or object with criteria
  const rubric: RubricCriterion[] = useMemo(() => {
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

  const rubricScores: Record<string, number> =
    (submission as any).feedback?.rubricScores ??
    (submission as any).rubricScores ??
    {};

  const totalScore = (submission as any).score ?? submission.grade ?? 0;
  const maxPossible = rubric.reduce((sum, r) => sum + (r.maxPoints || 0), 0) || 100;
  const scorePercentage = Math.round((totalScore / maxPossible) * 100);

  const teacherComment =
    (submission as any).feedback?.comment ??
    submission.teacherFeedback ??
    "Great effort! Check the teacher markup on the whiteboard for targeted notes.";

  const studentDisplayName =
    (submission as any).studentName ??
    submission.studentId ??
    "Student";


  return (
    <div
      ref={containerRef}
      className={`smart-zero-graded-feedback-viewer ${className}`}

      data-testid="student-graded-feedback-viewer"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: SZ_GLASS.stageBg,
      }}
    >
      {/* Top Header */}
      <header
        className="sz-glass-primary"
        style={{
          height: "64px",
          padding: "0 24px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "relative",
          zIndex: SZ_LAYERS.NAVIGATION,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <button
            type="button"
            data-testid="feedback-back-to-class-btn"
            onClick={onBackToClass}
            className="sz-glass-button"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 600,
              color: "#334155",
              cursor: "pointer",
            }}
          >
            ← Return to Live Class
          </button>
          <div>
            <h2
              style={{
                margin: 0,
                fontSize: "16px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Graded Feedback: {activity?.title || "Classroom Activity"}
            </h2>
            <span style={{ fontSize: "12px", color: "#64748b" }}>
              Student: {studentDisplayName}
            </span>
          </div>
        </div>

        {/* Score Pill */}
        <div
          data-testid="student-score-badge"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            backgroundColor: "#f0fdf4",
            border: "1px solid #bbf7d0",
            padding: "8px 18px",
            borderRadius: "30px",
          }}
        >
          <span style={{ fontSize: "13px", fontWeight: 600, color: "#166534" }}>
            Final Score:
          </span>
          <span
            style={{
              fontSize: "18px",
              fontWeight: 800,
              color: "#15803d",
              letterSpacing: "-0.02em",
            }}
          >
            {totalScore} / {maxPossible} ({scorePercentage}%)
          </span>
        </div>
      </header>

      {/* Main Body: Canvas with visual feedback & feedback sidebar */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Canvas Display */}
        <div style={{ flex: 1, position: "relative", height: "100%" }}>
          <SharedWhiteboardCanvas
            initialElements={studentElements}
            feedbackLayer={feedbackElements}
            role="student"
            mode="review"
            readOnly={true}
            ownerDocument={resolvedOwnerDoc}
          />
        </div>


        {/* Feedback Sidebar */}
        <aside
          className="sz-glass-elevated sz-glass-scrollbar"
          style={{
            width: "360px",
            borderLeft: "1px solid var(--sz-glass-border-subtle)",
            borderRadius: 0,
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
            padding: "24px",
          }}
        >
          <h3
            style={{
              margin: "0 0 16px",
              fontSize: "15px",
              fontWeight: 700,
              color: "#0f172a",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Instructor Assessment
          </h3>

          {/* Teacher Comment */}
          <div
            data-testid="student-teacher-comment-box"
            style={{
              backgroundColor: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "14px",
              padding: "16px",
              marginBottom: "24px",
            }}
          >
            <div
              style={{
                fontSize: "11px",
                fontWeight: 700,
                color: "#64748b",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "8px",
              }}
            >
              Teacher Feedback Notes
            </div>
            <p
              data-testid="student-teacher-comment-text"
              style={{
                margin: 0,
                fontSize: "13px",
                lineHeight: 1.6,
                color: "#1e293b",
              }}
            >
              {teacherComment}
            </p>

          </div>

          {/* Rubric Points Breakdown */}
          {rubric.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#64748b",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  marginBottom: "12px",
                }}
              >
                Rubric Criteria Breakdown
              </div>
              <div
                data-testid="student-rubric-breakdown"
                style={{ display: "flex", flexDirection: "column", gap: "10px" }}
              >
                {rubric.map((criterion, idx) => {
                  const awarded = rubricScores[criterion.id] ?? criterion.maxPoints;
                  return (
                    <div
                      key={criterion.id || idx}
                      style={{
                        padding: "12px",
                        borderRadius: "10px",
                        backgroundColor: "#f8fafc",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: "4px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "13px",
                            fontWeight: 600,
                            color: "#1e293b",
                          }}
                        >
                          {criterion.title}
                        </span>
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#166534",
                            backgroundColor: "#dcfce7",
                            padding: "2px 8px",
                            borderRadius: "6px",
                          }}
                        >
                          {awarded} / {criterion.maxPoints} pts
                        </span>
                      </div>
                      {criterion.description && (
                        <p
                          style={{
                            margin: 0,
                            fontSize: "12px",
                            color: "#64748b",
                            lineHeight: 1.4,
                          }}
                        >
                          {criterion.description}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
