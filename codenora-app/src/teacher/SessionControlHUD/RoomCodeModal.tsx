/**
 * SMART ZERO Platform — Room Code & QR Modal (Feature F-22)
 */

import React, { useEffect, useMemo, useRef } from "react";
import { renderSVG } from "uqr";
import type { RoomCodeModalProps } from "./types";
import { IconClose } from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroPortal } from "../../platform/ui/SmartZeroPortal";

export const RoomCodeModal: React.FC<RoomCodeModalProps> = ({
  isOpen,
  code,
  sessionId,
  joinBaseUrl,
  onClose,
  ownerDocument,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const doc = modalRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  // Robust null safety and formatting
  const safeCode = typeof code === "string" ? code.trim() : "";
  const cleanCode = safeCode.replace(/-/g, "");

  const formattedCode = safeCode.includes("-")
    ? safeCode
    : safeCode.length === 6
    ? `${safeCode.slice(0, 3)}-${safeCode.slice(3)}`
    : safeCode || "--- ---";

  const joinUrl = cleanCode
    ? joinBaseUrl
      ? `${joinBaseUrl}/join/${cleanCode}`
      : `${win?.location?.origin || ""}/join/${cleanCode}`
    : "";

  // Generate vector QR code
  const qrSvg = useMemo(() => {
    try {
      return renderSVG(joinUrl);
    } catch (err) {
      console.error("Failed to render QR code", err);
      return "";
    }
  }, [joinUrl]);

  // Bind Escape key listener on ownerDocument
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

  if (!isOpen) return null;

  return (
    <SmartZeroPortal ownerDocument={doc} ownerWindow={win}>
      <div
        ref={modalRef}
        className="room-code-modal-overlay sz-glass-backdrop"
        data-testid="room-code-modal"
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
            width: "440px",
            maxWidth: "100%",
            padding: "32px 28px",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "16px",
            position: "relative",
            zIndex: SZ_LAYERS.MODAL_DIALOG,
            animation: "szGlassPopIn 200ms var(--sz-ease-liquid)",
          }}
        >
        <button
          type="button"
          data-testid="btn-close-qr-modal"
          onClick={onClose}
          style={{
            position: "absolute",
            top: "16px",
            right: "16px",
            background: "none",
            border: "none",
            fontSize: "20px",
            color: "#64748b",
            cursor: "pointer",
            padding: "4px",
            lineHeight: 1,
            display: "flex",
            alignItems: "center",
          }}
        >
          <IconClose size={20} color="#64748b" />
        </button>

        <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
          Scan or Enter Room Code
        </h2>
        <p style={{ margin: 0, fontSize: "14px", color: "#64748b" }}>
          Students can join from any device by navigating to Smart Zero and entering:
        </p>

        {/* Large 48pt Projector-Friendly Room Code */}
        <div
          data-testid="modal-large-code"
          style={{
            fontFamily: "'JetBrains Mono', 'Fira Code', 'Courier New', monospace",
            fontSize: "44px",
            fontWeight: 900,
            letterSpacing: "4px",
            color: "#1d4ed8",
            background: "#eff6ff",
            border: "2px solid #bfdbfe",
            borderRadius: "12px",
            padding: "12px 24px",
            userSelect: "all",
          }}
        >
          {formattedCode}
        </div>

        {/* Vector SVG QR Code */}
        {qrSvg ? (
          <div
            data-testid="modal-qr-container"
            style={{
              width: "200px",
              height: "200px",
              padding: "10px",
              background: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 2px 4px rgba(0, 0, 0, 0.05)",
            }}
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        ) : (
          <div style={{ color: "#94a3b8", fontSize: "13px" }}>QR code preview unavailable</div>
        )}

        {/* Direct Link */}
        <div
          style={{
            fontSize: "12px",
            color: "#64748b",
            wordBreak: "break-all",
            background: "#f8fafc",
            padding: "8px 12px",
            borderRadius: "6px",
            border: "1px solid #e2e8f0",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          Direct Join: <a href={joinUrl} target="_blank" rel="noreferrer" style={{ color: "#2563eb", fontWeight: 600 }}>{joinUrl}</a>
        </div>
      </div>
      </div>
    </SmartZeroPortal>
  );
};
