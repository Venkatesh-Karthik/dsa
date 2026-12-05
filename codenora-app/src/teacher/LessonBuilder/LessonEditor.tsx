/**
 * SMART ZERO Platform — Lesson Editor & Curriculum Sequencer (Feature F-21)
 */

import React, { useState } from "react";
import { ActivitySequenceList } from "./ActivitySequenceList";
import { ActivityEditor } from "./ActivityEditor";
import {
  IconRocket,
  IconTrash,
  IconDocument,
} from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";
import {
  PEDAGOGICAL_TYPE_DETAILS,
  toDbActivityType,
} from "./types";
import type {
  LessonEditorProps,
  LessonActivityRecord,
  LessonStatus,
  PedagogicalActivityType,
} from "./types";

export const LessonEditor: React.FC<LessonEditorProps> = ({
  lesson,
  token,
  onBackToList,
  onUpdateLesson,
  onDeleteLesson,
  onAddActivity,
  onUpdateActivity,
  onDeleteActivity,
  onReorderActivities,
  onLaunchSession,
  ownerDocument,
}) => {
  const [activeActivityId, setActiveActivityId] = useState<string | null>(
    lesson.activities[0]?.id || null,
  );

  const [title, setTitle] = useState(lesson.title);
  const [subject, setSubject] = useState(lesson.subject);
  const [status, setStatus] = useState<LessonStatus>(lesson.status);

  const activeActivity = lesson.activities.find((a) => a.id === activeActivityId) || null;

  const handleTitleBlur = () => {
    if (title.trim() && title !== lesson.title) {
      onUpdateLesson({ title: title.trim() });
    }
  };

  const handleSubjectBlur = () => {
    if (subject.trim() && subject !== lesson.subject) {
      onUpdateLesson({ subject: subject.trim() });
    }
  };

  const handleStatusChange = (newStatus: LessonStatus) => {
    setStatus(newStatus);
    onUpdateLesson({ status: newStatus });
  };

  const handleAddActivity = async (type: PedagogicalActivityType) => {
    const details = PEDAGOGICAL_TYPE_DETAILS[type];
    const newActivity = await onAddActivity({
      title: `${details.label} Slide`,
      activityType: toDbActivityType(type),
      instructions: details.defaultInstructions,
      orderIndex: lesson.activities.length,
    });
    setActiveActivityId(newActivity.id);
  };

  const handleDeleteActiveActivity = async () => {
    if (!activeActivityId) return;
    const remaining = lesson.activities.filter((a) => a.id !== activeActivityId);
    await onDeleteActivity(activeActivityId);
    setActiveActivityId(remaining[0]?.id || null);
  };

  return (
    <div
      className="lesson-editor-container"
      data-testid="lesson-editor"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        background: SZ_GLASS.stageBg,
        overflow: "hidden",
      }}
    >
      {/* Lesson Header Navigation Bar */}
      <div
        data-testid="lesson-header-bar"
        className="sz-glass-primary"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 20px",
          borderBottom: "1px solid var(--sz-glass-border-subtle)",
          borderRadius: 0,
          flexWrap: "wrap",
          gap: "12px",
          position: "relative",
          zIndex: SZ_LAYERS.SUB_NAVIGATION,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: "280px" }}>
          <button
            type="button"
            data-testid="btn-back-to-library"
            onClick={onBackToList}
            className="sz-glass-button"
            style={{
              padding: "6px 12px",
              borderRadius: "8px",
              color: "#334155",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Library
          </button>

          <input
            type="text"
            data-testid="input-lesson-title"
            aria-label="Lesson Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            style={{
              fontSize: "18px",
              fontWeight: 800,
              color: "#0f172a",
              border: "1px solid transparent",
              padding: "4px 8px",
              borderRadius: "6px",
              flex: 1,
              minWidth: "200px",
            }}
            onFocus={(e) => (e.target.style.borderColor = "#cbd5e1")}
          />

          <input
            type="text"
            data-testid="input-lesson-subject"
            aria-label="Lesson Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            onBlur={handleSubjectBlur}
            placeholder="Subject"
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: "#2563eb",
              border: "1px solid transparent",
              padding: "4px 8px",
              borderRadius: "6px",
              width: "140px",
              background: "#eff6ff",
            }}
            onFocus={(e) => (e.target.style.borderColor = "#bfdbfe")}
          />
        </div>

        {/* Right Action Cluster */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <label htmlFor="select-lesson-status" style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>Status:</label>
          <select
            id="select-lesson-status"
            data-testid="select-lesson-status"
            aria-label="Lesson Status"
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as LessonStatus)}
            className="sz-glass-input"
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>

          {onLaunchSession && (
            <button
              type="button"
              data-testid="btn-launch-live-session"
              onClick={() => onLaunchSession(lesson)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 16px",
                borderRadius: "6px",
                background: "#10b981",
                color: "#ffffff",
                border: "none",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(16, 185, 129, 0.2)",
              }}
            >
              <IconRocket size={14} color="#ffffff" />
              <span>Launch Live Session</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-delete-entire-lesson"
            onClick={onDeleteLesson}
            style={{
              padding: "6px 10px",
              borderRadius: "6px",
              border: "1px solid #fecaca",
              background: "#fef2f2",
              color: "#b91c1c",
              fontSize: "13px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            title="Delete Lesson"
          >
            <IconTrash size={14} color="#b91c1c" />
          </button>
        </div>
      </div>

      {/* Main Workspace Split Body */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Left Sidebar: Activity Sequence List */}
        <ActivitySequenceList
          activities={lesson.activities}
          activeActivityId={activeActivityId}
          onSelectActivity={setActiveActivityId}
          onAddActivity={handleAddActivity}
          onReorderActivities={onReorderActivities}
          onDeleteActivity={handleDeleteActiveActivity}
          ownerDocument={ownerDocument}
        />

        {/* Right Main Panel: Activity Editor */}
        <div style={{ flex: 1, height: "100%", overflow: "hidden" }}>
          {activeActivity ? (
            <ActivityEditor
              key={activeActivity.id}
              lessonId={lesson.id}
              activity={activeActivity}
              onUpdateActivity={(updates) => onUpdateActivity(activeActivity.id, updates)}
              onDeleteActivity={handleDeleteActiveActivity}
              ownerDocument={ownerDocument}
            />
          ) : (
            <div
              data-testid="no-activity-selected"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
                color: "#64748b",
                gap: "12px",
              }}
            >
              <IconDocument size={44} color="#94a3b8" />
              <div style={{ fontSize: "16px", fontWeight: 600 }}>No Activity Slide Selected</div>
              <p style={{ margin: 0, fontSize: "13px" }}>
                Select an activity slide from the left sequence, or click "+ Add Slide" to create one.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
