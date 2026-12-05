/**
 * SMART ZERO Platform — Room Code Badge & Copy Controller (Feature F-22)
 */

import React, { useRef, useState, useEffect } from "react";
import type { RoomCodeBadgeProps } from "./types";
import { IconCheck, IconCopy } from "../../components/icons/PlatformIcons";

export const RoomCodeBadge: React.FC<RoomCodeBadgeProps> = ({
  code,
  status,
  sessionId,
  joinBaseUrl,
  onOpenQRModal,
  onCopySuccess,
  ownerDocument,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<any>(null);
  const [copied, setCopied] = useState(false);

  const doc = containerRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        (win || window).clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [win]);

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

  const handleCopy = async () => {
    if (!joinUrl) return;

    try {
      if (win?.navigator?.clipboard) {
        await win.navigator.clipboard.writeText(joinUrl);
      } else if (doc) {
        const textarea = doc.createElement("textarea");
        textarea.value = joinUrl;
        doc.body.appendChild(textarea);
        textarea.select();
        doc.execCommand("copy");
        doc.body.removeChild(textarea);
      }
      setCopied(true);
      if (onCopySuccess) {
        onCopySuccess(joinUrl);
      }
      if (copyTimerRef.current) {
        (win || window).clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = (win || window).setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1500);
    } catch (err) {
      console.error("Failed to copy join URL", err);
    }
  };

  const getStatusColor = () => {
    switch (status) {
      case "active":
        return "#10b981";
      case "waiting":
        return "#f59e0b";
      case "paused":
        return "#ea580c";
      case "ended":
      default:
        return "#64748b";
    }
  };

  return (
    <div
      ref={containerRef}
      className="room-code-badge sz-glass-control"
      data-testid="room-code-badge"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "8px",
        borderRadius: "10px",
        padding: "4px 8px",
      }}
    >
      {/* Live Status Indicator Dot */}
      <div
        data-testid="status-indicator-dot"
        title={`Session Status: ${status}`}
        style={{
          width: "10px",
          height: "10px",
          borderRadius: "50%",
          backgroundColor: getStatusColor(),
          boxShadow: status === "active" ? "0 0 8px #10b981" : "none",
          animation: status === "active" ? "pulse 2s infinite" : "none",
        }}
      />

      <span
        style={{
          fontSize: "11px",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.5px",
          color: getStatusColor(),
        }}
      >
        {status}
      </span>

      {/* Formatted Room Code */}
      <span
        data-testid="room-code-display"
        style={{
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Courier New', monospace",
          fontWeight: 800,
          fontSize: "15px",
          letterSpacing: "1px",
          color: "#0f172a",
          padding: "0 4px",
        }}
      >
        {formattedCode}
      </span>

      {/* Copy Button */}
      <button
        type="button"
        data-testid="btn-copy-room-code"
        onClick={handleCopy}
        disabled={!cleanCode}
        title={cleanCode ? "Copy Join URL" : "Room code unavailable"}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          padding: "4px 8px",
          borderRadius: "4px",
          border: "1px solid #e2e8f0",
          background: copied ? "#dcfce7" : "#f8fafc",
          color: copied ? "#15803d" : "#334155",
          fontSize: "12px",
          fontWeight: 600,
          cursor: cleanCode ? "pointer" : "not-allowed",
          opacity: cleanCode ? 1 : 0.6,
          transition: "all 0.15s ease",
        }}
      >
        {copied ? (
          <>
            <IconCheck size={12} color="#15803d" />
            <span>✓ Copied</span>
          </>
        ) : (
          <>
            <IconCopy size={12} color="#334155" />
            <span>Copy</span>
          </>
        )}
      </button>

      {/* QR Code Modal Trigger */}
      <button
        type="button"
        data-testid="btn-open-qr-modal"
        onClick={onOpenQRModal}
        disabled={!cleanCode}
        title={cleanCode ? "Show Projector QR Code" : "Room code unavailable"}
        style={{
          padding: "4px 8px",
          borderRadius: "4px",
          border: "1px solid #e2e8f0",
          background: "#f8fafc",
          color: "#334155",
          fontSize: "12px",
          fontWeight: 600,
          cursor: cleanCode ? "pointer" : "not-allowed",
          opacity: cleanCode ? 1 : 0.6,
        }}
      >
        QR Code
      </button>
    </div>
  );
};
