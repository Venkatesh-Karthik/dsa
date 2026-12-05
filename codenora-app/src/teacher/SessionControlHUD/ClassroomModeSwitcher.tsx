/**
 * SMART ZERO Platform — Classroom Mode Switcher (Feature F-22)
 */

import React from "react";
import type { ClassroomMode } from "../../../../server/types/ws";
import type { ClassroomModeSwitcherProps } from "./types";
import {
  IconLecture,
  IconCollaborative,
  IconIndependent,
  IconReview,
} from "../../components/icons/PlatformIcons";

const MODES: Array<{
  mode: ClassroomMode;
  label: string;
  icon: React.FC<{ size?: number; color?: string }>;
  color: string;
  tooltip: string;
}> = [
  {
    mode: "lecture",
    label: "Lecture",
    icon: IconLecture,
    color: "#4f46e5",
    tooltip: "Teacher broadcast; student input locked; guided viewport follow",
  },
  {
    mode: "collaborative",
    label: "Collaborative",
    icon: IconCollaborative,
    color: "#10b981",
    tooltip: "Shared drawing on the master whiteboard; all peers collaborate",
  },
  {
    mode: "independent",
    label: "Independent",
    icon: IconIndependent,
    color: "#d97706",
    tooltip: "Individual student workspaces; private progress monitored in real time",
  },
  {
    mode: "review",
    label: "Review",
    icon: IconReview,
    color: "#7c3aed",
    tooltip: "Classroom showcase & spotlight; student drawing locked",
  },
];

export const ClassroomModeSwitcher: React.FC<ClassroomModeSwitcherProps> = ({
  currentMode,
  onModeChange,
  disabled = false,
}) => {
  return (
    <div
      className="classroom-mode-switcher"
      data-testid="classroom-mode-switcher"
      role="radiogroup"
      aria-label="Classroom Mode Selector"
      style={{
        display: "inline-flex",
        alignItems: "center",
        background: "#f1f5f9",
        padding: "3px",
        borderRadius: "8px",
        border: "1px solid #cbd5e1",
        gap: "2px",
      }}
    >
      {MODES.map((item) => {
        const isActive = currentMode === item.mode;
        return (
          <button
            key={item.mode}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={`${item.label} Mode`}
            data-testid={`mode-btn-${item.mode}`}
            title={item.tooltip}
            disabled={disabled}
            onClick={() => onModeChange(item.mode)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 12px",
              borderRadius: "6px",
              border: "none",
              background: isActive ? item.color : "transparent",
              color: isActive ? "#ffffff" : "#475569",
              fontSize: "13px",
              fontWeight: isActive ? 700 : 500,
              cursor: disabled ? "not-allowed" : "pointer",
              transition: "all 0.15s ease",
              boxShadow: isActive ? "0 1px 3px rgba(0, 0, 0, 0.15)" : "none",
              opacity: disabled ? 0.6 : 1,
            }}
          >
            <item.icon size={15} color={isActive ? "#ffffff" : item.color} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
