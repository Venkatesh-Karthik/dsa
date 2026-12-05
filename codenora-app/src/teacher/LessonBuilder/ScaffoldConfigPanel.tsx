/**
 * SMART ZERO Platform — Progressive Scaffolding Config Panel (Feature F-21)
 */

import React from "react";
import type { ScaffoldLevel } from "../../components/whiteboard/types";
import type { ScaffoldConfig, ScaffoldConfigPanelProps, ScaffoldTier } from "./types";
import { IconSteps } from "../../components/icons/PlatformIcons";

const DEFAULT_TIERS: ScaffoldTier[] = [
  {
    level: "baseline",
    title: "Baseline (All Students)",
    instructions: "Starter canvas elements visible to all students immediately upon start.",
    revealedElementIds: [],
    pointPenalty: 0,
  },
  {
    level: "guided",
    title: "Guided Support",
    instructions: "Includes structure outlines, step-by-step guidance cues, and arrows.",
    revealedElementIds: [],
    hintText: "Follow the numbered arrows to structure your work.",
    pointPenalty: 0,
  },
  {
    level: "hint",
    title: "On-Demand Hint",
    instructions: "Clues and hints revealed when student clicks 'Need Hint' in Student Space.",
    revealedElementIds: [],
    hintText: "Consider the base cases and invariant properties before branching.",
    pointPenalty: 1,
  },
  {
    level: "solution",
    title: "Post-Activity Solution",
    instructions: "Complete model solution revealed during classroom review or after submission.",
    revealedElementIds: [],
    pointPenalty: 0,
  },
];

export const ScaffoldConfigPanel: React.FC<ScaffoldConfigPanelProps> = ({
  config,
  currentElements,
  onChange,
  ownerDocument,
}) => {
  const currentConfig: ScaffoldConfig = config || {
    defaultLevel: "baseline",
    allowStudentRequestedHints: true,
    tiers: DEFAULT_TIERS,
  };

  const handleToggleHints = (allow: boolean) => {
    onChange({
      ...currentConfig,
      allowStudentRequestedHints: allow,
    });
  };

  const handleDefaultLevelChange = (level: ScaffoldLevel) => {
    onChange({
      ...currentConfig,
      defaultLevel: level,
    });
  };

  const handleUpdateTier = (
    level: ScaffoldLevel,
    field: keyof ScaffoldTier,
    value: any,
  ) => {
    const updatedTiers = currentConfig.tiers.map((tier) => {
      if (tier.level === level) {
        return {
          ...tier,
          [field]: field === "pointPenalty" ? Number(value) || 0 : value,
        };
      }
      return tier;
    });

    onChange({
      ...currentConfig,
      tiers: updatedTiers,
    });
  };

  return (
    <div
      className="scaffold-config-panel"
      data-testid="scaffold-config-panel"
      style={{
        padding: "20px",
        background: "transparent",
        height: "100%",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
      }}
    >
      <div>
        <h3 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
          <IconSteps size={20} color="#2563eb" />
          <span>Progressive Scaffolding & Tiered Support</span>
        </h3>
        <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
          Configure adaptive tiers (Baseline, Guided, Hint, Solution) to support students with varying levels of mastery.
        </p>
      </div>

      {/* Global Settings */}
      <div
        className="sz-glass-elevated"
        style={{
          borderRadius: "12px",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
              Allow Student-Requested Hints
            </div>
            <div style={{ fontSize: "12px", color: "#64748b" }}>
              If enabled, students can unlock hint cards in Student Space when struggling.
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
            <input
              type="checkbox"
              data-testid="checkbox-allow-hints"
              checked={currentConfig.allowStudentRequestedHints}
              onChange={(e) => handleToggleHints(e.target.checked)}
              style={{ width: "18px", height: "18px", cursor: "pointer" }}
            />
            <span style={{ fontSize: "14px", fontWeight: 500 }}>Enabled</span>
          </label>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: "8px", borderTop: "1px solid #e2e8f0" }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
              Default Initial Scaffold Level
            </div>
            <div style={{ fontSize: "12px", color: "#64748b" }}>
              Starting tier presented to students when the activity begins.
            </div>
          </div>
          <select
            data-testid="select-default-level"
            value={currentConfig.defaultLevel}
            onChange={(e) => handleDefaultLevelChange(e.target.value as ScaffoldLevel)}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            <option value="baseline">Baseline (Standard)</option>
            <option value="guided">Guided (Structured)</option>
            <option value="hint">Hint (Assisted)</option>
            <option value="solution">Solution (Review)</option>
          </select>
        </div>
      </div>

      {/* Tiers List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <h4 style={{ margin: 0, fontSize: "15px", color: "#334155", fontWeight: 600 }}>
          Configured Support Tiers
        </h4>

        {currentConfig.tiers.map((tier) => (
          <div
            key={tier.level}
            data-testid={`scaffold-tier-${tier.level}`}
            className="sz-glass-interactive"
            style={{
              borderRadius: "12px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span
                style={{
                  fontWeight: 700,
                  fontSize: "14px",
                  color:
                    tier.level === "baseline"
                      ? "#2563eb"
                      : tier.level === "guided"
                      ? "#059669"
                      : tier.level === "hint"
                      ? "#d97706"
                      : "#7c3aed",
                  textTransform: "capitalize",
                }}
              >
                {tier.title}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontSize: "12px", color: "#64748b" }}>Penalty:</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  data-testid={`tier-penalty-${tier.level}`}
                  value={tier.pointPenalty || 0}
                  onChange={(e) =>
                    handleUpdateTier(tier.level, "pointPenalty", e.target.value)
                  }
                  style={{
                    width: "50px",
                    padding: "4px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    textAlign: "center",
                    fontSize: "13px",
                  }}
                />
                <span style={{ fontSize: "12px", color: "#64748b" }}>pts</span>
              </div>
            </div>

            <textarea
              aria-label={`${tier.title} Instructions`}
              data-testid={`tier-instructions-${tier.level}`}
              value={tier.instructions}
              onChange={(e) => handleUpdateTier(tier.level, "instructions", e.target.value)}
              rows={2}
              placeholder="Guidance or context revealed at this tier..."
              style={{
                width: "100%",
                padding: "8px",
                borderRadius: "6px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
                fontFamily: "inherit",
                resize: "vertical",
                boxSizing: "border-box",
              }}
            />

            {(tier.level === "guided" || tier.level === "hint") && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", width: "70px" }}>
                  Hint Text:
                </span>
                <input
                  type="text"
                  aria-label={`${tier.title} Hint Text`}
                  data-testid={`tier-hint-${tier.level}`}
                  value={tier.hintText || ""}
                  onChange={(e) => handleUpdateTier(tier.level, "hintText", e.target.value)}
                  placeholder="Short clue banner displayed to students..."
                  style={{
                    flex: 1,
                    padding: "6px 10px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
