import React, { useEffect, useRef } from "react";

import { IconAlert, IconReplay, IconSparkles } from "./SmartZeroIcons";
import {
  SmartZeroVoiceButton,
  CognoraVoiceButton,
} from "./SmartZeroVoiceButton";

import type { VoiceState } from "../ai/voice/voice-contract";
import type { ChatMessage } from "./AITeachingAgent";
import type {
  GenerationProgressEvent,
  GenerationSessionState,
} from "../ai/progressive/types";

export type TeachingRequestState =
  | "idle"
  | "sending"
  | "thinking"
  | "success"
  | "error";

export interface SmartZeroConversationProps {
  messages: ChatMessage[];
  requestState: TeachingRequestState;
  errorMessage?: string | null;
  errorCode?: string | null;
  onRetry?: () => void;
  isTeachingRequestActive: boolean;
  generationProgress?: GenerationProgressEvent | null;
  resumableSession?: GenerationSessionState | null;
  onCancelGeneration?: () => void;
  onResumeGeneration?: () => void;
  onDiscardResumableSession?: () => void;
  onRetryFailedUnit?: (unitId: string) => void;
  isMinimized?: boolean;
  hideMinimizedPill?: boolean;
  onToggleMinimize?: () => void;
  voiceState?: VoiceState;
  onPlayVoice?: () => void;
  onPauseVoice?: () => void;
  onResumeVoice?: () => void;
  onStopVoice?: () => void;
  onReplayVoice?: () => void;
}

export type CognoraConversationProps = SmartZeroConversationProps;

export const SmartZeroConversation: React.FC<SmartZeroConversationProps> = ({
  messages,
  requestState,
  errorMessage,
  errorCode,
  onRetry,
  isTeachingRequestActive,
  generationProgress,
  resumableSession,
  onCancelGeneration,
  onResumeGeneration,
  onDiscardResumableSession,
  onRetryFailedUnit,
  isMinimized = false,
  hideMinimizedPill = false,
  onToggleMinimize,
  voiceState = "idle",
  onPlayVoice,
  onPauseVoice,
  onResumeVoice,
  onStopVoice,
  onReplayVoice,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom whenever messages change or thinking state appears
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, requestState, generationProgress]);

  const hasContent =
    messages.length > 0 ||
    isTeachingRequestActive ||
    requestState === "error" ||
    Boolean(resumableSession);

  if (!hasContent) {
    return null;
  }

  if (isMinimized) {
    if (hideMinimizedPill) {
      return null;
    }
    const lastMsg = messages[messages.length - 1];
    return (
      <div className="cognora-conversation-minimized">
        <button
          type="button"
          className="cognora-conversation-minimized__btn"
          onClick={onToggleMinimize}
          title="Expand conversation"
          aria-label="Expand conversation"
        >
          <span className="cognora-conversation-minimized__dot" />
          <span className="cognora-conversation-minimized__title">
            {isTeachingRequestActive
              ? "Building visual explanation..."
              : lastMsg?.topic || "Lesson Conversation"}
          </span>
          <svg
            style={{ width: "14px", height: "14px", marginLeft: "4px" }}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M5 15l7-7 7 7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div
      className="cognora-conversation"
      role="log"
      aria-label="Teaching Conversation"
      data-purpose="conversation-thread"
    >
      <div className="cognora-conversation__header">
        <div className="cognora-conversation__header-title">
          <IconSparkles size={14} />
          <span>Smart Zero Tutor</span>
          {isTeachingRequestActive && (
            <span className="cognora-conversation__status-badge">
              Processing
            </span>
          )}
        </div>
        {onToggleMinimize && (
          <button
            type="button"
            className="cognora-conversation__minimize-btn"
            onClick={onToggleMinimize}
            title="Minimize conversation"
            aria-label="Minimize conversation"
          >
            <svg
              style={{ width: "14px", height: "14px" }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M19 9l-7 7-7-7"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </button>
        )}
      </div>

      <div ref={scrollRef} className="cognora-conversation__scroll-area">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`cognora-conversation__message cognora-conversation__message--${msg.role}`}
          >
            {msg.role === "user" ? (
              <div className="cognora-conversation__user-bubble">
                {msg.content}
              </div>
            ) : (
              <div className="cognora-conversation__assistant-card">
                {msg.topic && (
                  <div className="cognora-conversation__topic-tag">
                    {msg.topic}
                  </div>
                )}
                <div className="cognora-conversation__text">{msg.content}</div>
                {msg.hasVisuals && (
                  <div className="cognora-conversation__canvas-ready">
                    <span className="cognora-conversation__canvas-ready-dot" />
                    <span>Visual lesson ready on canvas</span>
                  </div>
                )}
                {onPlayVoice && (
                  <div
                    className="cognora-conversation__voice-action"
                    style={{
                      marginTop: "10px",
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <CognoraVoiceButton
                      state={voiceState}
                      onPlay={onPlayVoice}
                      onPause={onPauseVoice || (() => {})}
                      onResume={onResumeVoice || (() => {})}
                      onStop={onStopVoice || (() => {})}
                      onReplay={onReplayVoice || (() => {})}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {/* Resumable Interrupted Generation Banner */}
        {!isTeachingRequestActive && resumableSession && (
          <div
            className="cognora-conversation__resume-banner"
            data-testid="progressive-resume-banner"
            style={{
              padding: "10px 12px",
              marginBottom: "8px",
              borderRadius: "10px",
              background: "rgba(99, 102, 241, 0.1)",
              border: "1px solid rgba(99, 102, 241, 0.28)",
              fontSize: "12px",
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: "4px" }}>
              Interrupted generation saved ({resumableSession.completedUnitIds.length}/
              {resumableSession.units.length} sections completed)
            </div>
            <div style={{ opacity: 0.8, marginBottom: "8px" }}>
              {resumableSession.blueprint?.title || resumableSession.originalPrompt.slice(0, 64)}
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              {onResumeGeneration && (
                <button
                  type="button"
                  className="cognora-error-state__retry-btn"
                  onClick={onResumeGeneration}
                >
                  Resume
                </button>
              )}
              {onDiscardResumableSession && (
                <button
                  type="button"
                  className="cognora-error-state__retry-btn"
                  style={{ opacity: 0.75 }}
                  onClick={onDiscardResumableSession}
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {/* Real Orchestration Progress / Thinking State */}
        {isTeachingRequestActive && (
          <div className="cognora-conversation__thinking" data-testid="progressive-status-card">
            <div className="cognora-thinking-state">
              <div className="cognora-thinking-state__orb-wrapper">
                <div className="cognora-thinking-state__orb-pulse" />
                <div className="cognora-thinking-state__orb-core" />
              </div>
              <div className="cognora-thinking-state__copy" style={{ flex: 1 }}>
                <div className="cognora-thinking-state__heading">
                  <span>
                    {generationProgress
                      ? generationProgress.phase === "PLANNING" || generationProgress.phase === "PLAN_VALIDATION"
                        ? "Planning"
                        : generationProgress.phase === "UNIT_RETRYING"
                        ? "Recovering"
                        : generationProgress.phase === "FINAL_VALIDATION" || generationProgress.phase === "FINALIZATION"
                        ? "Finalizing"
                        : "Generating"
                      : "Thinking"}
                  </span>
                  <span className="cognora-thinking-state__dots">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
                <div className="cognora-thinking-state__subheading">
                  {generationProgress?.statusMessage || "Building your visual explanation"}
                </div>
                {generationProgress && generationProgress.totalUnits > 1 && (
                  <div style={{ marginTop: "6px" }}>
                    <div
                      style={{
                        fontSize: "11px",
                        opacity: 0.78,
                        marginBottom: "3px",
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        Section {Math.min(generationProgress.completedUnitIds.length + 1, generationProgress.totalUnits)} of{" "}
                        {generationProgress.totalUnits}
                        {generationProgress.retryAttempt ? ` · Retry ${generationProgress.retryAttempt}` : ""}
                      </span>
                      <span>{generationProgress.progressPercent}%</span>
                    </div>
                    <div
                      style={{
                        height: "4px",
                        borderRadius: "999px",
                        background: "rgba(148, 163, 184, 0.25)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${generationProgress.progressPercent}%`,
                          height: "100%",
                          background: "currentColor",
                          transition: "width 180ms ease",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
              {onCancelGeneration && (
                <button
                  type="button"
                  className="cognora-error-state__retry-btn"
                  style={{ marginLeft: "8px", alignSelf: "center" }}
                  onClick={onCancelGeneration}
                  aria-label="Cancel generation"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        {/* Polished Error State - Only appears for a failed user prompt, never below a successful assistant response */}
        {requestState === "error" &&
          !isTeachingRequestActive &&
          messages.length > 0 &&
          messages[messages.length - 1]?.role === "user" && (
            <div className="cognora-conversation__error">
              <div className="cognora-error-state">
                <div className="cognora-error-state__header">
                  <div className="cognora-error-state__icon">
                    <IconAlert size={15} />
                  </div>
                  <span className="cognora-error-state__title">
                    {errorCode === "AUTHENTICATION_ERROR" ||
                    errorCode === "AUTH_FAILED"
                      ? "Authentication failed"
                      : errorCode === "RATE_LIMIT"
                      ? "Rate limit reached"
                      : errorCode === "STRUCTURED_OUTPUT_ERROR" ||
                        errorCode === "SCHEMA_ERROR" ||
                        errorCode === "VALIDATION_ERROR"
                      ? "Lesson format error"
                      : errorCode === "SEMANTIC_VALIDATION_ERROR"
                      ? "Visual validation error"
                      : errorCode === "LAYOUT_ERROR" ||
                        errorCode === "RENDER_ERROR" ||
                        errorCode === "VISUAL_PROJECTION_ERROR"
                      ? "Canvas layout error"
                      : errorCode === "PROVIDER_CAPACITY" ||
                        errorCode === "CREDIT_CAPACITY_EXCEEDED"
                      ? "Capacity limit reached"
                      : errorCode === "TIMEOUT"
                      ? "Generation timed out"
                      : errorCode === "NETWORK_ERROR"
                      ? "Network connection error"
                      : errorCode === "PROVIDER_UNAVAILABLE" ||
                        errorCode === "SERVICE_UNAVAILABLE"
                      ? "AI service unavailable"
                      : "Something went wrong"}
                  </span>
                </div>
                <p className="cognora-error-state__message">
                  {errorMessage || "Your visual lesson could not be generated."}
                </p>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {onRetryFailedUnit &&
                    generationProgress?.failedUnitIds &&
                    generationProgress.failedUnitIds.length > 0 && (
                      <button
                        type="button"
                        className="cognora-error-state__retry-btn"
                        onClick={() =>
                          onRetryFailedUnit(generationProgress.failedUnitIds[0])
                        }
                        disabled={isTeachingRequestActive}
                      >
                        <IconReplay size={13} />
                        <span>Retry Failed Section</span>
                      </button>
                    )}
                  {onRetry && (
                    <button
                      type="button"
                      className="cognora-error-state__retry-btn"
                      onClick={onRetry}
                      disabled={isTeachingRequestActive}
                    >
                      <IconReplay size={13} />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
      </div>
    </div>
  );
};

export const CognoraConversation = SmartZeroConversation;
export default SmartZeroConversation;
