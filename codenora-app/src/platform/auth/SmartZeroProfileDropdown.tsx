/**
 * SMART ZERO Platform — User Profile Dropdown & Role Switcher
 * Feature: Profile Identity & Dynamic Role Management
 */

import React, { useRef, useEffect, useState } from "react";
import type { AppUserProfile } from "../../shell/types";
import { resolveDomOwnership } from "../utils/domOwnership";
import { SZ_LAYERS } from "../constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../constants/liquidGlass";
import {
  SmartZeroPortal,
  computeAnchoredOverlayPosition,
} from "../ui/SmartZeroPortal";

export interface SmartZeroProfileDropdownProps {
  user?: AppUserProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
  onSignIn?: () => void;
  onAbout?: () => void;
  onSwitchRole?: (targetRole: "teacher" | "student") => void;
  onOpenSettings?: () => void;
  onSwitchAccount?: () => void;
  anchorEl?: HTMLElement | null;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const SmartZeroProfileDropdown: React.FC<SmartZeroProfileDropdownProps> = ({
  user,
  isOpen,
  onClose,
  onLogout,
  onSignIn,
  onAbout,
  onSwitchRole,
  onOpenSettings,
  onSwitchAccount,
  anchorEl,
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc, win } = resolveDomOwnership(
    containerRef.current || anchorEl || null,
    ownerDocument,
    ownerWindow,
  );
  const [coords, setCoords] = useState<{ top: number; left: number; maxHeight: number } | null>(
    null,
  );

  useEffect(() => {
    if (!isOpen || !anchorEl || !win) {
      setCoords(null);
      return;
    }
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const pos = computeAnchoredOverlayPosition({
        anchorRect: rect,
        overlayWidth: 280,
        overlayHeight: 340,
        viewportWidth: win.innerWidth || 1280,
        viewportHeight: win.innerHeight || 800,
        preferredPlacement: "bottom-end",
      });
      setCoords({ top: pos.top, left: pos.left, maxHeight: pos.maxHeight });
    };
    updatePosition();
    win.addEventListener("resize", updatePosition);
    win.addEventListener("scroll", updatePosition, true);
    return () => {
      win.removeEventListener("resize", updatePosition);
      win.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, anchorEl, win]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!anchorEl || !anchorEl.contains(target))
      ) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        anchorEl?.focus?.();
      }
    };

    doc.addEventListener("pointerdown", handleClickOutside);
    doc.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", handleClickOutside);
      doc.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, doc, anchorEl]);

  if (!isOpen) return null;

  const isAuthenticated = Boolean(user);
  const displayName = user?.name || "Guest User";
  const initials = displayName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const isTeacher = user?.role === "teacher" || user?.role === "admin";

  const dropdownNode = (
    <div
      ref={containerRef}
      role="menu"
      aria-label="Account menu"
      data-testid="app-shell-profile-dropdown"
      className="sz-glass-overlay sz-glass-scrollbar"
      style={{
        ...glassSurfaceStyle("overlay"),
        position: "fixed",
        top: coords ? `${coords.top}px` : "70px",
        left: coords ? `${coords.left}px` : undefined,
        right: coords ? undefined : "18px",
        width: "280px",
        maxWidth: "calc(100vw - 20px)",
        maxHeight: coords ? `${coords.maxHeight}px` : "calc(100vh - 90px)",
        borderRadius: SZ_GLASS.radiusMd,
        zIndex: SZ_LAYERS.POPOVERS,
        overflowY: "auto",
        overflowX: "hidden",
        pointerEvents: "auto",
        animation: "szGlassPopIn 160ms var(--sz-ease-liquid)",
      }}
    >
      {/* Header Info */}
      <div
        style={{
          padding: "16px 18px",
          borderBottom: "1px solid var(--sz-glass-border-ambient)",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          background: "var(--sz-glass-bg-control)",
        }}
      >
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            backgroundColor: "#2563eb",
            color: "#ffffff",
            fontSize: "15px",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            boxShadow: "0 2px 8px rgba(37, 99, 235, 0.3)",
          }}
        >
          {initials}
        </div>
        <div style={{ overflow: "hidden" }}>
          <div
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "#0f172a",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {displayName}
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "#64748b",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {isAuthenticated ? user?.email || "Authenticated Session" : "Not signed in"}
          </div>
          <div style={{ marginTop: "4px", display: "flex", gap: "6px" }}>
            <span
              style={{
                fontSize: "10px",
                fontWeight: 700,
                textTransform: "uppercase",
                padding: "2px 6px",
                borderRadius: "4px",
                backgroundColor: isTeacher ? "#dbeafe" : isAuthenticated ? "#e0e7ff" : "#f1f5f9",
                color: isTeacher ? "#1d4ed8" : isAuthenticated ? "#4338ca" : "#475569",
              }}
            >
              {user?.role || "guest"}
            </span>
            {isAuthenticated && user?.isGuest && (
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 600,
                  padding: "2px 6px",
                  borderRadius: "4px",
                  backgroundColor: "#f1f5f9",
                  color: "#64748b",
                }}
              >
                Guest
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Workspace Indicator */}
      {isAuthenticated && (
        <div
          style={{
            padding: "10px 18px",
            borderBottom: "1px solid rgba(226, 232, 240, 0.7)",
            fontSize: "11px",
            color: "#64748b",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>Workspace: <strong>Smart Zero Academic</strong></span>
        </div>
      )}

      {/* Role Switcher & Account Actions */}
      <div style={{ padding: "8px" }}>
        {!isAuthenticated && onSignIn && (
          <button
            type="button"
            role="menuitem"
            data-testid="profile-signin-btn"
            onClick={() => {
              onSignIn();
              onClose();
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "transparent",
              color: "#2563eb",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "left",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(37, 99, 235, 0.08)")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" y1="12" x2="3" y2="12" />
            </svg>
            <span>Sign In</span>
          </button>
        )}

        {isAuthenticated && onSwitchRole && (
          <button
            type="button"
            role="menuitem"
            data-testid="profile-switch-role-btn"
            onClick={() => {
              onSwitchRole(isTeacher ? "student" : "teacher");
              onClose();
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "transparent",
              color: "#334155",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "left",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(15, 23, 42, 0.04)")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <polyline points="17 11 19 13 23 9" />
            </svg>
            <span>
              {isTeacher ? "Switch to Student Space" : "Switch to Teacher Studio"}
            </span>
          </button>
        )}

        {isAuthenticated && onSwitchAccount && (
          <button
            type="button"
            role="menuitem"
            data-testid="profile-switch-account-btn"
            onClick={() => {
              onSwitchAccount();
              onClose();
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "transparent",
              color: "#334155",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "left",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(15, 23, 42, 0.04)")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Switch Account</span>
          </button>
        )}

        {onAbout && (
          <button
            type="button"
            role="menuitem"
            data-testid="profile-about-btn"
            onClick={() => {
              onAbout();
              onClose();
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "transparent",
              color: "#334155",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "left",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(15, 23, 42, 0.04)")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>About SMART ZERO</span>
          </button>
        )}

        {isAuthenticated && onOpenSettings && (
          <button
            type="button"
            data-testid="profile-settings-btn"
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "transparent",
              color: "#334155",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "left",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(15, 23, 42, 0.04)")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Preferences & Settings</span>
          </button>
        )}
      </div>

      {/* Logout Footer (Authenticated Only) */}
      {isAuthenticated && (
        <div
          style={{
            padding: "8px",
            borderTop: "1px solid var(--sz-glass-border-ambient)",
            background: "var(--sz-glass-bg-control)",
          }}
        >
          <button
            type="button"
            role="menuitem"
            data-testid="profile-logout-btn"
            className="sz-glass-control"
            onClick={() => {
              onLogout();
              onClose();
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 12px",
              borderRadius: "10px",
              border: "none",
              background: "transparent",
              color: "#dc2626",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <SmartZeroPortal ownerDocument={doc} ownerWindow={win}>
      {dropdownNode}
    </SmartZeroPortal>
  );
};
