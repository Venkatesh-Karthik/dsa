/**
 * Authoritative Lesson Playback Controller
 *
 * Owns the complete state machine and lifecycle for visual lesson playback:
 * - Guarantees strict serialization: only ONE transition can mutate the canvas at a time.
 * - Monotonic transition IDs: completely eliminates canvas deformation from rapid Next/Prev clicks.
 * - Authoritative semantic state: Excalidraw is NEVER treated as the source of truth.
 * - Atomic scene commits: currentIndex and state only advance after transitions settle.
 * - Instant canvas corruption recovery via reconcileSceneToState().
 * - 100% local execution: zero network requests during playback.
 */

import { CaptureUpdateAction } from "@excalidraw/element";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { reconcileSceneState } from "./scene-reconciler";
import { reconcileWithManualOverrides } from "./canvas-semantic-sync";
import {
  animateSceneTransition,
  cancelActiveSceneAnimation,
} from "./scene-animation";
import { focusOnElements, type ViewportSafeOffsets } from "./ai-canvas";

import {
  relayoutCompiledTimeline,
  type CompiledTimeline,
  type TransformationMeta,
} from "./transformation-timeline";
import type { CanvasViewportConstraints } from "./layout-engine";
import type { SceneState } from "./scene-state";
import type { TeachingMoment } from "./teaching-moment";
import type { VoiceExplanationEngine } from "./voice/voice-explanation-engine";
import type { VoiceExplanationContext } from "./voice/voice-contract";

export type PlaybackStatus = "IDLE" | "TRANSITIONING" | "PLAYING" | "PAUSED";

export interface LessonPlaybackState {
  currentIndex: number;
  pendingIndex: number;
  totalSteps: number;
  canPrev: boolean;
  canNext: boolean;
  status: PlaybackStatus;
  speed: number;
  currentMeta?: TransformationMeta;
  currentMoment?: TeachingMoment;
  voiceEnabled?: boolean;
  lastError?: string | null;
}

export type PlaybackStateListener = (state: LessonPlaybackState) => void;

export class LessonPlaybackController {
  public timeline: CompiledTimeline;
  private excalidrawAPI: ExcalidrawImperativeAPI;
  private currentIndex: number;
  private pendingTargetIndex: number;
  private authoritativeState: SceneState;
  private transitionId: number = 0;
  private status: PlaybackStatus = "IDLE";
  private speed: number = 1;
  private playbackTimer: ReturnType<typeof setInterval> | null = null;
  private stepAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
  private visualTimer: ReturnType<typeof setTimeout> | null = null;
  private safetyTimer: ReturnType<typeof setTimeout> | null = null;
  private voiceEndedUnsubscribe: (() => void) | null = null;
  private playbackSessionId: number = 0;
  private voiceEngine: VoiceExplanationEngine | null = null;
  private voiceEnabled: boolean = true;
  private isBranchMounted: boolean = false;
  private lastError: string | null = null;
  private listeners = new Set<PlaybackStateListener>();
  private viewportConstraints?: CanvasViewportConstraints;

  constructor(
    excalidrawAPI: ExcalidrawImperativeAPI,
    timeline: CompiledTimeline,
    initialIndex: number = 0,
    voiceEngine?: VoiceExplanationEngine | null,
    viewportConstraints?: CanvasViewportConstraints,
  ) {
    this.excalidrawAPI = excalidrawAPI;
    this.timeline = timeline;
    const maxIdx = Math.max(0, timeline.states.length - 1);
    this.currentIndex = Math.max(0, Math.min(initialIndex, maxIdx));
    this.pendingTargetIndex = this.currentIndex;
    this.authoritativeState = this.timeline.states[this.currentIndex];
    this.timeline.currentIndex = this.currentIndex;
    this.voiceEngine = voiceEngine ?? null;
    this.viewportConstraints = viewportConstraints;
  }

  // ============================================================================
  // Subscription & State Inspection
  // ============================================================================

  public subscribe(listener: PlaybackStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): LessonPlaybackState {
    const total = this.timeline.states.length;
    const effectiveIdx =
      this.status === "TRANSITIONING"
        ? this.pendingTargetIndex
        : this.currentIndex;
    return {
      currentIndex: effectiveIdx,
      pendingIndex: this.pendingTargetIndex,
      totalSteps: total,
      canPrev: effectiveIdx > 0,
      canNext: effectiveIdx < total - 1,
      status: this.status,
      speed: this.speed,
      currentMeta: this.timeline.meta[effectiveIdx],
      currentMoment: this.timeline.moments?.[effectiveIdx],
      voiceEnabled: this.voiceEnabled,
      lastError: this.lastError,
    };
  }

  public clearError(): void {
    if (this.lastError !== null) {
      this.lastError = null;
      this.emitStateChange();
    }
  }

  public getCurrentMoment(): TeachingMoment | undefined {
    const effectiveIdx =
      this.status === "TRANSITIONING"
        ? this.pendingTargetIndex
        : this.currentIndex;
    return this.timeline.moments?.[effectiveIdx];
  }

  public setVoiceEngine(voiceEngine: VoiceExplanationEngine | null): void {
    this.voiceEngine = voiceEngine;
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public setVoiceEnabled(enabled: boolean): void {
    if (this.voiceEnabled === enabled) {
      return;
    }
    this.voiceEnabled = enabled;
    if (!enabled && this.voiceEngine) {
      this.voiceEngine.stop();
    }
    if (this.status === "PLAYING") {
      this.clearPlaybackTimers();
      this.coordinateCurrentPlaybackStep();
    }
    this.emitStateChange();
  }

  public getCurrentSceneState(): SceneState {
    return this.authoritativeState;
  }

  public getCurrentIndex(): number {
    return this.currentIndex;
  }

  public getPendingIndex(): number {
    return this.pendingTargetIndex;
  }

  public getTransitionId(): number {
    return this.transitionId;
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }

  private emitStateChange(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }

  // ============================================================================
  // Initialization & Rendering
  // ============================================================================

  /**
   * Renders the initial state of the lesson onto the canvas immediately.
   */
  public renderInitial(focusViewport: boolean = true): void {
    if (this.excalidrawAPI.isDestroyed || this.timeline.states.length === 0) {
      return;
    }

    cancelActiveSceneAnimation();
    const targetMoment = this.timeline.moments?.[this.currentIndex];
    const targetState =
      targetMoment?.visualState ?? this.timeline.states[this.currentIndex];
    if (!targetState) {
      return;
    }
    const currentElements =
      this.excalidrawAPI.getSceneElementsIncludingDeleted();

    const isFinalStep = this.currentIndex === this.timeline.states.length - 1;
    const reconcileRes = reconcileWithManualOverrides({
      targetState,
      currentElements,
      lessonId: this.timeline.lessonId,
      isFinalStep,
      overrides: this.timeline.manualOverrides,
      stepIndex: this.currentIndex,
    });

    this.excalidrawAPI.updateScene({
      elements: reconcileRes.elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });

    this.authoritativeState = targetState;
    this.pendingTargetIndex = this.currentIndex;
    this.isBranchMounted = false;
    this.lastError = null;
    if (focusViewport) {
      this.focusActiveElements();
    }
    this.emitStateChange();
  }

  // ============================================================================
  // Navigation: Next, Previous, Seek
  // ============================================================================

  /**
   * Advances to the next transformation in the timeline.
   * Serializes transitions and safely cancels any in-flight animations.
   */
  public next(animate: boolean = true): boolean {
    const baseIdx =
      this.status === "TRANSITIONING"
        ? this.pendingTargetIndex
        : this.currentIndex;
    if (baseIdx >= this.timeline.states.length - 1) {
      if (this.playbackTimer) {
        this.pause();
      }
      return false;
    }

    const targetIdx = baseIdx + 1;
    this.pendingTargetIndex = targetIdx;
    this.executeTransition(targetIdx, animate);
    return true;
  }

  /**
   * Reverses to the previous transformation in the timeline.
   * Restores the complete authoritative SceneState without data loss.
   */
  public prev(animate: boolean = true): boolean {
    const baseIdx =
      this.status === "TRANSITIONING"
        ? this.pendingTargetIndex
        : this.currentIndex;
    if (baseIdx <= 0) {
      return false;
    }

    const targetIdx = baseIdx - 1;
    this.pendingTargetIndex = targetIdx;
    this.executeTransition(targetIdx, animate);
    return true;
  }

  /**
   * Jumps directly to a target transformation index.
   */
  public seek(targetIndex: number, animate: boolean = true): boolean {
    const clamped = Math.max(
      0,
      Math.min(targetIndex, this.timeline.states.length - 1),
    );
    if (clamped === this.currentIndex && this.status !== "TRANSITIONING") {
      return false;
    }

    this.pendingTargetIndex = clamped;
    this.executeTransition(clamped, animate);
    return true;
  }

  /**
   * Core transition executor.
   * Implements monotonic transition IDs, stale frame drops, and atomic state commits.
   */
  private executeTransition(targetIndex: number, animate: boolean): void {
    if (this.excalidrawAPI.isDestroyed) {
      return;
    }

    // 1. Increment monotonic transition counter to invalidate any pending animation frames
    const currentTxId = ++this.transitionId;
    console.log(
      `[COGNORA][NAVIGATION] action=transition currentIndex=${this.currentIndex} targetIndex=${targetIndex} transitionId=${currentTxId}`,
    );

    // 2. Safely cancel active animation without triggering false completion callbacks
    cancelActiveSceneAnimation();

    // Invalidate/stop active voice playback and synchronize transformation change
    if (
      this.voiceEngine &&
      typeof this.voiceEngine.onTransformationChange === "function"
    ) {
      const targetMoment = this.timeline.moments?.[targetIndex];
      const targetMeta = this.timeline.meta[targetIndex];
      this.voiceEngine.onTransformationChange({
        lessonId: this.timeline.lessonId,
        generationId:
          targetMoment?.generationId || (this.timeline as any).generationId,
        transformationId:
          targetMoment?.transformationId ||
          targetMeta?.id ||
          `t-${targetIndex}`,
        stepIndex: targetIndex,
        totalSteps: this.timeline.meta.length,
        title:
          targetMoment?.title || targetMeta?.title || `Step ${targetIndex + 1}`,
        explanation: targetMoment?.explanation || targetMeta?.explanation || "",
      });
    }

    // 3. Fetch authoritative target SceneState (NEVER inferred from canvas coordinates)
    const targetState = this.timeline.states[targetIndex];
    if (!targetState) {
      console.warn(
        `[COGNORA][TRANSITION] Target state at index ${targetIndex} not found; dropping transition.`,
      );
      this.status = this.isPlaybackActive() ? "PLAYING" : "IDLE";
      this.emitStateChange();
      return;
    }

    this.status = "TRANSITIONING";
    this.emitStateChange();

    try {
      const currentElements =
        this.excalidrawAPI.getSceneElementsIncludingDeleted();

      // 4. Reconcile complete target SceneState against current elements while preserving manual edits
      const isFinalStep = targetIndex === this.timeline.states.length - 1;
      const reconcileRes = reconcileWithManualOverrides({
        targetState,
        previousState: this.timeline.states[this.currentIndex],
        currentElements,
        lessonId: this.timeline.lessonId,
        isFinalStep,
        overrides: this.timeline.manualOverrides,
        stepIndex: targetIndex,
      });

      if (animate) {
        const baseDuration = 380;
        const duration = Math.max(120, Math.round(baseDuration / this.speed));

        animateSceneTransition(this.excalidrawAPI, reconcileRes.elements, {
          duration,
          transitionId: currentTxId,
          isTransitionActive: (id) => id === this.transitionId,
          onComplete: () => {
            if (this.transitionId === currentTxId) {
              this.commitTransition(targetIndex, targetState);
            } else {
              console.log(
                `[COGNORA][ANIMATION] superseded transitionId=${currentTxId} (active=${this.transitionId}) discarded cleanly.`,
              );
            }
          },
          onCancel: () => {
            console.log(
              `[COGNORA][ANIMATION] cancelled transitionId=${currentTxId}`,
            );
          },
        });
      } else {
        this.excalidrawAPI.updateScene({
          elements: reconcileRes.elements,
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        this.commitTransition(targetIndex, targetState);
      }
    } catch (err) {
      console.error(
        `[COGNORA][TRANSITION] Exception during transition to index ${targetIndex}:`,
        err,
      );
      // Safely roll back pending index and halt active playback without advancing onto broken state
      this.lastError =
        err instanceof Error ? err.message : "Failed to render visual transition.";
      this.pendingTargetIndex = this.currentIndex;
      this.clearPlaybackTimers();
      this.status = "IDLE";
      this.emitStateChange();
    }
  }

  /**
   * Commits the settled target state atomically.
   */
  private commitTransition(targetIndex: number, targetState: SceneState): void {
    const isPlaying = this.status === "PLAYING" || Boolean(this.playbackTimer);
    const nextStatus = isPlaying ? "PLAYING" : "IDLE";

    this.currentIndex = targetIndex;
    this.pendingTargetIndex = targetIndex;
    this.authoritativeState = targetState;
    this.timeline.currentIndex = targetIndex;
    this.isBranchMounted = false;
    this.lastError = null;
    this.status = nextStatus;

    // Auto-frame camera only when active elements clip behind chrome or overflow screen bounds
    this.ensureActiveElementsInSafeViewport();
    this.emitStateChange();

    console.log(
      `[COGNORA][STATE] committed index=${targetIndex} total=${this.timeline.states.length}`,
    );

    // If lesson playback is active and voice is enabled, coordinate voice + visual for the newly committed step
    if (nextStatus === "PLAYING" && this.voiceEngine && this.voiceEnabled) {
      this.clearPlaybackTimers();
      this.coordinateCurrentPlaybackStep();
    }
  }

  /**
   * Mounts an active What-If branch moment onto the canvas and syncs authoritative visual state.
   */
  public mountBranchMoment(moment: TeachingMoment): void {
    if (!moment.visualState) {
      return;
    }
    this.pause();
    this.clearPlaybackTimers();
    const currentElements = this.excalidrawAPI.getSceneElements();
    const reconcileRes = reconcileSceneState(
      moment.visualState,
      currentElements,
      this.timeline.lessonId,
      false,
    );
    this.authoritativeState = moment.visualState;
    this.isBranchMounted = true;
    this.excalidrawAPI.updateScene({
      elements: reconcileRes.elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    this.emitStateChange();
  }

  private isPlaybackActive(): boolean {
    return this.status === "PLAYING" || Boolean(this.playbackTimer);
  }

  // ============================================================================
  // Playback Control: Play, Pause, Replay, Speed
  // ============================================================================

  public play(): void {
    if (this.status === "PLAYING") {
      return;
    }

    if (this.currentIndex >= this.timeline.states.length - 1) {
      // If at end, loop back to start first
      this.seek(0, false);
    }

    this.status = "PLAYING";
    this.emitStateChange();

    this.clearPlaybackTimers();
    this.coordinateCurrentPlaybackStep();
  }

  private coordinateCurrentPlaybackStep(): void {
    if (this.status !== "PLAYING") {
      return;
    }

    const currentSession = ++this.playbackSessionId;
    const currentStep = this.currentIndex;

    // Fallback: If voiceEngine is absent or voice is muted, run with comfortable interval timer
    if (!this.voiceEngine || !this.voiceEnabled) {
      const baseInterval = 2400;
      const interval = Math.max(600, Math.round(baseInterval / this.speed));

      this.playbackTimer = setInterval(() => {
        try {
          const hasNext = this.next(true);
          if (!hasNext) {
            this.pause();
          }
        } catch (err) {
          console.error("[COGNORA][PLAYBACK] Play loop caught error:", err);
          this.pause();
        }
      }, interval);
      return;
    }

    // Coordinated Visual + Voice playback
    let visualReady = false;
    let voiceReady = false;
    let stepAdvanceScheduled = false;

    const attemptAdvance = () => {
      if (
        this.status !== "PLAYING" ||
        this.playbackSessionId !== currentSession ||
        this.currentIndex !== currentStep
      ) {
        return;
      }

      if (visualReady && voiceReady && !stepAdvanceScheduled) {
        stepAdvanceScheduled = true;
        const pauseDuration = Math.max(150, Math.round(400 / this.speed));
        this.stepAdvanceTimer = setTimeout(() => {
          if (
            this.status !== "PLAYING" ||
            this.playbackSessionId !== currentSession ||
            this.currentIndex !== currentStep
          ) {
            return;
          }

          if (this.currentIndex >= this.timeline.states.length - 1) {
            this.pause();
            return;
          }

          const hasNext = this.next(true);
          if (!hasNext) {
            this.pause();
          }
        }, pauseDuration);
      }
    };

    // Minimum visual duration before advancing (~1200ms)
    const minVisualDuration = Math.max(600, Math.round(1200 / this.speed));
    this.visualTimer = setTimeout(() => {
      visualReady = true;
      attemptAdvance();
    }, minVisualDuration);

    const meta = this.timeline.meta[currentStep];
    const moment = this.timeline.moments?.[currentStep];
    const voiceContext: VoiceExplanationContext = {
      lessonId: this.timeline.lessonId,
      generationId:
        moment?.generationId || (this.timeline as any).generationId || "GEN-1",
      worldVersion:
        moment?.worldVersion || (this.timeline as any).worldVersion || 1,
      branchId: moment?.branchId || (this.timeline as any).branchId || "MAIN",
      transformationId:
        moment?.transformationId || meta?.id || `t-${currentStep}`,
      stepIndex: currentStep,
      totalSteps: this.timeline.meta.length,
      title: moment?.title || meta?.title || `Step ${currentStep + 1}`,
      explanation: moment?.explanation || meta?.explanation || "",
      calculations: meta?.calculations,
      insight: meta?.insight,
      topic: this.timeline.topic,
      concept: this.timeline.topic,
      semanticFocus: moment?.semanticFocus?.entityIds?.[0] || meta?.title,
    };

    // Check if audio is already cached and available immediately
    const isAudioCached = this.voiceEngine.isAudioReady
      ? this.voiceEngine.isAudioReady(voiceContext)
      : false;

    // Listen for voice audio completion
    this.voiceEndedUnsubscribe = this.voiceEngine.addOnAudioEndedListener(
      () => {
        if (
          this.status === "PLAYING" &&
          this.playbackSessionId === currentSession
        ) {
          voiceReady = true;
          attemptAdvance();
        }
      },
    );

    // Dynamic bounded timeout: if audio is not cached yet, allow comfortable visual reading time (2.5s-4s)
    // and do NOT block playback for 15+ seconds if Chatterbox is slow!
    const fallbackAdvanceMs = isAudioCached
      ? Math.max(
          4000,
          Math.round(((moment?.narration?.length ?? 60) * 80) / this.speed),
        )
      : Math.max(
          2200,
          Math.min(
            4500,
            Math.round(((moment?.narration?.length ?? 60) * 35) / this.speed),
          ),
        );

    this.safetyTimer = setTimeout(() => {
      if (
        this.status === "PLAYING" &&
        this.playbackSessionId === currentSession
      ) {
        voiceReady = true;
        attemptAdvance();
      }
    }, fallbackAdvanceMs);

    // Trigger non-blocking prefetch for next step
    if (
      this.voiceEngine.prepareLessonAudio &&
      currentStep < this.timeline.meta.length - 1
    ) {
      this.voiceEngine
        .prepareLessonAudio({
          lessonId: this.timeline.lessonId,
          topic: this.timeline.topic,
          currentIndex: currentStep,
          meta: this.timeline.meta,
        })
        .catch(() => {});
    }

    // Speak asynchronously (plays immediately from cache if prepared, attaches smoothly when ready)
    this.voiceEngine.play(voiceContext).catch((err) => {
      console.warn(
        "[COGNORA][PLAYBACK] Voice play encountered error, continuing visually:",
        err,
      );
      voiceReady = true;
      attemptAdvance();
    });
  }

  private clearPlaybackTimers(): void {
    if (this.playbackTimer) {
      clearInterval(this.playbackTimer);
      this.playbackTimer = null;
    }
    if (this.stepAdvanceTimer) {
      clearTimeout(this.stepAdvanceTimer);
      this.stepAdvanceTimer = null;
    }
    if (this.visualTimer) {
      clearTimeout(this.visualTimer);
      this.visualTimer = null;
    }
    if (this.safetyTimer) {
      clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    if (this.voiceEndedUnsubscribe) {
      this.voiceEndedUnsubscribe();
      this.voiceEndedUnsubscribe = null;
    }
  }

  public pause(): void {
    this.playbackSessionId++;
    if (this.status === "TRANSITIONING") {
      this.transitionId++;
      cancelActiveSceneAnimation();
      this.pendingTargetIndex = this.currentIndex;
      this.timeline.currentIndex = this.currentIndex;
    }
    this.clearPlaybackTimers();
    if (this.voiceEngine) {
      this.voiceEngine.pause();
    }
    this.status = "PAUSED";
    this.emitStateChange();
  }

  public resume(): void {
    if (this.status !== "PAUSED") {
      return;
    }
    this.status = "PLAYING";
    this.emitStateChange();
    if (this.voiceEngine && this.voiceEnabled) {
      this.voiceEngine.resume();
    }
    this.clearPlaybackTimers();
    this.coordinateCurrentPlaybackStep();
  }

  public stop(): void {
    this.playbackSessionId++;
    if (this.status === "TRANSITIONING") {
      this.transitionId++;
      cancelActiveSceneAnimation();
    }
    this.pendingTargetIndex = this.currentIndex;
    this.timeline.currentIndex = this.currentIndex;
    this.clearPlaybackTimers();
    if (this.voiceEngine) {
      this.voiceEngine.stop();
    }
    this.status = "IDLE";
    this.emitStateChange();
  }

  public replay(): void {
    this.stop();
    if (this.timeline.states.length === 0) {
      return;
    }
    if (this.currentIndex !== 0 || this.isBranchMounted) {
      this.executeTransition(0, false);
    } else {
      this.renderInitial(false);
    }
    this.play();
  }

  public setSpeed(speed: number): void {
    this.speed = Math.max(0.5, Math.min(3, speed));
    if (this.status === "PLAYING") {
      this.playbackSessionId++;
      this.clearPlaybackTimers();
      this.coordinateCurrentPlaybackStep();
      this.emitStateChange();
    } else {
      this.emitStateChange();
    }
  }

  public cycleSpeed(): number {
    const speeds = [1, 1.5, 2, 0.5];
    const nextIdx = (speeds.indexOf(this.speed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx >= 0 ? nextIdx : 0];
    this.setSpeed(nextSpeed);
    return nextSpeed;
  }

  // ============================================================================
  // Self-Healing & Canvas Recovery
  // ============================================================================

  /**
   * Forces the canvas to match the authoritative SceneState immediately.
   * Repairs any unexpected visual deformation or orphan elements.
   */
  public reconcileSceneToState(state?: SceneState): void {
    if (this.excalidrawAPI.isDestroyed) {
      return;
    }

    cancelActiveSceneAnimation();
    const effectiveState =
      state ??
      this.timeline.states[this.pendingTargetIndex] ??
      this.authoritativeState;
    if (!effectiveState || !effectiveState.graph) {
      return;
    }
    const currentElements =
      this.excalidrawAPI.getSceneElementsIncludingDeleted();
    const reconcileRes = reconcileSceneState(
      effectiveState,
      currentElements,
      this.timeline.lessonId,
    );

    this.excalidrawAPI.updateScene({
      elements: reconcileRes.elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });

    this.authoritativeState = effectiveState;
    this.currentIndex = this.pendingTargetIndex;
    this.timeline.currentIndex = this.currentIndex;
    this.isBranchMounted = false;
    this.lastError = null;
    this.status = this.playbackTimer ? "PLAYING" : "IDLE";

    // Camera is not moved during self-healing reconciliation
    this.emitStateChange();
    console.log(`[COGNORA][RECONCILE] canvas repaired to authoritative state`);
  }

  /**
   * Adapts layout geometry across the active timeline to match new viewport or panel
   * dimensions without altering semantic states, annotations, or current step index.
   */
  public updateViewportConstraints(viewport: CanvasViewportConstraints): void {
    if (this.excalidrawAPI.isDestroyed) {
      return;
    }
    this.viewportConstraints = viewport;
    relayoutCompiledTimeline(this.timeline, viewport);
    this.reconcileSceneToState(this.timeline.states[this.currentIndex]);
    this.focusActiveElements();
  }

  private getSafeOffsets(): ViewportSafeOffsets {
    const appState = this.excalidrawAPI.getAppState?.();
    const viewW =
      appState && typeof appState.width === "number" && appState.width > 0
        ? appState.width
        : 1200;
    const viewH =
      appState && typeof appState.height === "number" && appState.height > 0
        ? appState.height
        : 760;
    const top = this.viewportConstraints?.topInset ?? 108;
    const right = this.viewportConstraints?.rightInset ?? 28;
    const bottom = this.viewportConstraints?.bottomInset ?? 148;
    const left = this.viewportConstraints?.leftInset ?? 88;
    return {
      top: Math.min(top, Math.round(viewH * 0.2)),
      right: Math.min(right, Math.round(viewW * 0.12)),
      bottom: Math.min(bottom, Math.round(viewH * 0.22)),
      left: Math.min(left, Math.round(viewW * 0.14)),
    };
  }

  private ensureActiveElementsInSafeViewport(): void {
    if (this.excalidrawAPI.isDestroyed) {
      return;
    }
    const visible = this.excalidrawAPI
      .getSceneElementsIncludingDeleted()
      .filter(
        (el) =>
          !el.isDeleted &&
          el.customData?.isAiTeaching &&
          el.customData?.lessonId === this.timeline.lessonId,
      );
    if (visible.length === 0) {
      return;
    }

    const appState = this.excalidrawAPI.getAppState?.();
    if (
      !appState ||
      typeof appState.width !== "number" ||
      typeof appState.height !== "number" ||
      !appState.width ||
      !appState.height
    ) {
      return;
    }

    const offsets = this.getSafeOffsets();
    const zoom = appState.zoom?.value || 1;
    const scrollX = appState.scrollX || 0;
    const scrollY = appState.scrollY || 0;

    let minScreenX = Infinity;
    let maxScreenX = -Infinity;
    let minScreenY = Infinity;
    let maxScreenY = -Infinity;

    for (const el of visible) {
      const sx1 = (el.x + scrollX) * zoom;
      const sy1 = (el.y + scrollY) * zoom;
      const sx2 = (el.x + (el.width || 0) + scrollX) * zoom;
      const sy2 = (el.y + (el.height || 0) + scrollY) * zoom;
      minScreenX = Math.min(minScreenX, Math.min(sx1, sx2));
      maxScreenX = Math.max(maxScreenX, Math.max(sx1, sx2));
      minScreenY = Math.min(minScreenY, Math.min(sy1, sy2));
      maxScreenY = Math.max(maxScreenY, Math.max(sy1, sy2));
    }

    const clipsChrome =
      minScreenX < (offsets.left ?? 100) - 6 ||
      maxScreenX > appState.width - (offsets.right ?? 28) + 6 ||
      minScreenY < (offsets.top ?? 156) - 6 ||
      maxScreenY > appState.height - (offsets.bottom ?? 232) + 6;

    if (clipsChrome) {
      focusOnElements(this.excalidrawAPI, visible, "scale-down", offsets);
    }
  }

  private focusActiveElements(): void {
    const visible = this.excalidrawAPI
      .getSceneElementsIncludingDeleted()
      .filter(
        (el) =>
          !el.isDeleted &&
          el.customData?.isAiTeaching &&
          el.customData?.lessonId === this.timeline.lessonId,
      );

    if (visible.length > 0) {
      focusOnElements(
        this.excalidrawAPI,
        visible,
        "contain",
        this.getSafeOffsets(),
      );
    }
  }

  /**
   * Cleans up timers and active listeners on unmount.
   */
  public destroy(): void {
    this.listeners.clear();
    this.stop();
    cancelActiveSceneAnimation();
  }
}
