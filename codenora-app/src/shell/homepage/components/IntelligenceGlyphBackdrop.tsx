/**
 * SMART ZERO Homepage — Local Atmospheric Digital Glyph Rain Backdrop
 *
 * IMPORTANT NOTICE REGARDING REACT BITS PRO (`Terminal Rain`):
 * The official React Bits Pro Terminal Rain component (`terminal-rain-tw`,
 * https://pro.reactbits.dev/docs/components/terminal-rain) is gated behind
 * React Bits Pro license-key authentication (`shadcn registry protocol`) which
 * is not present in this repository/environment.
 *
 * Accordingly, this component is an original, lightweight, locally implemented
 * canvas glyph-stream stand-in built to satisfy Section 04's deep-navy visual
 * direction (restrained blue/violet highlights, layered motion, off-screen pause,
 * reduced-motion static frame, non-blocking pointer layer) WITHOUT claiming to
 * be the proprietary React Bits Pro component.
 */

import React, { useEffect, useRef } from "react";

import { resolveDomOwnership } from "../../../platform/utils/domOwnership";

export interface IntelligenceGlyphBackdropProps {
  paused?: boolean;
  className?: string;
}

interface GlyphColumn {
  x: number;
  y: number;
  speed: number;
  trailLength: number;
  depth: 0 | 1;
  hue: "blue" | "violet" | "cyan";
  seed: number;
}

const SYMBOL_POOL = "01λΣΔ∇∂∞⊕⊗→≈≤≥[]{}()+-*/";

export const IntelligenceGlyphBackdrop: React.FC<
  IntelligenceGlyphBackdropProps
> = ({ paused = false, className = "" }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    const { win } = resolveDomOwnership(container);
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) {
      return undefined;
    }

    const reducedMotion = Boolean(
      win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
    );

    let width = Math.max(1, container.clientWidth || 1200);
    let height = Math.max(1, container.clientHeight || 680);
    let dpr = Math.min(win.devicePixelRatio || 1, 2);
    let raf = 0;
    let alive = true;
    let visible = typeof win.IntersectionObserver !== "function";
    let last = win.performance?.now() ?? Date.now();
    let columns: GlyphColumn[] = [];
    const pointer = { x: -1000, y: -1000, active: false };

    const rebuildColumns = () => {
      width = Math.max(1, container.clientWidth || 1200);
      height = Math.max(1, container.clientHeight || 680);
      dpr = Math.min(win.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const spacing = width < 768 ? 38 : 28;
      const count = Math.ceil(width / spacing);
      columns = [];
      for (let i = 0; i < count; i++) {
        // Keep density restrained (~42% active columns) so text stays effortless to read
        if ((i * 7 + 3) % 10 > 4) {
          continue;
        }
        const depth: 0 | 1 = i % 3 === 0 ? 1 : 0;
        const hue: "blue" | "violet" | "cyan" =
          i % 5 === 0 ? "cyan" : i % 2 === 0 ? "violet" : "blue";
        columns.push({
          x: i * spacing + spacing * 0.5,
          y: ((i * 97) % Math.max(120, height)) - height * 0.25,
          speed: depth === 1 ? 28 + (i % 4) * 7 : 52 + (i % 5) * 11,
          trailLength: depth === 1 ? 8 : 12,
          depth,
          hue,
          seed: i * 13 + 7,
        });
      }
    };

    const drawFrame = (dt: number, tickCount: number) => {
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, width, height);

      for (const col of columns) {
        const stepSize = col.depth === 1 ? 14 : 17;
        let slowFactor = 1;
        if (pointer.active && !reducedMotion) {
          const dx = col.x - pointer.x;
          const dy = col.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 170) {
            slowFactor = 0.28 + 0.72 * (dist / 170);
          }
        }

        if (!reducedMotion && !pausedRef.current) {
          col.y += col.speed * slowFactor * dt;
          if (col.y - col.trailLength * stepSize > height + 20) {
            col.y = -stepSize * 2;
          }
        }

        ctx!.font =
          col.depth === 1
            ? '11px "JetBrains Mono", ui-monospace, monospace'
            : '13.5px "JetBrains Mono", ui-monospace, monospace';
        ctx!.textAlign = "center";

        for (let k = 0; k < col.trailLength; k++) {
          const gy = col.y - k * stepSize;
          if (gy < -20 || gy > height + 20) {
            continue;
          }

          const charIndex =
            (col.seed + k * 5 + Math.floor(tickCount * 0.08 + k)) %
            SYMBOL_POOL.length;
          const ch = SYMBOL_POOL[Math.abs(charIndex)];
          const fade = 1 - k / col.trailLength;
          const baseAlpha = col.depth === 1 ? 0.14 : 0.28;
          const alpha =
            k === 0 ? baseAlpha * 1.45 : baseAlpha * Math.pow(fade, 1.35);

          if (k === 0) {
            ctx!.fillStyle =
              col.hue === "violet"
                ? `rgba(196, 181, 253, ${Math.min(0.46, alpha)})`
                : `rgba(125, 211, 252, ${Math.min(0.48, alpha)})`;
          } else if (col.hue === "violet") {
            ctx!.fillStyle = `rgba(124, 58, 237, ${alpha})`;
          } else if (col.hue === "cyan") {
            ctx!.fillStyle = `rgba(56, 189, 248, ${alpha})`;
          } else {
            ctx!.fillStyle = `rgba(59, 130, 246, ${alpha})`;
          }

          ctx!.fillText(ch, col.x, gy);
        }
      }
    };

    let tickCount = 0;
    const loop = (now: number) => {
      raf = 0;
      if (!alive) {
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      tickCount += 1;
      drawFrame(dt, tickCount);
      if (visible && !reducedMotion && !pausedRef.current) {
        raf = win.requestAnimationFrame(loop);
      }
    };

    const start = () => {
      if (raf || !alive || !visible) {
        return;
      }
      last = win.performance?.now() ?? Date.now();
      if (reducedMotion || pausedRef.current) {
        drawFrame(0, 1);
        return;
      }
      raf = win.requestAnimationFrame(loop);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
        pointer.x = x;
        pointer.y = y;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const resizeObserver =
      typeof win.ResizeObserver === "function"
        ? new win.ResizeObserver(() => {
            rebuildColumns();
            drawFrame(0, 1);
          })
        : null;
    resizeObserver?.observe(container);

    const intersectionObserver =
      typeof win.IntersectionObserver === "function"
        ? new win.IntersectionObserver(
            ([entry]: IntersectionObserverEntry[]) => {
              visible = entry.isIntersecting;
              if (visible) {
                start();
              } else if (raf) {
                win.cancelAnimationFrame?.(raf);
                raf = 0;
              }
            },
          )
        : null;
    intersectionObserver?.observe(container);

    win.addEventListener?.("pointermove", onPointerMove, { passive: true });
    rebuildColumns();
    drawFrame(0, 1);
    start();

    return () => {
      alive = false;
      win.cancelAnimationFrame?.(raf);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      win.removeEventListener?.("pointermove", onPointerMove);
    };
  }, [paused]);

  return (
    <div
      ref={containerRef}
      className={className}
      data-backdrop-kind="local-glyph-rain-standin"
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ display: "block", width: "100%", height: "100%" }}
      />
    </div>
  );
};
