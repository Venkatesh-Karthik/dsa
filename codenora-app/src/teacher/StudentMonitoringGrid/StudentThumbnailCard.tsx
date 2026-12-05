/**
 * SMART ZERO Platform — Live Student Thumbnail Card (Feature F-23)
 */

import React from "react";
import { StudentThumbnailRenderer } from "./StudentThumbnailRenderer";
import type { StudentThumbnailCardProps } from "./types";
import {
  IconEdit,
  IconClock,
  IconCheckCircle,
  IconHand,
  IconLock,
  IconSearch,
  IconStar,
  IconGrading,
} from "../../components/icons/PlatformIcons";

export const StudentThumbnailCard: React.FC<StudentThumbnailCardProps> = ({
  student,
  isSpotlighted = false,
  onSpotlight,
  onInspect,
  onOpenGrading,
  ownerDocument,
}) => {
  const getStatusBadge = () => {
    switch (student.participationStatus) {
      case "drawing":
        return { label: "Drawing", bg: "#dcfce7", color: "#15803d", Icon: IconEdit };
      case "idle":
        return { label: "Idle", bg: "#fef3c7", color: "#b45309", Icon: IconClock };
      case "submitted":
        return {
          label: student.score !== undefined ? `Graded (${student.score} pts)` : "Submitted",
          bg: "#eff6ff",
          color: "#1d4ed8",
          Icon: IconCheckCircle,
        };
      case "hand_raised":
        return { label: "Hand Raised", bg: "#fae8ff", color: "#86198f", Icon: IconHand };
      case "offline":
      default:
        return { label: "Offline", bg: "#f1f5f9", color: "#64748b", Icon: null };
    }
  };

  const status = getStatusBadge();

  return (
    <div
      className="student-thumbnail-card sz-glass-interactive"
      data-testid={`student-thumbnail-card-${student.userId}`}
      style={{
        borderRadius: "14px",
        border: isSpotlighted ? "2px solid rgba(139, 92, 246, 0.85)" : undefined,
        boxShadow: isSpotlighted ? "0 0 16px rgba(139, 92, 246, 0.32)" : undefined,
        padding: "12px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        position: "relative",
        transition: "all 0.15s ease",
      }}
    >
      {/* Card Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", overflow: "hidden" }}>
          {/* Avatar Dot */}
          <div
            style={{
              width: "28px",
              height: "28px",
              borderRadius: "50%",
              background: student.isOnline ? "#3b82f6" : "#94a3b8",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "12px",
              flexShrink: 0,
            }}
          >
            {student.displayName.charAt(0).toUpperCase()}
          </div>

          <div style={{ overflow: "hidden" }}>
            <div
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "#0f172a",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {student.displayName}
              {student.isGuest && (
                <span style={{ fontSize: "10px", color: "#64748b", marginLeft: "4px" }}>(Guest)</span>
              )}
            </div>
            <div style={{ fontSize: "11px", color: "#64748b" }}>
              {student.elementCount} {student.elementCount === 1 ? "element" : "elements"}
            </div>
          </div>
        </div>

        {/* Status Pill */}
        <span
          data-testid={`student-status-${student.userId}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "3px 8px",
            borderRadius: "999px",
            fontSize: "11px",
            fontWeight: 700,
            background: status.bg,
            color: status.color,
            whiteSpace: "nowrap",
          }}
        >
          {status.Icon && <status.Icon size={11} color={status.color} />}
          <span>{status.label}</span>
        </span>
      </div>

      {/* Live Canvas Window */}
      <div style={{ position: "relative" }}>
        <StudentThumbnailRenderer
          elements={student.elements}
          height={140}
          ownerDocument={ownerDocument}
        />

        {/* Locked Overlay */}
        {student.isLocked && (
          <div
            data-testid={`locked-overlay-${student.userId}`}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(15, 23, 42, 0.4)",
              borderRadius: "6px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              color: "#ffffff",
              fontSize: "12px",
              fontWeight: 700,
              backdropFilter: "blur(1px)",
            }}
          >
            <IconLock size={13} color="#ffffff" />
            <span>Canvas Locked</span>
          </div>
        )}

        {/* Hand Raised Floating Badge */}
        {student.handRaised && (
          <div
            data-testid={`hand-raised-badge-${student.userId}`}
            style={{
              position: "absolute",
              top: "6px",
              right: "6px",
              background: "#fae8ff",
              border: "1px solid #e9d5ff",
              color: "#7e22ce",
              fontSize: "11px",
              fontWeight: 700,
              padding: "2px 6px",
              borderRadius: "4px",
              boxShadow: "0 2px 4px rgba(0, 0, 0, 0.1)",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <IconHand size={11} color="#7e22ce" />
            <span>Needs Help</span>
          </div>
        )}
      </div>

      {/* Card Action Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          paddingTop: "6px",
          borderTop: "1px solid #f1f5f9",
        }}
      >
        <button
          type="button"
          data-testid={`btn-inspect-${student.userId}`}
          onClick={() => onInspect(student)}
          style={{
            flex: 1,
            padding: "6px 8px",
            borderRadius: "6px",
            border: "1px solid #e2e8f0",
            background: "#f8fafc",
            color: "#334155",
            fontSize: "12px",
            fontWeight: 600,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "4px",
          }}
        >
          <IconSearch size={12} color="#334155" />
          <span>Inspect</span>
        </button>

        <button
          type="button"
          data-testid={`btn-spotlight-${student.userId}`}
          onClick={() => onSpotlight(student)}
          style={{
            padding: "6px 10px",
            borderRadius: "6px",
            border: "1px solid #ddd6fe",
            background: "#f5f3ff",
            color: "#6d28d9",
            fontSize: "12px",
            fontWeight: 600,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <IconStar size={12} color="#6d28d9" />
          <span>Spotlight</span>
        </button>

        {student.submissionId && onOpenGrading && (
          <button
            type="button"
            data-testid={`btn-grade-${student.userId}`}
            onClick={() => onOpenGrading(student.submissionId!)}
            style={{
              padding: "6px 10px",
              borderRadius: "6px",
              border: "1px solid #bfdbfe",
              background: "#eff6ff",
              color: "#1d4ed8",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <IconGrading size={12} color="#1d4ed8" />
            <span>Grade</span>
          </button>
        )}
      </div>
    </div>
  );
};
