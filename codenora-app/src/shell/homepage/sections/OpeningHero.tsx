/**
 * SMART ZERO — Section 01: Opening Hero Experience (Signature Animation Section)
 *
 * Fixes vertical hierarchy & canvas box allocation so every element occupies
 * independent layout flow with zero headline/paragraph overlap:
 * 1. Eyebrow studio identifier pill (quiet)
 * 2. Primary H1 headline ("IDEAS AREN'T MEANT TO STAY ON PAPER.") — `Shuffle` crisp reveal
 * 3. Emphasized statement ("THEY SHOULD COME ALIVE.") — `ParticleText` (`#101828` -> `#2563EB`)
 * 4. Supporting paragraph — clean static readable editorial copy strictly below in flow
 * 5. Primary & secondary CTAs (`Create a Notebook`, `Explore Interactive Demo`)
 * 6. Right-aligned optical glass cue & bottom scroll prompt
 *
 * Scopes React Bits `MicroSlats` strictly to this Hero section (paused off-screen).
 */

import React, { useEffect, useRef, useState } from "react";

import {
  IconArrowRight,
  IconPlus,
} from "../../../components/icons/PlatformIcons";
import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  HOMEPAGE_MOTION_CONFIG,
  useCompactViewport,
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";
import MicroSlats from "../reactbits/MicroSlats";

export interface OpeningHeroProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  onCreateNotebook: () => void;
  onExploreDemo: () => void;
}

export const OpeningHero: React.FC<OpeningHeroProps> = ({
  scrollRootRef,
  onCreateNotebook,
  onExploreDemo,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [entered, setEntered] = useState(true);
  const reducedMotion = usePrefersReducedMotion(sectionRef);
  const compact = useCompactViewport(sectionRef);

  const { isInView, phase, direction } = useSectionChoreography(
    sectionRef,
    scrollRootRef,
    {
      threshold: 0.08,
      trackProgress: true,
    },
  );

  useEffect(() => {
    setEntered(true);
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="SMART ZERO Opening"
      data-testid="home-opening-hero"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className={`sz-hero ${entered ? "is-entered" : ""}`}
    >
      {/* Hero-scoped React Bits MicroSlats background (paused off-screen) */}
      <div
        className={`sz-hero__backdrop ${entered ? "is-ready" : ""}`}
        aria-hidden="true"
      >
        <MicroSlats
          {...HOMEPAGE_MOTION_CONFIG.heroMicroSlats}
          slatWidth={
            compact ? 13 : HOMEPAGE_MOTION_CONFIG.heroMicroSlats.slatWidth
          }
          gap={compact ? 4.5 : HOMEPAGE_MOTION_CONFIG.heroMicroSlats.gap}
          paused={!isInView || reducedMotion}
          style={{ width: "100%", height: "100%" }}
        />
        <div className="sz-hero__backdrop-wash" />
      </div>

      {/* Main Editorial Hero Composition */}
      <div className="sz-home-inner sz-hero__content">
        <div className="sz-hero__primary-col">
          {/* 01. Primary Headline (natural flow, zero overlap) */}
          <AnimatedHeading
            as="h1"
            variant="shuffle"
            text="IDEAS AREN'T MEANT TO STAY ON PAPER."
            active={entered}
            interactiveHover={true}
            className="sz-hero__headline-lead"
            shuffleProps={{
              duration: 0.36,
              stagger: 0.012,
              once: false,
              accentColor: "#2563EB",
            }}
          />

          {/* 03. Emphasized Hero Statement in Dedicated Reserved Flow Slot (`ParticleText`) */}
          <div className="sz-hero__particle-slot">
            <AnimatedHeading
              as="div"
              variant="particle"
              text="THEY SHOULD COME ALIVE."
              active={entered}
              particleProps={{
                align: compact ? "center" : "left",
                color: "#101828",
                highlightColor: "#2563EB",
                density: compact ? 5 : 4,
                paused: !isInView || reducedMotion,
                fontSize: compact
                  ? "clamp(1.6rem, 6.5vw, 2.3rem)"
                  : "clamp(2.25rem, 4.3vw, 3.85rem)",
              }}
            />
          </div>

          {/* 04. Supporting Paragraph — guaranteed independent vertical space */}
          <p className="sz-hero__subcopy">
            A Pure Liquid Glass digital whiteboard where visual notebooks,
            structured diagrams, and live classrooms move together as you think.
          </p>

          {/* 05. Primary & Secondary Actions */}
          <div className="sz-hero__actions">
            <button
              type="button"
              data-testid="home-create-notebook-btn"
              onClick={onCreateNotebook}
              className="sz-glass-button sz-glass-button--primary sz-hero__cta-btn"
            >
              <IconPlus size={17} color="#ffffff" />
              <span>Create a Notebook</span>
            </button>

            <button
              type="button"
              data-testid="home-explore-demo-btn"
              onClick={onExploreDemo}
              className="sz-glass-button sz-hero__cta-btn"
            >
              <span>Explore Interactive Demo</span>
              <IconArrowRight size={15} color="#2563EB" />
            </button>
          </div>
        </div>

        {/* Asymmetric Optical Glass Spatial Hint */}
        <aside className="sz-home-glass-shell sz-hero__aside-note">
          <div className="sz-hero__aside-kicker">
            Interactive Typography &amp; Canvas
          </div>
          <p className="sz-hero__aside-copy">
            Move your pointer across the title particles to scatter and reform
            them, or click to pulse—then scroll down inside a live SMART ZERO
            whiteboard.
          </p>
        </aside>
      </div>

      {/* Scroll Indicator */}
      <div className="sz-home-inner sz-hero__scroll-row">
        <button
          type="button"
          onClick={onExploreDemo}
          className="sz-hero__scroll-cue"
        >
          <span className="sz-hero__scroll-dot" />
          <span>Scroll to step inside the board</span>
          <span
            aria-hidden="true"
            style={{ display: "inline-flex", transform: "rotate(90deg)" }}
          >
            <IconArrowRight size={13} color="#2563EB" />
          </span>
        </button>
      </div>
    </section>
  );
};
