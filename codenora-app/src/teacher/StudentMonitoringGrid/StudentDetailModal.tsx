/**
 * SMART ZERO Platform — Student Live Inspection Detail Modal (Feature F-23)
 */

import React, { useEffect, useRef } from "react";
import { SharedWhiteboardCanvas } from "../../components/whiteboard/SharedWhiteboardCanvas";
import type { StudentDetailModalProps } from "./types";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroPortal } from "../../platform/ui/SmartZeroPortal";
import {
  IconSearch,
  IconEdit,
  IconLock,
  IconUnlock,
  IconStar,
} from "../../components/icons/PlatformIcons";

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  isOpen,
  student,
  onClose,
  onSpotlight,
  onToggleDraw,
  onToggleLock,
  ownerDocument,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const doc = modalRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);

  useEffect(() => {
    if (!isOpen || !doc) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    doc.addEventListener("keydown", handleKeyDown);
    return () => doc.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, doc, onClose]);

  if (!isOpen || !student) return null;
  if (!doc?.body) return null;

  return (
    <SmartZeroPortal ownerDocument={doc}>
      <div
        ref={modalRef}
        className="student-detail-modal-overlay sz-glass-backdrop"
        data-testid="student-detail-modal"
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
          padding: "24px",
          pointerEvents: "auto",
        }}
      >
        <div
          className="sz-glass-modal"
          style={{
            ...glassSurfaceStyle("modal"),
            borderRadius: SZ_GLASS.radiusLg,
            width: "90vw",
            height: "85vh",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            zIndex: SZ_LAYERS.MODAL_DIALOG,
          }}
        >
          {/* Modal Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 20px",
              background: "var(--sz-glass-bg-primary)",
              borderBottom: "1px solid var(--sz-glass-border-ambient)",
            }}
          >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <IconSearch size={20} color="#2563eb" />
            <div>
              <span style={{ fontWeight: 800, fontSize: "16px", color: "#0f172a" }}>
                {student.displayName}'s Live Canvas
              </span>
              <span style={{ fontSize: "12px", color: "#64748b", marginLeft: "10px" }}>
                ({student.elementCount} elements, status: {student.participationStatus})
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {onToggleDraw && (
              <button
                type="button"
                data-testid="btn-modal-toggle-draw"
                onClick={() => onToggleDraw(student.userId, student.canDraw)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 12px",
                  borderRadius: "6px",
                  border: student.canDraw ? "1px solid #bbf7d0" : "1px solid #fecaca",
                  background: student.canDraw ? "#f0fdf4" : "#fef2f2",
                  color: student.canDraw ? "#15803d" : "#b91c1c",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <IconEdit size={13} color={student.canDraw ? "#15803d" : "#b91c1c"} />
                <span>{student.canDraw ? "Drawing Enabled" : "Drawing Locked"}</span>
              </button>
            )}

            {onToggleLock && (
              <button
                type="button"
                data-testid="btn-modal-toggle-lock"
                onClick={() => onToggleLock(student.userId, student.isLocked)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 12px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: student.isLocked ? "#fee2e2" : "#f8fafc",
                  color: student.isLocked ? "#b91c1c" : "#334155",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {student.isLocked ? (
                  <>
                    <IconLock size={13} color="#b91c1c" />
                    <span>Locked</span>
                  </>
                ) : (
                  <>
                    <IconUnlock size={13} color="#334155" />
                    <span>Unlocked</span>
                  </>
                )}
              </button>
            )}

            {onSpotlight && (
              <button
                type="button"
                data-testid="btn-modal-spotlight"
                onClick={() => {
                  onSpotlight(student);
                  onClose();
                }}
                style={{
                  padding: "6px 14px",
                  borderRadius: "6px",
                  border: "1px solid #8b5cf6",
                  background: "#7c3aed",
                  color: "#ffffff",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <IconStar size={13} color="#ffffff" />
                <span>Spotlight to Room</span>
              </button>
            )}

            <button
              type="button"
              data-testid="btn-close-inspect-modal"
              onClick={onClose}
              style={{
                padding: "6px 12px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Canvas Body */}
        <div style={{ flex: 1, position: "relative" }}>
          <SharedWhiteboardCanvas
            role="teacher"
            mode="review"
            isPaused={false}
            initialElements={student.elements}
            ownerDocument={doc}
          />
        </div>
      </div>
      </div>
    </SmartZeroPortal>
  );
};
