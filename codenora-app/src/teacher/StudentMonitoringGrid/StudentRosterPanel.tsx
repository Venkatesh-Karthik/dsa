/**
 * SMART ZERO Platform — Student Roster & Moderation Panel (Feature F-23)
 */

import React from "react";
import type { StudentRosterPanelProps } from "./types";
import {
  IconUsers,
  IconHand,
  IconEdit,
  IconLock,
  IconUnlock,
  IconClose,
} from "../../components/icons/PlatformIcons";

export const StudentRosterPanel: React.FC<StudentRosterPanelProps> = ({
  students,
  onToggleDraw,
  onToggleLock,
  onLowerHand,
  onSelectStudent,
  onEjectStudent,
  ownerDocument,
}) => {
  return (
    <div
      className="student-roster-panel sz-glass-elevated"
      data-testid="student-roster-panel"
      style={{
        width: "300px",
        minWidth: "260px",
        height: "100%",
        borderRight: "1px solid var(--sz-glass-border-subtle)",
        borderRadius: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Panel Header */}
      <div
        style={{
          padding: "16px",
          borderBottom: "1px solid #e2e8f0",
          background: "#f8fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <span style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a", display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <IconUsers size={16} color="#475569" />
          <span>Classroom Roster</span>
        </span>
        <span
          style={{
            fontSize: "12px",
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: "999px",
            background: "#eff6ff",
            color: "#1d4ed8",
          }}
        >
          {students.filter((s) => s.isOnline).length} / {students.length} Online
        </span>
      </div>

      {/* Roster Scroll List */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "12px",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {students.length === 0 ? (
          <div
            style={{
              padding: "24px 12px",
              textAlign: "center",
              fontSize: "13px",
              color: "#94a3b8",
            }}
          >
            No students registered in this session yet.
          </div>
        ) : (
          students.map((student) => (
            <div
              key={student.userId}
              data-testid={`roster-item-${student.userId}`}
              onClick={() => onSelectStudent(student)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 10px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                cursor: "pointer",
                gap: "8px",
              }}
            >
              {/* Liveness dot & Name */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px", overflow: "hidden", flex: 1 }}>
                <div
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: student.isOnline ? "#10b981" : "#cbd5e1",
                    flexShrink: 0,
                  }}
                />
                <div style={{ overflow: "hidden" }}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: "#1e293b",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {student.displayName}
                  </div>
                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                    {student.elementCount} elements
                  </div>
                </div>
              </div>

              {/* Moderation Action Buttons */}
              <div
                style={{ display: "flex", alignItems: "center", gap: "4px" }}
                onClick={(e) => e.stopPropagation()}
              >
                {student.handRaised && (
                  <button
                    type="button"
                    title="Lower Student Hand"
                    data-testid={`btn-lower-hand-${student.userId}`}
                    onClick={() => onLowerHand(student.userId)}
                    style={{
                      background: "#fef3c7",
                      border: "1px solid #fde68a",
                      borderRadius: "4px",
                      padding: "4px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <IconHand size={13} color="#b45309" />
                  </button>
                )}

                <button
                  type="button"
                  title={student.canDraw ? "Disable Drawing" : "Enable Drawing"}
                  data-testid={`btn-toggle-draw-${student.userId}`}
                  onClick={() => onToggleDraw(student.userId, student.canDraw)}
                  style={{
                    background: student.canDraw ? "#dcfce7" : "#fee2e2",
                    border: student.canDraw ? "1px solid #bbf7d0" : "1px solid #fecaca",
                    borderRadius: "4px",
                    padding: "4px 6px",
                    cursor: "pointer",
                    color: student.canDraw ? "#15803d" : "#b91c1c",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <IconEdit size={13} color={student.canDraw ? "#15803d" : "#b91c1c"} />
                </button>

                <button
                  type="button"
                  title={student.isLocked ? "Unlock Canvas" : "Lock Canvas"}
                  data-testid={`btn-toggle-lock-${student.userId}`}
                  onClick={() => onToggleLock(student.userId, student.isLocked)}
                  style={{
                    background: student.isLocked ? "#fee2e2" : "#f1f5f9",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    padding: "4px 6px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  {student.isLocked ? (
                    <IconLock size={13} color="#b91c1c" />
                  ) : (
                    <IconUnlock size={13} color="#475569" />
                  )}
                </button>

                {onEjectStudent && (
                  <button
                    type="button"
                    title="Eject Student from Room"
                    data-testid={`btn-eject-${student.userId}`}
                    onClick={() => onEjectStudent(student.userId)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#94a3b8",
                      cursor: "pointer",
                      padding: "4px",
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <IconClose size={13} color="#94a3b8" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
