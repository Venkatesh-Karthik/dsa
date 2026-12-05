/**
 * SMART ZERO Platform — Submission Queue Sidebar (Feature F-24)
 */

import React, { useState, useMemo } from "react";
import type { SubmissionListSidebarProps, SubmissionReviewItem } from "./types";
import { IconInbox } from "../../components/icons/PlatformIcons";

export const SubmissionListSidebar: React.FC<SubmissionListSidebarProps> = ({
  submissions,
  selectedSubmissionId,
  onSelectSubmission,
  activityFilter = "all",
  onActivityFilterChange,
  activitiesList = [],
  ownerDocument,
}) => {
  const [statusFilter, setStatusFilter] = useState<"all" | "submitted" | "graded">("all");
  const [searchName, setSearchName] = useState("");

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      const matchesActivity = activityFilter === "all" || sub.activityId === activityFilter;
      const matchesStatus = statusFilter === "all" || sub.status === statusFilter;
      const matchesName = sub.studentName.toLowerCase().includes(searchName.toLowerCase());
      return matchesActivity && matchesStatus && matchesName;
    });
  }, [submissions, activityFilter, statusFilter, searchName]);

  const needsGradingCount = submissions.filter((s) => s.status === "submitted").length;
  const gradedCount = submissions.filter((s) => s.status === "graded").length;

  return (
    <div
      className="submission-list-sidebar sz-glass-elevated"
      data-testid="submission-list-sidebar"
      style={{
        width: "280px",
        minWidth: "240px",
        height: "100%",
        borderRight: "1px solid var(--sz-glass-border-subtle)",
        borderRadius: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Sidebar Header */}
      <div
        className="sz-glass-primary"
        style={{
          padding: "16px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontWeight: 800, fontSize: "14px", color: "#0f172a", display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <IconInbox size={16} color="#2563eb" />
            <span>Submission Queue</span>
          </span>
          <span
            data-testid="queue-count-badge"
            style={{
              fontSize: "11px",
              fontWeight: 700,
              padding: "2px 6px",
              borderRadius: "999px",
              background: "#eff6ff",
              color: "#1d4ed8",
            }}
          >
            {needsGradingCount} pending
          </span>
        </div>

        {/* Activity Filter Dropdown (if multiple activities exist) */}
        {activitiesList.length > 0 && onActivityFilterChange && (
          <select
            data-testid="select-submission-activity-filter"
            value={activityFilter}
            onChange={(e) => onActivityFilterChange(e.target.value)}
            style={{
              padding: "6px 8px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              fontSize: "12px",
              background: "#ffffff",
              width: "100%",
            }}
          >
            <option value="all">All Activities</option>
            {activitiesList.map((act) => (
              <option key={act.id} value={act.id}>
                {act.title}
              </option>
            ))}
          </select>
        )}

        {/* Status Filter Pills */}
        <div style={{ display: "flex", gap: "4px" }}>
          <button
            type="button"
            data-testid="filter-status-all"
            onClick={() => setStatusFilter("all")}
            style={{
              flex: 1,
              padding: "4px 0",
              borderRadius: "4px",
              border: "1px solid #cbd5e1",
              background: statusFilter === "all" ? "#2563eb" : "#ffffff",
              color: statusFilter === "all" ? "#ffffff" : "#475569",
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            All ({submissions.length})
          </button>

          <button
            type="button"
            data-testid="filter-status-pending"
            onClick={() => setStatusFilter("submitted")}
            style={{
              flex: 1,
              padding: "4px 0",
              borderRadius: "4px",
              border: "1px solid #fde68a",
              background: statusFilter === "submitted" ? "#d97706" : "#fffbeb",
              color: statusFilter === "submitted" ? "#ffffff" : "#b45309",
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Needs Review ({needsGradingCount})
          </button>

          <button
            type="button"
            data-testid="filter-status-graded"
            onClick={() => setStatusFilter("graded")}
            style={{
              flex: 1,
              padding: "4px 0",
              borderRadius: "4px",
              border: "1px solid #bbf7d0",
              background: statusFilter === "graded" ? "#16a34a" : "#f0fdf4",
              color: statusFilter === "graded" ? "#ffffff" : "#15803d",
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Graded ({gradedCount})
          </button>
        </div>

        {/* Student Name Search */}
        <input
          type="text"
          data-testid="input-filter-student-name"
          value={searchName}
          onChange={(e) => setSearchName(e.target.value)}
          placeholder="Filter by student name..."
          style={{
            padding: "6px 10px",
            borderRadius: "6px",
            border: "1px solid #cbd5e1",
            fontSize: "12px",
            width: "100%",
            boxSizing: "border-box",
          }}
        />
      </div>

      {/* Submissions List */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "10px",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {filteredSubmissions.length === 0 ? (
          <div
            style={{
              padding: "32px 12px",
              textAlign: "center",
              fontSize: "12px",
              color: "#94a3b8",
            }}
          >
            No submissions in this queue.
          </div>
        ) : (
          filteredSubmissions.map((sub) => {
            const isSelected = sub.id === selectedSubmissionId;
            const isGraded = sub.status === "graded";

            return (
              <div
                key={sub.id}
                data-testid={`submission-card-${sub.id}`}
                onClick={() => onSelectSubmission(sub.id)}
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: isSelected ? "2px solid #2563eb" : "1px solid #e2e8f0",
                  background: isSelected ? "#eff6ff" : "#ffffff",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  boxShadow: isSelected ? "0 2px 4px rgba(37, 99, 235, 0.15)" : "none",
                  transition: "all 0.15s ease",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontWeight: 700, fontSize: "13px", color: isSelected ? "#1e40af" : "#1e293b" }}>
                    {sub.studentName}
                  </span>

                  <span
                    data-testid={`badge-status-${sub.id}`}
                    style={{
                      fontSize: "10px",
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: "4px",
                      background: isGraded ? "#dcfce7" : "#fef3c7",
                      color: isGraded ? "#15803d" : "#b45309",
                    }}
                  >
                    {isGraded ? `${sub.grade} pts` : "Needs Review"}
                  </span>
                </div>

                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  {sub.activityTitle ? `${sub.activityTitle} • ` : ""}
                  {sub.contentElements?.length || 0} objects
                </div>

                {sub.studentNotes && (
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#475569",
                      fontStyle: "italic",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    "{sub.studentNotes}"
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
