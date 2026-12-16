/**
 * Official React Bits Component Reference: StrokeText
 * Source: https://www.reactbits.dev/text-animations/stroke-text (StrokeText-TS-CSS)
 *
 * Adapted onto SMART ZERO's unified TypeScript + rAF architecture:
 * - SVG outline character draw-on + clipPath wipe fill reveal + hover redraw
 * - Derived DOM ownership via `resolveDomOwnership`
 * - Clean semantic fallback in JSDOM/reduced-motion/unmeasured environments (zero CLS or hidden headings)
 */

import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { resolveDomOwnership } from "../../../platform/utils/domOwnership";
import { HEADING_ARRIVE_EVENT } from "../../../platform/motion/headingChoreography";

import "./StrokeText.css";

export type StrokeTextTrigger = "mount" | "hover" | "scroll" | "loop";
export type StrokeTextFillMode = "wipe" | "fade" | "none";
export type StrokeTextWipeFrom = "left" | "right" | "top" | "bottom";
export type StrokeTextStyle = "solid" | "dashed" | "dotted";

export interface StrokeTextProps {
  text: string;
  tag?: "h1" | "h2" | "h3" | "h4" | "span" | "div";
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
  drawDuration?: number;
  fillDelay?: number;
  stagger?: number;
  trigger?: StrokeTextTrigger;
  fillMode?: StrokeTextFillMode;
  wipeFrom?: StrokeTextWipeFrom;
  fontSize?: number;
  fontWeight?: number | string;
  fontFamily?: string;
  letterSpacing?: number;
  reverse?: boolean;
  strokeStyle?: StrokeTextStyle;
  dashLength?: number;
  hoverRedraw?: boolean;
  once?: boolean;
  shadow?: boolean;
  shadowColor?: string;
  align?: "left" | "center";
  active?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

interface StrokeTextBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DashPattern {
  array: string;
  period: number;
}

const SHADOW_OPACITY = 0.42;

const getWipeFrames = (box: StrokeTextBox, wipeFrom: StrokeTextWipeFrom) => {
  const end = { x: box.x, y: box.y, width: box.width, height: box.height };
  if (wipeFrom === "right") {
    return { start: { ...end, x: box.x + box.width, width: 0 }, end };
  }
  if (wipeFrom === "top") {
    return { start: { ...end, height: 0 }, end };
  }
  if (wipeFrom === "bottom") {
    return { start: { ...end, y: box.y + box.height, height: 0 }, end };
  }
  return { start: { ...end, width: 0 }, end };
};

const getDashPattern = (
  strokeStyle: StrokeTextStyle,
  dashLength: number,
  strokeWidth: number,
): DashPattern | null => {
  const width = Math.max(Number(strokeWidth) || 0, 0.1);
  const length = Math.max(Number(dashLength) || 0, 1);
  if (strokeStyle === "dotted") {
    const gap = Math.max(length, width * 1.8);
    return { array: `0 ${gap}`, period: gap };
  }
  if (strokeStyle === "dashed") {
    const on = Math.max(length - width, 0.5);
    const off = length * 0.6 + width;
    return { array: `${on} ${off}`, period: on + off };
  }
  return null;
};

const easeOutCubic = (t: number) =>
  1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const easeInOutQuad = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};

const StrokeText: React.FC<StrokeTextProps> = ({
  text,
  tag = "h2",
  strokeColor = "#2563EB",
  fillColor = "#101828",
  strokeWidth = 1.6,
  drawDuration = 1.15,
  fillDelay = 0.14,
  stagger = 0.035,
  trigger = "scroll",
  fillMode = "wipe",
  wipeFrom = "left",
  fontSize = 64,
  fontWeight = 800,
  fontFamily = "inherit",
  letterSpacing = -2.2,
  reverse = false,
  strokeStyle = "solid",
  dashLength = 10,
  hoverRedraw = false,
  once = true,
  shadow = false,
  shadowColor,
  align = "left",
  active = true,
  className = "",
  style = {},
}) => {
  const rootRef = useRef<HTMLElement | null>(null);
  const strokeTextRef = useRef<SVGTextElement | null>(null);
  const wipeRectRef = useRef<SVGRectElement | null>(null);
  const [box, setBox] = useState<StrokeTextBox | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const completedRef = useRef<boolean>(false);

  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const wipeId = `stroke-text-wipe-${baseId}`;
  const revealId = `stroke-text-reveal-${baseId}`;
  const erodeId = `stroke-text-erode-${baseId}`;
  const shadowId = `stroke-text-shadow-${baseId}`;

  const characters = useMemo(() => Array.from(String(text ?? "")), [text]);
  const dash = Math.max(fontSize * 7, 200);
  const pattern = getDashPattern(strokeStyle, dashLength, strokeWidth);
  const dashArray = pattern ? pattern.array : null;
  const lift = fontSize * 0.05;
  const softness = fontSize * 0.014;
  const castShadow = shadow && fillMode !== "none";

  const fontStyle = useMemo<React.CSSProperties>(
    () => ({
      fontFamily,
      fontSize: `${fontSize}px`,
      fontWeight,
      letterSpacing: `${letterSpacing}px`,
    }),
    [fontFamily, fontSize, fontWeight, letterSpacing],
  );

  // Measure vector text bounding box safely
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !strokeTextRef.current) {
      return undefined;
    }

    const { doc, win } = resolveDomOwnership(root);
    let cancelled = false;

    const measure = () => {
      if (cancelled || !strokeTextRef.current) {
        return;
      }
      let bbox: DOMRect | undefined;
      try {
        bbox = strokeTextRef.current.getBBox();
      } catch {
        return;
      }
      if (!bbox || !bbox.width) {
        return;
      }

      const pad = Math.max(Number(strokeWidth) || 1, fontSize * 0.08);
      const next = {
        x: bbox.x - pad,
        y: bbox.y - pad,
        width: bbox.width + pad * 2,
        height: bbox.height + pad * 2,
      };

      setBox((prev) =>
        prev &&
        Math.abs(prev.x - next.x) < 0.5 &&
        Math.abs(prev.width - next.width) < 0.5 &&
        Math.abs(prev.y - next.y) < 0.5 &&
        Math.abs(prev.height - next.height) < 0.5
          ? prev
          : next,
      );
    };

    measure();
    doc.fonts?.ready?.then(measure).catch(() => {});

    const observer =
      typeof win?.ResizeObserver === "function"
        ? new win.ResizeObserver(measure)
        : null;
    observer?.observe(root);

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [
    characters,
    fontFamily,
    fontSize,
    fontWeight,
    letterSpacing,
    strokeWidth,
  ]);

  // Animate stroke draw-on & clip wipe via requestAnimationFrame (integrated with scroll `active`)
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !box) {
      return undefined;
    }

    const { win } = resolveDomOwnership(root);
    if (!win) {
      return undefined;
    }

    const strokes = Array.from(
      root.querySelectorAll<SVGTSpanElement>("[data-stroke-char]"),
    );
    const fills = Array.from(
      root.querySelectorAll<SVGTSpanElement>("[data-fill-char]"),
    );
    const wipe = wipeRectRef.current;
    if (!strokes.length) {
      return undefined;
    }

    const fillEnabled = fillMode !== "none";
    const useWipe = fillEnabled && fillMode === "wipe";
    const fillDuration = Math.max(0.38, drawDuration * 0.45);
    const frames = getWipeFrames(box, wipeFrom);

    const setFinalState = () => {
      strokes.forEach((s) => {
        s.style.strokeDasharray = String(dash);
        s.style.strokeDashoffset = "0";
        s.style.strokeOpacity = "1";
      });
      fills.forEach((f) => {
        f.style.opacity = fillEnabled ? "1" : "0";
      });
      if (wipe) {
        const target = fillEnabled ? frames.end : frames.start;
        wipe.setAttribute("x", String(target.x));
        wipe.setAttribute("y", String(target.y));
        wipe.setAttribute("width", String(target.width));
        wipe.setAttribute("height", String(target.height));
      }
    };

    const setInitialState = () => {
      strokes.forEach((s) => {
        s.style.strokeDasharray = String(dash);
        s.style.strokeDashoffset = String(dash);
        s.style.strokeOpacity = "1";
      });
      fills.forEach((f) => {
        f.style.opacity = useWipe ? "1" : "0";
      });
      if (wipe) {
        wipe.setAttribute("x", String(frames.start.x));
        wipe.setAttribute("y", String(frames.start.y));
        wipe.setAttribute("width", String(frames.start.width));
        wipe.setAttribute("height", String(frames.start.height));
      }
    };

    const prefersReducedMotion = Boolean(
      win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
    );
    if (prefersReducedMotion || (!active && trigger === "mount")) {
      setFinalState();
      return undefined;
    }

    if (once && completedRef.current) {
      setFinalState();
      return undefined;
    }

    if (!active && trigger === "scroll") {
      setInitialState();
      return undefined;
    }

    const totalMs =
      (drawDuration + fillDelay + fillDuration + characters.length * stagger) *
      1000;
    const drawMs = drawDuration * 1000;
    const fillStartMs = (drawDuration * 0.55 + fillDelay) * 1000;
    const fillDurMs = fillDuration * 1000;

    setInitialState();
    const startTime = win.performance?.now() ?? Date.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const count = strokes.length;

      strokes.forEach((node, i) => {
        const orderIndex = reverse ? count - 1 - i : i;
        const delayMs = orderIndex * stagger * 1000;
        const p = easeOutCubic((elapsed - delayMs) / Math.max(120, drawMs));
        node.style.strokeDashoffset = (dash * (1 - p)).toFixed(2);
      });

      if (fillEnabled) {
        const fp = easeInOutQuad(
          (elapsed - fillStartMs) / Math.max(120, fillDurMs),
        );
        if (useWipe && wipe) {
          const x = frames.start.x + (frames.end.x - frames.start.x) * fp;
          const y = frames.start.y + (frames.end.y - frames.start.y) * fp;
          const w =
            frames.start.width + (frames.end.width - frames.start.width) * fp;
          const h =
            frames.start.height +
            (frames.end.height - frames.start.height) * fp;
          wipe.setAttribute("x", x.toFixed(2));
          wipe.setAttribute("y", y.toFixed(2));
          wipe.setAttribute("width", w.toFixed(2));
          wipe.setAttribute("height", h.toFixed(2));
        } else {
          fills.forEach((f) => {
            f.style.opacity = fp.toFixed(3);
          });
        }
      }

      if (elapsed < totalMs) {
        rafId = win.requestAnimationFrame(tick);
      } else {
        completedRef.current = true;
        setFinalState();
      }
    };

    rafId = win.requestAnimationFrame(tick);

    return () => {
      win.cancelAnimationFrame?.(rafId);
    };
  }, [
    box,
    dash,
    drawDuration,
    fillDelay,
    stagger,
    trigger,
    fillMode,
    wipeFrom,
    reverse,
    characters.length,
    active,
    once,
    replayNonce,
  ]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || once) {
      return undefined;
    }
    const handleArrive = () => {
      completedRef.current = false;
      setReplayNonce((n) => n + 1);
    };
    el.addEventListener(HEADING_ARRIVE_EVENT, handleArrive);
    return () => {
      el.removeEventListener(HEADING_ARRIVE_EVENT, handleArrive);
    };
  }, [once]);

  const handlePointerEnter = () => {
    if (hoverRedraw) {
      setReplayNonce((n) => n + 1);
    }
  };

  const viewBox = box
    ? `${box.x} ${box.y} ${box.width} ${box.height}`
    : `0 ${-fontSize} 600 ${fontSize * 1.3}`;
  const wipeStart = box ? getWipeFrames(box, wipeFrom).start : null;
  const region: Partial<StrokeTextBox> = box
    ? {
        x: box.x - fontSize,
        y: box.y - fontSize,
        width: box.width + fontSize * 2,
        height: box.height + fontSize * 2,
      }
    : {};

  const outlineLayer = (
    <text
      key={dashArray ? "pattern" : "solid"}
      ref={strokeTextRef}
      className="stroke-text__stroke"
      x="0"
      y="0"
      fill="none"
      stroke={strokeColor}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeDasharray={dashArray || undefined}
      mask={dashArray ? `url(#${revealId})` : undefined}
      style={fontStyle}
    >
      {characters.map((char, index) => (
        <tspan
          data-stroke-char={dashArray ? undefined : true}
          key={`s-${index}`}
        >
          {char}
        </tspan>
      ))}
    </text>
  );

  const Tag = tag as React.ElementType;

  return (
    <Tag
      ref={rootRef}
      data-reactbits-component="StrokeText"
      onPointerEnter={handlePointerEnter}
      className={`stroke-text ${
        hoverRedraw || trigger === "hover" ? "stroke-text--hover" : ""
      } ${className}`.trim()}
      style={{
        margin: 0,
        ...style,
        ["--stroke-text-width" as string]: box ? `${box.width}px` : "100%",
      }}
    >
      <span
        className={
          box ? "stroke-text__visually-hidden" : "stroke-text__fallback"
        }
        aria-hidden={box ? "true" : undefined}
        style={
          box
            ? undefined
            : {
                color: fillColor,
                fontFamily,
                fontWeight,
                fontSize: `clamp(28px, 4.4vw, ${fontSize}px)`,
                textAlign: align,
              }
        }
      >
        {text}
      </span>
      <svg
        className="stroke-text__svg"
        viewBox={viewBox}
        preserveAspectRatio={
          align === "center" ? "xMidYMid meet" : "xMinYMid meet"
        }
        aria-hidden="true"
        style={
          box
            ? undefined
            : {
                position: "absolute",
                opacity: 0,
                pointerEvents: "none",
                width: "1px",
                height: "1px",
              }
        }
      >
        <defs>
          {fillMode === "wipe" && wipeStart && (
            <clipPath id={wipeId} clipPathUnits="userSpaceOnUse">
              <rect
                ref={wipeRectRef}
                x={wipeStart.x}
                y={wipeStart.y}
                width={wipeStart.width}
                height={wipeStart.height}
              />
            </clipPath>
          )}

          {dashArray && (
            <filter id={erodeId} filterUnits="userSpaceOnUse" {...region}>
              <feMorphology
                operator="erode"
                radius={(Number(strokeWidth) || 1) / 2 + 0.75}
              />
            </filter>
          )}

          {dashArray && (
            <mask id={revealId} maskUnits="userSpaceOnUse" {...region}>
              <text
                x="0"
                y="0"
                fill="none"
                stroke="#fff"
                strokeWidth={(Number(strokeWidth) || 1) + 2}
                strokeLinejoin="round"
                strokeLinecap="round"
                style={fontStyle}
              >
                {characters.map((char, index) => (
                  <tspan data-stroke-char key={`m-${index}`}>
                    {char}
                  </tspan>
                ))}
              </text>
              <text
                x="0"
                y="0"
                fill="#000"
                stroke="none"
                filter={`url(#${erodeId})`}
                style={fontStyle}
              >
                {characters.map((char, index) => (
                  <tspan key={`e-${index}`}>{char}</tspan>
                ))}
              </text>
            </mask>
          )}

          {castShadow && (
            <filter
              id={shadowId}
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
              {...region}
            >
              <feDropShadow
                dx={lift}
                dy={lift}
                stdDeviation={softness}
                floodColor={shadowColor || strokeColor}
                floodOpacity={SHADOW_OPACITY}
              />
            </filter>
          )}
        </defs>

        {!dashArray && outlineLayer}

        <g filter={castShadow ? `url(#${shadowId})` : undefined}>
          <text
            className="stroke-text__fill"
            x="0"
            y="0"
            fill={fillColor}
            stroke="none"
            style={fontStyle}
            clipPath={
              fillMode === "wipe" && wipeStart ? `url(#${wipeId})` : undefined
            }
          >
            {characters.map((char, index) => (
              <tspan data-fill-char key={`f-${index}`}>
                {char}
              </tspan>
            ))}
          </text>
        </g>

        {dashArray && outlineLayer}
      </svg>
    </Tag>
  );
};

export default StrokeText;
