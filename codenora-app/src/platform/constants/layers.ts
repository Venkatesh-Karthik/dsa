/**
 * SMART ZERO Platform — Centralized UI Layer Hierarchy & Z-Index Tokens (L00–L13)
 *
 * Authoritative single source of truth for application-wide stacking order.
 * All overlays, navigation bars, floating controls, panels, popovers, modals,
 * and notifications MUST reference these tokens (or `--sz-layer-*` in SCSS)
 * rather than arbitrary numeric z-index values.
 */

export const SZ_LAYERS = {
  /** L00: Base application and root background */
  BASE: 0,
  /** L01: Primary canvas & drawing surface */
  CANVAS_CONTENT: 1,
  /** L02: Content decorations, background ambiance, WYSIWYG canvas helpers */
  CONTENT_DECORATIONS: 2,
  /** L03: Sticky page headers & callout anchors */
  STICKY_CONTENT: 15,
  /** L06: Floating toolbars, zoom controls, timeline, pages bar, AI composer dock */
  FLOATING_CONTROLS: 60,
  /** L04b: Workspace secondary sub-navigation tabs */
  SUB_NAVIGATION: 90,
  /** L04: Persistent global application navbar & primary headers */
  NAVIGATION: 100,
  /** L05: Persistent workspace control bars & live HUD headers */
  PERSISTENT_CONTROLS: 120,
  /** L07: Side panels, Inspector contextual panel, Studio customizer & drawers */
  PANELS: 300,
  /** L08: Floating dropdowns, tool menus, context menus, popovers & tooltips (strictly above PANELS) */
  POPOVERS: 450,
  /** L09: Full-screen command palette, quick search & command preview overlay */
  COMMAND_PALETTE: 1200,
  /** L10a: Modal backdrop scrim covering the application stage */
  MODAL_BACKDROP: 1400,
  /** L10b: Active modal & confirmation dialogs */
  MODAL_DIALOG: 1401,
  /** L11: Critical blocking overlays & error boundaries */
  CRITICAL_OVERLAYS: 1800,
  /** L12: Global notifications, toasts & HUD alerts */
  TOASTS: 2000,
  /** L13: Highest-priority system-level interactions */
  SYSTEM: 3000,
} as const;

export type SZLayerName = keyof typeof SZ_LAYERS;

/** CSS variable lookup matching SZ_LAYERS so inline styles follow runtime overrides cleanly */
export const SZ_LAYER_CSS: Record<SZLayerName, string> = {
  BASE: "var(--sz-layer-base, 0)",
  CANVAS_CONTENT: "var(--sz-layer-canvas-content, 1)",
  CONTENT_DECORATIONS: "var(--sz-layer-decorations, 2)",
  STICKY_CONTENT: "var(--sz-layer-sticky, 15)",
  FLOATING_CONTROLS: "var(--sz-layer-floating-controls, 60)",
  SUB_NAVIGATION: "var(--sz-layer-sub-navigation, 90)",
  NAVIGATION: "var(--sz-layer-navigation, 100)",
  PERSISTENT_CONTROLS: "var(--sz-layer-persistent-controls, 120)",
  PANELS: "var(--sz-layer-panels, 300)",
  POPOVERS: "var(--sz-layer-popovers, 450)",
  COMMAND_PALETTE: "var(--sz-layer-command-palette, 1200)",
  MODAL_BACKDROP: "var(--sz-layer-modal-backdrop, 1400)",
  MODAL_DIALOG: "var(--sz-layer-modal-dialog, 1401)",
  CRITICAL_OVERLAYS: "var(--sz-layer-critical-overlays, 1800)",
  TOASTS: "var(--sz-layer-toasts, 2000)",
  SYSTEM: "var(--sz-layer-system, 3000)",
};
