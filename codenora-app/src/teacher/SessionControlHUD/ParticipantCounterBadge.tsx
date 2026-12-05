/**
 * SMART ZERO Platform — Participant Counter & Telemetry Badge (Feature F-22)
 */

import React, { useState, useRef } from "react";
import type { ParticipantCounterBadgeProps } from "./types";
import { IconHand } from "../../components/icons/PlatformIcons";
import { GlassPopover } from "../../platform/ui/LiquidGlassPrimitives";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";

export const ParticipantCounterBadge: React.FC<ParticipantCounterBadgeProps> = ({
  connectedCount,
  handRaisedCount = 0,
  participants = [],
  onOpenRoster,
}) => {
  const [isFlyoutOpen, setIsFlyoutOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const safeParticipants = Array.isArray(participants) ? participants : [];

  return (
    <div
      className="participant-counter-badge"
      data-testid="participant-counter-badge"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        position: "relative",
      }}
    >
      {/* Hand Raise Alert Badge (if any hands raised) */}
      {handRaisedCount > 0 && (
        <div
          data-testid="hand-raise-badge"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "5px 10px",
            borderRadius: "6px",
            background: "#fef3c7",
            border: "1px solid #fde68a",
            color: "#b45309",
            fontSize: "12px",
            fontWeight: 700,
            animation: "pulse 1.5s infinite",
            cursor: onOpenRoster ? "pointer" : "default",
          }}
          onClick={onOpenRoster}
        >
          <IconHand size={13} color="#b45309" />
          <span>{handRaisedCount} Raised</span>
        </div>
      )}

      {/* Connected Student Count Button */}
      <button
        ref={btnRef}
        type="button"
        data-testid="btn-participant-roster-preview"
        aria-label={`${connectedCount} Students Online`}
        onClick={() => setIsFlyoutOpen(!isFlyoutOpen)}
        className="sz-glass-control"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          padding: "5px 10px",
          borderRadius: "8px",
          color: SZ_GLASS.textPrimary,
          fontSize: "12px",
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        <span style={{ color: "#10b981", fontSize: "10px" }}>●</span>
        <span>{connectedCount} Online</span>
        <span style={{ fontSize: "10px", color: SZ_GLASS.textMuted }}>▾</span>
      </button>

      {/* Quick Roster Flyout (Portaled) */}
      <GlassPopover
        isOpen={isFlyoutOpen}
        anchorEl={btnRef.current}
        preferredPlacement="bottom-end"
        width={260}
        estimatedHeight={260}
        onClose={() => setIsFlyoutOpen(false)}
      >
        <div
          data-testid="roster-flyout"
          style={{
            padding: "10px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid #f1f5f9",
              paddingBottom: "6px",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: "12px", color: "#475569" }}>
              Active Roster ({safeParticipants.length})
            </span>
            {onOpenRoster && (
              <button
                type="button"
                data-testid="btn-open-full-roster"
                onClick={() => {
                  setIsFlyoutOpen(false);
                  onOpenRoster();
                }}
                style={{
                  background: "none",
                  border: "none",
                  color: "#2563eb",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Open Full Grid →
              </button>
            )}
          </div>

          <div
            style={{
              maxHeight: "180px",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            {safeParticipants.length === 0 ? (
              <div style={{ fontSize: "12px", color: "#94a3b8", textAlign: "center", padding: "12px 0" }}>
                No students connected yet.
              </div>
            ) : (
              safeParticipants.map((p) => (
                <div
                  key={p.userId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "4px 6px",
                    borderRadius: "4px",
                    background: "#f8fafc",
                    fontSize: "12px",
                  }}
                >
                  <span style={{ fontWeight: 500, color: "#1e293b" }}>{p.displayName}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    {p.handRaised && (
                      <span title="Hand Raised">
                        <IconHand size={13} color="#b45309" />
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: "10px",
                        padding: "2px 4px",
                        borderRadius: "3px",
                        background: p.canDraw ? "#dcfce7" : "#fee2e2",
                        color: p.canDraw ? "#15803d" : "#b91c1c",
                        fontWeight: 600,
                      }}
                    >
                      {p.canDraw ? "Draw" : "Locked"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </GlassPopover>
    </div>
  );
};
