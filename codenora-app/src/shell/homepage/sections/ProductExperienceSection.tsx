/**
 * SMART ZERO — Section 03: Two Product Experiences
 *
 * Interactive asymmetric composition highlighting:
 * 1. Visual Notebook ("Your ideas, organized visually.")
 * 2. Interactive Classroom ("Understand through interaction.")
 *
 * Supports hover activation on pointer devices AND explicit click/tap selection
 * for touch devices and keyboard users. Connects directly to real notebook creation
 * and classroom entry flows.
 */

import React, { useRef, useState } from "react";

import {
  IconArrowRight,
  IconBook,
  IconPlus,
  IconTeacher,
} from "../../../components/icons/PlatformIcons";
import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  CLASSROOM_DEMO_STEPS,
  VISUAL_NOTEBOOK_PAGES,
  type ProductExperienceId,
} from "../data/homepageContent";
import {
  useCompactViewport,
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";

export interface ProductExperienceSectionProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  sectionDomRef?: React.RefObject<HTMLElement | null>;
  onCreateNotebook: () => void;
  onExploreClassroom: () => void;
}

const BINARY_VALUES = [10, 20, 30, 40, 50, 60, 70];

export const ProductExperienceSection: React.FC<
  ProductExperienceSectionProps
> = ({
  scrollRootRef,
  sectionDomRef,
  onCreateNotebook,
  onExploreClassroom,
}) => {
  const internalRef = useRef<HTMLElement>(null);
  const activeSectionRef = sectionDomRef || internalRef;
  const reducedMotion = usePrefersReducedMotion(activeSectionRef);
  const compact = useCompactViewport(activeSectionRef);

  const { hasEntered, isInView, phase, direction } = useSectionChoreography(
    activeSectionRef,
    scrollRootRef,
    {
      threshold: 0.14,
    },
  );

  const [activeExperience, setActiveExperience] =
    useState<ProductExperienceId>("notebook");
  const [notebookPageIndex, setNotebookPageIndex] = useState<number>(0);
  const [classroomStepIndex, setClassroomStepIndex] = useState<number>(0);

  const activeClassroomStep =
    CLASSROOM_DEMO_STEPS[classroomStepIndex] || CLASSROOM_DEMO_STEPS[0];

  return (
    <section
      id="sz-product-experiences"
      ref={activeSectionRef}
      aria-label="Visual Notebook and Interactive Classroom"
      data-testid="home-product-experiences"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className="sz-exp-section"
    >
      <div className="sz-home-inner" style={{ position: "relative" }}>
        <div
          className={`sz-reveal ${hasEntered ? "is-visible" : ""}`}
          style={{ marginBottom: "clamp(24px, 3vw, 38px)" }}
        >
          <AnimatedHeading
            as="h2"
            variant="fade-rise"
            text="Two ways to think and teach on the same canvas."
            active={hasEntered}
            interactiveHover={true}
            style={{
              fontSize: "clamp(26px, 3.2vw, 44px)",
              fontWeight: 800,
              letterSpacing: "-0.035em",
              lineHeight: 1.08,
              color: "#101828",
              maxWidth: "20ch",
            }}
          />
        </div>

        <div className="sz-exp-layout">
          {/* Left Experience Switcher */}
          <div className="sz-exp-selector-col">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={activeExperience === "notebook"}
              data-testid="exp-select-notebook"
              onClick={() => setActiveExperience("notebook")}
              onMouseEnter={() => setActiveExperience("notebook")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveExperience("notebook");
                }
              }}
              className={`sz-exp-trigger ${
                activeExperience === "notebook" ? "is-active" : ""
              }`}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "10px",
                }}
              >
                <div
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    background: "rgba(37, 99, 235, 0.1)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <IconBook size={17} color="#2563EB" />
                </div>
                <span
                  style={{
                    fontSize: "13px",
                    fontWeight: 700,
                    color: "#2563EB",
                  }}
                >
                  Visual Notebook
                </span>
              </div>

              <AnimatedHeading
                as="h3"
                variant="shuffle"
                text="Your ideas, organized visually."
                active={hasEntered}
                interactiveHover={true}
                style={{
                  margin: "0 0 8px",
                  fontSize: "22px",
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  color: "#101828",
                }}
                shuffleProps={{
                  once: true,
                  triggerOnHover: false,
                  duration: 0.36,
                  stagger: 0.012,
                  accentColor: "#2563EB",
                }}
              />

              <p
                style={{
                  margin: "0 0 16px",
                  fontSize: "13.5px",
                  lineHeight: 1.58,
                  color: "#475569",
                }}
              >
                Sketch freely, write equations, layer multi-page boards, and
                keep every diagram organized in local or account-synced
                notebooks.
              </p>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateNotebook();
                }}
                className="sz-glass-button sz-glass-button--primary"
                style={{
                  padding: "10px 16px",
                  borderRadius: "12px",
                  fontSize: "13px",
                }}
              >
                <IconPlus size={14} color="#ffffff" />
                <span>Create a Notebook</span>
              </button>
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-pressed={activeExperience === "classroom"}
              data-testid="exp-select-classroom"
              onClick={() => setActiveExperience("classroom")}
              onMouseEnter={() => setActiveExperience("classroom")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveExperience("classroom");
                }
              }}
              className={`sz-exp-trigger ${
                activeExperience === "classroom" ? "is-active" : ""
              }`}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "10px",
                }}
              >
                <div
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    background: "rgba(124, 58, 237, 0.1)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <IconTeacher size={17} color="#7C3AED" />
                </div>
                <span
                  style={{
                    fontSize: "13px",
                    fontWeight: 700,
                    color: "#7C3AED",
                  }}
                >
                  Interactive Classroom
                </span>
              </div>

              <div className="sz-exp__warp-slot">
                <AnimatedHeading
                  as="h3"
                  variant="warp"
                  text="Understand through interaction."
                  active={hasEntered}
                  warpProps={{
                    align: "left",
                    color: "#101828",
                    fontSize: compact ? "19px" : "22px",
                    warpStrength: 0.036,
                    pointerStrength: 0.28,
                    paused: !isInView || reducedMotion,
                  }}
                />
              </div>

              <p
                style={{
                  margin: "0 0 16px",
                  fontSize: "13.5px",
                  lineHeight: 1.58,
                  color: "#475569",
                }}
              >
                Run live lessons in Teacher Studio, share a 6-character room
                code, monitor student boards in real time, and annotate graded
                feedback.
              </p>

              <button
                type="button"
                data-testid="exp-explore-classroom-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onExploreClassroom();
                }}
                className="sz-glass-button"
                style={{
                  padding: "10px 16px",
                  borderRadius: "12px",
                  fontSize: "13px",
                  color: "#6D28D9",
                }}
              >
                <span>Explore Classroom</span>
                <IconArrowRight size={14} color="#6D28D9" />
              </button>
            </div>
          </div>

          {/* Right Transforming Liquid Glass Stage */}
          <div
            className="sz-home-glass-shell sz-exp-stage"
            data-active-experience={activeExperience}
          >
            {activeExperience === "notebook" ? (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12.5px",
                      fontWeight: 700,
                      color: "#101828",
                    }}
                  >
                    Multi-Page Visual Notebook Preview
                  </span>

                  <div
                    style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}
                  >
                    {VISUAL_NOTEBOOK_PAGES.map((page, idx) => (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => setNotebookPageIndex(idx)}
                        className="sz-glass-control"
                        style={{
                          padding: "5px 11px",
                          borderRadius: "9999px",
                          fontSize: "11.5px",
                          fontWeight: 600,
                          cursor: "pointer",
                          ...(idx === notebookPageIndex
                            ? {
                                background: "#2563EB",
                                color: "#ffffff",
                                borderColor: "#2563EB",
                              }
                            : {}),
                        }}
                      >
                        {page.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Layered Stacked Pages */}
                <div className="sz-notebook-stack">
                  {VISUAL_NOTEBOOK_PAGES.map((page, idx) => {
                    const offset =
                      (idx - notebookPageIndex + VISUAL_NOTEBOOK_PAGES.length) %
                      VISUAL_NOTEBOOK_PAGES.length;
                    const isFront = offset === 0;
                    return (
                      <div
                        key={page.id}
                        onClick={() => setNotebookPageIndex(idx)}
                        className="sz-notebook-sheet"
                        style={{
                          cursor: isFront ? "default" : "pointer",
                          zIndex: VISUAL_NOTEBOOK_PAGES.length - offset,
                          transform: `translate3d(${offset * 14}px, ${
                            offset * 12
                          }px, 0) scale(${1 - offset * 0.035})`,
                          opacity: isFront ? 1 : offset === 1 ? 0.82 : 0.6,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "14px",
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                color: page.accent,
                              }}
                            >
                              {page.noteTag}
                            </div>
                            <div
                              data-sz-heading="true"
                              style={{
                                fontSize: "18px",
                                fontWeight: 800,
                                color: "#101828",
                                letterSpacing: "-0.02em",
                              }}
                            >
                              {page.title}
                            </div>
                          </div>

                          <code
                            style={{
                              fontFamily: "var(--sz-font-mono)",
                              fontSize: "11.5px",
                              fontWeight: 600,
                              color: "#1E293B",
                              background: "#EFF6FF",
                              padding: "5px 10px",
                              borderRadius: "8px",
                            }}
                          >
                            {page.equation}
                          </code>
                        </div>

                        {/* Hand-drawn Ink & Shape Canvas Preview */}
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "minmax(0, 1.3fr) minmax(0, 0.9fr)",
                            gap: "14px",
                            alignItems: "center",
                          }}
                        >
                          <svg
                            viewBox="0 0 320 175"
                            width="100%"
                            height="165"
                            style={{
                              borderRadius: "14px",
                              backgroundColor: "#F8FAFC",
                              backgroundImage:
                                "radial-gradient(#CBD5E1 1px, transparent 1px)",
                              backgroundSize: "18px 18px",
                              border: "1px solid #E2E8F0",
                            }}
                          >
                            {/* Axes */}
                            <line
                              x1="28"
                              y1="145"
                              x2="296"
                              y2="145"
                              stroke="#94A3B8"
                              strokeWidth="1.5"
                            />
                            <line
                              x1="28"
                              y1="20"
                              x2="28"
                              y2="145"
                              stroke="#94A3B8"
                              strokeWidth="1.5"
                            />
                            {/* Smooth Trajectory / Ink Curve */}
                            <path
                              d={
                                idx === 0
                                  ? "M 32 142 Q 155 18 282 142"
                                  : idx === 1
                                  ? "M 42 120 C 96 42, 198 134, 276 48"
                                  : "M 34 38 C 102 132, 200 132, 286 42"
                              }
                              fill="none"
                              stroke={page.accent}
                              strokeWidth="3"
                              strokeLinecap="round"
                            />
                            {/* Sketch Nodes */}
                            <circle
                              cx="155"
                              cy={idx === 0 ? 79 : 92}
                              r="7"
                              fill="#FFFFFF"
                              stroke={page.accent}
                              strokeWidth="2.5"
                            />
                            <line
                              x1="155"
                              y1={idx === 0 ? 79 : 92}
                              x2="215"
                              y2={idx === 0 ? 79 : 66}
                              stroke="#7C3AED"
                              strokeWidth="2"
                              strokeDasharray="4 3"
                            />
                          </svg>

                          {/* Floating Visual Sticky Note */}
                          <div
                            style={{
                              padding: "14px",
                              borderRadius: "16px",
                              background:
                                "linear-gradient(145deg, rgba(238, 233, 255, 0.85), rgba(232, 241, 255, 0.85))",
                              border: "1px solid rgba(124, 58, 237, 0.2)",
                              fontSize: "12.5px",
                              lineHeight: 1.55,
                              color: "#1E293B",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                color: "#6D28D9",
                                marginBottom: "5px",
                              }}
                            >
                              Visual Note
                            </div>
                            {page.bodyNote}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12.5px",
                      fontWeight: 700,
                      color: "#101828",
                    }}
                  >
                    Live Classroom Walkthrough · {activeClassroomStep.modeBadge}
                  </span>

                  <div style={{ display: "flex", gap: "6px" }}>
                    {CLASSROOM_DEMO_STEPS.map((step, idx) => (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => setClassroomStepIndex(idx)}
                        className="sz-glass-control"
                        style={{
                          padding: "5px 11px",
                          borderRadius: "9999px",
                          fontSize: "11.5px",
                          fontWeight: 600,
                          cursor: "pointer",
                          ...(idx === classroomStepIndex
                            ? {
                                background: "#7C3AED",
                                color: "#ffffff",
                                borderColor: "#7C3AED",
                              }
                            : {}),
                        }}
                      >
                        {step.stepLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Interactive Lesson Canvas */}
                <div
                  style={{
                    marginTop: "14px",
                    borderRadius: "20px",
                    padding: "20px",
                    backgroundColor: "#FAF8FF",
                    backgroundImage:
                      "radial-gradient(#CBD5E1 1px, transparent 1px)",
                    backgroundSize: "20px 20px",
                    border: "1px solid rgba(196, 181, 253, 0.45)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "18px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "15px",
                        fontWeight: 700,
                        color: "#101828",
                      }}
                    >
                      Binary Search · Target = 60
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--sz-font-mono)",
                        fontSize: "11.5px",
                        color: "#6D28D9",
                        fontWeight: 600,
                      }}
                    >
                      {activeClassroomStep.title}
                    </span>
                  </div>

                  {/* Animated Array Cells */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                      gap: "8px",
                    }}
                  >
                    {BINARY_VALUES.map((val, idx) => {
                      const inWindow =
                        activeClassroomStep.activeNodes.includes(idx);
                      const isTarget =
                        idx === activeClassroomStep.highlightIndex;
                      return (
                        <div
                          key={val}
                          style={{
                            padding: "14px 6px",
                            borderRadius: "12px",
                            textAlign: "center",
                            fontFamily: "var(--sz-font-mono)",
                            fontSize: "14px",
                            fontWeight: 700,
                            border: isTarget
                              ? "2px solid #7C3AED"
                              : inWindow
                              ? "1.5px solid #3B82F6"
                              : "1px solid #E2E8F0",
                            background: isTarget
                              ? "#EDE9FE"
                              : inWindow
                              ? "#EFF6FF"
                              : "rgba(255, 255, 255, 0.55)",
                            color: isTarget
                              ? "#5B21B6"
                              : inWindow
                              ? "#1D4ED8"
                              : "#94A3B8",
                            opacity: inWindow ? 1 : 0.48,
                            transform: isTarget ? "translateY(-4px)" : "none",
                            transition: "all 240ms var(--sz-home-ease)",
                          }}
                        >
                          {val}
                        </div>
                      );
                    })}
                  </div>

                  {/* Contextual Explanation Box */}
                  <div
                    style={{
                      padding: "14px 16px",
                      borderRadius: "14px",
                      background: "rgba(255, 255, 255, 0.86)",
                      border: "1px solid rgba(124, 58, 237, 0.2)",
                      fontSize: "13px",
                      lineHeight: 1.55,
                      color: "#334155",
                    }}
                  >
                    {activeClassroomStep.explanation}
                  </div>
                </div>
              </>
            )}

            <div
              style={{
                marginTop: "14px",
                fontSize: "12px",
                color: "#64748B",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <span>
                {activeExperience === "notebook"
                  ? "Select tabs above to flip through pages"
                  : "Step through lecture, collaborative, and review modes"}
              </span>
              <span style={{ fontWeight: 600, color: "#2563EB" }}>
                Ready without setup
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
