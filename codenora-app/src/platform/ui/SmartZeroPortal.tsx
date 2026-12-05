/**
 * SMART ZERO Platform — Centralized Overlay Portal & Anchored Placement
 *
 * Ensures menus, popovers, tooltips, modals, command palettes, and alerts
 * escape local CSS stacking contexts (`backdrop-filter`, `transform`, `overflow`)
 * while respecting document/window ownership (`ownerDocument`, `ownerWindow`).
 */

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { resolveDomOwnership } from "../utils/domOwnership";
import { SZ_LAYERS, type SZLayerName } from "../constants/layers";

export function getOrCreateOverlayRoot(doc: Document | undefined): HTMLElement | null {
  if (!doc?.body) return null;
  const existing = doc.getElementById("smart-zero-overlay-root");
  if (existing) return existing;
  const root = doc.createElement("div");
  root.id = "smart-zero-overlay-root";
  root.setAttribute("data-smart-zero-portal-root", "true");
  root.style.position = "static";
  root.style.pointerEvents = "none";
  doc.body.appendChild(root);
  return root;
}

export interface SmartZeroPortalProps {
  children: React.ReactNode;
  layer?: SZLayerName;
  ownerDocument?: Document;
  ownerWindow?: Window;
  className?: string;
}

export const SmartZeroPortal: React.FC<SmartZeroPortalProps> = ({
  children,
  ownerDocument,
  ownerWindow,
}) => {
  const { doc } = resolveDomOwnership(null, ownerDocument, ownerWindow);
  const [mountNode, setMountNode] = useState<HTMLElement | null>(() =>
    getOrCreateOverlayRoot(doc),
  );

  useEffect(() => {
    const root = getOrCreateOverlayRoot(doc);
    setMountNode(root);
  }, [doc]);

  if (!mountNode) return null;
  return createPortal(children, mountNode);
};

export interface AnchoredPlacementInput {
  anchorRect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  overlayWidth: number;
  overlayHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  preferredPlacement?: "bottom-end" | "bottom-start" | "top-end" | "top-start";
  offset?: number;
  margin?: number;
}

export interface AnchoredPlacementResult {
  top: number;
  left: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

/**
 * Collision-aware anchored positioning with automatic vertical flip & viewport boundary clamping.
 */
export function computeAnchoredOverlayPosition({
  anchorRect,
  overlayWidth,
  overlayHeight,
  viewportWidth,
  viewportHeight,
  preferredPlacement = "bottom-end",
  offset = 8,
  margin = 10,
}: AnchoredPlacementInput): AnchoredPlacementResult {
  const alignEnd = preferredPlacement.endsWith("end");
  const preferTop = preferredPlacement.startsWith("top");

  const spaceBelow = viewportHeight - anchorRect.bottom - offset - margin;
  const spaceAbove = anchorRect.top - offset - margin;

  let placeBelow = !preferTop;
  if (placeBelow && spaceBelow < Math.min(overlayHeight, 220) && spaceAbove > spaceBelow) {
    placeBelow = false;
  } else if (!placeBelow && spaceAbove < Math.min(overlayHeight, 220) && spaceBelow > spaceAbove) {
    placeBelow = true;
  }

  const maxHeight = Math.max(
    140,
    Math.floor(placeBelow ? spaceBelow : spaceAbove),
  );
  const effectiveHeight = Math.min(overlayHeight, maxHeight);

  let top = placeBelow
    ? anchorRect.bottom + offset
    : anchorRect.top - offset - effectiveHeight;
  top = Math.max(margin, Math.min(viewportHeight - margin - effectiveHeight, top));

  let left = alignEnd ? anchorRect.right - overlayWidth : anchorRect.left;
  left = Math.max(margin, Math.min(viewportWidth - margin - overlayWidth, left));

  return {
    top: Math.round(top),
    left: Math.round(left),
    maxHeight,
    placement: placeBelow ? "bottom" : "top",
  };
}

export { SZ_LAYERS };
