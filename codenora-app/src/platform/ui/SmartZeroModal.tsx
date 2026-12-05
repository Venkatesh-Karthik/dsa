/**
 * SMART ZERO Platform — Shared Portal Modal Component
 *
 * Implements centralized modal layering, portal mounting to document.body,
 * escape key handling, and background scroll locking.
 */

import React, { useEffect, useRef } from "react";
import { resolveDomOwnership } from "../utils/domOwnership";
import { IconClose } from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../constants/liquidGlass";
import { SmartZeroPortal } from "./SmartZeroPortal";

export interface SmartZeroModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: number | string;
  testId?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
  closeOnBackdropClick?: boolean;
}

export const SmartZeroModal: React.FC<SmartZeroModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 520,
  testId = "smart-zero-modal",
  ownerDocument,
  ownerWindow,
  closeOnBackdropClick = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc, win } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen || !doc) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    doc.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, doc]);

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!isOpen || !doc?.body) return;

    const originalOverflow = doc.body.style.overflow;
    doc.body.style.overflow = "hidden";

    return () => {
      doc.body.style.overflow = originalOverflow;
    };
  }, [isOpen, doc]);

  if (!isOpen || !doc?.body) return null;

  const modalNode = (
    <div
      ref={containerRef}
      data-testid={testId}
      className="sz-glass-backdrop"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--sz-glass-bg-backdrop, rgba(15, 23, 42, 0.38))",
        backdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
        WebkitBackdropFilter: "var(--sz-glass-filter-backdrop, blur(8px) saturate(125%))",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: SZ_LAYERS.MODAL_BACKDROP,
        padding: "20px",
        pointerEvents: "auto",
        animation: "szGlassFadeIn 180ms var(--sz-ease-liquid)",
      }}
      onClick={(e) => {
        if (closeOnBackdropClick && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="smart-zero-modal-title"
        className="sz-glass-modal sz-glass-scrollbar"
        style={{
          ...glassSurfaceStyle("modal"),
          width: "100%",
          maxWidth: typeof maxWidth === "number" ? `${maxWidth}px` : maxWidth,
          borderRadius: SZ_GLASS.radiusLg,
          padding: "24px 28px",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
          maxHeight: "calc(100vh - 40px)",
          overflowY: "auto",
          zIndex: SZ_LAYERS.MODAL_DIALOG,
          animation: "szGlassPopIn 200ms var(--sz-ease-liquid)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
            borderBottom: "1px solid var(--sz-glass-border-ambient)",
            paddingBottom: "14px",
          }}
        >
          <div>
            <h3
              id="smart-zero-modal-title"
              style={{
                margin: 0,
                fontSize: "17px",
                fontWeight: 700,
                color: SZ_GLASS.textPrimary,
                letterSpacing: "-0.015em",
                lineHeight: 1.25,
              }}
            >
              {title}
            </h3>
            {subtitle && (
              <p
                style={{
                  margin: "4px 0 0 0",
                  fontSize: "13px",
                  color: SZ_GLASS.textMuted,
                  lineHeight: 1.4,
                }}
              >
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            data-testid="smart-zero-modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
            className="sz-glass-control"
            style={{
              width: "30px",
              height: "30px",
              borderRadius: "50%",
              color: SZ_GLASS.textMuted,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <IconClose size={16} color="currentColor" />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ flex: 1, color: SZ_GLASS.textSecondary, fontSize: "14px" }}>
          {children}
        </div>

        {/* Footer Actions */}
        {footer && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "10px",
              borderTop: "1px solid var(--sz-glass-border-ambient)",
              paddingTop: "14px",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <SmartZeroPortal ownerDocument={doc} ownerWindow={win}>
      {modalNode}
    </SmartZeroPortal>
  );
};
