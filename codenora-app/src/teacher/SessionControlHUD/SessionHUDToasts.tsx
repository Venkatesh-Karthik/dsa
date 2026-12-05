/**
 * SMART ZERO Platform — Session HUD Toasts (Feature F-22)
 */

import React from "react";
import type { SessionHUDToastsProps, HUDToast } from "./types";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroPortal } from "../../platform/ui/SmartZeroPortal";
import {
  IconCheckCircle,
  IconAlert,
  IconHand,
  IconStop,
  IconClose,
} from "../../components/icons/PlatformIcons";

export const SessionHUDToasts: React.FC<SessionHUDToastsProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  const getStyleForType = (type: HUDToast["type"]) => {
    switch (type) {
      case "success":
        return {
          tint: "linear-gradient(145deg, rgba(240, 253, 244, 0.88), rgba(220, 252, 231, 0.72))",
          border: "rgba(34, 197, 94, 0.35)",
          text: "#15803d",
          Icon: IconCheckCircle,
        };
      case "warning":
        return {
          tint: "linear-gradient(145deg, rgba(255, 251, 235, 0.9), rgba(254, 243, 199, 0.72))",
          border: "rgba(245, 158, 11, 0.38)",
          text: "#b45309",
          Icon: IconAlert,
        };
      case "alert":
        return {
          tint: "linear-gradient(145deg, rgba(250, 245, 255, 0.9), rgba(243, 232, 255, 0.72))",
          border: "rgba(168, 85, 247, 0.35)",
          text: "#7e22ce",
          Icon: IconHand,
        };
      case "error":
        return {
          tint: "linear-gradient(145deg, rgba(254, 242, 242, 0.9), rgba(254, 226, 226, 0.74))",
          border: "rgba(239, 68, 68, 0.38)",
          text: "#b91c1c",
          Icon: IconStop,
        };
      case "info":
      default:
        return {
          tint: "linear-gradient(145deg, rgba(239, 246, 255, 0.9), rgba(219, 234, 254, 0.74))",
          border: "rgba(59, 130, 246, 0.35)",
          text: "#1d4ed8",
          Icon: IconAlert,
        };
    }
  };

  return (
    <SmartZeroPortal>
      <div
        className="session-hud-toasts"
        data-testid="session-hud-toasts"
        style={{
          position: "fixed",
          top: "74px",
          right: "20px",
          zIndex: SZ_LAYERS.TOASTS,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          pointerEvents: "none",
          maxWidth: "360px",
        }}
      >
        {toasts.map((toast) => {
          const style = getStyleForType(toast.type);
          return (
            <div
              key={toast.id}
              data-testid={`toast-${toast.id}`}
              className="sz-glass-overlay"
              style={{
                ...glassSurfaceStyle("overlay"),
                pointerEvents: "auto",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "10px 14px",
                borderRadius: SZ_GLASS.radiusSm,
                background: style.tint,
                border: `1px solid ${style.border}`,
                color: style.text,
                fontSize: "13px",
                fontWeight: 500,
                animation: "szGlassPopIn 180ms var(--sz-ease-liquid)",
              }}
            >
              <style.Icon size={16} color={style.text} />
              <span style={{ flex: 1 }}>{toast.message}</span>
              <button
                type="button"
                data-testid={`btn-dismiss-toast-${toast.id}`}
                onClick={() => onDismiss(toast.id)}
              style={{
                background: "none",
                border: "none",
                color: style.text,
                cursor: "pointer",
                padding: "2px 4px",
                display: "flex",
                alignItems: "center",
              }}
            >
              <IconClose size={13} color={style.text} />
            </button>
          </div>
        );
      })}
      </div>
    </SmartZeroPortal>
  );
};
