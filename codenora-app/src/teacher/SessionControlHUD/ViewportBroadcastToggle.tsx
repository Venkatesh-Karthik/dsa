/**
 * SMART ZERO Platform — Viewport Broadcast Toggle (Feature F-22)
 */

import React from "react";
import type { ViewportBroadcastToggleProps } from "./types";
import { IconBroadcast, IconVideo } from "../../components/icons/PlatformIcons";

export const ViewportBroadcastToggle: React.FC<ViewportBroadcastToggleProps> = ({
  isBroadcasting,
  onToggleBroadcast,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      data-testid="btn-toggle-viewport-broadcast"
      aria-label={isBroadcasting ? "Stop Viewport Broadcasting" : "Broadcast Teacher Viewport to All Students"}
      title={
        isBroadcasting
          ? "Broadcasting camera coordinates to students (50ms interval). Click to stop."
          : "Guide students: lock student camera to teacher zoom and pan."
      }
      disabled={disabled}
      onClick={onToggleBroadcast}
      className="sz-glass-control"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "6px 12px",
        borderRadius: "10px",
        border: isBroadcasting ? "1px solid rgba(59, 130, 246, 0.55)" : undefined,
        background: isBroadcasting ? "rgba(239, 246, 255, 0.78)" : undefined,
        color: isBroadcasting ? "#1d4ed8" : "#475569",
        fontSize: "13px",
        fontWeight: isBroadcasting ? 700 : 500,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all 0.15s ease",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {isBroadcasting ? (
        <IconBroadcast size={15} color="#1d4ed8" />
      ) : (
        <IconVideo size={15} color="#475569" />
      )}
      <span>{isBroadcasting ? "Broadcasting Viewport" : "Sync Viewport"}</span>
    </button>
  );
};
