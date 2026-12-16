/**
 * SMART ZERO Homepage — Selective Scroll Choreography & Motion Engine
 *
 * Coordinates intentional 3-tier motion pacing across homepage sections:
 * - Signature sections: scroll-linked entrance/exit transforms via CSS variables (no per-pixel React renders)
 * - Supporting sections: one-shot smooth fade-up + Shuffle typography reveals
 * - Quiet sections: calm content reveal prioritizing usability and clarity
 *
 * Strictly derives DOM ownership (`resolveDomOwnership`) and honors `prefers-reduced-motion`.
 */

import { useEffect, useRef, useState } from "react";

import { resolveDomOwnership } from "../../../platform/utils/domOwnership";

import type React from "react";

export type ScrollDirection = "down" | "up";
export type SectionScrollPhase = "before" | "active" | "exiting";

export const HOMEPAGE_MOTION_CONFIG = {
  easeLiquid: "cubic-bezier(0.16, 1, 0.3, 1)",
  heroStaggerMs: {
    backdrop: 0,
    branding: 80,
    headline: 120,
    techText: 210,
    subcopy: 300,
    actions: 380,
    scrollCue: 500,
  },
  sectionRevealThreshold: 0.14,
  demoAutoStepMs: 3200,
  heroMicroSlats: {
    preset: "swell" as const,
    color: "#3B82F6",
    glintColor: "#FFFFFF",
    backgroundColor: "#EEF4FF",
    slatWidth: 11,
    slatHeight: 26,
    gap: 4,
    roundness: 0.82,
    scale: 1.04,
    speed: 0.72,
    direction: 244,
    chop: 0.56,
    stretch: 0.2,
    glint: 1.08,
    contrast: 1.38,
    perspective: 0.68,
    fog: 0.42,
    interactive: true,
    cursorStrength: 0.9,
    cursorSize: 48,
    swirl: 0.18,
    trail: 0.42,
    lean: 0.36,
    intro: true,
    introDuration: 1.1,
  },
} as const;

export function detectReducedMotion(win?: Window | null): boolean {
  try {
    return Boolean(
      win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
    );
  } catch {
    return false;
  }
}

export function usePrefersReducedMotion(
  ref?: React.RefObject<HTMLElement | null>,
): boolean {
  const [reduced, setReduced] = useState<boolean>(false);

  useEffect(() => {
    const { win } = resolveDomOwnership(ref?.current);
    if (!win?.matchMedia) {
      return;
    }

    const query = win.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(Boolean(query.matches));

    const handleChange = (e: MediaQueryListEvent) => {
      setReduced(Boolean(e.matches));
    };

    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", handleChange);
      return () => query.removeEventListener("change", handleChange);
    }
    return undefined;
  }, [ref]);

  return reduced;
}

export function useCompactViewport(
  ref?: React.RefObject<HTMLElement | null>,
): boolean {
  const [compact, setCompact] = useState<boolean>(false);

  useEffect(() => {
    const { win } = resolveDomOwnership(ref?.current);
    if (!win?.matchMedia) {
      return;
    }

    const query = win.matchMedia("(max-width: 767px)");
    setCompact(Boolean(query.matches));

    const handleChange = (e: MediaQueryListEvent) => {
      setCompact(Boolean(e.matches));
    };

    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", handleChange);
      return () => query.removeEventListener("change", handleChange);
    }
    return undefined;
  }, [ref]);

  return compact;
}

export interface SectionScrollState {
  isInView: boolean;
  hasEntered: boolean;
  phase: SectionScrollPhase;
  direction: ScrollDirection;
  /** Normalized 0..1 entrance progress through viewport bottom */
  progress: number;
  /** Normalized 0..1 exit progress above viewport top */
  exitProgress: number;
}

/**
 * Coordinates section visibility and GPU CSS custom properties (`--sz-section-progress`,
 * `--sz-exit-progress`). General entrances run cleanly once by default (`reversible: false`)
 * so ordinary content and headings remain readable and never flash when scrolling upward,
 * while scroll-linked CSS progress continues returning naturally on reverse scroll.
 */
export function useSectionChoreography(
  sectionRef: React.RefObject<HTMLElement | null>,
  scrollRootRef: React.RefObject<HTMLElement | null>,
  options?: {
    threshold?: number;
    rootMargin?: string;
    trackProgress?: boolean;
    reversible?: boolean;
  },
): SectionScrollState {
  const [state, setState] = useState<SectionScrollState>({
    isInView: true,
    hasEntered: true,
    phase: "active",
    direction: "down",
    progress: 1,
    exitProgress: 0,
  });

  const threshold =
    options?.threshold ?? HOMEPAGE_MOTION_CONFIG.sectionRevealThreshold;
  const rootMargin = options?.rootMargin ?? "0px 0px -6% 0px";
  const trackProgress = options?.trackProgress ?? false;
  const reversible = options?.reversible ?? false;

  const stateRef = useRef<SectionScrollState>(state);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) {
      return undefined;
    }

    const { win } = resolveDomOwnership(el);
    if (!win) {
      return undefined;
    }

    const reduced = detectReducedMotion(win);
    if (reduced) {
      el.dataset.scrollState = "active";
      el.dataset.scrollDir = "down";
      el.style.setProperty("--sz-section-progress", "1");
      el.style.setProperty("--sz-exit-progress", "0");
      const settled: SectionScrollState = {
        isInView: true,
        hasEntered: true,
        phase: "active",
        direction: "down",
        progress: 1,
        exitProgress: 0,
      };
      stateRef.current = settled;
      setState(settled);
      return undefined;
    }

    const root = scrollRootRef.current;
    let lastScrollTop = root?.scrollTop ?? 0;
    let currentDir: ScrollDirection = "down";

    const measureAndSync = () => {
      const rect = el.getBoundingClientRect();
      const rootRect = root?.getBoundingClientRect();
      const viewHeight = rootRect?.height || win.innerHeight || 800;
      const viewTop = rootRect?.top ?? 0;
      const viewBottom = viewTop + viewHeight;

      const curScrollTop = root?.scrollTop ?? win.scrollY ?? 0;
      if (Math.abs(curScrollTop - lastScrollTop) > 1) {
        currentDir = curScrollTop >= lastScrollTop ? "down" : "up";
        lastScrollTop = curScrollTop;
      }

      if (rect.height === 0 && (rootRect?.height ?? 0) === 0) {
        el.dataset.scrollState = "active";
        el.dataset.scrollDir = currentDir;
        el.style.setProperty("--sz-section-progress", "1");
        el.style.setProperty("--sz-exit-progress", "0");
        if (
          stateRef.current.phase !== "active" ||
          !stateRef.current.isInView ||
          !stateRef.current.hasEntered
        ) {
          const next: SectionScrollState = {
            isInView: true,
            hasEntered: true,
            phase: "active",
            direction: currentDir,
            progress: 1,
            exitProgress: 0,
          };
          stateRef.current = next;
          setState(next);
        }
        return;
      }

      const rawEnter = (viewBottom - rect.top) / Math.max(1, viewHeight * 0.68);
      const enterProgress = Math.max(0, Math.min(1, rawEnter));

      const exitSpan = Math.max(
        180,
        Math.min(rect.height * 0.5, viewHeight * 0.55),
      );
      const rawExit = (viewTop + exitSpan * 0.35 - rect.bottom) / exitSpan;
      const exitProgress = Math.max(0, Math.min(1, rawExit));

      let nextPhase: SectionScrollPhase = "active";
      if (rect.top >= viewBottom - viewHeight * 0.04) {
        nextPhase = "before";
      } else if (rect.bottom <= viewTop + Math.min(96, rect.height * 0.14)) {
        nextPhase = "exiting";
      }

      const inView = rect.bottom > viewTop + 12 && rect.top < viewBottom - 12;

      el.dataset.scrollState = nextPhase;
      el.dataset.scrollDir = currentDir;
      el.style.setProperty("--sz-section-progress", enterProgress.toFixed(3));
      el.style.setProperty("--sz-exit-progress", exitProgress.toFixed(3));

      const prev = stateRef.current;
      const nextHasEntered =
        reversible && nextPhase === "before" && currentDir === "up"
          ? false
          : prev.hasEntered || inView || nextPhase !== "before";

      if (
        prev.isInView !== inView ||
        prev.phase !== nextPhase ||
        prev.hasEntered !== nextHasEntered ||
        prev.direction !== currentDir
      ) {
        const next: SectionScrollState = {
          isInView: inView,
          hasEntered: nextHasEntered,
          phase: nextPhase,
          direction: currentDir,
          progress: enterProgress,
          exitProgress,
        };
        stateRef.current = next;
        setState(next);
      }
    };

    measureAndSync();

    let observer: IntersectionObserver | null = null;
    if (typeof win.IntersectionObserver === "function") {
      const nextObserver = new win.IntersectionObserver(
        () => {
          measureAndSync();
        },
        {
          root: root || null,
          threshold: [0, threshold, 0.4, 0.85],
          rootMargin,
        },
      );
      nextObserver.observe(el);
      observer = nextObserver;
    }

    let rafId = 0;
    const onScroll = () => {
      if (!trackProgress || rafId) {
        return;
      }
      rafId = win.requestAnimationFrame(() => {
        rafId = 0;
        measureAndSync();
      });
    };

    const scrollTarget = root || win;
    if (trackProgress && scrollTarget) {
      scrollTarget.addEventListener("scroll", onScroll, { passive: true });
      win.addEventListener("resize", onScroll, { passive: true });
    }

    return () => {
      observer?.disconnect();
      if (rafId) {
        win.cancelAnimationFrame?.(rafId);
      }
      if (trackProgress && scrollTarget) {
        scrollTarget.removeEventListener("scroll", onScroll);
        win.removeEventListener("resize", onScroll);
      }
    };
  }, [
    sectionRef,
    scrollRootRef,
    threshold,
    rootMargin,
    trackProgress,
    reversible,
  ]);

  return state;
}

/**
 * Tracks overall scroll direction (`down` | `up`) and localized dark-chapter
 * focus variable (`--sz-intel-focus`) for Section 04 boundary blending.
 */
export function useHomepageAtmosphereSync(
  homepageRef: React.RefObject<HTMLElement | null>,
  intelligenceRef: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const root = homepageRef.current;
    if (!root) {
      return undefined;
    }
    const { win } = resolveDomOwnership(root);
    if (!win) {
      return undefined;
    }

    let lastScrollTop = root.scrollTop;
    let currentDir: ScrollDirection = "down";
    let raf = 0;

    const update = () => {
      raf = 0;
      const curTop = root.scrollTop;
      if (Math.abs(curTop - lastScrollTop) > 1) {
        currentDir = curTop >= lastScrollTop ? "down" : "up";
        lastScrollTop = curTop;
      }

      const maxScroll = Math.max(1, root.scrollHeight - root.clientHeight);
      const ratio = Math.max(0, Math.min(1, curTop / maxScroll));

      let darkFactor = 0;
      const intelEl = intelligenceRef.current;
      if (intelEl) {
        const rootRect = root.getBoundingClientRect();
        const intelRect = intelEl.getBoundingClientRect();
        const vh = rootRect.height || win.innerHeight || 800;
        if (intelRect.height > 0) {
          const centerDist = Math.abs(
            intelRect.top + intelRect.height * 0.5 - (rootRect.top + vh * 0.5),
          );
          const span = Math.max(1, intelRect.height * 0.65 + vh * 0.35);
          darkFactor = Math.max(0, Math.min(1, 1 - centerDist / span));
        }
      }

      root.dataset.scrollDir = currentDir;
      root.style.setProperty("--sz-home-scroll", ratio.toFixed(4));
      root.style.setProperty("--sz-intel-focus", darkFactor.toFixed(3));
    };

    const onScroll = () => {
      if (raf) {
        return;
      }
      raf = win.requestAnimationFrame(update);
    };

    update();
    root.addEventListener("scroll", onScroll, { passive: true });
    win.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (raf) {
        win.cancelAnimationFrame?.(raf);
      }
      root.removeEventListener("scroll", onScroll);
      win.removeEventListener("resize", onScroll);
    };
  }, [homepageRef, intelligenceRef]);
}
