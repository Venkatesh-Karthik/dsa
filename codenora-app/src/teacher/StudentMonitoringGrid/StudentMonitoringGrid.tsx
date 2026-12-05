/**
 * SMART ZERO Platform — Student Monitoring Grid Workspace (Feature F-23)
 *
 * Real-time participant monitoring, live canvas thumbnails, and moderation HUD.
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { StudentRosterPanel } from "./StudentRosterPanel";
import { StudentThumbnailCard } from "./StudentThumbnailCard";
import { StudentDetailModal } from "./StudentDetailModal";
import { StudentSpotlightModal } from "./StudentSpotlightModal";
import { IconUsers, IconHand, IconStar } from "../../components/icons/PlatformIcons";
import { sessionApi } from "../../platform/api/sessionApi";
import { submissionApi } from "../../platform/api/submissionApi";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";
import type {
  StudentMonitoringGridProps,
  MonitoredStudent,
  StudentParticipationStatus,
} from "./types";

export const StudentMonitoringGrid: React.FC<StudentMonitoringGridProps> = ({
  sessionId,
  sessionCode,
  currentMode = "independent",
  activeActivityId,
  activeActivityTitle,
  wsClient,
  token,
  onSpotlightStudent,
  onInspectStudent,
  onOpenGrading,
  className = "",
  ownerDocument,
}) => {
  const [students, setStudents] = useState<Map<string, MonitoredStudent>>(new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [viewLayout, setViewLayout] = useState<"grid" | "split" | "roster_only">("grid");

  const [inspectStudent, setInspectStudent] = useState<MonitoredStudent | null>(null);
  const [spotlightCandidate, setSpotlightCandidate] = useState<MonitoredStudent | null>(null);
  const [activeSpotlightId, setActiveSpotlightId] = useState<string | null>(null);

  // Hydrate roster and initial submissions
  const loadData = useCallback(async () => {
    try {
      const [rawParticipants, rawSubmissions] = await Promise.all([
        sessionApi.getParticipants(sessionId, token).catch(() => []),
        submissionApi.getSubmissionsBySession(sessionId, token).catch(() => []),
      ]);

      const participantList = Array.isArray(rawParticipants) ? rawParticipants : [];
      const submissionList = Array.isArray(rawSubmissions) ? rawSubmissions : [];

      const subMap = new Map(submissionList.map((s) => [s.studentId, s]));

      setStudents((prev) => {
        const next = new Map(prev);
        for (const p of participantList) {
          const sub = subMap.get(p.userId);
          const existing = next.get(p.userId);

          const status: StudentParticipationStatus = sub
            ? "submitted"
            : p.handRaised
            ? "hand_raised"
            : existing?.participationStatus || "drawing";

          next.set(p.userId, {
            userId: p.userId,
            displayName: p.displayName,
            isGuest: p.role !== "teacher" && p.role !== "co_host",
            isOnline: true,
            participationStatus: status,
            canDraw: p.canDraw,
            isLocked: p.isLocked,
            isMuted: p.isMuted,
            handRaised: p.handRaised,
            lastActiveTimestamp: existing?.lastActiveTimestamp || Date.now(),
            elementCount: existing?.elementCount || (sub?.contentElements?.length || 0),
            elements: existing?.elements || (sub?.contentElements || []),
            submissionId: sub?.id,
            submissionStatus: sub?.status === "graded" ? "graded" : sub ? "submitted" : undefined,
            score: sub?.grade !== null && sub?.grade !== undefined ? sub.grade : undefined,
          });
        }
        return next;
      });
    } catch {
      // Ignore background refresh errors
    }
  }, [sessionId, token]);

  useEffect(() => {
    let isSubscribed = true;
    loadData().then(() => {
      if (!isSubscribed) return;
    });
    return () => {
      isSubscribed = false;
    };
  }, [loadData]);

  // Hook into WebSocket client for real-time scene updates and submissions
  useEffect(() => {
    if (!wsClient) return;

    let isMounted = true;
    const originalOnSceneUpdate = (wsClient as any).config?.onStudentSceneUpdate;
    const originalOnSubmitted = (wsClient as any).config?.onStudentSubmitted;

    (wsClient as any).config = {
      ...(wsClient as any).config,
      onStudentSceneUpdate: (payload: { studentId: string; elements: any[] }) => {
        if (!isMounted) return;
        setStudents((prev) => {
          const student = prev.get(payload.studentId);
          if (!student) return prev;
          const next = new Map(prev);
          next.set(payload.studentId, {
            ...student,
            elements: payload.elements,
            elementCount: payload.elements.length,
            lastActiveTimestamp: Date.now(),
            participationStatus: student.submissionId ? "submitted" : "drawing",
          });
          return next;
        });
        originalOnSceneUpdate?.(payload);
      },
      onStudentSubmitted: (payload: any) => {
        if (!isMounted) return;
        setStudents((prev) => {
          const student = prev.get(payload.studentId);
          if (!student) return prev;
          const next = new Map(prev);
          next.set(payload.studentId, {
            ...student,
            submissionId: payload.submissionId,
            participationStatus: "submitted",
          });
          return next;
        });
        originalOnSubmitted?.(payload);
      },
    };

    return () => {
      isMounted = false;
      if (wsClient && (wsClient as any).config) {
        (wsClient as any).config = {
          ...(wsClient as any).config,
          onStudentSceneUpdate: originalOnSceneUpdate,
          onStudentSubmitted: originalOnSubmitted,
        };
      }
    };
  }, [wsClient]);

  // Moderation: Toggle Draw
  const handleToggleDraw = async (studentId: string, currentCanDraw: boolean) => {
    const nextCanDraw = !currentCanDraw;
    setStudents((prev) => {
      const student = prev.get(studentId);
      if (!student) return prev;
      const next = new Map(prev);
      next.set(studentId, { ...student, canDraw: nextCanDraw });
      return next;
    });

    try {
      wsClient?.updateParticipantPerm(studentId, { canDraw: nextCanDraw });
    } catch {}

    try {
      await sessionApi.setStudentPermissions(sessionId, { studentId, canDraw: nextCanDraw }, token);
    } catch {}
  };

  // Moderation: Toggle Lock
  const handleToggleLock = async (studentId: string, currentIsLocked: boolean) => {
    const nextIsLocked = !currentIsLocked;
    setStudents((prev) => {
      const student = prev.get(studentId);
      if (!student) return prev;
      const next = new Map(prev);
      next.set(studentId, { ...student, isLocked: nextIsLocked });
      return next;
    });

    try {
      wsClient?.updateParticipantPerm(studentId, { isLocked: nextIsLocked });
    } catch {}

    try {
      await sessionApi.setStudentPermissions(sessionId, { studentId, isLocked: nextIsLocked }, token);
    } catch {}
  };

  // Moderation: Lower Hand
  const handleLowerHand = async (studentId: string) => {
    setStudents((prev) => {
      const student = prev.get(studentId);
      if (!student) return prev;
      const next = new Map(prev);
      next.set(studentId, {
        ...student,
        handRaised: false,
        participationStatus: student.participationStatus === "hand_raised" ? "drawing" : student.participationStatus,
      });
      return next;
    });

    try {
      await sessionApi.setStudentPermissions(sessionId, { studentId, handRaised: false }, token);
    } catch {}
  };

  // Spotlight execution
  const handleConfirmSpotlight = (student: MonitoredStudent) => {
    setActiveSpotlightId(student.userId);
    setSpotlightCandidate(null);

    try {
      wsClient?.changeMode("review");
      wsClient?.sendSceneUpdate(student.elements);
    } catch {}

    onSpotlightStudent?.(student);
  };

  const studentList = useMemo(() => Array.from(students.values()), [students]);

  // Filtered students
  const filteredStudents = useMemo(() => {
    return studentList.filter((s) => {
      const matchesSearch = s.displayName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "drawing"
          ? s.participationStatus === "drawing"
          : statusFilter === "submitted"
          ? s.participationStatus === "submitted"
          : statusFilter === "hand_raised"
          ? s.handRaised
          : statusFilter === "offline"
          ? !s.isOnline
          : true;

      return matchesSearch && matchesStatus;
    });
  }, [studentList, searchQuery, statusFilter]);

  // Classroom stats
  const totalStudents = studentList.length;
  const drawingCount = studentList.filter((s) => s.participationStatus === "drawing").length;
  const submittedCount = studentList.filter((s) => s.participationStatus === "submitted").length;
  const handRaisedCount = studentList.filter((s) => s.handRaised).length;

  return (
    <div
      className={`student-monitoring-grid-container ${className}`}
      data-testid="student-monitoring-grid"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        background: SZ_GLASS.stageBg,
        overflow: "hidden",
      }}
    >
      {/* Quick-Stats Banner */}
      <div
        data-testid="stats-banner"
        className="sz-glass-primary"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "16px",
          padding: "12px 24px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <IconUsers size={16} color="#475569" />
          <span style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
            {totalStudents} Enrolled
          </span>
        </div>

        <div style={{ width: "1px", height: "18px", background: "#cbd5e1" }} />

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ color: "#10b981", fontSize: "10px" }}>●</span>
          <span style={{ fontSize: "13px", color: "#334155" }}>
            <strong>{drawingCount}</strong> Active Drawing
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ color: "#2563eb", fontSize: "10px" }}>●</span>
          <span style={{ fontSize: "13px", color: "#334155" }}>
            <strong>{submittedCount}</strong> Submitted ({totalStudents > 0 ? Math.round((submittedCount / totalStudents) * 100) : 0}%)
          </span>
        </div>

        {handRaisedCount > 0 && (
          <div
            data-testid="stats-hands-raised"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px 8px",
              borderRadius: "6px",
              background: "#fef3c7",
              color: "#b45309",
              fontSize: "13px",
              fontWeight: 700,
            }}
          >
            <IconHand size={14} color="#b45309" />
            <span>{handRaisedCount} Hands Raised</span>
          </div>
        )}

        {activeSpotlightId && (
          <div
            data-testid="banner-active-spotlight"
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "4px 12px",
              borderRadius: "6px",
              background: "#ede9fe",
              color: "#6d28d9",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <IconStar size={14} color="#6d28d9" />
              <span>Classroom Spotlight Active</span>
            </span>
            <button
              type="button"
              data-testid="btn-end-spotlight"
              onClick={() => setActiveSpotlightId(null)}
              style={{
                background: "none",
                border: "none",
                color: "#6d28d9",
                cursor: "pointer",
                fontWeight: 700,
                textDecoration: "underline",
                fontSize: "12px",
              }}
            >
              End Spotlight
            </button>
          </div>
        )}
      </div>

      {/* Filter and View Layout Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 24px",
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: "260px" }}>
          <input
            type="text"
            data-testid="input-search-students"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student by name..."
            className="sz-glass-input"
            style={{
              flex: 1,
              maxWidth: "320px",
              padding: "6px 12px",
              borderRadius: "8px",
              fontSize: "13px",
            }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <label htmlFor="filter-monitoring-status" style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>Status:</label>
            <select
              id="filter-monitoring-status"
              data-testid="select-monitor-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="sz-glass-input"
              style={{
                padding: "6px 10px",
                borderRadius: "8px",
                fontSize: "13px",
              }}
            >
              <option value="all">All ({totalStudents})</option>
              <option value="drawing">Drawing ({drawingCount})</option>
              <option value="submitted">Submitted ({submittedCount})</option>
              <option value="hand_raised">Needs Help ({handRaisedCount})</option>
            </select>
          </div>
        </div>

        {/* View Layout Switcher */}
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <button
            type="button"
            data-testid="btn-layout-grid"
            onClick={() => setViewLayout("grid")}
            className="sz-glass-control"
            style={{
              padding: "5px 10px",
              borderRadius: "8px",
              border: viewLayout === "grid" ? "1px solid rgba(59, 130, 246, 0.45)" : undefined,
              background: viewLayout === "grid" ? "rgba(239, 246, 255, 0.8)" : undefined,
              color: viewLayout === "grid" ? "#1d4ed8" : "#475569",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Grid
          </button>
          <button
            type="button"
            data-testid="btn-layout-split"
            onClick={() => setViewLayout("split")}
            className="sz-glass-control"
            style={{
              padding: "5px 10px",
              borderRadius: "8px",
              border: viewLayout === "split" ? "1px solid rgba(59, 130, 246, 0.45)" : undefined,
              background: viewLayout === "split" ? "rgba(239, 246, 255, 0.8)" : undefined,
              color: viewLayout === "split" ? "#1d4ed8" : "#475569",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Split (Roster + Grid)
          </button>
          <button
            type="button"
            data-testid="btn-layout-roster"
            onClick={() => setViewLayout("roster_only")}
            className="sz-glass-control"
            style={{
              padding: "5px 10px",
              borderRadius: "8px",
              border: viewLayout === "roster_only" ? "1px solid rgba(59, 130, 246, 0.45)" : undefined,
              background: viewLayout === "roster_only" ? "rgba(239, 246, 255, 0.8)" : undefined,
              color: viewLayout === "roster_only" ? "#1d4ed8" : "#475569",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Roster Only
          </button>
        </div>
      </div>

      {/* Main Workspace Body */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Roster Panel (shown in split or roster_only mode) */}
        {(viewLayout === "split" || viewLayout === "roster_only") && (
          <StudentRosterPanel
            students={filteredStudents}
            onToggleDraw={handleToggleDraw}
            onToggleLock={handleToggleLock}
            onLowerHand={handleLowerHand}
            onSelectStudent={(s) => setInspectStudent(s)}
            ownerDocument={ownerDocument}
          />
        )}

        {/* Thumbnail Cards Grid (shown in grid or split mode) */}
        {viewLayout !== "roster_only" && (
          <div
            data-testid="thumbnail-cards-container"
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "20px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "16px",
              alignContent: "start",
            }}
          >
            {filteredStudents.length === 0 ? (
              <div
                style={{
                  gridColumn: "1 / -1",
                  textAlign: "center",
                  padding: "48px 20px",
                  color: "#64748b",
                  fontSize: "14px",
                }}
              >
                No students match the current filters.
              </div>
            ) : (
              filteredStudents.map((student) => (
                <StudentThumbnailCard
                  key={student.userId}
                  student={student}
                  isSpotlighted={student.userId === activeSpotlightId}
                  onSpotlight={(s) => setSpotlightCandidate(s)}
                  onInspect={(s) => {
                    setInspectStudent(s);
                    onInspectStudent?.(s);
                  }}
                  onOpenGrading={onOpenGrading}
                  ownerDocument={ownerDocument}
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* Detail Inspection Modal */}
      <StudentDetailModal
        isOpen={Boolean(inspectStudent)}
        student={inspectStudent}
        onClose={() => setInspectStudent(null)}
        onSpotlight={(s) => setSpotlightCandidate(s)}
        onToggleDraw={handleToggleDraw}
        onToggleLock={handleToggleLock}
        ownerDocument={ownerDocument}
      />

      {/* Spotlight Confirmation Modal */}
      <StudentSpotlightModal
        isOpen={Boolean(spotlightCandidate)}
        candidate={spotlightCandidate}
        onConfirm={handleConfirmSpotlight}
        onCancel={() => setSpotlightCandidate(null)}
        ownerDocument={ownerDocument}
      />
    </div>
  );
};
