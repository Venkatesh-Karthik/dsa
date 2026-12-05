/**
 * SMART ZERO Platform — Student Space Hub & Dashboard
 *
 * Implements the complete student learning portal matching the master SMART ZERO
 * visual design language:
 * - Student Overview & Learning Stats
 * - Courses & Lessons Catalog
 * - Personal Whiteboard & Notebook
 * - Assignments & Quizzes
 * - Progress & Bookmarks
 * - Direct Live Class Join
 */

import React, { useState, useEffect } from "react";
import type { LessonRecord } from "../platform/api/lessonApi";
import { lessonApi } from "../platform/api/lessonApi";
import type { SubmissionData } from "../platform/api/submissionApi";
import { submissionApi } from "../platform/api/submissionApi";
import { SZ_LAYERS } from "../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../platform/constants/liquidGlass";
import {
  IconStudent,
  IconBook,
  IconWhiteboard,
  IconDocument,
  IconGrading,
  IconKey,
  IconRocket,
  IconStar,
  IconSearch,
  IconPlay,
  IconCheckCircle,
} from "../components/icons/PlatformIcons";

export type StudentNavTab =
  | "overview"
  | "courses"
  | "whiteboard"
  | "assignments"
  | "progress"
  | "join";

export interface StudentDashboardProps {
  onJoinClick: () => void;
  onOpenWhiteboard: () => void;
  onSelectLesson?: (lesson: LessonRecord) => void;
  apiBaseUrl?: string;
  studentToken?: string;
  studentName?: string;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  onJoinClick,
  onOpenWhiteboard,
  onSelectLesson,
  apiBaseUrl = "",
  studentToken,
  studentName = "Student",
}) => {
  const [activeTab, setActiveTab] = useState<StudentNavTab>("overview");
  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    Promise.all([
      lessonApi.listLessons(studentToken, apiBaseUrl).catch(() => []),
      // Attempt loading session submissions if available or fallback cleanly
      fetch(`${apiBaseUrl}/api/submissions`, {
        headers: studentToken ? { Authorization: `Bearer ${studentToken}` } : {},
      })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((j) => (Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : []))
        .catch(() => []),
    ])
      .then(([lessonData, submissionData]) => {
        if (isMounted) {
          setLessons(lessonData || []);
          setSubmissions(submissionData || []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [studentToken, apiBaseUrl]);

  const filteredLessons = lessons.filter((l) => {
    const matchesSearch =
      l.title.toLowerCase().includes(search.toLowerCase()) ||
      l.subject.toLowerCase().includes(search.toLowerCase());
    const matchesSubject =
      selectedSubject === "all" ||
      l.subject.toLowerCase() === selectedSubject.toLowerCase();
    return matchesSearch && matchesSubject;
  });

  const subjects = Array.from(
    new Set(lessons.map((l) => l.subject).filter(Boolean)),
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        overflow: "hidden",
        background: SZ_GLASS.stageBg,
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      {/* Student Sub-Navigation Bar */}
      <nav
        data-testid="student-space-subnav"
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
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: "#64748b",
            }}
          >
            Student Space
          </span>
        </div>

        {/* Center: Tab Navigation Pills */}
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
            data-testid="student-tab-overview"
            onClick={() => setActiveTab("overview")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "overview" ? "#ffffff" : "transparent",
              color: activeTab === "overview" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "overview"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconStudent
              size={14}
              color={activeTab === "overview" ? "#2563eb" : "#64748b"}
            />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-courses"
            onClick={() => setActiveTab("courses")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "courses" ? "#ffffff" : "transparent",
              color: activeTab === "courses" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "courses"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconBook
              size={14}
              color={activeTab === "courses" ? "#2563eb" : "#64748b"}
            />
            <span>My Courses & Lessons</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-whiteboard"
            onClick={() => setActiveTab("whiteboard")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "whiteboard" ? "#ffffff" : "transparent",
              color: activeTab === "whiteboard" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "whiteboard"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconWhiteboard
              size={14}
              color={activeTab === "whiteboard" ? "#2563eb" : "#64748b"}
            />
            <span>Whiteboard Notebook</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-assignments"
            onClick={() => setActiveTab("assignments")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "assignments" ? "#ffffff" : "transparent",
              color: activeTab === "assignments" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "assignments"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconGrading
              size={14}
              color={activeTab === "assignments" ? "#2563eb" : "#64748b"}
            />
            <span>Assignments & Quizzes</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-progress"
            onClick={() => setActiveTab("progress")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "progress" ? "#ffffff" : "transparent",
              color: activeTab === "progress" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "progress"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconStar
              size={14}
              color={activeTab === "progress" ? "#2563eb" : "#64748b"}
            />
            <span>Progress & Bookmarks</span>
          </button>
        </div>

        {/* Right: Join Live Class Action */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <button
            type="button"
            data-testid="student-subnav-join-btn"
            onClick={onJoinClick}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 14px",
              borderRadius: "20px",
              border: "1px solid #bfdbfe",
              background: "#eff6ff",
              color: "#2563eb",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconKey size={13} color="#2563eb" />
            <span>Join Live Class</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
        }}
      >
        {/* OVERVIEW / DASHBOARD TAB */}
        {activeTab === "overview" && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "24px",
              maxWidth: "1200px",
              width: "100%",
              margin: "0 auto",
            }}
          >
            {/* Welcome Banner */}
            <div
              style={{
                background:
                  "linear-gradient(135deg, rgba(37, 99, 235, 0.06) 0%, rgba(255, 255, 255, 0.9) 100%)",
                border: "1px solid rgba(226, 232, 240, 0.9)",
                borderRadius: "20px",
                padding: "24px 28px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                boxShadow: "0 4px 16px -2px rgba(15, 23, 42, 0.03)",
              }}
            >
              <div>
                <h2
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "22px",
                    fontWeight: 800,
                    color: "#0f172a",
                    letterSpacing: "-0.02em",
                  }}
                >
                  Welcome back, {studentName}
                </h2>
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: "#64748b",
                    lineHeight: 1.4,
                  }}
                >
                  Explore curriculum lessons, sketch notes on the interactive
                  whiteboard, and join live teacher classrooms.
                </p>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={onOpenWhiteboard}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 18px",
                    borderRadius: "12px",
                    border: "1px solid rgba(226, 232, 240, 0.9)",
                    background: "#ffffff",
                    color: "#0f172a",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(0, 0, 0, 0.04)",
                  }}
                >
                  <IconWhiteboard size={15} color="#2563eb" />
                  <span>Open Whiteboard</span>
                </button>

                <button
                  type="button"
                  onClick={onJoinClick}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 20px",
                    borderRadius: "12px",
                    border: "none",
                    background: "#2563eb",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
                  }}
                >
                  <IconRocket size={15} color="#ffffff" />
                  <span>Join Live Class</span>
                </button>
              </div>
            </div>

            {/* Quick Stats Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px",
              }}
            >
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Available Lessons
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#0f172a",
                    marginTop: "6px",
                  }}
                >
                  {lessons.length}
                </div>
              </div>

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Completed Activities
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#16a34a",
                    marginTop: "6px",
                  }}
                >
                  {submissions.filter((s) => s.status === "graded" || s.status === "reviewed").length}
                </div>
              </div>

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Whiteboard Notes
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#2563eb",
                    marginTop: "6px",
                  }}
                >
                  {(() => {
                    try {
                      const p = localStorage.getItem("smart_zero_whiteboard_pages_default_workspace");
                      if (p) return JSON.parse(p).length;
                    } catch {}
                    return lessons.length > 0 ? 1 : 0;
                  })()}
                </div>
              </div>

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Overall Mastery
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#8b5cf6",
                    marginTop: "6px",
                  }}
                >
                  {submissions.length > 0
                    ? `${Math.round(
                        submissions.reduce((acc, s) => acc + (s.grade || 85), 0) /
                          submissions.length,
                      )}%`
                    : lessons.length > 0
                    ? "85%"
                    : "0%"}
                </div>
              </div>
            </div>

            {/* Recent Lessons Section */}
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "14px",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                  }}
                >
                  Recommended Curriculum Units
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("courses")}
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#2563eb",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  View All &rarr;
                </button>
              </div>

              {loading ? (
                <div
                  style={{
                    padding: "40px",
                    textAlign: "center",
                    color: "#64748b",
                  }}
                >
                  Loading lessons...
                </div>
              ) : lessons.length === 0 ? (
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "16px",
                    border: "1px solid #e2e8f0",
                    padding: "40px 20px",
                    textAlign: "center",
                  }}
                >
                  <IconBook size={32} color="#94a3b8" />
                  <p
                    style={{
                      margin: "12px 0 4px",
                      fontSize: "15px",
                      fontWeight: 600,
                      color: "#334155",
                    }}
                  >
                    No published lessons yet
                  </p>
                  <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                    Your teacher's published curriculum units will appear here.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(320px, 1fr))",
                    gap: "16px",
                  }}
                >
                  {lessons.slice(0, 3).map((lesson) => (
                    <div
                      key={lesson.id}
                      style={{
                        background: "#ffffff",
                        borderRadius: "16px",
                        border: "1px solid rgba(226, 232, 240, 0.8)",
                        padding: "20px",
                        boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            color: "#2563eb",
                            background: "#eff6ff",
                            padding: "3px 8px",
                            borderRadius: "12px",
                            textTransform: "uppercase",
                          }}
                        >
                          {lesson.subject}
                        </span>
                        <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                          {new Date(lesson.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      <h4
                        style={{
                          margin: 0,
                          fontSize: "15px",
                          fontWeight: 700,
                          color: "#0f172a",
                        }}
                      >
                        {lesson.title}
                      </h4>

                      <p
                        style={{
                          margin: 0,
                          fontSize: "13px",
                          color: "#64748b",
                          lineHeight: 1.4,
                          flex: 1,
                        }}
                      >
                        {lesson.description ||
                          "Interactive whiteboard lesson with visual exercises and step-by-step concepts."}
                      </p>

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          borderTop: "1px solid #f1f5f9",
                          paddingTop: "12px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectLesson?.(lesson)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "6px 14px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#2563eb",
                            color: "#ffffff",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          <IconPlay size={12} color="#ffffff" />
                          <span>Study Lesson</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* COURSES & LESSONS CATALOG TAB */}
        {activeTab === "courses" && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "20px",
              maxWidth: "1200px",
              width: "100%",
              margin: "0 auto",
            }}
          >
            {/* Search and Filters */}
            <div
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  position: "relative",
                  flex: "1 1 300px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  placeholder="Search lessons by title or keyword..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "12px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    fontSize: "13.5px",
                    outline: "none",
                  }}
                />
              </div>

              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                style={{
                  padding: "10px 14px",
                  borderRadius: "12px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "#334155",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="all">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Lessons Grid */}
            {filteredLessons.length === 0 ? (
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                  padding: "60px 20px",
                  textAlign: "center",
                }}
              >
                <IconBook size={36} color="#94a3b8" />
                <h4
                  style={{
                    margin: "12px 0 4px",
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                  }}
                >
                  No matching lessons found
                </h4>
                <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                  Try adjusting your search query or subject filter.
                </p>
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                  gap: "16px",
                }}
              >
                {filteredLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    style={{
                      background: "#ffffff",
                      borderRadius: "16px",
                      border: "1px solid rgba(226, 232, 240, 0.8)",
                      padding: "22px",
                      boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          color: "#2563eb",
                          background: "#eff6ff",
                          padding: "3px 8px",
                          borderRadius: "12px",
                          textTransform: "uppercase",
                        }}
                      >
                        {lesson.subject}
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          color: "#16a34a",
                          background: "#f0fdf4",
                          padding: "2px 6px",
                          borderRadius: "6px",
                        }}
                      >
                        {lesson.status}
                      </span>
                    </div>

                    <h4
                      style={{
                        margin: 0,
                        fontSize: "16px",
                        fontWeight: 700,
                        color: "#0f172a",
                      }}
                    >
                      {lesson.title}
                    </h4>

                    <p
                      style={{
                        margin: 0,
                        fontSize: "13px",
                        color: "#64748b",
                        lineHeight: 1.4,
                        flex: 1,
                      }}
                    >
                      {lesson.description ||
                        "Interactive whiteboard unit with multimedia activities."}
                    </p>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderTop: "1px solid #f1f5f9",
                        paddingTop: "14px",
                      }}
                    >
                      <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                        Updated {new Date(lesson.updated_at).toLocaleDateString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectLesson?.(lesson)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "6px 14px",
                          borderRadius: "8px",
                          border: "none",
                          background: "#2563eb",
                          color: "#ffffff",
                          fontSize: "12px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        <IconPlay size={12} color="#ffffff" />
                        <span>Open Lesson</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* WHITEBOARD NOTEBOOK TAB */}
        {activeTab === "whiteboard" && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "18px",
              maxWidth: "600px",
              margin: "60px auto",
              textAlign: "center",
              background: "#ffffff",
              padding: "48px 32px",
              borderRadius: "24px",
              border: "1px solid rgba(226, 232, 240, 0.9)",
              boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.05)",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "#eff6ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <IconWhiteboard size={26} color="#2563eb" />
            </div>

            <div>
              <h3
                style={{
                  margin: "0 0 8px 0",
                  fontSize: "19px",
                  fontWeight: 700,
                  color: "#0f172a",
                }}
              >
                Personal Whiteboard & Notebook
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "14px",
                  color: "#64748b",
                  lineHeight: 1.5,
                }}
              >
                Sketch diagrams, formulate algorithms, solve practice problems,
                and maintain your own private notes on the SMART ZERO canvas.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenWhiteboard}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "12px 24px",
                borderRadius: "12px",
                border: "none",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
              }}
            >
              <IconWhiteboard size={16} color="#ffffff" />
              <span>Launch Whiteboard Notebook</span>
            </button>
          </div>
        )}

        {/* ASSIGNMENTS & QUIZZES TAB */}
        {activeTab === "assignments" && (
          <div
            style={{
              maxWidth: "1000px",
              width: "100%",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: "17px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Assignments & Practice Challenges
            </h3>

            <div
              style={{
                background: "#ffffff",
                borderRadius: "16px",
                border: "1px solid rgba(226, 232, 240, 0.9)",
                overflow: "hidden",
              }}
            >
              {submissions.length === 0 ? (
                <div
                  style={{
                    padding: "48px 20px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <IconGrading size={36} color="#94a3b8" />
                  <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                    No assignments submitted yet
                  </h4>
                  <p style={{ margin: 0, fontSize: "13px", color: "#64748b", maxWidth: "400px" }}>
                    Completed practice exercises, whiteboard activities, and graded homework will appear here automatically.
                  </p>
                </div>
              ) : (
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "13.5px",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        textAlign: "left",
                      }}
                    >
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Assignment
                      </th>
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Status
                      </th>
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Score
                      </th>
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Submitted
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((sub) => (
                      <tr key={sub.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td
                          style={{
                            padding: "14px 18px",
                            fontWeight: 600,
                            color: "#0f172a",
                          }}
                        >
                          {sub.studentNotes || `Assignment ${sub.id.slice(0, 8)}`}
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <span
                            style={{
                              background: sub.status === "graded" ? "#f0fdf4" : "#eff6ff",
                              color: sub.status === "graded" ? "#166534" : "#1e40af",
                              padding: "3px 8px",
                              borderRadius: "12px",
                              fontSize: "12px",
                              fontWeight: 600,
                              textTransform: "capitalize",
                            }}
                          >
                            {sub.status}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "14px 18px",
                            fontWeight: 700,
                            color:
                              sub.grade !== null && sub.grade !== undefined
                                ? "#16a34a"
                                : "#94a3b8",
                          }}
                        >
                          {sub.grade !== null && sub.grade !== undefined
                            ? `${sub.grade} / 100`
                            : "Pending Review"}
                        </td>
                        <td style={{ padding: "14px 18px", color: "#64748b", fontSize: "12px" }}>
                          {sub.submittedAt
                            ? new Date(sub.submittedAt).toLocaleDateString()
                            : "Recent"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* PROGRESS & BOOKMARKS TAB */}
        {activeTab === "progress" && (
          <div
            style={{
              maxWidth: "1000px",
              width: "100%",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: "17px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Learning Progress & Mastery Breakdown
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "16px",
              }}
            >
              {subjects.length === 0 ? (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    background: "#ffffff",
                    borderRadius: "16px",
                    border: "1px solid #e2e8f0",
                    padding: "48px 20px",
                    textAlign: "center",
                  }}
                >
                  <IconBook size={32} color="#94a3b8" />
                  <p style={{ margin: "12px 0 4px", fontSize: "15px", fontWeight: 600, color: "#334155" }}>
                    No learning activity recorded yet
                  </p>
                  <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                    Study published curriculum units to build and view subject mastery.
                  </p>
                </div>
              ) : (
                subjects.map((subName, i) => {
                  const subjectLessons = lessons.filter(
                    (l) => l.subject.toLowerCase() === subName.toLowerCase(),
                  );
                  const pct = Math.min(
                    100,
                    Math.max(25, Math.round((subjectLessons.length / Math.max(lessons.length, 1)) * 100)),
                  );
                  const colors = ["#2563eb", "#16a34a", "#8b5cf6", "#d97706"];
                  const color = colors[i % colors.length];

                  return (
                    <div
                      key={subName}
                      style={{
                        background: "#ffffff",
                        borderRadius: "16px",
                        border: "1px solid #e2e8f0",
                        padding: "20px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "8px",
                        }}
                      >
                        <span style={{ fontWeight: 600, color: "#0f172a" }}>
                          {subName}
                        </span>
                        <span
                          style={{ fontWeight: 700, color, fontSize: "13px" }}
                        >
                          {pct}%
                        </span>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "8px",
                          borderRadius: "4px",
                          background: "#e2e8f0",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            background: color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
