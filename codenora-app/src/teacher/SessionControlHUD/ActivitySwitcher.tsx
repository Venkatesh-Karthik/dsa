/**
 * SMART ZERO Platform — Active Activity Switcher (Feature F-22)
 */

import React, { useState, useRef } from "react";
import type { LessonActivityRecord } from "../../platform/api/lessonApi";
import type { ActivitySwitcherProps } from "./types";
import { GlassPopover } from "../../platform/ui/LiquidGlassPrimitives";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";

export const ActivitySwitcher: React.FC<ActivitySwitcherProps> = ({
  activities,
  activeActivityId,
  onSelectActivity,
  disabled = false,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  if (activities.length === 0) return null;

  const currentIndex = activities.findIndex((a) => a.id === activeActivityId);
  const activeActivity = currentIndex >= 0 ? activities[currentIndex] : activities[0];
  const activeNumber = currentIndex >= 0 ? currentIndex + 1 : 1;

  const handlePrev = () => {
    if (currentIndex > 0) {
      onSelectActivity(activities[currentIndex - 1]);
    }
  };

  const handleNext = () => {
    if (currentIndex < activities.length - 1) {
      onSelectActivity(activities[currentIndex + 1]);
    }
  };

  return (
    <div
      ref={switcherRef}
      className="activity-switcher sz-glass-control"
      data-testid="activity-switcher"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        position: "relative",
        borderRadius: "10px",
        padding: "2px",
      }}
    >
      <button
        type="button"
        data-testid="btn-prev-activity"
        aria-label="Previous Activity"
        disabled={disabled || currentIndex <= 0}
        onClick={handlePrev}
        style={{
          background: "none",
          border: "none",
          padding: "4px 8px",
          borderRadius: "4px",
          color: currentIndex <= 0 ? "#cbd5e1" : "#475569",
          cursor: currentIndex <= 0 || disabled ? "not-allowed" : "pointer",
          fontSize: "12px",
          fontWeight: 700,
        }}
      >
        ◀
      </button>

      <button
        type="button"
        data-testid="btn-activity-dropdown"
        aria-label="Activity Selector Dropdown"
        disabled={disabled}
        onClick={() => setIsMenuOpen(!isMenuOpen)}
        style={{
          background: "none",
          border: "none",
          padding: "4px 8px",
          fontSize: "13px",
          fontWeight: 600,
          color: "#0f172a",
          cursor: disabled ? "not-allowed" : "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
        }}
      >
        <span>
          Act {activeNumber}/{activities.length}: {activeActivity?.title || "Activity"}
        </span>
        <span style={{ fontSize: "10px", color: "#64748b" }}>▾</span>
      </button>

      <button
        type="button"
        data-testid="btn-next-activity"
        aria-label="Next Activity"
        disabled={disabled || currentIndex >= activities.length - 1}
        onClick={handleNext}
        style={{
          background: "none",
          border: "none",
          padding: "4px 8px",
          borderRadius: "4px",
          color: currentIndex >= activities.length - 1 ? "#cbd5e1" : "#475569",
          cursor: currentIndex >= activities.length - 1 || disabled ? "not-allowed" : "pointer",
          fontSize: "12px",
          fontWeight: 700,
        }}
      >
        ▶
      </button>

      {/* Dropdown Menu (Portaled above HUD & sidebars) */}
      <GlassPopover
        isOpen={isMenuOpen}
        anchorEl={switcherRef.current}
        preferredPlacement="bottom-start"
        width={256}
        estimatedHeight={240}
        onClose={() => setIsMenuOpen(false)}
      >
        <div
          data-testid="activity-switcher-menu"
          style={{
            padding: "6px",
            display: "flex",
            flexDirection: "column",
            gap: "3px",
          }}
        >
          {activities.map((act, idx) => {
            const isSelected = act.id === activeActivity?.id;
            return (
              <button
                key={act.id}
                type="button"
                data-testid={`activity-option-${act.id}`}
                onClick={() => {
                  setIsMenuOpen(false);
                  onSelectActivity(act);
                }}
                className={isSelected ? "sz-glass-interactive is-active" : "sz-glass-control"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  ...(isSelected
                    ? {}
                    : { background: "transparent", border: "1px solid transparent", boxShadow: "none" }),
                  color: isSelected ? SZ_GLASS.accent : SZ_GLASS.textSecondary,
                  fontSize: "12px",
                  fontWeight: isSelected ? 700 : 500,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span>
                  #{idx + 1}: {act.title}
                </span>
                <span style={{ fontSize: "11px", color: SZ_GLASS.textMuted }}>
                  {act.activity_type}
                </span>
              </button>
            );
          })}
        </div>
      </GlassPopover>
    </div>
  );
};
