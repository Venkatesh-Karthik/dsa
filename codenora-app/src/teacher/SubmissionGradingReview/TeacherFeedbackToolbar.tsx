/**
 * SMART ZERO Platform — Teacher Visual Feedback Toolbar (Feature F-24)
 */

import React from "react";
import type { FeedbackType } from "../../components/whiteboard/types";
import { FEEDBACK_PRESETS, QUICK_FEEDBACK_STAMPS } from "./QuickFeedbackPresets";
import type { TeacherFeedbackToolbarProps } from "./types";
import {
  IconStop,
  IconCheckCircle,
  IconLightbulb,
  IconChat,
  IconEdit,
  IconArrowRight,
} from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../platform/constants/layers";

export const TeacherFeedbackToolbar: React.FC<TeacherFeedbackToolbarProps> = ({
  activeFeedbackType,
  onChangeFeedbackType,
  activeTool,
  onChangeTool,
  onInsertStamp,
  layerVisibility,
  onChangeLayerVisibility,
  onClearFeedback,
  ownerDocument,
}) => {
  const categories: Array<{
    type: FeedbackType;
    label: string;
    Icon: React.FC<{ size?: number; color?: string }>;
    color: string;
  }> = [
    { type: "correction", label: "Correction", Icon: IconStop, color: FEEDBACK_PRESETS.CORRECTION.strokeColor },
    { type: "praise", label: "Praise", Icon: IconCheckCircle, color: FEEDBACK_PRESETS.PRAISE.strokeColor },
    { type: "guidance", label: "Guidance", Icon: IconLightbulb, color: FEEDBACK_PRESETS.GUIDANCE.strokeColor },
    { type: "comment", label: "Comment", Icon: IconChat, color: FEEDBACK_PRESETS.COMMENT.strokeColor },
  ];

  const tools: Array<{
    tool: "freedraw" | "arrow" | "text" | "rectangle";
    label: string;
    iconElement?: React.ReactNode;
  }> = [
    { tool: "freedraw", label: "Pen", iconElement: <IconEdit size={13} /> },
    { tool: "arrow", label: "Arrow", iconElement: <IconArrowRight size={13} /> },
    { tool: "text", label: "Text", iconElement: <span style={{ fontWeight: 700 }}>T</span> },
    { tool: "rectangle", label: "Box", iconElement: <span style={{ fontSize: "14px" }}>▢</span> },
  ];

  return (
    <div
      className="teacher-feedback-toolbar sz-glass-primary"
      data-testid="teacher-feedback-toolbar"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "8px 16px",
        borderBottom: "1px solid var(--sz-glass-border-subtle)",
        borderRadius: 0,
        flexWrap: "wrap",
        position: "relative",
        zIndex: SZ_LAYERS.SUB_NAVIGATION,
      }}
    >
      {/* Category Pills */}
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <span style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", marginRight: "2px" }}>
          Mode:
        </span>
        {categories.map((cat) => {
          const isActive = activeFeedbackType === cat.type;
          return (
            <button
              key={cat.type}
              type="button"
              data-testid={`feedback-type-${cat.type}`}
              onClick={() => onChangeFeedbackType(cat.type)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "5px 10px",
                borderRadius: "6px",
                border: isActive ? `1px solid ${cat.color}` : "1px solid #e2e8f0",
                background: isActive ? `${cat.color}15` : "#ffffff",
                color: isActive ? cat.color : "#475569",
                fontSize: "12px",
                fontWeight: isActive ? 700 : 500,
                cursor: "pointer",
              }}
            >
              <cat.Icon size={13} color={isActive ? cat.color : "#64748b"} />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      <div style={{ width: "1px", height: "20px", background: "#cbd5e1" }} />

      {/* Tool Type Selector */}
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        {tools.map((t) => {
          const isActive = activeTool === t.tool;
          return (
            <button
              key={t.tool}
              type="button"
              data-testid={`feedback-tool-${t.tool}`}
              onClick={() => onChangeTool(t.tool)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "5px 8px",
                borderRadius: "6px",
                border: isActive ? "1px solid #3b82f6" : "1px solid #e2e8f0",
                background: isActive ? "#eff6ff" : "#ffffff",
                color: isActive ? "#1d4ed8" : "#475569",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t.iconElement}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div style={{ width: "1px", height: "20px", background: "#cbd5e1" }} />

      {/* Quick Feedback Stamps */}
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <span style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", marginRight: "2px" }}>
          Stamps:
        </span>
        {QUICK_FEEDBACK_STAMPS.map((stamp) => (
          <button
            key={stamp.type}
            type="button"
            data-testid={`stamp-btn-${stamp.type}`}
            onClick={() => onInsertStamp(stamp.type)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 8px",
              borderRadius: "4px",
              border: "1px solid #e2e8f0",
              background: "#f8fafc",
              fontSize: "11px",
              fontWeight: 600,
              color: "#334155",
              cursor: "pointer",
            }}
          >
            <span>{stamp.icon}</span>
            <span>{stamp.label}</span>
          </button>
        ))}
      </div>

      {/* Layer Visibility Toggle */}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "6px" }}>
        <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>Layers:</span>
        <select
          data-testid="select-layer-visibility"
          value={layerVisibility}
          onChange={(e) => onChangeLayerVisibility(e.target.value as any)}
          style={{
            padding: "4px 8px",
            borderRadius: "4px",
            border: "1px solid #cbd5e1",
            fontSize: "12px",
            background: "#ffffff",
          }}
        >
          <option value="all">All Layers</option>
          <option value="student_only">Student Work Only</option>
          <option value="feedback_only">Teacher Markup Only</option>
        </select>

        {onClearFeedback && (
          <button
            type="button"
            data-testid="btn-clear-feedback"
            onClick={onClearFeedback}
            style={{
              padding: "4px 8px",
              borderRadius: "4px",
              border: "1px solid #fecaca",
              background: "#fef2f2",
              color: "#b91c1c",
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Clear Feedback
          </button>
        )}
      </div>
    </div>
  );
};
