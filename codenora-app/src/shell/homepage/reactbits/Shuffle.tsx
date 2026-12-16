/**
 * Official React Bits Component Reference: Shuffle Text
 * Source: https://www.reactbits.dev/text-animations/shuffle (Shuffle-TS-CSS)
 *
 * Adapted onto SMART ZERO's unified TypeScript + rAF motion system:
 * - Zero extra runtime animation engine (integrated cleanly with scrollMotionEngine)
 * - Word-preserving responsive layout (zero layout shift / zero mid-word breaks)
 * - Derived DOM ownership via `resolveDomOwnership`
 * - Supports directional entrance, bidirectional re-trigger (`active`), and radial hover scramble
 */

import React, { useEffect, useMemo, useRef, useState } from "react";

import { resolveDomOwnership } from "../../../platform/utils/domOwnership";
import { HEADING_ARRIVE_EVENT } from "../../../platform/motion/headingChoreography";

import "./Shuffle.css";

export interface ShuffleProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
  shuffleDirection?: "left" | "right" | "up" | "down";
  duration?: number;
  maxDelay?: number;
  tag?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "span";
  shuffleTimes?: number;
  animationMode?: "evenodd" | "sequence" | "center" | "random";
  stagger?: number;
  scrambleCharset?: string;
  color?: string;
  accentColor?: string;
  triggerOnHover?: boolean;
  hoverRadius?: number;
  effect?: "slide" | "flip" | "blur";
  respectReducedMotion?: boolean;
  once?: boolean;
  active?: boolean;
  onShuffleComplete?: () => void;
}

const DEFAULT_CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789∑∆λ";

function computeOffsets(
  count: number,
  mode: ShuffleProps["animationMode"],
  stagger: number,
  maxDelay: number,
): number[] {
  if (count <= 0) {
    return [];
  }
  if (mode === "sequence") {
    return Array.from({ length: count }, (_, i) => i * stagger * 1000);
  }
  if (mode === "center") {
    const mid = (count - 1) / 2;
    return Array.from(
      { length: count },
      (_, i) => Math.abs(i - mid) * stagger * 1000,
    );
  }
  if (mode === "random") {
    const cap = Math.max(80, maxDelay * 1000 || count * stagger * 650);
    return Array.from(
      { length: count },
      (_, i) => (((i * 73 + 19) % 100) / 100) * cap,
    );
  }
  // Default 'evenodd' matching React Bits
  const oddCount = Math.floor(count / 2);
  const evenStart = oddCount
    ? (0.28 + Math.max(0, oddCount - 1) * stagger) * 320
    : 0;
  return Array.from({ length: count }, (_, i) =>
    i % 2 === 1
      ? Math.floor(i / 2) * stagger * 1000
      : evenStart + (i / 2) * stagger * 1000,
  );
}

const easeOutCubic = (t: number) =>
  1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const Shuffle: React.FC<ShuffleProps> = ({
  text,
  className = "",
  style,
  shuffleDirection = "right",
  duration = 0.42,
  maxDelay = 0.25,
  tag = "h2",
  shuffleTimes = 2,
  animationMode = "evenodd",
  stagger = 0.022,
  scrambleCharset = DEFAULT_CHARSET,
  color,
  accentColor = "#2563EB",
  triggerOnHover = false,
  hoverRadius = 88,
  effect = "slide",
  respectReducedMotion = true,
  once = true,
  active = true,
  onShuffleComplete,
}) => {
  const rootRef = useRef<HTMLElement | null>(null);
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [playNonce, setPlayNonce] = useState(0);
  const prevActiveRef = useRef<boolean>(false);
  const completedOnceRef = useRef<boolean>(false);
  const onCompleteRef = useRef(onShuffleComplete);
  onCompleteRef.current = onShuffleComplete;

  const words = useMemo(() => String(text || "").split(/(\s+)/), [text]);
  const charsList = useMemo(() => {
    const list: Array<{
      char: string;
      wordIdx: number;
      globalIdx: number;
      isSpace: boolean;
    }> = [];
    let g = 0;
    words.forEach((segment, wordIdx) => {
      if (!segment) {
        return;
      }
      for (const ch of Array.from(segment)) {
        const isSpace = /\s/.test(ch);
        list.push({
          char: ch,
          wordIdx,
          globalIdx: isSpace ? -1 : g++,
          isSpace,
        });
      }
    });
    return list;
  }, [words]);

  const totalNonSpace = useMemo(
    () => charsList.filter((item) => !item.isSpace).length,
    [charsList],
  );

  // Trigger whenever active enters true (respecting one-shot stability when `once` is set)
  useEffect(() => {
    if (active && !prevActiveRef.current) {
      if (!once || !completedOnceRef.current) {
        completedOnceRef.current = true;
        setPlayNonce((n) => n + 1);
      }
    }
    prevActiveRef.current = active;
  }, [active, once]);

  useEffect(() => {
    if (active && !once) {
      setPlayNonce((n) => n + 1);
    }
  }, [text, active, once]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || once) {
      return undefined;
    }
    const handleArrive = () => {
      if (active) {
        setPlayNonce((n) => n + 1);
      }
    };
    el.addEventListener(HEADING_ARRIVE_EVENT, handleArrive);
    return () => {
      el.removeEventListener(HEADING_ARRIVE_EVENT, handleArrive);
    };
  }, [active, once]);

  // Run smooth rAF character animation without layout shifts
  useEffect(() => {
    const el = rootRef.current;
    if (!el || totalNonSpace === 0) {
      return undefined;
    }

    const { win } = resolveDomOwnership(el);
    if (!win) {
      return undefined;
    }

    const reduced =
      respectReducedMotion &&
      Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

    const nodes = charRefs.current.filter((n): n is HTMLSpanElement =>
      Boolean(n),
    );
    const restoreAll = () => {
      nodes.forEach((node) => {
        const targetChar = node.dataset.origChar ?? "";
        node.textContent = targetChar;
        node.style.transform = "";
        node.style.filter = "";
        node.style.opacity = "";
        node.style.color = "";
      });
    };

    if (reduced || !active) {
      restoreAll();
      if (reduced && active) {
        onCompleteRef.current?.();
      }
      return undefined;
    }

    const charset = scrambleCharset || DEFAULT_CHARSET;
    const durMs = Math.max(180, duration * 1000);
    const rolls = Math.max(1, Math.floor(shuffleTimes));
    const offsets = computeOffsets(
      totalNonSpace,
      animationMode,
      stagger,
      maxDelay,
    );
    const totalEndMs = offsets.reduce((m, v) => Math.max(m, v), 0) + durMs + 16;

    const startTime = win.performance?.now() ?? Date.now();
    const axisDir =
      shuffleDirection === "left" || shuffleDirection === "up" ? -1 : 1;
    const isVertical = shuffleDirection === "up" || shuffleDirection === "down";

    let rafId = 0;
    const pickGlyph = (seed: number) =>
      charset.charAt(Math.abs(seed) % charset.length);

    const tick = (now: number) => {
      const elapsed = now - startTime;
      nodes.forEach((node, idx) => {
        const orig = node.dataset.origChar ?? "";
        const delay = offsets[idx] ?? 0;
        if (elapsed < delay) {
          node.textContent = pickGlyph(idx + Math.floor(elapsed / 42));
          node.style.opacity = "0.55";
          node.style.color = accentColor;
          return;
        }
        const local = (elapsed - delay) / durMs;
        if (local >= 1) {
          if (node.textContent !== orig) {
            node.textContent = orig;
          }
          node.style.transform = "";
          node.style.filter = "";
          node.style.opacity = "";
          node.style.color = "";
          return;
        }
        const eased = easeOutCubic(local);
        const step = Math.floor(eased * (rolls + 1));
        if (step < rolls) {
          node.textContent = pickGlyph(idx * 17 + step * 31);
          node.style.color = accentColor;
        } else {
          node.textContent = orig;
          node.style.color = "";
        }

        const shift = (1 - eased) * 5 * axisDir;
        if (effect === "flip") {
          const rot = (1 - eased) * 75 * axisDir;
          node.style.transform = isVertical
            ? `perspective(320px) rotateX(${rot.toFixed(1)}deg)`
            : `perspective(320px) rotateY(${rot.toFixed(1)}deg)`;
        } else if (effect === "blur") {
          node.style.transform = isVertical
            ? `translate3d(0, ${shift.toFixed(2)}px, 0)`
            : `translate3d(${shift.toFixed(2)}px, 0, 0)`;
          node.style.filter = `blur(${((1 - eased) * 2.2).toFixed(2)}px)`;
        } else {
          node.style.transform = isVertical
            ? `translate3d(0, ${shift.toFixed(2)}px, 0)`
            : `translate3d(${shift.toFixed(2)}px, 0, 0)`;
        }
        node.style.opacity = (0.45 + 0.55 * eased).toFixed(3);
      });

      if (elapsed < totalEndMs) {
        rafId = win.requestAnimationFrame(tick);
      } else {
        restoreAll();
        onCompleteRef.current?.();
      }
    };

    rafId = win.requestAnimationFrame(tick);

    return () => {
      win.cancelAnimationFrame?.(rafId);
      restoreAll();
    };
  }, [
    playNonce,
    active,
    totalNonSpace,
    duration,
    maxDelay,
    stagger,
    shuffleTimes,
    animationMode,
    scrambleCharset,
    shuffleDirection,
    accentColor,
    effect,
    respectReducedMotion,
  ]);

  // Subtle interactive character wave on pointer hover / cursor move
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !triggerOnHover || totalNonSpace === 0) {
      return undefined;
    }
    const { win } = resolveDomOwnership(el);
    if (!win) {
      return undefined;
    }

    const reduced =
      respectReducedMotion &&
      Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    if (reduced) {
      return undefined;
    }

    const charset = scrambleCharset || DEFAULT_CHARSET;
    const cooldowns = new Map<HTMLSpanElement, number>();
    let resetTimers: number[] = [];

    const pulseNode = (node: HTMLSpanElement, seed: number) => {
      const now = win.performance?.now() ?? Date.now();
      const last = cooldowns.get(node) ?? 0;
      if (now - last < 380) {
        return;
      }
      cooldowns.set(node, now);
      const orig = node.dataset.origChar ?? "";
      node.textContent = charset.charAt((seed * 13) % charset.length);
      node.style.color = accentColor;
      node.style.transform = "translate3d(0, -2px, 0)";
      const timer = win.setTimeout(() => {
        node.textContent = orig;
        node.style.color = "";
        node.style.transform = "";
      }, 145);
      resetTimers.push(timer);
    };

    const onPointerMove = (e: PointerEvent) => {
      const nodes = charRefs.current.filter((n): n is HTMLSpanElement =>
        Boolean(n),
      );
      const radius = Math.max(36, hoverRadius);
      nodes.forEach((node, idx) => {
        const rect = node.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
        if (dist <= radius * 0.6) {
          pulseNode(node, idx + Math.round(e.clientX));
        }
      });
    };

    el.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onPointerMove);
      resetTimers.forEach((id) => win.clearTimeout?.(id));
      resetTimers = [];
    };
  }, [
    triggerOnHover,
    hoverRadius,
    totalNonSpace,
    scrambleCharset,
    accentColor,
    respectReducedMotion,
  ]);

  charRefs.current = [];
  let charCounter = 0;

  const groupedWords: Array<Array<{ char: string; isSpace: boolean }>> = [];
  let currentWord: Array<{ char: string; isSpace: boolean }> = [];
  for (const item of charsList) {
    if (item.isSpace) {
      if (currentWord.length) {
        groupedWords.push(currentWord);
        currentWord = [];
      }
      groupedWords.push([{ char: item.char, isSpace: true }]);
    } else {
      currentWord.push({ char: item.char, isSpace: false });
    }
  }
  if (currentWord.length) {
    groupedWords.push(currentWord);
  }

  const Tag = tag as React.ElementType;

  return (
    <Tag
      ref={rootRef}
      data-reactbits-component="Shuffle"
      aria-label={text}
      className={`rb-shuffle-heading ${className}`.trim()}
      style={{ ...(color ? { color } : {}), ...style }}
    >
      <span className="rb-shuffle-visually-hidden">{text}</span>
      {groupedWords.map((word, wIdx) => {
        if (word.length === 1 && word[0].isSpace) {
          return (
            <span
              key={`sp-${wIdx}`}
              aria-hidden="true"
              className="rb-shuffle-char rb-shuffle-char--space"
            >
              {" "}
            </span>
          );
        }
        return (
          <span
            key={`w-${wIdx}`}
            aria-hidden="true"
            className="rb-shuffle-word"
          >
            {word.map((item, cIdx) => {
              const idx = charCounter++;
              return (
                <span
                  key={`c-${wIdx}-${cIdx}`}
                  ref={(node) => {
                    charRefs.current[idx] = node;
                  }}
                  data-orig-char={item.char}
                  className="rb-shuffle-char"
                >
                  {item.char}
                </span>
              );
            })}
          </span>
        );
      })}
    </Tag>
  );
};

export default Shuffle;
