/**
 * SMART ZERO Platform — Activity Editor (Feature F-21)
 */

import React, { useState, useEffect } from "react";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { TemplateCanvasAuthoring } from "./TemplateCanvasAuthoring";
import { RubricEditor } from "./RubricEditor";
import { ScaffoldConfigPanel } from "./ScaffoldConfigPanel";
import { PedagogicalTypeIcon } from "./PedagogicalTypeIcon";
import {
  IconTrash,
  IconCanvas,
  IconChart,
  IconSteps,
} from "../../components/icons/PlatformIcons";
import {
  PEDAGOGICAL_TYPE_DETAILS,
  toPedagogicalType,
  toDbActivityType,
} from "./types";
import type {
  ActivityEditorProps,
  ActivityRubric,
  PedagogicalActivityType,
  ScaffoldConfig,
} from "./types";

export const ActivityEditor: React.FC<ActivityEditorProps> = ({
  lessonId,
  activity,
  onUpdateActivity,
  onDeleteActivity,
  ownerDocument,
}) => {
  const [activeTab, setActiveTab] = useState<"template" | "rubric" | "scaffold">("template");
  const [title, setTitle] = useState(activity.title);
  const [instructions, setInstructions] = useState(activity.instructions || "");

  // Parsed template elements
  const initialElements = React.useMemo<readonly ExcalidrawElement[]>(() => {
    if (!activity.template_elements) return [];
    try {
      return typeof activity.template_elements === "string"
        ? JSON.parse(activity.template_elements)
        : activity.template_elements;
    } catch {
      return [];
    }
  }, [activity.template_elements]);

  // Parsed rubric
  const initialRubric = React.useMemo<ActivityRubric | null>(() => {
    if (!activity.rubric) return null;
    try {
      return typeof activity.rubric === "string"
        ? JSON.parse(activity.rubric)
        : activity.rubric;
    } catch {
      return null;
    }
  }, [activity.rubric]);

  const [currentElements, setCurrentElements] = useState<readonly ExcalidrawElement[]>(initialElements);
  const [currentRubric, setCurrentRubric] = useState<ActivityRubric | null>(initialRubric);
  const [scaffoldConfig, setScaffoldConfig] = useState<ScaffoldConfig | null>(null);

  // Sync state when active activity switches
  useEffect(() => {
    setTitle(activity.title);
    setInstructions(activity.instructions || "");
    setCurrentElements(initialElements);
    setCurrentRubric(initialRubric);
  }, [activity.id, activity.title, activity.instructions, initialElements, initialRubric]);

  const pedagogicalType = toPedagogicalType(activity.activity_type, activity.instructions);

  const handleTitleBlur = () => {
    if (title.trim() && title !== activity.title) {
      onUpdateActivity({ title: title.trim() });
    }
  };

  const handleInstructionsBlur = () => {
    if (instructions !== (activity.instructions || "")) {
      onUpdateActivity({ instructions: instructions.trim() });
    }
  };

  const handleTypeChange = (newPedagogicalType: PedagogicalActivityType) => {
    const newDbType = toDbActivityType(newPedagogicalType);
    onUpdateActivity({ activityType: newDbType });
  };

  const handleElementsChange = (elements: readonly ExcalidrawElement[]) => {
    setCurrentElements(elements);
    onUpdateActivity({ templateElements: elements });
  };

  const handleRubricChange = (rubric: ActivityRubric) => {
    setCurrentRubric(rubric);
    onUpdateActivity({ rubric });
  };

  return (
    <div
      className="activity-editor"
      data-testid="activity-editor"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        background: "transparent",
      }}
    >
      {/* Activity Header Bar */}
      <div
        className="sz-glass-primary"
        style={{
          padding: "12px 20px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          display: "flex",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <span style={{ display: "flex", alignItems: "center" }}>
          <PedagogicalTypeIcon type={pedagogicalType} size={20} color="#2563eb" />
        </span>

        <input
          type="text"
          data-testid="input-activity-title"
          aria-label="Activity Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          placeholder="Activity Title"
          style={{
            fontSize: "16px",
            fontWeight: 700,
            border: "1px solid transparent",
            padding: "4px 8px",
            borderRadius: "6px",
            color: "#0f172a",
            flex: 1,
            minWidth: "200px",
          }}
          onFocus={(e) => (e.target.style.borderColor = "#cbd5e1")}
        />

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <label htmlFor="select-activity-type" style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>Type:</label>
          <select
            id="select-activity-type"
            data-testid="select-activity-type"
            aria-label="Activity Type"
            value={pedagogicalType}
            onChange={(e) => handleTypeChange(e.target.value as PedagogicalActivityType)}
            style={{
              padding: "6px 10px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              fontSize: "13px",
              fontWeight: 500,
              background: "#ffffff",
            }}
          >
            {Object.entries(PEDAGOGICAL_TYPE_DETAILS).map(([key, details]) => (
              <option key={key} value={key}>
                {details.icon} {details.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          data-testid="btn-delete-activity"
          onClick={onDeleteActivity}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#b91c1c",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <IconTrash size={14} color="#b91c1c" />
          <span>Delete Slide</span>
        </button>
      </div>

      {/* Instructions Quick Collapsible */}
      <div
        className="sz-glass-elevated"
        style={{
          padding: "10px 20px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <span style={{ fontSize: "12px", fontWeight: 600, color: "#475569", whiteSpace: "nowrap" }}>
          Instructions:
        </span>
        <input
          type="text"
          data-testid="input-activity-instructions"
          aria-label="Activity Instructions"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          onBlur={handleInstructionsBlur}
          placeholder="Student prompt & instructions displayed at the top of the canvas..."
          className="sz-glass-input"
          style={{
            flex: 1,
            padding: "6px 12px",
            borderRadius: "8px",
            fontSize: "13px",
          }}
        />
      </div>

      {/* Sub-Tab Navigation */}
      <div
        className="sz-glass-primary"
        style={{
          display: "flex",
          alignItems: "center",
          padding: "0 20px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          gap: "8px",
        }}
      >
        <button
          type="button"
          data-testid="tab-template-canvas"
          onClick={() => setActiveTab("template")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "10px 16px",
            fontSize: "13px",
            fontWeight: 600,
            color: activeTab === "template" ? "#2563eb" : "#64748b",
            border: "none",
            borderBottom: activeTab === "template" ? "2px solid #2563eb" : "2px solid transparent",
            background: "none",
            cursor: "pointer",
          }}
        >
          <IconCanvas size={15} color={activeTab === "template" ? "#2563eb" : "#64748b"} />
          <span>Template Canvas</span>
        </button>

        <button
          type="button"
          data-testid="tab-rubric"
          onClick={() => setActiveTab("rubric")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "10px 16px",
            fontSize: "13px",
            fontWeight: 600,
            color: activeTab === "rubric" ? "#2563eb" : "#64748b",
            border: "none",
            borderBottom: activeTab === "rubric" ? "2px solid #2563eb" : "2px solid transparent",
            background: "none",
            cursor: "pointer",
          }}
        >
          <IconChart size={15} color={activeTab === "rubric" ? "#2563eb" : "#64748b"} />
          <span>Rubric Criteria ({currentRubric?.totalMaxPoints || 0} pts)</span>
        </button>

        <button
          type="button"
          data-testid="tab-scaffold"
          onClick={() => setActiveTab("scaffold")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "10px 16px",
            fontSize: "13px",
            fontWeight: 600,
            color: activeTab === "scaffold" ? "#2563eb" : "#64748b",
            border: "none",
            borderBottom: activeTab === "scaffold" ? "2px solid #2563eb" : "2px solid transparent",
            background: "none",
            cursor: "pointer",
          }}
        >
          <IconSteps size={15} color={activeTab === "scaffold" ? "#2563eb" : "#64748b"} />
          <span>Adaptive Scaffolding</span>
        </button>
      </div>

      {/* Main Tab Viewport */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        {activeTab === "template" && (
          <TemplateCanvasAuthoring
            activityId={activity.id}
            initialElements={currentElements}
            onElementsChange={handleElementsChange}
            ownerDocument={ownerDocument}
          />
        )}
        {activeTab === "rubric" && (
          <RubricEditor
            rubric={currentRubric}
            onChange={handleRubricChange}
            ownerDocument={ownerDocument}
          />
        )}
        {activeTab === "scaffold" && (
          <ScaffoldConfigPanel
            config={scaffoldConfig}
            currentElements={currentElements}
            onChange={setScaffoldConfig}
            ownerDocument={ownerDocument}
          />
        )}
      </div>
    </div>
  );
};
