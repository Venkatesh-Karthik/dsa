import { useEffect } from "react";

import { resolveDomOwnership } from "../utils/domOwnership";

export type HeadingLifecycleState =
  | "outside"
  | "arriving"
  | "visible"
  | "departing";

export type HeadingScrollDirection = "down" | "up";

export const GLOBAL_HEADING_SELECTOR =
  "h1, h2, h3, h4, h5, h6, [data-sz-heading]";

export const HEADING_ARRIVE_EVENT = "sz:heading-arrive";
export const HEADING_DEPART_EVENT = "sz:heading-depart";

export const HEADING_MOTION_CONFIG = {
  arrivalDurationMs: 640,
  departureDurationMs: 400,
  enterThreshold: 0.06,
  exitThreshold: 0.015,
  rootMargin: "-3% 0px -3% 0px",
  scrollDeltaPx: 2,
} as const;

interface TrackedHeadingEntry {
  state: HeadingLifecycleState;
  timerId: number | null;
}

const isElementNode = (node: Node): node is Element => node.nodeType === 1;

const shouldTrackHeading = (el: Element): boolean => {
  if (!(el instanceof Element)) {
    return false;
  }
  if (el.getAttribute("data-sz-heading-ignore") === "true") {
    return false;
  }
  if (el.classList.contains("sz-sr-only")) {
    return false;
  }
  // Avoid double-tracking a semantic heading nested inside a custom heading host
  const parentHeading = el.parentElement?.closest(GLOBAL_HEADING_SELECTOR);
  if (
    parentHeading &&
    parentHeading.getAttribute("data-sz-heading-ignore") !== "true"
  ) {
    return false;
  }
  return true;
};

const collectHeadingsInSubtree = (root: Element): Element[] => {
  const results: Element[] = [];
  if (root.matches(GLOBAL_HEADING_SELECTOR) && shouldTrackHeading(root)) {
    results.push(root);
  }
  const descendants = root.querySelectorAll(GLOBAL_HEADING_SELECTOR);
  for (let i = 0; i < descendants.length; i += 1) {
    const candidate = descendants[i];
    if (shouldTrackHeading(candidate)) {
      results.push(candidate);
    }
  }
  return results;
};

/**
 * Global site-wide heading choreography controller.
 * Automatically discovers semantic headings (h1-h6) and [data-sz-heading] elements,
 * tracks scroll direction, and drives reversible arrival/departure states across
 * all routes, modals, workspaces, and dynamically mounted views.
 */
export function useGlobalHeadingChoreography(
  rootRef: React.RefObject<HTMLElement | null>,
  options: { includePortals?: boolean } = {},
): void {
  const { includePortals = true } = options;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }

    const { doc, win } = resolveDomOwnership(root);
    const observeRoot: Element =
      includePortals && doc.body && doc.body.contains(root) ? doc.body : root;
    const tracked = new Map<Element, TrackedHeadingEntry>();
    const lastScrollPositions = new WeakMap<EventTarget, number>();
    let currentDirection: HeadingScrollDirection = "down";
    let scrollRafId: number | null = null;

    const motionQuery = win.matchMedia
      ? win.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    let reducedMotion = Boolean(motionQuery?.matches);

    const clearTimer = (entry: TrackedHeadingEntry) => {
      if (entry.timerId !== null) {
        win.clearTimeout(entry.timerId);
        entry.timerId = null;
      }
    };

    const setHeadingAttributes = (
      el: Element,
      state: HeadingLifecycleState,
      dir: HeadingScrollDirection,
    ) => {
      el.setAttribute("data-heading-choreo", "true");
      el.setAttribute("data-heading-state", state);
      el.setAttribute("data-heading-dir", dir);
    };

    const dispatchHeadingEvent = (
      el: Element,
      eventName: string,
      direction: HeadingScrollDirection,
    ) => {
      try {
        el.dispatchEvent(
          new CustomEvent(eventName, {
            bubbles: false,
            detail: { direction },
          }),
        );
      } catch {
        // Ignore custom event dispatch failures in restricted environments
      }
    };

    const transitionToArriving = (
      el: Element,
      entry: TrackedHeadingEntry,
      dir: HeadingScrollDirection,
    ) => {
      if (reducedMotion) {
        clearTimer(entry);
        entry.state = "visible";
        setHeadingAttributes(el, "visible", dir);
        return;
      }
      if (entry.state === "arriving" || entry.state === "visible") {
        return;
      }
      clearTimer(entry);
      entry.state = "arriving";
      setHeadingAttributes(el, "arriving", dir);
      dispatchHeadingEvent(el, HEADING_ARRIVE_EVENT, dir);

      entry.timerId = win.setTimeout(() => {
        entry.timerId = null;
        if (!el.isConnected) {
          return;
        }
        if (entry.state === "arriving") {
          entry.state = "visible";
          setHeadingAttributes(el, "visible", dir);
        }
      }, HEADING_MOTION_CONFIG.arrivalDurationMs);
    };

    const transitionToDeparting = (
      el: Element,
      entry: TrackedHeadingEntry,
      dir: HeadingScrollDirection,
    ) => {
      if (reducedMotion) {
        clearTimer(entry);
        entry.state = "visible";
        setHeadingAttributes(el, "visible", dir);
        return;
      }
      if (entry.state === "departing" || entry.state === "outside") {
        return;
      }
      clearTimer(entry);
      entry.state = "departing";
      setHeadingAttributes(el, "departing", dir);
      dispatchHeadingEvent(el, HEADING_DEPART_EVENT, dir);

      entry.timerId = win.setTimeout(() => {
        entry.timerId = null;
        if (!el.isConnected) {
          return;
        }
        if (entry.state === "departing") {
          entry.state = "outside";
          setHeadingAttributes(el, "outside", dir);
        }
      }, HEADING_MOTION_CONFIG.departureDurationMs);
    };

    const IntersectionObserverCtor = win.IntersectionObserver;
    const observer = IntersectionObserverCtor
      ? new IntersectionObserverCtor(
          (entries) => {
            for (let i = 0; i < entries.length; i += 1) {
              const ioEntry = entries[i];
              const el = ioEntry.target;
              const entry = tracked.get(el);
              if (!entry) {
                continue;
              }

              const rect = ioEntry.boundingClientRect;
              const iRect = ioEntry.intersectionRect;
              const hasZeroLayout =
                rect.width === 0 &&
                rect.height === 0 &&
                iRect.width === 0 &&
                iRect.height === 0;

              if (hasZeroLayout || reducedMotion) {
                clearTimer(entry);
                entry.state = "visible";
                setHeadingAttributes(el, "visible", currentDirection);
                continue;
              }

              const rootHeight =
                ioEntry.rootBounds?.height ?? win.innerHeight ?? 768;
              const isTallHeading = rect.height > rootHeight * 0.55;
              const isEntering =
                ioEntry.isIntersecting &&
                (ioEntry.intersectionRatio >=
                  HEADING_MOTION_CONFIG.enterThreshold ||
                  (isTallHeading && ioEntry.intersectionRatio > 0));
              const isLeaving =
                !ioEntry.isIntersecting ||
                ioEntry.intersectionRatio < HEADING_MOTION_CONFIG.exitThreshold;

              if (isEntering) {
                transitionToArriving(el, entry, currentDirection);
              } else if (isLeaving) {
                const rootTop = ioEntry.rootBounds?.top ?? 0;
                const exitDir: HeadingScrollDirection =
                  rect.top < rootTop ? "down" : "up";
                transitionToDeparting(el, entry, exitDir);
              }
            }
          },
          {
            threshold: [
              0,
              HEADING_MOTION_CONFIG.exitThreshold,
              HEADING_MOTION_CONFIG.enterThreshold,
              0.25,
            ],
            rootMargin: HEADING_MOTION_CONFIG.rootMargin,
          },
        )
      : null;

    const registerHeading = (el: Element) => {
      if (tracked.has(el) || !shouldTrackHeading(el)) {
        return;
      }

      const rect = el.getBoundingClientRect();
      const hasZeroLayout = rect.width === 0 && rect.height === 0;

      if (!observer || reducedMotion || hasZeroLayout) {
        const entry: TrackedHeadingEntry = {
          state: "visible",
          timerId: null,
        };
        tracked.set(el, entry);
        setHeadingAttributes(el, "visible", currentDirection);
        if (observer && !reducedMotion) {
          observer.observe(el);
        }
        return;
      }

      const entry: TrackedHeadingEntry = {
        state: "outside",
        timerId: null,
      };
      tracked.set(el, entry);
      setHeadingAttributes(el, "outside", currentDirection);
      observer.observe(el);
    };

    const unregisterHeading = (el: Element) => {
      const entry = tracked.get(el);
      if (!entry) {
        return;
      }
      clearTimer(entry);
      tracked.delete(el);
      observer?.unobserve(el);
    };

    const unregisterSubtree = (node: Element) => {
      unregisterHeading(node);
      const descendants = node.querySelectorAll("[data-heading-choreo='true']");
      for (let i = 0; i < descendants.length; i += 1) {
        unregisterHeading(descendants[i]);
      }
    };

    // Initial discovery across the mounted application shell (and portals if enabled)
    const initialHeadings = collectHeadingsInSubtree(observeRoot);
    for (let i = 0; i < initialHeadings.length; i += 1) {
      registerHeading(initialHeadings[i]);
    }

    // Track scroll direction passively across window and any nested scroll container
    const updateScrollDirection = (target: EventTarget) => {
      let nextTop = 0;
      if (target === win || target === doc || target === doc.documentElement) {
        nextTop = win.scrollY ?? doc.documentElement?.scrollTop ?? 0;
      } else if (target instanceof Element) {
        nextTop = target.scrollTop;
      } else {
        return;
      }

      const prevTop = lastScrollPositions.get(target);
      if (prevTop === undefined) {
        lastScrollPositions.set(target, nextTop);
        return;
      }
      const delta = nextTop - prevTop;
      if (Math.abs(delta) >= HEADING_MOTION_CONFIG.scrollDeltaPx) {
        currentDirection = delta > 0 ? "down" : "up";
        lastScrollPositions.set(target, nextTop);
      }
    };

    const handleScroll = (event: Event) => {
      const target = event.target ?? win;
      if (scrollRafId !== null) {
        return;
      }
      scrollRafId = win.requestAnimationFrame(() => {
        scrollRafId = null;
        updateScrollDirection(target);
      });
    };

    observeRoot.addEventListener("scroll", handleScroll, {
      capture: true,
      passive: true,
    });
    win.addEventListener("scroll", handleScroll, { passive: true });

    // Subtree-scoped MutationObserver for dynamically rendered views, dialogs & modals
    const MutationObserverCtor = win.MutationObserver;
    const mutationObserver = MutationObserverCtor
      ? new MutationObserverCtor((mutations) => {
          for (let i = 0; i < mutations.length; i += 1) {
            const mutation = mutations[i];
            for (let j = 0; j < mutation.addedNodes.length; j += 1) {
              const added = mutation.addedNodes[j];
              if (!isElementNode(added)) {
                continue;
              }
              const headings = collectHeadingsInSubtree(added);
              for (let k = 0; k < headings.length; k += 1) {
                registerHeading(headings[k]);
              }
            }
            for (let j = 0; j < mutation.removedNodes.length; j += 1) {
              const removed = mutation.removedNodes[j];
              if (!isElementNode(removed)) {
                continue;
              }
              unregisterSubtree(removed);
            }
          }
        })
      : null;

    mutationObserver?.observe(observeRoot, { childList: true, subtree: true });

    const handleMotionChange = () => {
      reducedMotion = Boolean(motionQuery?.matches);
      if (reducedMotion) {
        tracked.forEach((entry, el) => {
          clearTimer(entry);
          entry.state = "visible";
          setHeadingAttributes(el, "visible", currentDirection);
        });
      }
    };
    motionQuery?.addEventListener?.("change", handleMotionChange);

    return () => {
      if (scrollRafId !== null) {
        win.cancelAnimationFrame(scrollRafId);
      }
      observeRoot.removeEventListener("scroll", handleScroll, true);
      win.removeEventListener("scroll", handleScroll);
      mutationObserver?.disconnect();
      observer?.disconnect();
      motionQuery?.removeEventListener?.("change", handleMotionChange);
      tracked.forEach((entry) => {
        clearTimer(entry);
      });
      tracked.clear();
    };
  }, [rootRef, includePortals]);
}
