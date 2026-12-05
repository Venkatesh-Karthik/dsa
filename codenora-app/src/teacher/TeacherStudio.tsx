/**
 * SMART ZERO Platform — Master Teacher Studio Experience
 *
 * Unified multi-tab instructional studio orchestrating:
 * - Feature F-21: Lesson & Activity Builder
 * - Feature F-22: Live Session Control HUD
 * - Feature F-23: Live Student Monitoring Grid
 * - Feature F-24: Visual Grading & Feedback Review HUD
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { SharedWhiteboardCanvas } from "../components/whiteboard/SharedWhiteboardCanvas";
import type { SharedWhiteboardCanvasHandle } from "../components/whiteboard/types";
import { SessionWsClient } from "../components/whiteboard/SessionWsClient";
import { lessonApi } from "../platform/api/lessonApi";
import type {
  LessonRecord,
  LessonWithActivities,
  CreateLessonPayload,
  UpdateLessonPayload,
  CreateActivityPayload,
  UpdateActivityPayload,
} from "../platform/api/lessonApi";
import { sessionApi } from "../platform/api/sessionApi";
import type { SessionInfo } from "../platform/api/sessionApi";
import { LessonList } from "./LessonBuilder/LessonList";
import { LessonEditor } from "./LessonBuilder/LessonEditor";
import { SessionControlHUD } from "./SessionControlHUD/SessionControlHUD";
import { StudentMonitoringGrid } from "./StudentMonitoringGrid/StudentMonitoringGrid";
import { SubmissionGradingReview } from "./SubmissionGradingReview/SubmissionGradingReview";
import { SmartZeroLogo } from "../../components/SmartZeroLogo";
import { SZ_LAYERS } from "../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../platform/constants/liquidGlass";
import {
  IconBuilder,
  IconCanvas,
  IconMonitor,
  IconGrading,
  IconPlay,
} from "../components/icons/PlatformIcons";

export type TeacherStudioTab = "builder" | "canvas" | "monitor" | "grading";

export interface TeacherStudioProps {
  token?: string;
  teacherId?: string;
  teacherName?: string;
  initialTab?: TeacherStudioTab;
  initialLessonId?: string;
  initialSessionId?: string;
  wsBaseUrl?: string;
  apiBaseUrl?: string;
  ownerDocument?: Document;
  className?: string;
}

export const TeacherStudio: React.FC<TeacherStudioProps> = ({
  token,
  teacherId = "teacher_default",
  teacherName = "Instructor",
  initialTab = "builder",
  initialLessonId,
  initialSessionId,
  wsBaseUrl,
  apiBaseUrl = "",
  ownerDocument,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const whiteboardRef = useRef<SharedWhiteboardCanvasHandle | null>(null);

  const doc = containerRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  // Studio tabs state
  const [activeTab, setActiveTab] = useState<TeacherStudioTab>(initialTab);

  // Active Session & Lesson state
  const [activeSession, setActiveSession] = useState<SessionInfo | null>(null);
  const [activeLesson, setActiveLesson] = useState<LessonWithActivities | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(initialLessonId || null);

  // Lessons list state
  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [loadingLessons, setLoadingLessons] = useState<boolean>(true);
  const [lessonError, setLessonError] = useState<string | null>(null);

  // Real-time WS Client
  const [wsClient, setWsClient] = useState<SessionWsClient | null>(null);

  // Load Lessons Catalog
  const refreshLessons = useCallback(async () => {
    try {
      setLoadingLessons(true);
      setLessonError(null);
      const data = await lessonApi.listLessons(token, apiBaseUrl);
      setLessons(data);
    } catch (err: any) {
      setLessonError(err.message || "Failed to load lessons");
    } finally {
      setLoadingLessons(false);
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    refreshLessons();
  }, [refreshLessons]);

  // Load selected lesson details
  const refreshSelectedLesson = useCallback(async (id: string) => {
    try {
      const data = await lessonApi.getLesson(id, token, apiBaseUrl);
      setActiveLesson(data);
    } catch (err: any) {
      console.warn("Failed to load selected lesson", err);
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    if (selectedLessonId) {
      refreshSelectedLesson(selectedLessonId);
    } else {
      setActiveLesson(null);
    }
  }, [selectedLessonId, refreshSelectedLesson]);

  // Load initial session if provided
  useEffect(() => {
    if (!initialSessionId) return;
    sessionApi
      .getSession(initialSessionId, token, apiBaseUrl)
      .then((s) => {
        setActiveSession(s);
        if (s.lessonId) setSelectedLessonId(s.lessonId);
      })
      .catch(() => {});
  }, [initialSessionId, token, apiBaseUrl]);

  // Initialize WebSocket client when activeSession is established
  useEffect(() => {
    if (!activeSession) {
      if (wsClient) {
        wsClient.disconnect();
        setWsClient(null);
      }
      return;
    }

    const host = win?.location?.host || "localhost:5173";
    const protocol = win?.location?.protocol === "https:" ? "wss:" : "ws:";
    const url = wsBaseUrl || `${protocol}//${host}/ws`;

    const client = new SessionWsClient({
      wsUrl: url,
      token: token || "teacher_guest_token",
      sessionId: activeSession.id,
      role: "teacher",
      userId: teacherId,
      userName: teacherName,
      onModeChange: (newMode) => {
        setActiveSession((prev) => (prev ? { ...prev, mode: newMode } : null));
      },
      onPauseChange: (isPaused) => {
        setActiveSession((prev) => (prev ? { ...prev, isPaused } : null));
      },
    });

    try {
      client.connect();
    } catch {
      // Ignore connect failures in unit testing
    }

    setWsClient(client);

    return () => {
      client.disconnect();
    };
  }, [activeSession?.id, wsBaseUrl, token, teacherId, teacherName, win]);

  // Lesson CRUD Handlers
  const handleCreateLesson = async (payload: CreateLessonPayload) => {
    const created = await lessonApi.createLesson(payload, token, apiBaseUrl);
    setLessons((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateLesson = async (updates: UpdateLessonPayload) => {
    if (!selectedLessonId) throw new Error("No lesson selected");
    const updated = await lessonApi.updateLesson(selectedLessonId, updates, token, apiBaseUrl);
    setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    if (activeLesson) {
      setActiveLesson({ ...activeLesson, ...updated });
    }
    return updated;
  };

  const handleDeleteLesson = async (id: string) => {
    await lessonApi.deleteLesson(id, token, apiBaseUrl);
    setLessons((prev) => prev.filter((l) => l.id !== id));
    if (selectedLessonId === id) {
      setSelectedLessonId(null);
      setActiveLesson(null);
    }
  };

  // Activity CRUD Handlers
  const handleAddActivity = async (payload: CreateActivityPayload) => {
    if (!selectedLessonId) throw new Error("No lesson selected");
    const created = await lessonApi.addActivity(selectedLessonId, payload, token, apiBaseUrl);
    if (activeLesson) {
      setActiveLesson({
        ...activeLesson,
        activities: [...activeLesson.activities, created],
      });
    }
    return created;
  };

  const handleUpdateActivity = async (activityId: string, updates: UpdateActivityPayload) => {
    if (!selectedLessonId) throw new Error("No lesson selected");
    const updated = await lessonApi.updateActivity(selectedLessonId, activityId, updates, token, apiBaseUrl);
    if (activeLesson) {
      setActiveLesson({
        ...activeLesson,
        activities: activeLesson.activities.map((a) => (a.id === activityId ? updated : a)),
      });
    }
    return updated;
  };

  const handleDeleteActivity = async (activityId: string) => {
    if (!selectedLessonId) throw new Error("No lesson selected");
    await lessonApi.deleteActivity(selectedLessonId, activityId, token, apiBaseUrl);
    if (activeLesson) {
      setActiveLesson({
        ...activeLesson,
        activities: activeLesson.activities.filter((a) => a.id !== activityId),
      });
    }
  };

  const handleReorderActivities = async (reordered: any[]) => {
    if (!activeLesson) return;
    setActiveLesson({ ...activeLesson, activities: reordered });
    await Promise.all(
      reordered.map((act, idx) =>
        lessonApi.updateActivity(activeLesson.id, act.id, { orderIndex: idx }, token, apiBaseUrl),
      ),
    );
  };

  // Launch Live Session Handler
  const handleLaunchSession = async (lessonOrId: LessonWithActivities | string) => {
    const lesson = typeof lessonOrId === "string"
      ? await lessonApi.getLesson(lessonOrId, token, apiBaseUrl)
      : lessonOrId;

    try {
      const session = await sessionApi.createSession(
        {
          title: lesson.title,
          lessonId: lesson.id,
          initialMode: "lecture",
          allowStudentDraw: true,
        },
        token,
        apiBaseUrl,
      );

      setActiveSession(session);
      setActiveLesson(lesson);
      setSelectedLessonId(lesson.id);
      setActiveTab("canvas");
    } catch (err: any) {
      alert(`Failed to launch session: ${err.message}`);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`teacher-studio-root ${className}`}
      data-testid="teacher-studio"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        overflow: "hidden",
        background: SZ_GLASS.stageBg,
      }}
    >
      {/* Studio Secondary Section Sub-Navigation */}
      <nav
        data-testid="teacher-studio-navbar"
        className="sz-glass-primary"
        style={{
          ...glassSurfaceStyle("primary"),
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 20px",
          height: "46px",
          margin: "8px 20px 0 20px",
          borderRadius: SZ_GLASS.radiusPill,
          flexShrink: 0,
          zIndex: SZ_LAYERS.SUB_NAVIGATION,
        }}
      >
        {/* Left: Section Indicator */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: "#64748b" }}>
            Teacher Workspace
          </span>
          {teacherName && (
            <span style={{ fontSize: "12px", color: "#334155", fontWeight: 600, background: "rgba(15, 23, 42, 0.04)", padding: "2px 8px", borderRadius: "12px" }}>
              {teacherName}
            </span>
          )}
        </div>

        {/* Tab Navigation Buttons */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            background: "rgba(15, 23, 42, 0.04)",
            padding: "3px 4px",
            borderRadius: "9999px",
            border: "1px solid rgba(226, 232, 240, 0.7)",
          }}
        >
          <button
            type="button"
            data-testid="tab-nav-builder"
            onClick={() => setActiveTab("builder")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "builder" ? "#ffffff" : "transparent",
              color: activeTab === "builder" ? "#2563eb" : "#64748b",
              boxShadow: activeTab === "builder" ? "0 2px 4px rgba(0, 0, 0, 0.06)" : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconBuilder size={14} color={activeTab === "builder" ? "#2563eb" : "#64748b"} />
            <span>Curriculum Builder</span>
          </button>

          <button
            type="button"
            data-testid="tab-nav-canvas"
            onClick={() => setActiveTab("canvas")}
            disabled={!activeSession}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "canvas" ? "#ffffff" : "transparent",
              color: activeTab === "canvas" ? "#2563eb" : activeSession ? "#64748b" : "#94a3b8",
              boxShadow: activeTab === "canvas" ? "0 2px 4px rgba(0, 0, 0, 0.06)" : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: activeSession ? "pointer" : "not-allowed",
              opacity: activeSession ? 1 : 0.6,
              transition: "all 0.15s ease",
            }}
          >
            <IconCanvas size={14} color={activeTab === "canvas" ? "#2563eb" : "#64748b"} />
            <span>Live Classroom</span>
            {activeSession && (
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: "#16a34a",
                }}
              />
            )}
          </button>

          <button
            type="button"
            data-testid="tab-nav-monitor"
            onClick={() => setActiveTab("monitor")}
            disabled={!activeSession}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "monitor" ? "#ffffff" : "transparent",
              color: activeTab === "monitor" ? "#2563eb" : activeSession ? "#64748b" : "#94a3b8",
              boxShadow: activeTab === "monitor" ? "0 2px 4px rgba(0, 0, 0, 0.06)" : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: activeSession ? "pointer" : "not-allowed",
              opacity: activeSession ? 1 : 0.6,
              transition: "all 0.15s ease",
            }}
          >
            <IconMonitor size={14} color={activeTab === "monitor" ? "#2563eb" : "#64748b"} />
            <span>Student Monitor</span>
          </button>

          <button
            type="button"
            data-testid="tab-nav-grading"
            onClick={() => setActiveTab("grading")}
            disabled={!activeSession}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "grading" ? "#ffffff" : "transparent",
              color: activeTab === "grading" ? "#2563eb" : activeSession ? "#64748b" : "#94a3b8",
              boxShadow: activeTab === "grading" ? "0 2px 4px rgba(0, 0, 0, 0.06)" : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: activeSession ? "pointer" : "not-allowed",
              opacity: activeSession ? 1 : 0.6,
              transition: "all 0.15s ease",
            }}
          >
            <IconGrading size={14} color={activeTab === "grading" ? "#2563eb" : "#64748b"} />
            <span>Visual Grading</span>
          </button>
        </div>

        {/* Right Info Cluster */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {activeSession ? (
            <div
              data-testid="studio-active-session-pill"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "4px 10px",
                borderRadius: "20px",
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                fontSize: "12px",
                fontFamily: "monospace",
                color: "#166534",
                fontWeight: 700,
              }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: "#16a34a",
                }}
              />
              <span>Room: {activeSession.code}</span>
            </div>
          ) : (
            <button
              type="button"
              data-testid="btn-quick-launch-session"
              onClick={async () => {
                const s = await sessionApi.createSession(
                  { title: "Live Classroom Session", initialMode: "lecture" },
                  token,
                  apiBaseUrl,
                );
                setActiveSession(s);
                setActiveTab("canvas");
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                borderRadius: "20px",
                border: "none",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(37, 99, 235, 0.25)",
              }}
            >
              <IconPlay size={12} color="#ffffff" />
              <span>Launch Session</span>
            </button>
          )}
        </div>
      </nav>

      {/* Persistent Live Session Control HUD (Mounted whenever a session is active) */}
      {activeSession && (
        <SessionControlHUD
          sessionId={activeSession.id}
          initialSession={activeSession}
          lessonActivities={activeLesson?.activities || []}
          activeActivityId={activeSession.activeActivityId}
          wsClient={wsClient}
          whiteboardRef={whiteboardRef}
          token={token}
          onOpenRoster={() => setActiveTab("monitor")}
          onOpenGrading={() => setActiveTab("grading")}
          onEndSession={() => {
            setActiveSession(null);
            setActiveTab("builder");
          }}
          ownerDocument={doc}
        />
      )}

      {/* Main Studio Viewport */}
      <main style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        {/* Tab 1: Curriculum / Lesson Builder */}
        {activeTab === "builder" && (
          selectedLessonId && activeLesson ? (
            <LessonEditor
              lesson={activeLesson}
              token={token}
              onBackToList={() => setSelectedLessonId(null)}
              onUpdateLesson={handleUpdateLesson}
              onDeleteLesson={() => handleDeleteLesson(selectedLessonId)}
              onAddActivity={handleAddActivity}
              onUpdateActivity={handleUpdateActivity}
              onDeleteActivity={handleDeleteActivity}
              onReorderActivities={handleReorderActivities}
              onLaunchSession={handleLaunchSession}
              ownerDocument={doc}
            />
          ) : (
            <LessonList
              lessons={lessons}
              isLoading={loadingLessons}
              error={lessonError}
              onSelectLesson={(id) => setSelectedLessonId(id)}
              onCreateLesson={handleCreateLesson}
              onDeleteLesson={handleDeleteLesson}
              onLaunchSession={handleLaunchSession}
              ownerDocument={doc}
            />
          )
        )}

        {/* Tab 2: Live Whiteboard Canvas */}
        {activeTab === "canvas" && (
          <div style={{ width: "100%", height: "100%", position: "relative" }}>
            <SharedWhiteboardCanvas
              ref={whiteboardRef}
              role="teacher"
              mode={activeSession?.mode || "lecture"}
              isPaused={false}
              ownerDocument={doc}
            />
          </div>
        )}

        {/* Tab 3: Student Monitoring Grid */}
        {activeTab === "monitor" && activeSession && (
          <StudentMonitoringGrid
            sessionId={activeSession.id}
            sessionCode={activeSession.code}
            currentMode={activeSession.mode}
            activeActivityId={activeSession.activeActivityId}
            wsClient={wsClient}
            token={token}
            onOpenGrading={() => setActiveTab("grading")}
            ownerDocument={doc}
          />
        )}

        {/* Tab 4: Visual Grading Review */}
        {activeTab === "grading" && activeSession && (
          <SubmissionGradingReview
            sessionId={activeSession.id}
            lessonId={activeLesson?.id}
            wsClient={wsClient}
            token={token}
            onClose={() => setActiveTab("canvas")}
            ownerDocument={doc}
          />
        )}
      </main>
    </div>
  );
};
