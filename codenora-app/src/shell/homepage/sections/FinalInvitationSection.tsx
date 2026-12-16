/**
 * SMART ZERO — Section 06: Final Invitation & Minimal Footer (Signature Closing Section)
 *
 * Scoped ownership:
 * - Official React Bits `Topography` organic light-mode contour field scoped strictly
 *   to this closing section (paused off-screen; reduced density on mobile)
 * - Official React Bits `StrokeText` draw-on headline ("YOUR IDEAS DESERVE A CANVAS.")
 * - Calm single-row minimal footer
 */

import React, { useRef } from "react";

import {
  IconArrowRight,
  IconPlus,
} from "../../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../../platform/constants/layers";
import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  useCompactViewport,
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";
import Topography from "../reactbits/Topography";

export interface FinalInvitationSectionProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  onCreateNotebook: () => void;
  onEnterTeacher: () => void;
  onEnterStudent: () => void;
  onAbout?: () => void;
}

export const FinalInvitationSection: React.FC<FinalInvitationSectionProps> = ({
  scrollRootRef,
  onCreateNotebook,
  onEnterTeacher,
  onEnterStudent,
  onAbout,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = usePrefersReducedMotion(sectionRef);
  const compact = useCompactViewport(sectionRef);

  const { hasEntered, isInView, phase, direction } = useSectionChoreography(
    sectionRef,
    scrollRootRef,
    { threshold: 0.1 },
  );

  return (
    <section
      ref={sectionRef}
      aria-label="Create Your Workspace"
      data-testid="home-final-invitation"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className="sz-final-section"
    >
      {/* Closing-only React Bits Topography organic contour background */}
      <div className="sz-final-backdrop" aria-hidden="true">
        <Topography
          color="#3B82F6"
          lightMode={true}
          lineCount={compact ? 14 : 20}
          lineWidth={1.15}
          majorLines={true}
          elevation={0.9}
          foreground={0.22}
          tilt={30}
          speed={0.22}
          direction="forward"
          morph={0.2}
          glow={0.28}
          depthOfField={0.35}
          fog={0.48}
          opacity={0.42}
          hoverEffect="lift"
          clickEffect="pulse"
          mouseInteraction={!compact}
          dpr={compact ? 1.25 : undefined}
          paused={!isInView || reducedMotion}
          style={{ width: "100%", height: "100%" }}
        />
        <div className="sz-final-backdrop-wash" />
      </div>

      {/* Main Closing Invitation */}
      <div
        className="sz-home-inner"
        style={{
          position: "relative",
          zIndex: SZ_LAYERS.CANVAS_CONTENT,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: "18px",
          maxWidth: "820px",
        }}
      >
        <div
          className={`sz-reveal ${hasEntered ? "is-visible" : ""}`}
          style={{ width: "100%" }}
        >
          <AnimatedHeading
            as="h2"
            variant="stroke"
            text="YOUR IDEAS DESERVE A CANVAS."
            active={hasEntered}
            interactiveHover={true}
            accentColor="#2563EB"
            strokeProps={{
              fontSize: 54,
              strokeWidth: 1.6,
              drawDuration: 1.05,
              fillDelay: 0.14,
              stagger: 0.028,
              fillColor: "#101828",
              strokeColor: "#2563EB",
              hoverRedraw: false,
              once: true,
              wipeFrom: "left",
            }}
          />
        </div>

        <p
          className={`sz-reveal sz-reveal-delay-1 ${
            hasEntered ? "is-visible" : ""
          }`}
          style={{
            margin: 0,
            maxWidth: "52ch",
            fontSize: "clamp(15px, 1.35vw, 18px)",
            lineHeight: 1.6,
            color: "#475569",
          }}
        >
          Start creating, exploring and understanding ideas visually with SMART
          ZERO.
        </p>

        <div
          className={`sz-reveal sz-reveal-delay-2 ${
            hasEntered ? "is-visible" : ""
          }`}
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "12px",
            marginTop: "6px",
          }}
        >
          <button
            type="button"
            data-testid="home-final-create-workspace-btn"
            onClick={onCreateNotebook}
            className="sz-glass-button sz-glass-button--primary"
            style={{
              padding: "14px 24px",
              fontSize: "14.5px",
              fontWeight: 700,
              borderRadius: "15px",
            }}
          >
            <IconPlus size={16} color="#ffffff" />
            <span>Create Your Workspace</span>
          </button>

          <button
            type="button"
            onClick={onEnterStudent}
            className="sz-glass-button"
            style={{
              padding: "13px 18px",
              fontSize: "13.5px",
              borderRadius: "15px",
            }}
          >
            <span>Join a Classroom</span>
            <IconArrowRight size={14} color="#2563EB" />
          </button>
        </div>
      </div>

      {/* Minimal Single-Row Footer (Quiet tier) */}
      <footer className="sz-home-inner sz-final-footer">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <strong style={{ color: "#101828", fontWeight: 700 }}>
            SMART ZERO
          </strong>
          <span style={{ color: "#94A3B8" }}>·</span>
          <span>LEARN BY SEEING.</span>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "18px",
          }}
        >
          <button
            type="button"
            onClick={onCreateNotebook}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "#475569",
              fontSize: "12.5px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Visual Notebook
          </button>
          <button
            type="button"
            onClick={onEnterTeacher}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "#475569",
              fontSize: "12.5px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Teacher Studio
          </button>
          <button
            type="button"
            onClick={onEnterStudent}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "#475569",
              fontSize: "12.5px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Student Space
          </button>
          {onAbout && (
            <button
              type="button"
              onClick={onAbout}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                color: "#475569",
                fontSize: "12.5px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              About
            </button>
          )}
        </div>
      </footer>
    </section>
  );
};
