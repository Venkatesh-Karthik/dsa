/**
 * SMART ZERO Platform — Lesson Catalog List (Feature F-21)
 */

import React, { useState } from "react";
import type { LessonListProps, LessonRecord, CreateLessonPayload } from "./types";
import {
  IconBook,
  IconPlus,
  IconEdit,
  IconRocket,
  IconTrash,
  IconClose,
  IconAlert,
  IconMoreVertical,
} from "../../components/icons/PlatformIcons";
import { SmartZeroModal } from "../../platform/ui/SmartZeroModal";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";

export const LessonList: React.FC<LessonListProps> = ({
  lessons,
  isLoading,
  error,
  onSelectLesson,
  onCreateLesson,
  onDeleteLesson,
  onLaunchSession,
  ownerDocument,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [openMenuLessonId, setOpenMenuLessonId] = useState<string | null>(null);

  // New lesson form state
  const [newTitle, setNewTitle] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filtered lessons
  const filteredLessons = lessons.filter((lesson) => {
    const matchesSearch =
      lesson.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lesson.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (lesson.description && lesson.description.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === "all" || lesson.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSubject.trim()) {
      setFormError("Both title and subject are required.");
      return;
    }

    try {
      setIsSubmitting(true);
      setFormError(null);
      const created = await onCreateLesson({
        title: newTitle.trim(),
        subject: newSubject.trim(),
        description: newDescription.trim() || undefined,
        status: "draft",
      });
      setIsCreateModalOpen(false);
      setNewTitle("");
      setNewSubject("");
      setNewDescription("");
      onSelectLesson(created.id);
    } catch (err: any) {
      setFormError(err.message || "Failed to create lesson.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="lesson-list-container"
      data-testid="lesson-list"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        padding: "24px 32px",
        background: SZ_GLASS.stageBg,
        overflowY: "auto",
        boxSizing: "border-box",
      }}
    >
      {/* Top Banner & Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "24px",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "24px", color: "#0f172a", fontWeight: 800, display: "flex", alignItems: "center", gap: "10px" }}>
            <IconBook size={24} color="#2563eb" />
            <span>Curriculum & Lesson Library</span>
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#64748b" }}>
            Design interactive whiteboard units, multi-modal activities, and starter templates.
          </p>
        </div>

        <button
          type="button"
          data-testid="btn-create-lesson"
          onClick={() => setIsCreateModalOpen(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 20px",
            borderRadius: "8px",
            background: "#2563eb",
            color: "#ffffff",
            border: "none",
            fontSize: "14px",
            fontWeight: 600,
            cursor: "pointer",
            boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
          }}
        >
          <IconPlus size={16} color="#ffffff" />
          <span>Create New Lesson</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "20px",
          flexWrap: "wrap",
        }}
      >
        <input
          type="text"
          data-testid="input-search-lessons"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by title, subject, or keywords..."
          className="sz-glass-input"
          style={{
            flex: 1,
            minWidth: "260px",
            padding: "10px 16px",
            borderRadius: "10px",
            fontSize: "14px",
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <label htmlFor="filter-lesson-status" style={{ fontSize: "13px", fontWeight: 600, color: "#64748b" }}>Status:</label>
          <select
            id="filter-lesson-status"
            data-testid="select-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sz-glass-input"
            style={{
              padding: "10px 14px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            <option value="all">All Statuses</option>
            <option value="draft">Drafts</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* User-friendly Error Banner */}
      {error && (
        <div
          data-testid="lesson-list-error"
          style={{
            padding: "12px 16px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            borderRadius: "10px",
            color: "#991b1b",
            marginBottom: "20px",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <IconAlert size={16} color="#dc2626" />
            <span>
              {error.toLowerCase().includes("401") || error.toLowerCase().includes("unauthorized")
                ? "Session authorization required. Please reconnect your teacher session to manage curriculum."
                : error.toLowerCase().includes("403") || error.toLowerCase().includes("forbidden")
                ? "You do not have permission to access or modify this curriculum."
                : error}
            </span>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <div data-testid="lesson-list-loading" style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
          Loading curriculum catalog...
        </div>
      ) : filteredLessons.length === 0 ? (
        <div
          data-testid="lesson-list-empty"
          className="sz-glass-floating"
          style={{
            padding: "60px 20px",
            textAlign: "center",
            borderRadius: "16px",
            border: "1px dashed var(--sz-glass-border-strong)",
            color: "#64748b",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "12px" }}>
            <IconBook size={40} color="#94a3b8" />
          </div>
          <div style={{ fontWeight: 600, fontSize: "16px", color: "#334155" }}>
            No lessons match your search criteria.
          </div>
          <div style={{ fontSize: "13px", marginTop: "4px" }}>
            Click "Create New Lesson" above to start authoring your curriculum.
          </div>
        </div>
      ) : (
        /* Lessons Grid */
        <div
          data-testid="lessons-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
            gap: "20px",
          }}
        >
          {filteredLessons.map((lesson) => (
            <div
              key={lesson.id}
              data-testid={`lesson-card-${lesson.id}`}
              className="sz-glass-interactive"
              style={{
                borderRadius: "16px",
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              {/* Card Header */}
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "8px" }}>
                <div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      color: "#2563eb",
                    }}
                  >
                    {lesson.subject}
                  </span>
                  <h3
                    style={{
                      margin: "4px 0 0",
                      fontSize: "16px",
                      fontWeight: 700,
                      color: "#0f172a",
                    }}
                  >
                    {lesson.title}
                  </h3>
                </div>

                <span
                  data-testid={`status-badge-${lesson.id}`}
                  style={{
                    padding: "3px 8px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    background:
                      lesson.status === "published"
                        ? "#dcfce7"
                        : lesson.status === "archived"
                        ? "#fef3c7"
                        : "#f1f5f9",
                    color:
                      lesson.status === "published"
                        ? "#15803d"
                        : lesson.status === "archived"
                        ? "#b45309"
                        : "#475569",
                  }}
                >
                  {lesson.status}
                </span>
              </div>

              {/* Description */}
              <p
                style={{
                  margin: 0,
                  fontSize: "13px",
                  color: "#64748b",
                  lineHeight: "1.4",
                  flex: 1,
                  display: "-webkit-box",
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {lesson.description || "No description provided."}
              </p>

              {/* Card Action Bar */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  paddingTop: "12px",
                  borderTop: "1px solid #f1f5f9",
                }}
              >
                <button
                  type="button"
                  data-testid={`btn-edit-lesson-${lesson.id}`}
                  onClick={() => onSelectLesson(lesson.id)}
                  className="sz-glass-button"
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "8px",
                    color: "#334155",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                  }}
                >
                  <IconEdit size={14} color="#334155" />
                  <span>Edit Curriculum</span>
                </button>

                {onLaunchSession && (
                  <button
                    type="button"
                    data-testid={`btn-launch-lesson-${lesson.id}`}
                    onClick={() => onLaunchSession(lesson.id)}
                    style={{
                      padding: "8px 14px",
                      borderRadius: "6px",
                      border: "none",
                      background: "#10b981",
                      color: "#ffffff",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <IconRocket size={14} color="#ffffff" />
                    <span>Launch</span>
                  </button>
                )}

                {/* Secondary Actions Three-Dot Menu */}
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    data-testid={`btn-lesson-menu-${lesson.id}`}
                    onClick={() =>
                      setOpenMenuLessonId((prev) => (prev === lesson.id ? null : lesson.id))
                    }
                    className="sz-glass-control"
                    style={{
                      padding: "8px",
                      borderRadius: "8px",
                      color: "#475569",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                    title="More actions"
                    aria-label="More actions"
                  >
                    <IconMoreVertical size={14} color="#475569" />
                  </button>

                  {openMenuLessonId === lesson.id && (
                    <div
                      data-testid={`lesson-menu-popover-${lesson.id}`}
                      className="sz-glass-overlay"
                      style={{
                        position: "absolute",
                        right: 0,
                        bottom: "calc(100% + 6px)",
                        minWidth: "150px",
                        borderRadius: "12px",
                        padding: "4px",
                        zIndex: SZ_LAYERS.POPOVERS,
                        display: "flex",
                        flexDirection: "column",
                        gap: "2px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuLessonId(null);
                          onSelectLesson(lesson.id);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "7px 10px",
                          fontSize: "12.5px",
                          fontWeight: 500,
                          color: "#334155",
                          background: "transparent",
                          border: "none",
                          borderRadius: "6px",
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                      >
                        <IconEdit size={13} color="#475569" />
                        <span>Open &amp; Edit</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`btn-delete-lesson-${lesson.id}`}
                        onClick={() => {
                          setOpenMenuLessonId(null);
                          onDeleteLesson(lesson.id);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "7px 10px",
                          fontSize: "12.5px",
                          fontWeight: 500,
                          color: "#dc2626",
                          background: "transparent",
                          border: "none",
                          borderRadius: "6px",
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                      >
                        <IconTrash size={13} color="#dc2626" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Lesson Modal (Shared Portal System) */}
      <SmartZeroModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Curriculum Lesson"
        subtitle="Design interactive whiteboard units, multi-modal activities, and starter templates."
        testId="modal-create-lesson"
        ownerDocument={ownerDocument}
        footer={
          <>
            <button
              type="button"
              data-testid="btn-cancel-create"
              onClick={() => setIsCreateModalOpen(false)}
              className="sz-glass-button"
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                color: "#475569",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="btn-submit-create"
              disabled={isSubmitting}
              onClick={handleCreateSubmit as any}
              style={{
                padding: "8px 20px",
                borderRadius: "8px",
                border: "none",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                cursor: isSubmitting ? "not-allowed" : "pointer",
                opacity: isSubmitting ? 0.7 : 1,
                boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
              }}
            >
              {isSubmitting ? "Creating..." : "Create Lesson"}
            </button>
          </>
        }
      >
        {formError && (
          <div
            data-testid="modal-form-error"
            style={{
              padding: "10px 14px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "8px",
              color: "#991b1b",
              fontSize: "13px",
              marginBottom: "16px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <IconAlert size={15} color="#dc2626" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleCreateSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label
              htmlFor="create-lesson-title"
              style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}
            >
              Lesson Title *
            </label>
            <input
              id="create-lesson-title"
              type="text"
              data-testid="input-new-lesson-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Introduction to Binary Search Trees"
              required
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13.5px",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
          </div>

          <div>
            <label
              htmlFor="create-lesson-subject"
              style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}
            >
              Subject / Domain *
            </label>
            <input
              id="create-lesson-subject"
              type="text"
              data-testid="input-new-lesson-subject"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="e.g. Computer Science, Geometry, Physics"
              required
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13.5px",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
          </div>

          <div>
            <label
              htmlFor="create-lesson-description"
              style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}
            >
              Description (Optional)
            </label>
            <textarea
              id="create-lesson-description"
              data-testid="input-new-lesson-desc"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Summary of learning objectives and key concepts..."
              rows={3}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                fontFamily: "inherit",
                boxSizing: "border-box",
                outline: "none",
                resize: "vertical",
              }}
            />
          </div>
        </form>
      </SmartZeroModal>
    </div>
  );
};
