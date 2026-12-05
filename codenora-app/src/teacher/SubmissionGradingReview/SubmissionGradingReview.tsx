/**
 * SMART ZERO Platform — Visual Grading & Feedback Review HUD (Feature F-24)
 *
 * Dedicated teacher grading interface with dual-view canvas, rubric scoring, and visual annotations.
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { SharedWhiteboardCanvas } from "../../components/whiteboard/SharedWhiteboardCanvas";
import type { SharedWhiteboardCanvasHandle, FeedbackType } from "../../components/whiteboard/types";
import { createFeedbackElement } from "../../components/whiteboard/educationalLayers";
import { submissionApi } from "../../platform/api/submissionApi";
import { lessonApi } from "../../platform/api/lessonApi";
import { SubmissionListSidebar } from "./SubmissionListSidebar";
import { TeacherFeedbackToolbar } from "./TeacherFeedbackToolbar";
import { RubricGradingForm, FALLBACK_CRITERIA } from "./RubricGradingForm";
import { buildGradingCanvasScene } from "./GradedSceneComposer";
import { QUICK_FEEDBACK_STAMPS } from "./QuickFeedbackPresets";
import { IconCheckCircle } from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";
import type {
  SubmissionGradingReviewProps,
  SubmissionReviewItem,
  ActivityRubric,
} from "./types";

export const SubmissionGradingReview: React.FC<SubmissionGradingReviewProps> = ({
  sessionId,
  lessonId,
  initialSubmissionId,
  wsClient,
  token,
  onClose,
  onGradeComplete,
  className = "",
  ownerDocument,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<SharedWhiteboardCanvasHandle | null>(null);

  const doc = containerRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  const [submissions, setSubmissions] = useState<SubmissionReviewItem[]>([]);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(initialSubmissionId || null);
  const [templateElements, setTemplateElements] = useState<readonly ExcalidrawElement[]>([]);
  const [activityRubric, setActivityRubric] = useState<ActivityRubric | null>(null);
  const [activitiesList, setActivitiesList] = useState<Array<{ id: string; title: string }>>([]);

  // Active grading state
  const [feedbackElements, setFeedbackElements] = useState<readonly ExcalidrawElement[]>([]);
  const [activeFeedbackType, setActiveFeedbackType] = useState<FeedbackType>("comment");
  const [activeTool, setActiveTool] = useState<"freedraw" | "arrow" | "text" | "rectangle">("freedraw");
  const [rubricScores, setRubricScores] = useState<Record<string, number>>({});
  const [qualitativeFeedback, setQualitativeFeedback] = useState<string>("");
  const [layerVisibility, setLayerVisibility] = useState<"all" | "student_only" | "feedback_only">("all");
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Load submissions and lesson details
  const loadSubmissions = useCallback(async () => {
    try {
      const data = await submissionApi.getSubmissionsBySession(sessionId, token);
      const items: SubmissionReviewItem[] = data.map((sub) => ({
        id: sub.id,
        sessionId: sub.sessionId,
        activityId: sub.activityId,
        studentId: sub.studentId,
        studentName: sub.studentName || "Anonymous Student",
        status: sub.status as any,
        contentElements: sub.contentElements || [],
        contentAppState: sub.contentAppState || null,
        studentNotes: sub.studentNotes || null,
        grade: sub.grade,
        teacherFeedback: sub.teacherFeedback,
        teacherAnnotationElements: sub.teacherAnnotationElements,
        submittedAt: sub.submittedAt,
        gradedAt: sub.gradedAt,
        gradedBy: sub.gradedBy,
      }));

      setSubmissions(items);

      if (items.length > 0 && !selectedSubmissionId) {
        setSelectedSubmissionId(items[0].id);
      }
    } catch (err) {
      console.warn("Failed to load submissions for session", err);
    }
  }, [sessionId, token, selectedSubmissionId]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  // Load lesson activities and template if lessonId provided
  useEffect(() => {
    if (!lessonId) return;
    lessonApi
      .getLesson(lessonId, token)
      .then((lesson) => {
        setActivitiesList(lesson.activities.map((a) => ({ id: a.id, title: a.title })));
      })
      .catch(() => {});
  }, [lessonId, token]);

  // Find active submission
  const currentSubmission = useMemo(() => {
    return submissions.find((s) => s.id === selectedSubmissionId) || null;
  }, [submissions, selectedSubmissionId]);

  // Sync state when active submission changes
  useEffect(() => {
    if (!currentSubmission) {
      setFeedbackElements([]);
      setQualitativeFeedback("");
      setRubricScores({});
      return;
    }

    setFeedbackElements(currentSubmission.teacherAnnotationElements || []);
    setQualitativeFeedback(currentSubmission.teacherFeedback || "");

    // Load template elements and rubric for the submission's activity
    if (lessonId && currentSubmission.activityId) {
      lessonApi
        .getLesson(lessonId, token)
        .then((lesson) => {
          const act = lesson.activities.find((a) => a.id === currentSubmission.activityId);
          if (act) {
            if (act.template_elements) {
              try {
                const parsed =
                  typeof act.template_elements === "string"
                    ? JSON.parse(act.template_elements)
                    : act.template_elements;
                setTemplateElements(parsed);
              } catch {
                setTemplateElements([]);
              }
            } else {
              setTemplateElements([]);
            }

            if (act.rubric) {
              try {
                const parsedRubric =
                  typeof act.rubric === "string" ? JSON.parse(act.rubric) : act.rubric;
                setActivityRubric(parsedRubric);
              } catch {
                setActivityRubric(null);
              }
            }
          }
        })
        .catch(() => {});
    }
  }, [currentSubmission, lessonId, token]);

  // Synchronize canvas scene when active submission or template elements change
  useEffect(() => {
    if (canvasRef.current && composedScene) {
      canvasRef.current.updateScene({ elements: composedScene });
    }
  }, [selectedSubmissionId, templateElements]);

  // Composed Scene
  const composedScene = useMemo(() => {
    return buildGradingCanvasScene(
      templateElements,
      currentSubmission?.contentElements || [],
      feedbackElements,
      layerVisibility,
    );
  }, [templateElements, currentSubmission, feedbackElements, layerVisibility]);

  // Insert Quick Feedback Stamp
  const handleInsertStamp = (stampType: "correct" | "recheck" | "star" | "hint") => {
    const stampConfig = QUICK_FEEDBACK_STAMPS.find((s) => s.type === stampType);
    if (!stampConfig) return;

    const stampElement = createFeedbackElement({
      type: "text",
      feedbackType: stampConfig.feedbackType,
      activityId: currentSubmission?.activityId || "general",
      teacherId: "teacher",
      text: stampConfig.defaultText,
      x: 300,
      y: 200 + feedbackElements.length * 30,
    });

    const updated = [...feedbackElements, stampElement];
    setFeedbackElements(updated);
    canvasRef.current?.updateScene({
      elements: buildGradingCanvasScene(
        templateElements,
        currentSubmission?.contentElements || [],
        updated,
        layerVisibility,
      ),
    });
  };

  // Capture canvas strokes and tag new feedback elements
  const handleSceneChange = useCallback(
    (elements: readonly any[]) => {
      const nonDeleted = elements.filter((el) => !el.isDeleted) as ExcalidrawElement[];
      const templateIds = new Set((templateElements || []).map((e) => e.id));
      const studentIds = new Set((currentSubmission?.contentElements || []).map((e) => e.id));

      const activeFeed = nonDeleted
        .filter((el) => {
          // Exclude base activity template elements
          if (templateIds.has(el.id) || el.customData?.isTemplate) return false;
          // Exclude frozen student submission elements
          if (studentIds.has(el.id) || el.customData?.pedagogicalRole === "student_response") return false;
          return true;
        })
        .map((el) => ({
          ...el,
          locked: false,
          customData: {
            ...el.customData,
            feedbackElement: true,
            pedagogicalRole: "teacher_feedback" as const,
            authorRole: "teacher" as const,
          },
        }));

      setFeedbackElements(activeFeed);
    },
    [templateElements, currentSubmission],
  );

  // Save Grade
  const handleSaveGrade = async () => {
    if (!currentSubmission) return;

    // Calculate total score using activity criteria or fallback criteria
    const criteria =
      activityRubric?.criteria && activityRubric.criteria.length > 0
        ? activityRubric.criteria
        : FALLBACK_CRITERIA;

    const totalScore = criteria.reduce((sum, c) => {
      const key = c.key || c.id || c.title || "";
      return sum + (rubricScores[key] !== undefined ? rubricScores[key] : c.maxPoints);
    }, 0);

    try {
      setIsSaving(true);
      const graded = await submissionApi.gradeSubmission(
        currentSubmission.id,
        {
          grade: totalScore,
          teacherFeedback: qualitativeFeedback,
          teacherAnnotationElements: feedbackElements,
        },
        token,
      );

      // Update local submissions list
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === graded.id
            ? {
                ...s,
                status: "graded",
                grade: graded.grade,
                teacherFeedback: graded.teacherFeedback,
                teacherAnnotationElements: graded.teacherAnnotationElements,
              }
            : s,
        ),
      );

      setToastMessage(`Grade saved for ${currentSubmission.studentName} (${totalScore} pts)`);
      (win || window).setTimeout(() => setToastMessage(null), 2500);

      onGradeComplete?.(currentSubmission.id, totalScore);
    } catch (err: any) {
      alert(`Failed to save grade: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Save & Next Student
  const handleSaveAndNext = async () => {
    await handleSaveGrade();
    const currentIndex = submissions.findIndex((s) => s.id === selectedSubmissionId);
    if (currentIndex >= 0 && currentIndex < submissions.length - 1) {
      setSelectedSubmissionId(submissions[currentIndex + 1].id);
    }
  };

  // Navigation hotkeys: [ prev, ] next, Cmd+Enter save
  useEffect(() => {
    if (!doc) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid hotkeys when typing in text inputs or textareas
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      if (e.key === "[") {
        const idx = submissions.findIndex((s) => s.id === selectedSubmissionId);
        if (idx > 0) setSelectedSubmissionId(submissions[idx - 1].id);
      } else if (e.key === "]") {
        const idx = submissions.findIndex((s) => s.id === selectedSubmissionId);
        if (idx >= 0 && idx < submissions.length - 1) {
          setSelectedSubmissionId(submissions[idx + 1].id);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleSaveAndNext();
      }
    };

    doc.addEventListener("keydown", handleKeyDown);
    return () => doc.removeEventListener("keydown", handleKeyDown);
  }, [doc, submissions, selectedSubmissionId]);

  return (
    <div
      ref={containerRef}
      className={`submission-grading-review ${className}`}
      data-testid="submission-grading-review"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        background: SZ_GLASS.stageBg,
        overflow: "hidden",
      }}
    >
      {/* Top Review Navigation Bar */}
      <div
        data-testid="grading-review-header"
        className="sz-glass-primary"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 20px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          gap: "12px",
          flexWrap: "wrap",
          position: "relative",
          zIndex: SZ_LAYERS.SUB_NAVIGATION,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          {onClose && (
            <button
              type="button"
              data-testid="btn-close-grading"
              onClick={onClose}
              className="sz-glass-button"
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ← Back to Studio
            </button>
          )}

          <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
            <span style={{ fontWeight: 800, fontSize: "16px", color: "#0f172a" }}>
              {currentSubmission ? currentSubmission.studentName : "Visual Grading Review"}
            </span>
            {currentSubmission && (
              <span style={{ fontSize: "12px", color: "#64748b" }}>
                Submitted: {new Date(currentSubmission.submittedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>

        {/* Toast confirmation */}
        {toastMessage && (
          <div
            data-testid="grading-toast"
            style={{
              padding: "4px 12px",
              borderRadius: "6px",
              background: "#dcfce7",
              color: "#15803d",
              fontSize: "12px",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <IconCheckCircle size={14} color="#15803d" />
            <span>{toastMessage}</span>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            data-testid="btn-prev-submission"
            title="Previous Submission (HotKey: [)"
            onClick={() => {
              const idx = submissions.findIndex((s) => s.id === selectedSubmissionId);
              if (idx > 0) setSelectedSubmissionId(submissions[idx - 1].id);
            }}
            disabled={submissions.findIndex((s) => s.id === selectedSubmissionId) <= 0}
            className="sz-glass-control"
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ◀ Prev [
          </button>

          <button
            type="button"
            data-testid="btn-next-submission"
            title="Next Submission (HotKey: ])"
            onClick={() => {
              const idx = submissions.findIndex((s) => s.id === selectedSubmissionId);
              if (idx >= 0 && idx < submissions.length - 1) {
                setSelectedSubmissionId(submissions[idx + 1].id);
              }
            }}
            disabled={
              submissions.findIndex((s) => s.id === selectedSubmissionId) >=
              submissions.length - 1
            }
            className="sz-glass-control"
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Next ] ▶
          </button>
        </div>
      </div>

      {/* 3-Column Grading Layout */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Column 1: Submissions Queue Sidebar */}
        <SubmissionListSidebar
          submissions={submissions}
          selectedSubmissionId={selectedSubmissionId}
          onSelectSubmission={setSelectedSubmissionId}
          activitiesList={activitiesList}
          ownerDocument={doc}
        />

        {/* Column 2: Dual-View Whiteboard Canvas + Feedback Toolbar */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
          <TeacherFeedbackToolbar
            activeFeedbackType={activeFeedbackType}
            onChangeFeedbackType={setActiveFeedbackType}
            activeTool={activeTool}
            onChangeTool={(t) => {
              setActiveTool(t);
              canvasRef.current?.setActiveTool({ type: t as any });
            }}
            onInsertStamp={handleInsertStamp}
            layerVisibility={layerVisibility}
            onChangeLayerVisibility={(vis) => {
              setLayerVisibility(vis);
              canvasRef.current?.updateScene({
                elements: buildGradingCanvasScene(
                  templateElements,
                  currentSubmission?.contentElements || [],
                  feedbackElements,
                  vis,
                ),
              });
            }}
            onClearFeedback={() => {
              setFeedbackElements([]);
              canvasRef.current?.updateScene({
                elements: buildGradingCanvasScene(
                  templateElements,
                  currentSubmission?.contentElements || [],
                  [],
                  layerVisibility,
                ),
              });
            }}
            ownerDocument={doc}
          />

          <div style={{ flex: 1, position: "relative" }}>
            <SharedWhiteboardCanvas
              key={currentSubmission?.id || "empty"}
              ref={canvasRef}
              role="teacher"
              mode="review"
              isPaused={false}
              readOnly={false}
              initialElements={composedScene}
              onSceneChange={handleSceneChange}
              ownerDocument={doc}
            />
          </div>
        </div>

        {/* Column 3: Interactive Rubric Scoring Drawer */}
        <RubricGradingForm
          rubric={activityRubric}
          scores={rubricScores}
          onScoresChange={setRubricScores}
          qualitativeFeedback={qualitativeFeedback}
          onQualitativeFeedbackChange={setQualitativeFeedback}
          studentNotes={currentSubmission?.studentNotes}
          onSaveGrade={handleSaveGrade}
          onSaveAndNext={handleSaveAndNext}
          isSaving={isSaving}
          ownerDocument={doc}
        />
      </div>
    </div>
  );
};
