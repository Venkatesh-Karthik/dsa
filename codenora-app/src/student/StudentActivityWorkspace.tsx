/**
 * SMART ZERO Platform — Student Activity Workspace
 * Feature F-26: Distraction-free whiteboard with teacher-enforced toolsets and guided follow.
 */

import React, { useState, useEffect, useRef } from "react";
import type { StudentProfile, StudentSessionState } from "./types";
import type { LessonActivityRecord } from "../platform/api/lessonApi";
import type { SubmissionData } from "../platform/api/submissionApi";
import { SharedWhiteboardCanvas } from "../components/whiteboard/SharedWhiteboardCanvas";
import type {
  SharedWhiteboardCanvasHandle,
  ISessionWsClient,
} from "../components/whiteboard/types";
import { StudentSubmissionModal } from "./StudentSubmissionModal";
import { submissionApi } from "../platform/api/submissionApi";
import { SZ_LAYERS } from "../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../platform/constants/liquidGlass";
import {
  IconPause,
  IconLecture,
  IconEdit,
  IconCheck,
  IconStar,
  IconClose,
} from "../components/icons/PlatformIcons";

export interface StudentActivityWorkspaceProps {
  sessionState: StudentSessionState;
  profile: StudentProfile;
  activity: LessonActivityRecord | null;
  apiBaseUrl?: string;
  wsBaseUrl?: string;
  wsClient?: ISessionWsClient | null;
  onViewGradedFeedback?: (submission: SubmissionData) => void;
  onLeaveClass?: () => void;
  className?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const StudentActivityWorkspace: React.FC<StudentActivityWorkspaceProps> = ({
  sessionState,
  profile,
  activity,
  apiBaseUrl = "",
  wsBaseUrl,
  wsClient,
  onViewGradedFeedback,
  onLeaveClass,
  className = "",
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const whiteboardRef = useRef<SharedWhiteboardCanvasHandle | null>(null);

  const resolvedOwnerDoc =
    ownerDocument ||
    containerRef.current?.ownerDocument ||
    (typeof document !== "undefined" ? document : undefined);

  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState<boolean>(false);
  const [currentElements, setCurrentElements] = useState<readonly any[]>([]);
  const [submission, setSubmission] = useState<SubmissionData | null>(null);
  const [showInstructions, setShowInstructions] = useState<boolean>(true);

  // Throttled scene broadcaster to send student strokes to teacher's live monitor grid
  const lastBroadcastRef = useRef<number>(0);
  const throttleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastSerializedRef = useRef<string>("");

  const handleSceneChange = React.useCallback(
    (elements: readonly any[], appState: any) => {
      setCurrentElements(elements);

      if (sessionState.isFrozen) return;

      // Filter out template-locked elements (element.locked === true or customData?.isTemplate === true)
      const studentElements = elements.filter(
        (el) =>
          !el.isDeleted &&
          !el.locked &&
          !el.lockedTemplate &&
          !el.customData?.isTemplate,
      );

      const serialized = JSON.stringify(studentElements);
      if (serialized === lastSerializedRef.current) return;
      lastSerializedRef.current = serialized;

      const now = Date.now();
      const THROTTLE_INTERVAL = 200; // 100-250ms throttle

      const doBroadcast = () => {
        if (
          wsClient &&
          (wsClient.status === "connected" ||
            (wsClient as any).readyState === 1 ||
            typeof wsClient.sendSceneUpdate === "function")
        ) {
          try {
            wsClient.sendSceneUpdate(studentElements, {
              scrollX: appState?.scrollX,
              scrollY: appState?.scrollY,
              zoom: appState?.zoom,
            });
          } catch {}
        }
        lastBroadcastRef.current = Date.now();
      };

      if (now - lastBroadcastRef.current >= THROTTLE_INTERVAL) {
        if (throttleTimerRef.current) {
          clearTimeout(throttleTimerRef.current);
          throttleTimerRef.current = null;
        }
        doBroadcast();
      } else if (!throttleTimerRef.current) {
        throttleTimerRef.current = setTimeout(() => {
          throttleTimerRef.current = null;
          doBroadcast();
        }, THROTTLE_INTERVAL - (now - lastBroadcastRef.current));
      }
    },
    [sessionState.isFrozen, wsClient],
  );

  useEffect(() => {
    return () => {
      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
    };
  }, []);

  // Parse activity template elements if present (supporting template_elements and legacy template)
  const initialElements = React.useMemo(() => {
    const rawTemplate =
      activity?.template_elements || (activity as any)?.template;
    if (!rawTemplate) return [];
    try {
      const parsed =
        typeof rawTemplate === "string" ? JSON.parse(rawTemplate) : rawTemplate;
      if (Array.isArray(parsed)) {
        return parsed.map((el) => ({
          ...el,
          locked: true,
          lockedTemplate: true,
          customData: {
            ...(el.customData || {}),
            isTemplate: true,
          },
        }));
      }
    } catch {
      // ignore
    }
    return [];
  }, [activity?.template_elements, (activity as any)?.template]);


  // Check if student has already submitted for this activity
  useEffect(() => {
    let isMounted = true;
    if (activity?.id && sessionState.sessionId) {
      submissionApi
        .getSubmissions(sessionState.sessionId, activity.id, profile.token, apiBaseUrl)
        .then((subs) => {
          if (!isMounted) return;
          const mySub = subs.find((s) => s.studentId === profile.id);
          if (mySub) {
            setSubmission(mySub);
          }
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [activity?.id, sessionState.sessionId, profile.id, profile.token, apiBaseUrl]);

  const handleOpenSubmit = () => {
    if (whiteboardRef.current) {
      const elements = whiteboardRef.current.getSceneElements();
      setCurrentElements(elements);
    }
    setIsSubmitModalOpen(true);
  };

  const handleSubmitted = (newSub: SubmissionData) => {
    setSubmission(newSub);
    setIsSubmitModalOpen(false);
  };

  const isFrozen = sessionState.isFrozen;
  const isLecture = sessionState.classroomMode === "lecture";

  return (
    <div
      ref={containerRef}
      className={`smart-zero-student-workspace ${className}`}

      data-testid="student-activity-workspace"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: SZ_GLASS.stageBg,
        overflow: "hidden",
      }}
    >
      {/* Top Navigation & Status Bar */}
      <header
        className="sz-glass-primary"
        style={{
          ...glassSurfaceStyle("primary"),
          height: "56px",
          padding: "0 20px",
          borderRadius: 0,
          borderLeft: "none",
          borderRight: "none",
          borderTop: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          zIndex: SZ_LAYERS.NAVIGATION,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              padding: "4px 8px",
              backgroundColor: "#eff6ff",
              border: "1px solid #bfdbfe",
              borderRadius: "6px",
              fontFamily: "monospace",
              fontSize: "13px",
              fontWeight: 700,
              color: "#1d4ed8",
              letterSpacing: "0.05em",
            }}
            data-testid="student-workspace-room-badge"
          >
            {sessionState.roomCode}
          </div>
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: "14px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              {activity?.title || sessionState.title || "Interactive Activity"}
            </h1>
          </div>
        </div>

        {/* Center Mode / Freeze Indicator */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {isFrozen ? (
            <span
              data-testid="student-frozen-pill"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "4px 12px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "#fef2f2",
                color: "#b91c1c",
                borderRadius: "20px",
                border: "1px solid #fecaca",
              }}
            >
              <IconPause size={12} color="#b91c1c" />
              <span>Session Paused by Teacher</span>
            </span>
          ) : isLecture ? (
            <span
              data-testid="student-lecture-pill"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "4px 12px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "#f0f9ff",
                color: "#0369a1",
                borderRadius: "20px",
                border: "1px solid #bae6fd",
              }}
            >
              <IconLecture size={12} color="#0369a1" />
              <span>Lecture Mode (View Only)</span>
            </span>
          ) : (
            <span
              data-testid="student-active-mode-pill"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "4px 12px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "#f0fdf4",
                color: "#15803d",
                borderRadius: "20px",
                border: "1px solid #bbf7d0",
              }}
            >
              <IconEdit size={12} color="#15803d" />
              <span>{sessionState.classroomMode === "collaborative" ? "Collaborative Canvas" : "Your Canvas"}</span>
            </span>
          )}
        </div>

        {/* Right Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {activity?.instructions && (
            <button
              type="button"
              data-testid="toggle-instructions-btn"
              onClick={() => setShowInstructions((prev) => !prev)}
              style={{
                padding: "6px 12px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#475569",
                backgroundColor: showInstructions ? "#f1f5f9" : "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                cursor: "pointer",
              }}
            >
              Instructions
            </button>
          )}

          {submission?.status === "graded" && onViewGradedFeedback && (
            <button
              type="button"
              data-testid="view-graded-feedback-btn"
              onClick={() => onViewGradedFeedback(submission)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#15803d",
                backgroundColor: "#dcfce7",
                border: "1px solid #86efac",
                borderRadius: "8px",
                cursor: "pointer",
              }}
            >
              <IconStar size={14} color="#15803d" />
              <span>View Graded Score ({submission.grade ?? 0} pts)</span>
            </button>
          )}

          {activity && (
            <button
              type="button"
              data-testid="student-submit-work-btn"
              onClick={handleOpenSubmit}
              disabled={isFrozen}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "7px 16px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: submission ? "#059669" : "#2563eb",
                border: "none",
                borderRadius: "8px",
                cursor: isFrozen ? "not-allowed" : "pointer",
                boxShadow: "0 2px 6px rgba(37, 99, 235, 0.2)",
              }}
            >
              <IconCheck size={14} color="#ffffff" />
              <span>{submission ? "Resubmit Work" : "Submit Work"}</span>
            </button>
          )}

          {onLeaveClass && (
            <button
              type="button"
              data-testid="student-leave-class-btn"
              onClick={onLeaveClass}
              style={{
                padding: "6px 10px",
                fontSize: "12px",
                color: "#64748b",
                backgroundColor: "transparent",
                border: "none",
                cursor: "pointer",
              }}
            >
              Leave
            </button>
          )}
        </div>
      </header>

      {/* Main Workspace Stage */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        {/* Whiteboard Canvas */}
        <SharedWhiteboardCanvas
          ref={whiteboardRef}
          initialElements={initialElements}
          role="student"
          mode={sessionState.classroomMode}
          isPaused={sessionState.isFrozen}
          onSceneChange={handleSceneChange}
          userToFollow={
            sessionState.teacherId || sessionState.teacherName
              ? {
                  socketId: sessionState.teacherId,
                  username: sessionState.teacherName || "Teacher",
                }
              : undefined
          }
          ownerDocument={resolvedOwnerDoc}
        />


        {/* Collapsible Instructions Drawer / Overlay Card */}
        {showInstructions && activity?.instructions && (
          <div
            data-testid="student-instructions-card"
            className="sz-glass-elevated"
            style={{
              ...glassSurfaceStyle("elevated"),
              position: "absolute",
              top: "16px",
              left: "16px",
              maxWidth: "380px",
              borderRadius: SZ_GLASS.radiusMd,
              padding: "16px 20px",
              zIndex: SZ_LAYERS.FLOATING_CONTROLS,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "8px",
              }}
            >
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#2563eb",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Task Instructions
              </span>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#94a3b8",
                  cursor: "pointer",
                  padding: "0 4px",
                  display: "flex",
                  alignItems: "center",
                }}
                aria-label="Close instructions"
              >
                <IconClose size={14} />
              </button>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: "13px",
                color: "#334155",
                lineHeight: 1.5,
              }}
            >
              {activity.instructions}
            </p>
          </div>
        )}
      </div>

      {/* Submission Modal */}
      {activity && (
        <StudentSubmissionModal
          isOpen={isSubmitModalOpen}
          sessionId={sessionState.sessionId}
          activity={activity}
          studentId={profile.id}
          studentName={profile.name}
          token={profile.token}
          apiBaseUrl={apiBaseUrl}
          canvasElements={currentElements}
          onSubmitted={handleSubmitted}
          onClose={() => setIsSubmitModalOpen(false)}
        />
      )}
    </div>
  );
};
