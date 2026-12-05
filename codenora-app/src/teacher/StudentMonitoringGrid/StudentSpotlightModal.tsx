/**
 * SMART ZERO Platform — Student Spotlight Broadcast Confirmation Modal (Feature F-23)
 */

import React, { useEffect, useRef } from "react";
import type { StudentSpotlightModalProps } from "./types";
import { IconStar } from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroPortal } from "../../platform/ui/SmartZeroPortal";

export const StudentSpotlightModal: React.FC<StudentSpotlightModalProps> = ({
  isOpen,
  candidate,
  onConfirm,
  onCancel,
  ownerDocument,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const doc = modalRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);

  useEffect(() => {
    if (!isOpen || !doc) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };

    doc.addEventListener("keydown", handleKeyDown);
    return () => doc.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, doc, onCancel]);

  if (!isOpen || !candidate) return null;
  if (!doc?.body) return null;

  return (
    <SmartZeroPortal ownerDocument={doc}>
      <div
        ref={modalRef}
        className="student-spotlight-modal-overlay sz-glass-backdrop"
        data-testid="student-spotlight-modal"
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "var(--sz-glass-bg-backdrop, rgba(15, 23, 42, 0.45))",
          backdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
          WebkitBackdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: SZ_LAYERS.MODAL_BACKDROP,
          padding: "20px",
          pointerEvents: "auto",
        }}
      >
        <div
          className="sz-glass-modal"
          style={{
            ...glassSurfaceStyle("modal"),
            borderRadius: SZ_GLASS.radiusLg,
            width: "460px",
            maxWidth: "100%",
            padding: "28px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
            zIndex: SZ_LAYERS.MODAL_DIALOG,
          }}
        >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "#ede9fe",
              color: "#7c3aed",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "22px",
            }}
          >
            <IconStar size={22} color="#7c3aed" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
              Spotlight Student Solution
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#64748b" }}>
              Broadcast to all connected student viewports.
            </p>
          </div>
        </div>

        <div
          style={{
            background: "#f8fafc",
            borderRadius: "8px",
            border: "1px solid #e2e8f0",
            padding: "14px",
            fontSize: "13px",
            color: "#334155",
            lineHeight: "1.5",
          }}
        >
          Broadcasting <strong>{candidate.displayName}</strong>'s canvas ({candidate.elementCount} elements) will:
          <ul style={{ margin: "8px 0 0", paddingLeft: "20px" }}>
            <li>Automatically switch the room into <strong>Review Mode</strong></li>
            <li>Lock all student input tools to prevent accidental overwrite</li>
            <li>Align every connected student's viewport to this solution</li>
          </ul>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
          <button
            type="button"
            data-testid="btn-cancel-spotlight"
            onClick={onCancel}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            data-testid="btn-confirm-spotlight"
            onClick={() => onConfirm(candidate)}
            style={{
              padding: "8px 20px",
              borderRadius: "6px",
              border: "none",
              background: "#7c3aed",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "0 2px 4px rgba(124, 58, 237, 0.25)",
            }}
          >
            Confirm & Broadcast Spotlight
          </button>
        </div>
      </div>
      </div>
    </SmartZeroPortal>
  );
};
