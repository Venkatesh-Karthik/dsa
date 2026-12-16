/**
 * SMART ZERO — Section 04: Visual Intelligence Section
 *
 * Transitions from light Liquid Glass into a deep midnight-navy atmosphere.
 * Uses:
 * - Official React Bits `TechText` on "MADE VISIBLE."
 * - Local `IntelligenceGlyphBackdrop` (explicit stand-in because React Bits Pro
 *   Terminal Rain source requires license authentication)
 * - Interactive spatial learning-domain explorer (CS, Algorithms, Mathematics,
 *   Physics, Chemistry, Biology) without a generic 6-card feature grid.
 */

import React, { useEffect, useRef, useState } from "react";

import { AnimatedHeading } from "../components/AnimatedHeading";
import { IntelligenceGlyphBackdrop } from "../components/IntelligenceGlyphBackdrop";
import { getDitherArtworkForDomain } from "../data/ditherArtworks";
import {
  LEARNING_DOMAINS,
  type LearningDomainSpec,
} from "../data/homepageContent";
import {
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";
import DitherVeil from "../reactbits/DitherVeil";

export interface IntelligenceSectionProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  sectionDomRef?: React.RefObject<HTMLElement | null>;
  selectedDomainId?: LearningDomainSpec["id"];
}

function DomainVisualCanvas({ domain }: { domain: LearningDomainSpec }) {
  if (domain.id === "cs") {
    return (
      <svg viewBox="0 0 480 220" width="100%" height="210" aria-hidden="true">
        <defs>
          <marker
            id="sz-intel-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
          </marker>
        </defs>
        {[
          { x: 34, label: "10", tag: "head" },
          { x: 158, label: "15", tag: "inserted" },
          { x: 282, label: "20", tag: "next" },
        ].map((n, i) => (
          <g key={n.label}>
            <rect
              x={n.x}
              y={76}
              width="86"
              height="52"
              rx="12"
              fill={
                i === 1 ? "rgba(56, 189, 248, 0.16)" : "rgba(30, 41, 59, 0.72)"
              }
              stroke={i === 1 ? "#38BDF8" : "rgba(148, 163, 184, 0.45)"}
              strokeWidth="1.6"
            />
            <text
              x={n.x + 43}
              y={107}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="16"
              fontWeight="700"
              fontFamily="var(--sz-font-mono)"
            >
              {n.label}
            </text>
            <text
              x={n.x + 43}
              y={60}
              textAnchor="middle"
              fill="#7DD3FC"
              fontSize="11"
              fontFamily="var(--sz-font-mono)"
            >
              {n.tag}
            </text>
          </g>
        ))}
        <line
          x1="120"
          y1="102"
          x2="152"
          y2="102"
          stroke="#38BDF8"
          strokeWidth="2"
          markerEnd="url(#sz-intel-arrow)"
        />
        <line
          x1="244"
          y1="102"
          x2="276"
          y2="102"
          stroke="#38BDF8"
          strokeWidth="2"
          markerEnd="url(#sz-intel-arrow)"
        />
        <line
          x1="368"
          y1="102"
          x2="404"
          y2="102"
          stroke="#64748B"
          strokeWidth="2"
        />
        <text
          x="426"
          y="106"
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="12"
          fontFamily="var(--sz-font-mono)"
        >
          null
        </text>
      </svg>
    );
  }

  if (domain.id === "algorithms") {
    const nodes = [
      { id: "A", x: 64, y: 112, active: true },
      { id: "B", x: 162, y: 56, active: true },
      { id: "C", x: 162, y: 168, active: false },
      { id: "D", x: 274, y: 56, active: true },
      { id: "K", x: 342, y: 132, active: true },
      { id: "P", x: 422, y: 92, active: true },
    ];
    const edges = [
      [0, 1, "5", true],
      [0, 2, "5", false],
      [1, 3, "3", true],
      [1, 2, "4", false],
      [3, 4, "16", true],
      [4, 5, "4", true],
    ] as const;

    return (
      <svg viewBox="0 0 480 220" width="100%" height="210" aria-hidden="true">
        {edges.map(([a, b, w, hot], idx) => (
          <g key={idx}>
            <line
              x1={nodes[a].x}
              y1={nodes[a].y}
              x2={nodes[b].x}
              y2={nodes[b].y}
              stroke={hot ? "#60A5FA" : "rgba(148, 163, 184, 0.3)"}
              strokeWidth={hot ? 2.4 : 1.3}
            />
            <text
              x={(nodes[a].x + nodes[b].x) / 2}
              y={(nodes[a].y + nodes[b].y) / 2 - 7}
              textAnchor="middle"
              fill={hot ? "#93C5FD" : "#64748B"}
              fontSize="11"
              fontFamily="var(--sz-font-mono)"
            >
              {w}
            </text>
          </g>
        ))}
        {nodes.map((n) => (
          <g key={n.id}>
            <circle
              cx={n.x}
              cy={n.y}
              r="20"
              fill={
                n.active ? "rgba(37, 99, 235, 0.34)" : "rgba(15, 23, 42, 0.8)"
              }
              stroke={n.active ? "#60A5FA" : "#475569"}
              strokeWidth={n.active ? 2 : 1.4}
            />
            <text
              x={n.x}
              y={n.y + 5}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--sz-font-mono)"
            >
              {n.id}
            </text>
          </g>
        ))}
      </svg>
    );
  }

  if (domain.id === "math") {
    return (
      <svg viewBox="0 0 480 220" width="100%" height="210" aria-hidden="true">
        <line
          x1="44"
          y1="176"
          x2="444"
          y2="176"
          stroke="rgba(148, 163, 184, 0.38)"
          strokeWidth="1.4"
        />
        <line
          x1="76"
          y1="26"
          x2="76"
          y2="196"
          stroke="rgba(148, 163, 184, 0.38)"
          strokeWidth="1.4"
        />
        <path
          d="M 86 164 C 156 154, 210 56, 286 78 C 344 96, 392 42, 434 32"
          fill="none"
          stroke="#A78BFA"
          strokeWidth="2.8"
        />
        <line
          x1="150"
          y1="144"
          x2="314"
          y2="46"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeDasharray="5 4"
        />
        <circle cx="222" cy="101" r="6" fill="#38BDF8" />
        <text
          x="236"
          y="96"
          fill="#E0F2FE"
          fontSize="11.5"
          fontFamily="var(--sz-font-mono)"
        >
          tangent slope m = f′(x₀)
        </text>
      </svg>
    );
  }

  if (domain.id === "physics") {
    return (
      <svg viewBox="0 0 480 220" width="100%" height="210" aria-hidden="true">
        <rect
          x="196"
          y="88"
          width="68"
          height="50"
          rx="10"
          fill="rgba(56, 189, 248, 0.16)"
          stroke="#38BDF8"
          strokeWidth="2"
        />
        <text
          x="230"
          y="118"
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="14"
          fontWeight="700"
          fontFamily="var(--sz-font-mono)"
        >
          m
        </text>
        <line
          x1="230"
          y1="88"
          x2="230"
          y2="28"
          stroke="#60A5FA"
          strokeWidth="2.4"
        />
        <text
          x="242"
          y="42"
          fill="#93C5FD"
          fontSize="12"
          fontFamily="var(--sz-font-mono)"
        >
          N
        </text>
        <line
          x1="230"
          y1="138"
          x2="230"
          y2="196"
          stroke="#A78BFA"
          strokeWidth="2.4"
        />
        <text
          x="242"
          y="190"
          fill="#C4B5FD"
          fontSize="12"
          fontFamily="var(--sz-font-mono)"
        >
          mg
        </text>
        <line
          x1="264"
          y1="113"
          x2="368"
          y2="113"
          stroke="#34D399"
          strokeWidth="2.6"
        />
        <text
          x="378"
          y="117"
          fill="#6EE7B7"
          fontSize="12"
          fontFamily="var(--sz-font-mono)"
        >
          F = ma
        </text>
      </svg>
    );
  }

  if (domain.id === "chemistry") {
    return (
      <svg viewBox="0 0 480 220" width="100%" height="210" aria-hidden="true">
        <line
          x1="240"
          y1="82"
          x2="156"
          y2="146"
          stroke="#818CF8"
          strokeWidth="3"
        />
        <line
          x1="240"
          y1="82"
          x2="324"
          y2="146"
          stroke="#818CF8"
          strokeWidth="3"
        />
        <circle
          cx="240"
          cy="82"
          r="28"
          fill="rgba(129, 140, 248, 0.24)"
          stroke="#818CF8"
          strokeWidth="2"
        />
        <text
          x="240"
          y="87"
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="16"
          fontWeight="700"
        >
          O
        </text>
        {[
          { x: 156, y: 146 },
          { x: 324, y: 146 },
        ].map((h, i) => (
          <g key={i}>
            <circle
              cx={h.x}
              cy={h.y}
              r="21"
              fill="rgba(56, 189, 248, 0.18)"
              stroke="#38BDF8"
              strokeWidth="2"
            />
            <text
              x={h.x}
              y={h.y + 5}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="14"
              fontWeight="700"
            >
              H
            </text>
          </g>
        ))}
        <text
          x="240"
          y="148"
          textAnchor="middle"
          fill="#CBD5E1"
          fontSize="11.5"
          fontFamily="var(--sz-font-mono)"
        >
          104.5° polar bond
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 480 220" width="100%" height="210" aria-hidden="true">
      <ellipse
        cx="240"
        cy="110"
        rx="168"
        ry="74"
        fill="rgba(16, 185, 129, 0.1)"
        stroke="#34D399"
        strokeWidth="2"
      />
      {[150, 240, 330].map((cx) => (
        <ellipse
          key={cx}
          cx={cx}
          cy={110}
          rx="32"
          ry="44"
          fill="rgba(52, 211, 153, 0.16)"
          stroke="rgba(110, 231, 183, 0.65)"
          strokeWidth="1.5"
        />
      ))}
      <text
        x="240"
        y="28"
        textAnchor="middle"
        fill="#6EE7B7"
        fontSize="11.5"
        fontFamily="var(--sz-font-mono)"
      >
        Thylakoid → Stroma Metabolic Flow
      </text>
    </svg>
  );
}

export const IntelligenceSection: React.FC<IntelligenceSectionProps> = ({
  scrollRootRef,
  sectionDomRef,
  selectedDomainId,
}) => {
  const internalRef = useRef<HTMLElement>(null);
  const activeSectionRef = sectionDomRef || internalRef;
  const reducedMotion = usePrefersReducedMotion(activeSectionRef);

  const { hasEntered, isInView, phase, direction } = useSectionChoreography(
    activeSectionRef,
    scrollRootRef,
    { threshold: 0.12, trackProgress: true },
  );

  const [activeDomainId, setActiveDomainId] = useState<
    LearningDomainSpec["id"]
  >(selectedDomainId || "algorithms");

  useEffect(() => {
    if (selectedDomainId) {
      setActiveDomainId(selectedDomainId);
    }
  }, [selectedDomainId]);

  const activeDomain =
    LEARNING_DOMAINS.find((d) => d.id === activeDomainId) ||
    LEARNING_DOMAINS[1];

  return (
    <section
      id="sz-visual-intelligence"
      ref={activeSectionRef}
      aria-label="Visual Intelligence Across Disciplines"
      data-testid="home-intelligence-section"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className="sz-intel-section"
    >
      {/* Layered dark-navy glyph backdrop (local stand-in; paused off-screen) */}
      <div className="sz-intel-backdrop">
        <IntelligenceGlyphBackdrop paused={!isInView || reducedMotion} />
      </div>

      <div className="sz-home-inner sz-intel-content">
        <div
          className={`sz-reveal ${hasEntered ? "is-visible" : ""}`}
          style={{ maxWidth: "820px" }}
        >
          <AnimatedHeading
            as="h2"
            variant="fade-rise"
            theme="dark"
            text="COMPLEX CONCEPTS."
            active={hasEntered}
            interactiveHover={true}
            style={{
              margin: 0,
              fontSize: "clamp(26px, 3.2vw, 44px)",
              fontWeight: 700,
              letterSpacing: "-0.032em",
              lineHeight: 1.08,
              color: "#CBD5E1",
            }}
          />

          {/* Selective TechText emphasis on "MADE VISIBLE." */}
          <div className="sz-intel-techtext-wrap">
            <AnimatedHeading
              as="div"
              variant="tech"
              theme="dark"
              text="MADE VISIBLE."
              active={hasEntered}
              accentColor="#38BDF8"
              techProps={{
                fontSize: 86,
                intro: "metrics",
                introDuration: 1.4,
              }}
            />
          </div>

          <p
            style={{
              margin: "12px 0 0",
              maxWidth: "56ch",
              fontSize: "clamp(15px, 1.3vw, 17.5px)",
              lineHeight: 1.62,
              color: "#CBD5E1",
            }}
          >
            From algorithms and mathematics to science and engineering, turn
            difficult ideas into visual understanding.
          </p>
        </div>

        {/* Interactive Learning Domains Constellation (Unified Dark Liquid Glass Stage) */}
        <div
          className={`sz-intel-glass-panel sz-reveal sz-reveal-delay-1 ${
            hasEntered ? "is-visible" : ""
          }`}
          style={{
            marginTop: "clamp(28px, 4vw, 44px)",
            padding: "clamp(20px, 3vw, 32px)",
          }}
        >
          {/* Domain Selector Chips */}
          <div
            role="tablist"
            aria-label="Supported visual learning domains"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              marginBottom: "24px",
            }}
          >
            {LEARNING_DOMAINS.map((domain) => {
              const active = domain.id === activeDomain.id;
              return (
                <button
                  key={domain.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`intel-domain-${domain.id}`}
                  onClick={() => setActiveDomainId(domain.id)}
                  className={`sz-intel-domain-chip ${
                    active ? "is-active" : ""
                  }`}
                >
                  {domain.label}
                </button>
              );
            })}
          </div>

          {/* Active Domain Spatial View */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
              gap: "24px",
              alignItems: "center",
            }}
          >
            <div
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: activeDomain.accentColor,
                  fontFamily: "var(--sz-font-mono)",
                }}
              >
                {activeDomain.label}
              </span>

              <AnimatedHeading
                key={activeDomain.id}
                as="h3"
                variant="fade-rise"
                theme="dark"
                text={activeDomain.headline}
                active={hasEntered}
                interactiveHover={true}
                style={{
                  margin: 0,
                  fontSize: "24px",
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  color: "#F8FAFC",
                }}
              />

              <p
                style={{
                  margin: 0,
                  fontSize: "14.5px",
                  lineHeight: 1.62,
                  color: "#CBD5E1",
                }}
              >
                {activeDomain.description}
              </p>

              <code
                style={{
                  alignSelf: "flex-start",
                  marginTop: "6px",
                  padding: "8px 12px",
                  borderRadius: "10px",
                  background: "rgba(15, 23, 42, 0.72)",
                  border: "1px solid rgba(148, 163, 184, 0.25)",
                  fontFamily: "var(--sz-font-mono)",
                  fontSize: "12px",
                  color: "#7DD3FC",
                }}
              >
                {activeDomain.notation}
              </code>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div
                style={{
                  borderRadius: "20px",
                  padding: "14px",
                  background: "rgba(7, 13, 31, 0.68)",
                  border: "1px solid rgba(148, 163, 184, 0.2)",
                }}
              >
                <DomainVisualCanvas domain={activeDomain} />
              </div>

              {/* React Bits DitherVeil Optical Lens Specimen */}
              <div className="sz-intel-dither-card">
                <div className="sz-intel-dither-stage">
                  <DitherVeil
                    src={getDitherArtworkForDomain(activeDomain.id)}
                    alt={`${activeDomain.label} dither optical veil`}
                    fit="cover"
                    pattern="bayer"
                    pixelSize={3}
                    levels={3}
                    inkColor="#070d1f"
                    paperColor={activeDomain.accentColor}
                    rimColor="#a78bfa"
                    rim={0.18}
                    revealRadius={145}
                    softness={0.62}
                    linger={1.1}
                    wander={false}
                    clickBurst={true}
                    paused={!isInView || reducedMotion}
                    style={{ width: "100%", height: "100%" }}
                  />
                </div>
                <div className="sz-intel-dither-caption">
                  <span>Halftone Discovery Veil · {activeDomain.label}</span>
                  <span>Move cursor or click to unveil full structure</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
