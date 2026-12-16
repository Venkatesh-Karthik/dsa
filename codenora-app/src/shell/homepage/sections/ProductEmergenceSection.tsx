/**
 * SMART ZERO — Section 02: The Product Emerges (Interactive Whiteboard Demo)
 *
 * Full-scale interactive whiteboard preview featuring:
 * - Deterministic PHOTOSYNTHESIS visual model (inputs, processes, outputs, edges)
 * - Floating Liquid Glass Tool Rail (Select, Trace Flow, Inspect, Reset View)
 * - Contextual Pure Liquid Glass Inspector updating dynamically on node click or step change
 * - Playback Timeline Dock (Play, Pause, Previous, Next, Reset, Step Progress)
 * - Direct action to open a real editable whiteboard notebook
 */

import React, { useEffect, useMemo, useRef, useState } from "react";

import {
  IconArrowRight,
  IconCheck,
  IconEye,
  IconHand,
  IconPause,
  IconPlay,
  IconSparkle,
} from "../../../components/icons/PlatformIcons";
import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  PHOTOSYNTHESIS_EDGES,
  PHOTOSYNTHESIS_NODES,
  PHOTOSYNTHESIS_STEPS,
  type PhotosynthesisNode,
} from "../data/photosynthesisDemo";
import {
  HOMEPAGE_MOTION_CONFIG,
  useCompactViewport,
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";
import ShapeGrid from "../reactbits/ShapeGrid";

export interface ProductEmergenceSectionProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  sectionDomRef?: React.RefObject<HTMLElement | null>;
  onCreateNotebook: () => void;
  autoStartToken?: number;
}

type DemoTool = "select" | "pan" | "trace" | "inspect";

function nodeToneColors(
  category: PhotosynthesisNode["category"],
  isSelected: boolean,
  isActiveInStep: boolean,
) {
  if (category === "input") {
    return {
      stroke: isSelected ? "#1D4ED8" : isActiveInStep ? "#3B82F6" : "#CBD5E1",
      fill: isSelected
        ? "rgba(219, 234, 254, 0.94)"
        : isActiveInStep
        ? "rgba(239, 246, 255, 0.9)"
        : "rgba(255, 255, 255, 0.72)",
      badgeBg: "#DBEAFE",
      badgeInk: "#1D4ED8",
    };
  }
  if (category === "process") {
    return {
      stroke: isSelected ? "#6D28D9" : isActiveInStep ? "#7C3AED" : "#CBD5E1",
      fill: isSelected
        ? "rgba(237, 233, 254, 0.94)"
        : isActiveInStep
        ? "rgba(245, 243, 255, 0.9)"
        : "rgba(255, 255, 255, 0.74)",
      badgeBg: "#EDE9FE",
      badgeInk: "#6D28D9",
    };
  }
  return {
    stroke: isSelected ? "#047857" : isActiveInStep ? "#10B981" : "#CBD5E1",
    fill: isSelected
      ? "rgba(209, 250, 229, 0.94)"
      : isActiveInStep
      ? "rgba(236, 253, 245, 0.9)"
      : "rgba(255, 255, 255, 0.72)",
    badgeBg: "#D1FAE5",
    badgeInk: "#047857",
  };
}

function edgeStrokeColor(tone: "blue" | "cyan" | "violet" | "emerald") {
  switch (tone) {
    case "cyan":
      return "#0EA5E9";
    case "violet":
      return "#7C3AED";
    case "emerald":
      return "#10B981";
    default:
      return "#2563EB";
  }
}

export const ProductEmergenceSection: React.FC<
  ProductEmergenceSectionProps
> = ({
  scrollRootRef,
  sectionDomRef,
  onCreateNotebook,
  autoStartToken = 0,
}) => {
  const internalRef = useRef<HTMLElement>(null);
  const activeSectionRef = sectionDomRef || internalRef;
  const reducedMotion = usePrefersReducedMotion(activeSectionRef);
  const compact = useCompactViewport(activeSectionRef);

  const { hasEntered, isInView, phase, direction } = useSectionChoreography(
    activeSectionRef,
    scrollRootRef,
    { threshold: 0.14, trackProgress: true },
  );

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("light-energy");
  const [activeTool, setActiveTool] = useState<DemoTool>("select");
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  // When visitor explicitly clicks "Explore Interactive Demo" from Hero, start gentle playback
  useEffect(() => {
    if (autoStartToken > 0 && !reducedMotion) {
      setStepIndex(0);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[0].focusNodeId);
      setIsPlaying(true);
    }
  }, [autoStartToken, reducedMotion]);

  // Progressive playback timer (pauses automatically when off-screen or complete)
  useEffect(() => {
    if (!isPlaying || !isInView || reducedMotion) {
      return undefined;
    }
    const timer = setInterval(() => {
      setStepIndex((prev) => {
        const next = prev + 1;
        if (next >= PHOTOSYNTHESIS_STEPS.length) {
          setIsPlaying(false);
          return prev;
        }
        setSelectedNodeId(PHOTOSYNTHESIS_STEPS[next].focusNodeId);
        return next;
      });
    }, HOMEPAGE_MOTION_CONFIG.demoAutoStepMs);
    return () => clearInterval(timer);
  }, [isPlaying, isInView, reducedMotion]);

  const currentStep =
    PHOTOSYNTHESIS_STEPS[stepIndex] || PHOTOSYNTHESIS_STEPS[0];

  const selectedNode = useMemo(
    () =>
      PHOTOSYNTHESIS_NODES.find((n) => n.id === selectedNodeId) ||
      PHOTOSYNTHESIS_NODES[0],
    [selectedNodeId],
  );

  const connectedEdges = useMemo(
    () =>
      PHOTOSYNTHESIS_EDGES.filter(
        (e) => e.from === selectedNode.id || e.to === selectedNode.id,
      ),
    [selectedNode.id],
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, PhotosynthesisNode>();
    for (const n of PHOTOSYNTHESIS_NODES) {
      map.set(n.id, n);
    }
    return map;
  }, []);

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setIsPlaying(false);
    const matchingStep = PHOTOSYNTHESIS_STEPS.find(
      (s) => s.focusNodeId === nodeId,
    );
    if (matchingStep && matchingStep.index > stepIndex) {
      setStepIndex(matchingStep.index);
    }
  };

  const handlePrevStep = () => {
    setIsPlaying(false);
    setStepIndex((prev) => {
      const next = Math.max(0, prev - 1);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[next].focusNodeId);
      return next;
    });
  };

  const handleNextStep = () => {
    setIsPlaying(false);
    setStepIndex((prev) => {
      const next = Math.min(PHOTOSYNTHESIS_STEPS.length - 1, prev + 1);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[next].focusNodeId);
      return next;
    });
  };

  const handleResetDemo = () => {
    setIsPlaying(false);
    setStepIndex(0);
    setSelectedNodeId(PHOTOSYNTHESIS_STEPS[0].focusNodeId);
    setPanOffset({ x: 0, y: 0 });
    setActiveTool("select");
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1) {
      setStepIndex(0);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[0].focusNodeId);
    }
    setIsPlaying(true);
  };

  return (
    <section
      id="sz-product-demo"
      ref={activeSectionRef}
      aria-label="Interactive Whiteboard Demonstration"
      data-testid="home-product-demo-section"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className="sz-demo-section"
    >
      {/* Secondary React Bits ShapeGrid behind Interactive Whiteboard Demo */}
      <div className="sz-section-bg-layer sz-demo-shapegrid-backdrop">
        <ShapeGrid
          shape="tile"
          cellSize={compact ? 54 : 42}
          lineWidth={1}
          direction="diagonal"
          speed={0.34}
          lineColor="rgba(37, 99, 235, 0.11)"
          hoverColor="#7C3AED"
          hoverFillColor="#93C5FD"
          fillOpacity={0.14}
          radius={1.4}
          trail={0.5}
          glow={0.28}
          fade={0.95}
          clickCascade={!compact}
          opacity={0.52}
          paused={!isInView || reducedMotion}
          style={{ width: "100%", height: "100%" }}
        />
      </div>

      <div className="sz-home-inner" style={{ position: "relative" }}>
        <div
          className={`sz-demo-header sz-reveal ${
            hasEntered ? "is-visible" : ""
          }`}
        >
          <div>
            <AnimatedHeading
              as="h2"
              variant="shuffle"
              text="Experience the whiteboard before opening a single tab."
              active={hasEntered}
              interactiveHover={true}
              className="sz-demo-title"
              shuffleProps={{
                once: true,
                duration: 0.36,
                stagger: 0.012,
                accentColor: "#2563EB",
              }}
            />
            <p className="sz-demo-subtitle">
              Click any node in this Photosynthesis model to inspect chemical
              roles and relationships, or press play to watch the energy pathway
              unfold step by step.
            </p>
          </div>

          <button
            type="button"
            onClick={onCreateNotebook}
            className="sz-glass-button"
            style={{
              padding: "11px 18px",
              borderRadius: "14px",
              fontSize: "13.5px",
            }}
          >
            <span>Open Full Whiteboard</span>
            <IconArrowRight size={14} color="#2563EB" />
          </button>
        </div>

        {/* Full-scale asymmetric whiteboard stage */}
        <div className="sz-demo-stage" data-testid="home-whiteboard-demo">
          {/* Interactive Canvas Surface */}
          <div
            className="sz-demo-canvas-pane"
            style={{
              cursor:
                activeTool === "pan"
                  ? panDragRef.current.active
                    ? "grabbing"
                    : "grab"
                  : "default",
            }}
            onPointerDown={(e) => {
              if (activeTool !== "pan") {
                return;
              }
              panDragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                originX: panOffset.x,
                originY: panOffset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!panDragRef.current.active) {
                return;
              }
              const dx = Math.max(
                -90,
                Math.min(
                  90,
                  panDragRef.current.originX +
                    (e.clientX - panDragRef.current.startX),
                ),
              );
              const dy = Math.max(
                -60,
                Math.min(
                  60,
                  panDragRef.current.originY +
                    (e.clientY - panDragRef.current.startY),
                ),
              );
              setPanOffset({ x: dx, y: dy });
            }}
            onPointerUp={() => {
              panDragRef.current.active = false;
            }}
            onPointerLeave={() => {
              panDragRef.current.active = false;
            }}
          >
            {/* Floating Tool Rail */}
            <div
              role="toolbar"
              aria-label="Demo whiteboard tools"
              className="sz-home-glass-pill sz-demo-toolbar-rail"
            >
              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "select" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("select")}
                aria-label="Select Element"
                title="Select Element"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 3l14 9-7 2-3 7-4-18z" />
                </svg>
              </button>

              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "pan" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("pan")}
                aria-label="Pan Canvas"
                title="Pan Canvas"
              >
                <IconHand size={16} />
              </button>

              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "trace" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("trace")}
                aria-label="Trace Connected Flow"
                title="Trace Connected Relationships"
              >
                <IconSparkle size={16} />
              </button>

              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "inspect" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("inspect")}
                aria-label="Inspect Mechanisms"
                title="Inspect Mechanism Details"
              >
                <IconEye size={16} />
              </button>
            </div>

            {/* Canvas Top Strip */}
            <div className="sz-demo-topbar">
              <div
                className="sz-home-glass-pill"
                style={{
                  padding: "6px 14px",
                  borderRadius: "9999px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#101828",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#10B981",
                  }}
                />
                <span>Sample Lesson · Photosynthesis</span>
              </div>

              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#475569",
                  background: "rgba(255, 255, 255, 0.75)",
                  padding: "6px 12px",
                  borderRadius: "9999px",
                  border: "1px solid rgba(203, 213, 225, 0.65)",
                }}
              >
                {currentStep.stageTag}
              </div>
            </div>

            {/* Interactive SVG Diagram */}
            <div className="sz-demo-svg-stage">
              <svg
                viewBox="0 0 820 440"
                width="100%"
                height="100%"
                role="group"
                aria-label="Interactive Photosynthesis diagram"
                style={{
                  display: "block",
                  minHeight: "340px",
                  transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0)`,
                  transition: panDragRef.current.active
                    ? "none"
                    : "transform 260ms var(--sz-home-ease)",
                }}
              >
                <defs>
                  <marker
                    id="sz-arrow-blue"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                  </marker>
                  <marker
                    id="sz-arrow-cyan"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0EA5E9" />
                  </marker>
                  <marker
                    id="sz-arrow-violet"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#7C3AED" />
                  </marker>
                  <marker
                    id="sz-arrow-emerald"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
                  </marker>
                </defs>

                {/* Column Guides */}
                <text
                  x="130"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  INPUTS
                </text>
                <text
                  x="423"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  CHLOROPLAST PROCESS
                </text>
                <text
                  x="698"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  OUTPUTS
                </text>

                {/* Chloroplast Outer Enclosure */}
                <rect
                  x="292"
                  y="58"
                  width="262"
                  height="336"
                  rx="26"
                  fill="rgba(238, 233, 255, 0.34)"
                  stroke="rgba(124, 58, 237, 0.25)"
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                />
                <text
                  x="423"
                  y="82"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#6D28D9"
                >
                  Chloroplast Organelle
                </text>

                {/* Relational Connectors */}
                {PHOTOSYNTHESIS_EDGES.map((edge) => {
                  const fromNode = nodeById.get(edge.from);
                  const toNode = nodeById.get(edge.to);
                  if (!fromNode || !toNode) {
                    return null;
                  }

                  const isVertical =
                    edge.from === "thylakoid-process" &&
                    edge.to === "calvin-cycle";
                  const x1 = isVertical
                    ? fromNode.x + fromNode.width / 2
                    : fromNode.x + fromNode.width;
                  const y1 = isVertical
                    ? fromNode.y + fromNode.height
                    : fromNode.y + fromNode.height / 2;
                  const x2 = isVertical
                    ? toNode.x + toNode.width / 2
                    : toNode.x;
                  const y2 = isVertical
                    ? toNode.y
                    : toNode.y + toNode.height / 2;

                  const midX = (x1 + x2) / 2;
                  const pathD = isVertical
                    ? `M ${x1} ${y1} L ${x2} ${y2 - 4}`
                    : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${
                        x2 - 4
                      } ${y2}`;

                  const isStepActive = currentStep.activeEdgeIds.includes(
                    edge.id,
                  );
                  const isConnectedToSelected =
                    edge.from === selectedNode.id ||
                    edge.to === selectedNode.id;
                  const emphasize =
                    activeTool === "trace"
                      ? isConnectedToSelected
                      : isStepActive || isConnectedToSelected;

                  const stroke = emphasize
                    ? edgeStrokeColor(edge.tone)
                    : "#CBD5E1";

                  return (
                    <g key={edge.id}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={
                          isConnectedToSelected ? 2.8 : emphasize ? 2.2 : 1.5
                        }
                        opacity={emphasize ? 1 : 0.45}
                        markerEnd={`url(#sz-arrow-${edge.tone})`}
                        className={`sz-demo-connector ${
                          emphasize && !reducedMotion
                            ? "sz-demo-connector--animated"
                            : ""
                        }`}
                      />
                      {(isConnectedToSelected || activeTool === "trace") && (
                        <g
                          transform={`translate(${midX}, ${
                            (y1 + y2) / 2 - (isVertical ? 0 : 12)
                          })`}
                        >
                          <rect
                            x="-56"
                            y="-10"
                            width="112"
                            height="20"
                            rx="10"
                            fill="rgba(255, 255, 255, 0.94)"
                            stroke={stroke}
                            strokeWidth="1"
                          />
                          <text
                            textAnchor="middle"
                            dy="4"
                            fontSize="9.5"
                            fontWeight="600"
                            fill="#1E293B"
                          >
                            {edge.label}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Interactive Diagram Nodes */}
                {PHOTOSYNTHESIS_NODES.map((node) => {
                  const isSelected = node.id === selectedNode.id;
                  const isActiveInStep = currentStep.activeNodeIds.includes(
                    node.id,
                  );
                  const isConnected = connectedEdges.some(
                    (e) => e.from === node.id || e.to === node.id,
                  );
                  const tone = nodeToneColors(
                    node.category,
                    isSelected,
                    isActiveInStep,
                  );
                  const dimmed =
                    !isSelected &&
                    !isActiveInStep &&
                    !(activeTool === "trace" && isConnected);

                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${node.label}${
                        node.formula ? ` (${node.formula})` : ""
                      }`}
                      data-testid={`demo-node-${node.id}`}
                      className="sz-demo-node"
                      opacity={dimmed ? 0.56 : 1}
                      onClick={() => handleSelectNode(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectNode(node.id);
                        }
                      }}
                    >
                      {isSelected && (
                        <rect
                          x={node.x - 5}
                          y={node.y - 5}
                          width={node.width + 10}
                          height={node.height + 10}
                          rx="20"
                          fill="none"
                          stroke={tone.stroke}
                          strokeWidth="2"
                          opacity="0.35"
                        />
                      )}
                      <rect
                        x={node.x}
                        y={node.y}
                        width={node.width}
                        height={node.height}
                        rx="16"
                        fill={tone.fill}
                        stroke={tone.stroke}
                        strokeWidth={isSelected ? 2.4 : 1.6}
                      />

                      {node.formula && (
                        <>
                          <rect
                            x={node.x + 12}
                            y={node.y + 12}
                            width={Math.max(58, node.formula.length * 7 + 16)}
                            height="20"
                            rx="10"
                            fill={tone.badgeBg}
                          />
                          <text
                            x={node.x + 20}
                            y={node.y + 25.5}
                            fontSize="10.5"
                            fontWeight="700"
                            fill={tone.badgeInk}
                            fontFamily="var(--sz-font-mono), monospace"
                          >
                            {node.formula}
                          </text>
                        </>
                      )}

                      <text
                        x={node.x + 14}
                        y={node.y + node.height - 20}
                        fontSize="14.5"
                        fontWeight="700"
                        fill="#101828"
                      >
                        {node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Bottom Floating Liquid Glass Playback Controls */}
            <div
              className="sz-home-glass-pill sz-demo-playback-dock"
              data-testid="demo-playback-controls"
              style={{
                padding: "7px 14px",
                borderRadius: "9999px",
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <button
                type="button"
                data-testid="demo-prev-btn"
                onClick={handlePrevStep}
                disabled={stepIndex === 0}
                aria-label="Previous step"
                className="sz-glass-control"
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: stepIndex === 0 ? "not-allowed" : "pointer",
                  opacity: stepIndex === 0 ? 0.45 : 1,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>

              <button
                type="button"
                data-testid="demo-play-toggle-btn"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? "Pause playback" : "Play demonstration"}
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "50%",
                  border: "none",
                  background: "#101828",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                {isPlaying ? (
                  <IconPause size={13} color="#ffffff" />
                ) : (
                  <IconPlay size={13} color="#ffffff" />
                )}
              </button>

              <button
                type="button"
                data-testid="demo-next-btn"
                onClick={handleNextStep}
                disabled={stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1}
                aria-label="Next step"
                className="sz-glass-control"
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor:
                    stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1
                      ? "not-allowed"
                      : "pointer",
                  opacity:
                    stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1 ? 0.45 : 1,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  paddingInline: "4px",
                }}
                role="progressbar"
                aria-valuenow={stepIndex + 1}
                aria-valuemin={1}
                aria-valuemax={PHOTOSYNTHESIS_STEPS.length}
              >
                {PHOTOSYNTHESIS_STEPS.map((s) => (
                  <button
                    key={s.index}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex(s.index);
                      setSelectedNodeId(s.focusNodeId);
                    }}
                    aria-label={`Jump to step ${s.index + 1}: ${s.title}`}
                    style={{
                      width: s.index === stepIndex ? "20px" : "8px",
                      height: "8px",
                      borderRadius: "9999px",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      background:
                        s.index === stepIndex
                          ? "#2563EB"
                          : s.index < stepIndex
                          ? "#60A5FA"
                          : "rgba(148, 163, 184, 0.45)",
                      transition: "all 200ms var(--sz-home-ease)",
                    }}
                  />
                ))}
              </div>

              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#334155",
                  whiteSpace: "nowrap",
                }}
              >
                Step {stepIndex + 1} / {PHOTOSYNTHESIS_STEPS.length}
              </span>

              <button
                type="button"
                data-testid="demo-reset-btn"
                onClick={handleResetDemo}
                aria-label="Reset demonstration"
                title="Reset"
                className="sz-glass-control"
                style={{
                  padding: "4px 10px",
                  borderRadius: "9999px",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Reset
              </button>
            </div>
          </div>

          {/* Right Contextual Inspector Panel */}
          <aside
            className="sz-demo-inspector"
            data-testid="demo-inspector-panel"
            aria-label="Selected element inspector"
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#2563EB",
                    background: "rgba(37, 99, 235, 0.1)",
                    padding: "3px 9px",
                    borderRadius: "9999px",
                    textTransform: "capitalize",
                  }}
                >
                  {selectedNode.category}
                </span>
                {selectedNode.formula && (
                  <code
                    style={{
                      fontFamily: "var(--sz-font-mono)",
                      fontSize: "11.5px",
                      fontWeight: 600,
                      color: "#475569",
                    }}
                  >
                    {selectedNode.formula}
                  </code>
                )}
              </div>

              <AnimatedHeading
                key={selectedNode.id}
                as="h3"
                variant="fade-rise"
                text={selectedNode.label}
                active={hasEntered}
                dataTestId="demo-inspector-title"
                style={{
                  margin: "10px 0 4px",
                  fontSize: "19px",
                  fontWeight: 700,
                  color: "#101828",
                  letterSpacing: "-0.02em",
                }}
              />

              <p
                style={{
                  margin: 0,
                  fontSize: "13px",
                  lineHeight: 1.55,
                  color: "#475569",
                }}
              >
                {selectedNode.summary}
              </p>
            </div>

            {/* Mechanism Card */}
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "16px",
                background: "rgba(255, 255, 255, 0.72)",
                border: "1px solid rgba(203, 213, 225, 0.55)",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#64748B",
                  marginBottom: "4px",
                }}
              >
                Mechanism
              </div>
              <div
                style={{
                  fontSize: "12.5px",
                  lineHeight: 1.55,
                  color: "#1E293B",
                }}
              >
                {selectedNode.mechanism}
              </div>
            </div>

            {/* Structured Metrics */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px",
              }}
            >
              {selectedNode.metrics.map((metric) => (
                <div
                  key={metric.label}
                  style={{
                    padding: "9px 11px",
                    borderRadius: "12px",
                    background: "rgba(244, 248, 255, 0.86)",
                    border: "1px solid rgba(203, 213, 225, 0.5)",
                  }}
                >
                  <div style={{ fontSize: "10.5px", color: "#64748B" }}>
                    {metric.label}
                  </div>
                  <div
                    style={{
                      fontSize: "12.5px",
                      fontWeight: 700,
                      color: "#101828",
                      marginTop: "2px",
                    }}
                  >
                    {metric.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Connected Relationships */}
            <div>
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#64748B",
                  marginBottom: "8px",
                }}
              >
                Connected Nodes
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {connectedEdges.map((edge) => {
                  const targetId =
                    edge.from === selectedNode.id ? edge.to : edge.from;
                  const peer = nodeById.get(targetId);
                  if (!peer) {
                    return null;
                  }
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => handleSelectNode(peer.id)}
                      className="sz-glass-control"
                      style={{
                        padding: "5px 10px",
                        borderRadius: "9999px",
                        fontSize: "11.5px",
                        fontWeight: 600,
                        cursor: "pointer",
                        color: "#2563EB",
                      }}
                    >
                      {edge.from === selectedNode.id ? "→" : "←"} {peer.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Step State */}
            <div
              style={{
                marginTop: "auto",
                padding: "12px 14px",
                borderRadius: "16px",
                background:
                  "linear-gradient(135deg, rgba(37, 99, 235, 0.08) 0%, rgba(124, 58, 237, 0.07) 100%)",
                border: "1px solid rgba(37, 99, 235, 0.2)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  color: "#1D4ED8",
                  marginBottom: "4px",
                }}
              >
                <IconCheck size={13} color="#2563EB" />
                <span>{currentStep.title}</span>
              </div>
              <div
                style={{
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#334155",
                  marginBottom: "8px",
                }}
              >
                {currentStep.explanation}
              </div>
              <code
                style={{
                  display: "block",
                  fontFamily: "var(--sz-font-mono)",
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "#1E293B",
                  background: "rgba(255, 255, 255, 0.72)",
                  padding: "6px 8px",
                  borderRadius: "8px",
                }}
              >
                {currentStep.equationHighlight}
              </code>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
};
