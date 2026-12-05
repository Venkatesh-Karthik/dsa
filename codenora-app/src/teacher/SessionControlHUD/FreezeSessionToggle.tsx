/**
 * SMART ZERO Platform — Emergency Freeze / "Pause All" Toggle (Feature F-22)
 */

import React from "react";
import type { FreezeSessionToggleProps } from "./types";
import { IconPlay, IconStop } from "../../components/icons/PlatformIcons";

export const FreezeSessionToggle: React.FC<FreezeSessionToggleProps> = ({
  isPaused,
  onTogglePause,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      data-testid="btn-freeze-session"
      aria-label={isPaused ? "Resume Classroom" : "Pause All Student Activity"}
      title={
        isPaused
          ? "Classroom is currently paused. Click to resume student drawing."
          : "Emergency freeze: Halt all student drawing immediately."
      }
      disabled={disabled}
      onClick={onTogglePause}
      className={!isPaused ? "sz-glass-control" : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "6px 14px",
        borderRadius: "10px",
        border: isPaused ? "1px solid #dc2626" : undefined,
        background: isPaused ? "#ef4444" : undefined,
        color: isPaused ? "#ffffff" : "#b91c1c",
        fontSize: "13px",
        fontWeight: 700,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all 0.15s ease",
        boxShadow: isPaused ? "0 0 12px rgba(239, 68, 68, 0.45)" : undefined,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {isPaused ? <IconPlay size={14} color="#ffffff" /> : <IconStop size={14} color="#b91c1c" />}
      <span>{isPaused ? "Resume Class" : "Pause All"}</span>
    </button>
  );
};
