/**
 * SMART ZERO Platform — Activity Sequence List (Feature F-21)
 */

import React, { useState } from "react";
import { PedagogicalTypeIcon } from "./PedagogicalTypeIcon";
import { IconDocument } from "../../components/icons/PlatformIcons";
import { GlassPopover } from "../../platform/ui/LiquidGlassPrimitives";
import {
  PEDAGOGICAL_TYPE_DETAILS,
  toPedagogicalType,
} from "./types";
import type {
  ActivitySequenceListProps,
  LessonActivityRecord,
  PedagogicalActivityType,
} from "./types";

export const ActivitySequenceList: React.FC<ActivitySequenceListProps> = ({
  activities,
  activeActivityId,
  onSelectActivity,
  onAddActivity,
  onReorderActivities,
  onDeleteActivity,
  ownerDocument,
}) => {
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [addBtnEl, setAddBtnEl] = useState<HTMLButtonElement | null>(null);

  // Move slide up
  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    const reordered = [...activities];
    const temp = reordered[index - 1];
    reordered[index - 1] = reordered[index];
    reordered[index] = temp;
    // Update order_index property
    const normalized = reordered.map((act, i) => ({ ...act, order_index: i }));
    onReorderActivities(normalized);
  };

  // Move slide down
  const handleMoveDown = (index: number) => {
    if (index >= activities.length - 1) return;
    const reordered = [...activities];
    const temp = reordered[index + 1];
    reordered[index + 1] = reordered[index];
    reordered[index] = temp;
    const normalized = reordered.map((act, i) => ({ ...act, order_index: i }));
    onReorderActivities(normalized);
  };

  return (
    <div
      className="activity-sequence-list sz-glass-elevated"
      data-testid="activity-sequence-list"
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
        style={{
          padding: "16px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <IconDocument size={15} color="#2563eb" />
          <span style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
            Activity Sequence
          </span>
          <span style={{ fontSize: "12px", color: "#64748b" }}>
            ({activities.length})
          </span>
        </div>

        <div style={{ position: "relative" }}>
          <button
            ref={setAddBtnEl}
            type="button"
            data-testid="btn-add-activity-dropdown"
            onClick={() => setIsAddMenuOpen(!isAddMenuOpen)}
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              border: "1px solid rgba(59, 130, 246, 0.35)",
              background: "rgba(239, 246, 255, 0.72)",
              color: "#1d4ed8",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            + Add Slide ▾
          </button>

          <GlassPopover
            isOpen={isAddMenuOpen}
            anchorEl={addBtnEl}
            preferredPlacement="bottom-end"
            width={220}
            estimatedHeight={280}
            layer="POPOVERS"
            ownerDocument={ownerDocument}
            onClose={() => setIsAddMenuOpen(false)}
            style={{ padding: "6px" }}
          >
            <div
              data-testid="add-activity-menu"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
              }}
            >
              {(Object.keys(PEDAGOGICAL_TYPE_DETAILS) as PedagogicalActivityType[]).map((type) => {
                const details = PEDAGOGICAL_TYPE_DETAILS[type];
                return (
                  <button
                    key={type}
                    type="button"
                    data-testid={`btn-add-type-${type}`}
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      onAddActivity(type);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "none",
                      background: "none",
                      textAlign: "left",
                      fontSize: "12px",
                      fontWeight: 500,
                      color: "#334155",
                      cursor: "pointer",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(15, 23, 42, 0.06)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    <PedagogicalTypeIcon type={type} size={16} color="#2563eb" />
                    <div>
                      <div style={{ fontWeight: 600 }}>{details.label}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </GlassPopover>
        </div>
      </div>

      {/* Activities Scroll List */}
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
        {activities.length === 0 ? (
          <div
            style={{
              padding: "24px 16px",
              textAlign: "center",
              fontSize: "12px",
              color: "#64748b",
            }}
          >
            No activities yet. Click "+ Add Slide" to create your first activity.
          </div>
        ) : (
          activities.map((activity, index) => {
            const isSelected = activity.id === activeActivityId;
            const pedType = toPedagogicalType(activity.activity_type, activity.instructions);
            const typeInfo = PEDAGOGICAL_TYPE_DETAILS[pedType];

            return (
              <div
                key={activity.id}
                data-testid={`activity-slide-${activity.id}`}
                onClick={() => onSelectActivity(activity.id)}
                className={isSelected ? "sz-glass-interactive" : "sz-glass-control"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: isSelected ? "1.5px solid rgba(59, 130, 246, 0.72)" : undefined,
                  background: isSelected ? "rgba(239, 246, 255, 0.78)" : undefined,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  boxShadow: isSelected ? "0 4px 12px rgba(59, 130, 246, 0.16)" : undefined,
                }}
              >
                {/* Slide Number */}
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    color: isSelected ? "#1d4ed8" : "#94a3b8",
                    width: "18px",
                  }}
                >
                  {index + 1}
                </span>

                {/* Type Icon */}
                <PedagogicalTypeIcon type={pedType} size={16} color={isSelected ? "#1d4ed8" : "#64748b"} />

                {/* Title */}
                <div style={{ flex: 1, overflow: "hidden" }}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: isSelected ? "#1e40af" : "#1e293b",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {activity.title}
                  </div>
                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                    {typeInfo?.label || activity.activity_type}
                  </div>
                </div>

                {/* Reorder Buttons */}
                <div
                  style={{ display: "flex", flexDirection: "column", gap: "2px" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label={`Move Slide ${index + 1} Up`}
                    data-testid={`btn-move-up-${activity.id}`}
                    disabled={index === 0}
                    onClick={() => handleMoveUp(index)}
                    style={{
                      background: "none",
                      border: "none",
                      fontSize: "10px",
                      cursor: index === 0 ? "default" : "pointer",
                      opacity: index === 0 ? 0.3 : 0.8,
                      padding: "2px",
                      color: "#475569",
                    }}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    aria-label={`Move Slide ${index + 1} Down`}
                    data-testid={`btn-move-down-${activity.id}`}
                    disabled={index === activities.length - 1}
                    onClick={() => handleMoveDown(index)}
                    style={{
                      background: "none",
                      border: "none",
                      fontSize: "10px",
                      cursor: index === activities.length - 1 ? "default" : "pointer",
                      opacity: index === activities.length - 1 ? 0.3 : 0.8,
                      padding: "2px",
                      color: "#475569",
                    }}
                  >
                    ▼
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
