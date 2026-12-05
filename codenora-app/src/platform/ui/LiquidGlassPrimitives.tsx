/**
 * SMART ZERO Platform — Pure Liquid Glass Shared UI Primitives
 *
 * Reusable surface, panel, toolbar, button, input, popover, menu, dialog, and tooltip
 * components sharing the centralized Liquid Glass material tokens and L00–L13 layer tokens.
 */

import React, { forwardRef, useEffect, useState } from "react";
import { SZ_LAYERS, type SZLayerName } from "../constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../constants/liquidGlass";
import {
  SmartZeroPortal,
  computeAnchoredOverlayPosition,
} from "./SmartZeroPortal";
import { resolveDomOwnership } from "../utils/domOwnership";

export type GlassVariant =
  | "primary"
  | "elevated"
  | "floating"
  | "interactive"
  | "control"
  | "modal"
  | "overlay";

export interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  layer?: SZLayerName;
}

export const GlassSurface = forwardRef<HTMLDivElement, GlassSurfaceProps>(
  ({ variant = "elevated", layer, className = "", style, children, ...rest }, ref) => {
    const classToken = `sz-glass-${variant}`;
    return (
      <div
        ref={ref}
        className={`${classToken} ${className}`.trim()}
        style={{
          ...glassSurfaceStyle(variant),
          ...(layer ? { zIndex: SZ_LAYERS[layer] } : {}),
          ...style,
        }}
        {...rest}
      >
        {children}
      </div>
    );
  },
);
GlassSurface.displayName = "GlassSurface";

export const GlassPanel = forwardRef<HTMLDivElement, GlassSurfaceProps>(
  ({ variant = "elevated", layer = "PANELS", className = "", style, ...rest }, ref) => (
    <GlassSurface
      ref={ref}
      variant={variant}
      layer={layer}
      className={`sz-glass-scrollbar ${className}`.trim()}
      style={style}
      {...rest}
    />
  ),
);
GlassPanel.displayName = "GlassPanel";

export const GlassToolbar = forwardRef<HTMLDivElement, GlassSurfaceProps>(
  ({ variant = "floating", layer = "FLOATING_CONTROLS", className = "", style, ...rest }, ref) => (
    <GlassSurface
      ref={ref}
      variant={variant}
      layer={layer}
      className={className}
      style={{
        display: "flex",
        alignItems: "center",
        borderRadius: SZ_GLASS.radiusPill,
        ...style,
      }}
      {...rest}
    />
  ),
);
GlassToolbar.displayName = "GlassToolbar";

export interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: "glass" | "primary" | "subtle";
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  ({ tone = "glass", className = "", style, type = "button", children, ...rest }, ref) => {
    const toneClass =
      tone === "primary"
        ? "sz-glass-button sz-glass-button--primary"
        : tone === "subtle"
          ? "sz-glass-control"
          : "sz-glass-button";
    return (
      <button
        ref={ref}
        type={type}
        className={`${toneClass} ${className}`.trim()}
        style={style}
        {...rest}
      >
        {children}
      </button>
    );
  },
);
GlassButton.displayName = "GlassButton";

export interface GlassInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

export const GlassInput = forwardRef<HTMLInputElement, GlassInputProps>(
  ({ className = "", style, ...rest }, ref) => (
    <input
      ref={ref}
      className={`sz-glass-input ${className}`.trim()}
      style={{
        padding: "10px 12px",
        ...style,
      }}
      {...rest}
    />
  ),
);
GlassInput.displayName = "GlassInput";

export interface GlassPopoverProps {
  isOpen: boolean;
  anchorEl?: HTMLElement | null;
  preferredPlacement?: "bottom-end" | "bottom-start" | "top-end" | "top-start";
  width?: number;
  estimatedHeight?: number;
  layer?: SZLayerName;
  ownerDocument?: Document;
  ownerWindow?: Window;
  onClose?: () => void;
  role?: React.AriaRole;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export const GlassPopover: React.FC<GlassPopoverProps> = ({
  isOpen,
  anchorEl,
  preferredPlacement = "bottom-end",
  width = 280,
  estimatedHeight = 320,
  layer = "POPOVERS",
  ownerDocument,
  ownerWindow,
  onClose,
  role,
  className = "",
  style,
  children,
}) => {
  const { doc, win } = resolveDomOwnership(anchorEl, ownerDocument, ownerWindow);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || !anchorEl || !win) return;
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const pos = computeAnchoredOverlayPosition({
        anchorRect: rect,
        overlayWidth: width,
        overlayHeight: estimatedHeight,
        viewportWidth: win.innerWidth || 1280,
        viewportHeight: win.innerHeight || 800,
        preferredPlacement,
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
  }, [isOpen, anchorEl, win, width, estimatedHeight, preferredPlacement]);

  useEffect(() => {
    if (!isOpen || !onClose || !doc) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    doc.addEventListener("keydown", handleEscape);
    return () => doc.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose, doc]);

  if (!isOpen) return null;

  return (
    <SmartZeroPortal ownerDocument={doc} ownerWindow={win}>
      <div
        role={role}
        className={`sz-glass-overlay sz-glass-scrollbar ${className}`.trim()}
        style={{
          ...glassSurfaceStyle("overlay"),
          position: "fixed",
          top: coords ? `${coords.top}px` : "72px",
          left: coords ? `${coords.left}px` : undefined,
          right: coords ? undefined : "20px",
          width: `${width}px`,
          maxWidth: "calc(100vw - 20px)",
          maxHeight: coords ? `${coords.maxHeight}px` : "calc(100vh - 96px)",
          overflowY: "auto",
          zIndex: SZ_LAYERS[layer],
          pointerEvents: "auto",
          animation: "szGlassPopIn 160ms var(--sz-ease-liquid)",
          ...style,
        }}
      >
        {children}
      </div>
    </SmartZeroPortal>
  );
};

export const GlassMenu: React.FC<GlassPopoverProps> = (props) => (
  <GlassPopover role="menu" {...props} />
);

export const GlassTooltip: React.FC<{
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ children, className = "", style }) => (
  <div
    role="tooltip"
    className={`sz-glass-overlay ${className}`.trim()}
    style={{
      ...glassSurfaceStyle("overlay"),
      zIndex: SZ_LAYERS.POPOVERS,
      padding: "5px 10px",
      fontSize: "11.5px",
      fontWeight: 600,
      borderRadius: SZ_GLASS.radiusSm,
      pointerEvents: "none",
      ...style,
    }}
  >
    {children}
  </div>
);

export { SmartZeroModal as GlassDialog } from "./SmartZeroModal";
