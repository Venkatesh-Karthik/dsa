/**
 * SMART ZERO — Shared Reusable Heading Animation System
 *
 * Unified heading abstraction supporting configurable entrance & interaction variants:
 * - `tech`: Official React Bits `TechText` canvas vector schematics
 * - `particle`: Official React Bits `ParticleText` particle gather & cursor repel
 * - `warp`: Official React Bits `WarpText` liquid glass refraction lensing
 * - `shuffle`: React Bits `Shuffle` one-shot character resolution
 * - `stroke`: React Bits `StrokeText` SVG outline draw-on + wipe fill
 * - `fade-rise` (`subtle`): Clean staggered CSS fade + upward entrance
 * - `static`: Instant accessible rendering (honoring `prefers-reduced-motion`)
 *
 * Strictly enforces container dimension reservation (`height: 100%; width: 100%`
 * inside slotted canvas wrappers) so headings never overflow or overlap body copy.
 */

import React from "react";

import { usePrefersReducedMotion } from "../motion/scrollMotionEngine";
import ParticleText, {
  type ParticleTextProps,
} from "../reactbits/ParticleText";
import Shuffle, { type ShuffleProps } from "../reactbits/Shuffle";
import StrokeText, { type StrokeTextProps } from "../reactbits/StrokeText";
import TechText, { type TechTextProps } from "../reactbits/TechText";
import WarpText, { type WarpTextProps } from "../reactbits/WarpText";

export type HeadingAnimationVariant =
  | "tech"
  | "shuffle"
  | "warp"
  | "stroke"
  | "particle"
  | "fade-rise"
  | "subtle"
  | "static";

export interface AnimatedHeadingProps {
  text: string;
  as?: "h1" | "h2" | "h3" | "h4" | "div";
  variant?: HeadingAnimationVariant;
  theme?: "light" | "dark";
  active?: boolean;
  interactiveHover?: boolean;
  className?: string;
  style?: React.CSSProperties;
  accentColor?: string;
  techProps?: Partial<TechTextProps>;
  particleProps?: Partial<ParticleTextProps>;
  warpProps?: Partial<WarpTextProps>;
  shuffleProps?: Partial<ShuffleProps>;
  strokeProps?: Partial<StrokeTextProps>;
  dataTestId?: string;
}

export const AnimatedHeading: React.FC<AnimatedHeadingProps> = ({
  text,
  as = "h2",
  variant = "fade-rise",
  theme = "light",
  active = true,
  interactiveHover = false,
  className = "",
  style,
  accentColor,
  techProps,
  particleProps,
  warpProps,
  shuffleProps,
  strokeProps,
  dataTestId,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const effectiveVariant = reducedMotion ? "static" : variant;
  const resolvedAccent =
    accentColor ?? (theme === "dark" ? "#38BDF8" : "#2563EB");
  const resolvedColor = theme === "dark" ? "#F4F8FF" : "#101828";
  const hoverClass = interactiveHover ? "sz-heading--interactive" : "";

  if (effectiveVariant === "tech") {
    const Tag = as;
    return (
      <Tag
        data-testid={dataTestId}
        data-sz-heading="true"
        data-heading-variant="tech"
        className={`sz-heading-tech-host ${className}`.trim()}
        style={{
          margin: 0,
          width: "100%",
          height: "100%",
          display: "block",
          position: "relative",
          ...style,
        }}
      >
        <TechText
          text={text}
          fontFamily='Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          fontWeight={800}
          fontSize={theme === "dark" ? 84 : 88}
          letterSpacing={-0.04}
          color={resolvedColor}
          accentColor={resolvedAccent}
          align="left"
          reach={168}
          softness={0.72}
          dashLength={4}
          dashGap={3}
          strokeWidth={1.6}
          lineStyle="dashed"
          reveal="letter"
          specks={12}
          selection={true}
          labels={false}
          draggable={true}
          bounce={0.42}
          sweep={false}
          speed={1}
          clickKick={true}
          intro="assemble"
          introDuration={1.3}
          guides={false}
          {...techProps}
        />
      </Tag>
    );
  }

  if (effectiveVariant === "particle") {
    const Tag = as;
    return (
      <Tag
        data-testid={dataTestId}
        data-sz-heading="true"
        data-heading-variant="particle"
        className={`sz-heading-particle-host ${className}`.trim()}
        style={{
          margin: 0,
          width: "100%",
          height: "100%",
          display: "block",
          position: "relative",
          ...style,
        }}
      >
        <ParticleText
          text={text}
          color={resolvedColor}
          highlightColor={resolvedAccent}
          highlightMode="motion"
          shape="circle"
          intro="gather"
          particleSize={2}
          density={4}
          scatter={130}
          gatherDuration={1300}
          stagger={340}
          clickBurst={true}
          burstStrength={0.85}
          pointerRepel={34}
          repelRadius={110}
          idleDrift={0.28}
          trigger="mount"
          align="left"
          glow={true}
          fontFamily='Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          fontWeight={800}
          fontSize="clamp(2rem, 4.4vw, 4.15rem)"
          {...particleProps}
        />
      </Tag>
    );
  }

  if (effectiveVariant === "warp") {
    const Tag = as;
    return (
      <Tag
        data-testid={dataTestId}
        data-sz-heading="true"
        data-heading-variant="warp"
        className={`sz-heading-warp-host ${className}`.trim()}
        style={{
          margin: 0,
          width: "100%",
          height: "100%",
          display: "block",
          position: "relative",
          ...style,
        }}
      >
        <WarpText
          text={text}
          color={resolvedColor}
          warpStrength={0.038}
          warpScale={1.65}
          speed={0.42}
          lens="bulge"
          pointerInfluence={0.42}
          pointerStrength={0.28}
          refraction={0.012}
          chromatic={0.14}
          idleDrift={0.08}
          ripple={true}
          clickRipple={false}
          intro={true}
          align="left"
          fontFamily='Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          fontWeight={800}
          fontSize="clamp(20px, 2vw, 24px)"
          letterSpacing="-0.025em"
          lineHeight={1.14}
          {...warpProps}
        />
      </Tag>
    );
  }

  if (effectiveVariant === "stroke") {
    return (
      <div
        data-testid={dataTestId}
        data-heading-variant="stroke"
        className={`sz-heading-stroke-wrap ${hoverClass} ${className}`.trim()}
      >
        <StrokeText
          tag={as}
          text={text}
          strokeColor={resolvedAccent}
          fillColor={resolvedColor}
          strokeWidth={1.6}
          drawDuration={1.05}
          fillDelay={0.14}
          stagger={0.03}
          trigger="scroll"
          fillMode="wipe"
          wipeFrom="left"
          fontSize={56}
          fontWeight={800}
          letterSpacing={-2.1}
          hoverRedraw={false}
          once={false}
          shadow={theme === "dark"}
          active={active}
          style={style}
          {...strokeProps}
        />
      </div>
    );
  }

  if (effectiveVariant === "shuffle") {
    const tagType = as === "div" ? "span" : as;
    return (
      <div
        data-testid={dataTestId}
        data-heading-variant="shuffle"
        className={`sz-heading-shuffle-wrap ${hoverClass}`.trim()}
      >
        <Shuffle
          tag={tagType}
          text={text}
          active={active}
          once={false}
          animationMode="evenodd"
          shuffleDirection="right"
          duration={0.38}
          stagger={0.015}
          shuffleTimes={2}
          effect="slide"
          triggerOnHover={false}
          accentColor={resolvedAccent}
          className={className}
          style={{
            color: resolvedColor,
            ...style,
          }}
          {...shuffleProps}
        />
      </div>
    );
  }

  if (effectiveVariant === "static") {
    const Tag = as;
    return (
      <Tag
        data-testid={dataTestId}
        data-sz-heading="true"
        data-heading-variant="static"
        className={className}
        style={{
          margin: 0,
          color: resolvedColor,
          ...style,
        }}
      >
        {text}
      </Tag>
    );
  }

  // "fade-rise" | "subtle": calm editorial entrance with optional subtle hover sheen
  const Tag = as;
  return (
    <Tag
      data-testid={dataTestId}
      data-sz-heading="true"
      data-heading-variant="fade-rise"
      className={`sz-heading-fade-rise ${
        active ? "is-visible" : ""
      } ${hoverClass} ${className}`.trim()}
      style={{
        margin: 0,
        color: resolvedColor,
        ...style,
      }}
    >
      {text}
    </Tag>
  );
};
