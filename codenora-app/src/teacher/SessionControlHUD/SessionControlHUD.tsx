/**
 * SMART ZERO Platform — Live Session Control HUD (Feature F-22)
 *
 * Sticky top-of-screen nerve center for live classroom session management.
 */

import React, { useRef } from "react";
import { RoomCodeBadge } from "./RoomCodeBadge";
import { RoomCodeModal } from "./RoomCodeModal";
import { ClassroomModeSwitcher } from "./ClassroomModeSwitcher";
import { FreezeSessionToggle } from "./FreezeSessionToggle";
import { ViewportBroadcastToggle } from "./ViewportBroadcastToggle";
import { ActivitySwitcher } from "./ActivitySwitcher";
import { ParticipantCounterBadge } from "./ParticipantCounterBadge";
import { SessionHUDToasts } from "./SessionHUDToasts";
import { useSessionControlHUD } from "./useSessionControlHUD";
import type { SessionControlHUDProps } from "./types";
import { IconGrading } from "../../components/icons/PlatformIcons";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";

export const SessionControlHUD: React.FC<SessionControlHUDProps> = ({
  sessionId,
  initialSession,
  lessonActivities = [],
  activeActivityId,
  wsClient,
  whiteboardRef,
  token,
  onOpenRoster,
  onOpenGrading,
  onEndSession,
  ownerDocument,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const doc = containerRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);

  const {
    session,
    classroomMode,
    isPaused,
    isBroadcastingViewport,
    currentActivityId,
    participants,
    connectedCount,
    handRaisedCount,
    isQRModalOpen,
    setIsQRModalOpen,
    toasts,
    changeMode,
    togglePause,
    toggleViewportBroadcast,
    selectActivity,
    endSession,
    dismissToast,
    addToast,
  } = useSessionControlHUD({
    sessionId,
    initialSession,
    lessonActivities,
    activeActivityId,
    wsClient,
    whiteboardRef,
    token,
    onEndSession,
    ownerDocument: doc,
  });

  return (
    <header
      ref={containerRef}
      className={`session-control-hud sz-glass-primary ${className}`}
      data-testid="session-control-hud"
      style={{
        ...glassSurfaceStyle("primary"),
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: "56px",
        height: "auto",
        margin: "8px 16px 0 16px",
        padding: "6px 16px",
        borderRadius: SZ_GLASS.radiusPill,
        gap: "12px",
        zIndex: SZ_LAYERS.PERSISTENT_CONTROLS,
        position: "sticky",
        top: "8px",
        flexWrap: "wrap",
      }}
    >
      {/* Group 1: Room Code & QR Launch */}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
        <RoomCodeBadge
          code={session.code}
          status={session.status}
          sessionId={sessionId}
          onOpenQRModal={() => setIsQRModalOpen(true)}
          onCopySuccess={() => addToast("Join URL copied to clipboard", "success")}
          ownerDocument={doc}
        />
      </div>

      {/* Group 2: Classroom Mode Switcher */}
      <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
        <ClassroomModeSwitcher
          currentMode={classroomMode}
          onModeChange={changeMode}
        />
      </div>

      {/* Group 3: Emergency Freeze & Viewport Follow */}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
        <FreezeSessionToggle
          isPaused={isPaused}
          onTogglePause={togglePause}
        />

        <ViewportBroadcastToggle
          isBroadcasting={isBroadcastingViewport}
          onToggleBroadcast={toggleViewportBroadcast}
        />
      </div>

      {/* Group 4: Curriculum Activity Stepper */}
      {lessonActivities.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
          <ActivitySwitcher
            activities={lessonActivities}
            activeActivityId={currentActivityId}
            onSelectActivity={selectActivity}
          />
        </div>
      )}

      {/* Group 5: Real-time Telemetry & End Session */}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0, marginLeft: "auto" }}>
        <ParticipantCounterBadge
          connectedCount={connectedCount}
          handRaisedCount={handRaisedCount}
          participants={participants}
          onOpenRoster={onOpenRoster}
        />

        {onOpenGrading && (
          <button
            type="button"
            data-testid="btn-hud-open-grading"
            onClick={onOpenGrading}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              color: "#334155",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <IconGrading size={13} color="#334155" />
            <span>Grading</span>
          </button>
        )}

        <button
          type="button"
          data-testid="btn-end-session"
          onClick={endSession}
          style={{
            padding: "6px 12px",
            borderRadius: "6px",
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#b91c1c",
            fontSize: "12px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          End Session
        </button>
      </div>

      {/* QR Code Projector Modal */}
      <RoomCodeModal
        isOpen={isQRModalOpen}
        code={session.code}
        sessionId={sessionId}
        onClose={() => setIsQRModalOpen(false)}
        ownerDocument={doc}
      />

      {/* HUD Toast Notifications */}
      <SessionHUDToasts toasts={toasts} onDismiss={dismissToast} />
    </header>
  );
};
