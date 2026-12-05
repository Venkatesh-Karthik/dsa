/**
 * SMART ZERO Platform — Pure Liquid Glass TypeScript Style Tokens
 *
 * Shared JS/TSX styling primitives referencing CSS variables defined in
 * `codenora-app/styles/liquid-glass.scss` and layers from `./layers.ts`.
 * Ensures inline-styled workspace components consume one single source of truth.
 */

import type React from "react";

export const SZ_GLASS = {
  stageBg: "var(--sz-stage-bg, #f4f7fb)",
  fontSans:
    'var(--sz-font-sans, "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
  fontMono:
    'var(--sz-font-mono, "JetBrains Mono", "Fira Code", Menlo, monospace)',
  textPrimary: "var(--sz-text-primary, #0f172a)",
  textSecondary: "var(--sz-text-secondary, #475569)",
  textMuted: "var(--sz-text-muted, #64748b)",
  accent: "var(--sz-accent, #2563eb)",
  accentSoft: "var(--sz-accent-soft, rgba(37, 99, 235, 0.1))",
  accentBorder: "var(--sz-accent-border, rgba(37, 99, 235, 0.28))",
  radiusSm: "var(--sz-radius-sm, 12px)",
  radiusMd: "var(--sz-radius-md, 16px)",
  radiusLg: "var(--sz-radius-lg, 22px)",
  radiusXl: "var(--sz-radius-xl, 30px)",
  radiusPill: "var(--sz-radius-pill, 9999px)",
} as const;

export const glassSurfaceStyle = (
  variant:
    | "primary"
    | "elevated"
    | "floating"
    | "interactive"
    | "control"
    | "modal"
    | "overlay" = "elevated",
): React.CSSProperties => {
  const bgMap: Record<string, string> = {
    primary: "var(--sz-glass-bg-primary)",
    elevated: "var(--sz-glass-bg-elevated)",
    floating: "var(--sz-glass-bg-floating)",
    interactive: "var(--sz-glass-bg-interactive)",
    control: "var(--sz-glass-bg-control)",
    modal: "var(--sz-glass-bg-modal)",
    overlay: "var(--sz-glass-bg-overlay)",
  };
  const filterMap: Record<string, string | undefined> = {
    primary: "var(--sz-glass-filter-elevated)",
    elevated: "var(--sz-glass-filter-elevated)",
    floating: "var(--sz-glass-filter-floating)",
    interactive: undefined,
    control: undefined,
    modal: "var(--sz-glass-filter-modal)",
    overlay: "var(--sz-glass-filter-elevated)",
  };
  const shadowMap: Record<string, string> = {
    primary: "var(--sz-glass-shadow-md), var(--sz-glass-specular-md)",
    elevated: "var(--sz-glass-shadow-lg), var(--sz-glass-specular-md)",
    floating: "var(--sz-glass-shadow-sm), var(--sz-glass-specular-md)",
    interactive: "var(--sz-glass-shadow-xs), var(--sz-glass-specular-sm)",
    control: "var(--sz-glass-specular-sm)",
    modal: "var(--sz-glass-shadow-modal), var(--sz-glass-specular-lg)",
    overlay: "var(--sz-glass-shadow-lg), var(--sz-glass-specular-md)",
  };

  return {
    background: bgMap[variant],
    ...(filterMap[variant]
      ? {
          backdropFilter: filterMap[variant],
          WebkitBackdropFilter: filterMap[variant],
        }
      : {}),
    borderTop: "1px solid var(--sz-glass-border-rim)",
    borderLeft: "1px solid var(--sz-glass-border-rim)",
    borderRight: "1px solid var(--sz-glass-border-chromatic)",
    borderBottom: "1px solid var(--sz-glass-border-ambient)",
    boxShadow: shadowMap[variant],
    color: SZ_GLASS.textPrimary,
    fontFamily: SZ_GLASS.fontSans,
  };
};
