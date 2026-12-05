import {
  normalizeTeachingResponse,
  repairOrReorderActions,
  validateTeachingResponse,
} from "../backend/dsl-validator";
import { attemptDeterministicDslRepair } from "../backend/dsl-recovery";

import {
  buildBlueprintPrompt,
  createFallbackBlueprintFromAnalysis,
  parseBlueprintText,
  validateAndRepairBlueprint,
} from "./blueprint";
import { buildDeterministicFallbackMasterBlueprint } from "../architecture/server-planner";
import { validateMasterBlueprint } from "../architecture/blueprint-validator";
import { buildUnitGenerationContext } from "./context-builder";
import {
  DEFAULT_RETRY_POLICY,
  GenerationWatchdog,
  classifyGenerationFailure,
  computeBackoffMs,
  runWithTimeoutAndStallWatch,
} from "./recovery-and-watchdog";
import { analyzeGenerationRequest } from "./request-analyzer";
import { globalPerformanceRecorder } from "../latency-tracker";
import {
  clearGenerationSession,
  saveGenerationSession,
} from "./session-persistence";
import {
  planGenerationUnits,
  resolveDependencyGraph,
  splitOversizedUnit,
} from "./unit-planner";

import type {
  TeachingRequest,
  TeachingResponse,
  VisualAction,
} from "../teaching-contract";
import type {
  FailedUnitRecord,
  GenerationPhase,
  GenerationProgressEvent,
  GenerationSessionState,
  GenerationUnit,
  LessonBlueprint,
  ProgressiveEngineConfig,
  ProgressiveProviderExecutor,
  RetryPolicyConfig,
  StagedLessonState,
  StagedUnitArtifact,
} from "./types";

export interface OrchestratorRunOptions {
  signal?: AbortSignal;
  sessionId?: string;
  manualOverrideHints?: string[];
  onProgress?: (event: GenerationProgressEvent) => void;
}

export interface OrchestratorResult {
  success: boolean;
  cancelled?: boolean;
  response?: TeachingResponse;
  session: GenerationSessionState;
  error?: {
    category: GenerationSessionState["failureCategory"];
    message: string;
    diagnostic: string;
  };
}

function extractSemanticIdsFromActions(actions: readonly VisualAction[]): string[] {
  const ids = new Set<string>();
  for (const act of actions) {
    if (act && typeof (act as any).id === "string" && (act as any).id) {
      ids.add((act as any).id);
    }
    if (act && act.type === "create_tree" && Array.isArray((act as any).nodes)) {
      const treeId = (act as any).id;
      for (const node of (act as any).nodes) {
        if (node?.id && treeId) ids.add(`${treeId}-${node.id}`);
      }
    }
    if (act && act.type === "create_array" && Array.isArray((act as any).elements)) {
      const arrId = (act as any).id;
      (act as any).elements.forEach((_: unknown, idx: number) => {
        if (arrId) ids.add(`${arrId}-${idx}`);
      });
    }
  }
  return Array.from(ids);
}

function extractUnitSceneAndTransformations(
  res: TeachingResponse,
  unit: GenerationUnit,
): {
  initialScene: VisualAction[];
  transformations: NonNullable<
    NonNullable<TeachingResponse["visualLesson"]>["transformations"]
  >;
} {
  const vl = (res as any).visualLesson || (res as any).visual_lesson;
  if (vl && (Array.isArray(vl.initialScene) || Array.isArray(vl.transformations))) {
    return {
      initialScene: Array.isArray(vl.initialScene) ? vl.initialScene : [],
      transformations: Array.isArray(vl.transformations)
        ? vl.transformations.map((t: any, idx: number) => ({
            id: t.id || `${unit.id}-t-${idx + 1}`,
            title: t.title || `${unit.title} — Step ${idx + 1}`,
            operations: t.operations || t.visual_actions || [],
            visual_actions: t.visual_actions || t.operations || [],
            explanation: t.explanation || "",
            calculations: t.calculations,
            insight: t.insight,
          }))
        : [],
    };
  }

  if (Array.isArray(res.steps) && res.steps.length > 0) {
    const first = res.steps[0];
    const rest = res.steps.slice(1);
    return {
      initialScene:
        first.visual_actions || res.visual_actions || [],
      transformations: rest.map((s: any, idx: number) => ({
        id: s.id || `${unit.id}-step-${idx + 2}`,
        title: s.title || `${unit.title} — Step ${idx + 2}`,
        operations: s.visual_actions || [],
        visual_actions: s.visual_actions || [],
        explanation: s.explanation || "",
        calculations: s.calculations,
        insight: s.insight,
      })),
    };
  }

  return {
    initialScene: Array.isArray(res.visual_actions) ? res.visual_actions : [],
    transformations: [],
  };
}

function createEmptyStagedLesson(title: string): StagedLessonState {
  return {
    lessonId: `staged-${Date.now().toString(36)}`,
    title,
    concept: title,
    completedUnitIds: [],
    unitArtifacts: {},
    mergedInitialScene: [],
    mergedTransformations: [],
    semanticIds: [],
  };
}

function rebuildMergedLessonFromArtifacts(
  staged: StagedLessonState,
  orderedUnits: readonly GenerationUnit[],
): void {
  const seenCreatedIds = new Set<string>();
  const mergedInitial: VisualAction[] = [];
  const mergedTransforms: StagedLessonState["mergedTransformations"] = [];
  const allIds = new Set<string>();

  for (const unit of orderedUnits) {
    const artifact = staged.unitArtifacts[unit.id];
    if (!artifact) continue;

    for (const act of artifact.initialScene) {
      const actId = (act as any)?.id as string | undefined;
      if (actId && act.type !== "highlight" && act.type !== "delete" && act.type !== "move") {
        if (seenCreatedIds.has(actId)) {
          continue; // Prevent duplicate entity creation across units
        }
        seenCreatedIds.add(actId);
      }
      mergedInitial.push(act);
    }

    for (const t of artifact.transformations) {
      mergedTransforms.push(t);
    }

    for (const sid of artifact.exportedSemanticIds) {
      allIds.add(sid);
    }
  }

  staged.mergedInitialScene = repairOrReorderActions(mergedInitial);
  staged.mergedTransformations = mergedTransforms;
  staged.semanticIds = Array.from(allIds);
}

export class ProgressiveGenerationOrchestrator {
  private readonly executor: ProgressiveProviderExecutor;
  private readonly config: ProgressiveEngineConfig;
  private readonly retryPolicy: RetryPolicyConfig;
  private activeAbortController: AbortController | null = null;
  private activeSession: GenerationSessionState | null = null;
  private readonly progressListeners = new Set<(e: GenerationProgressEvent) => void>();

  constructor(
    executor: ProgressiveProviderExecutor,
    config: ProgressiveEngineConfig = {},
  ) {
    this.executor = executor;
    this.config = config;
    this.retryPolicy = {
      ...DEFAULT_RETRY_POLICY,
      ...config.retryPolicy,
    };
  }

  onProgress(listener: (event: GenerationProgressEvent) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  cancel(): void {
    if (this.activeAbortController) {
      this.activeAbortController.abort();
    }
    if (this.activeSession) {
      this.activeSession.status = "CANCELLED";
      this.activeSession.failureCategory = "CANCELLATION";
      this.persistSessionIfEnabled(this.activeSession);
      this.emitProgress(
        this.activeSession,
        "CANCELLED",
        "Generation cancelled by user.",
      );
    }
  }

  getActiveSession(): GenerationSessionState | null {
    return this.activeSession;
  }

  private persistSessionIfEnabled(session: GenerationSessionState): void {
    if (this.config.enableSessionPersistence === false) return;
    const win =
      this.config.storageWindow ??
      (typeof window !== "undefined" ? window : null);
    if (win) {
      saveGenerationSession(win, session);
    }
  }

  private clearSessionIfEnabled(): void {
    if (this.config.enableSessionPersistence === false) return;
    const win =
      this.config.storageWindow ??
      (typeof window !== "undefined" ? window : null);
    if (win) {
      clearGenerationSession(win);
    }
  }

  private emitProgress(
    session: GenerationSessionState,
    phase: GenerationPhase,
    statusMessage: string,
    extra?: Partial<GenerationProgressEvent>,
    runListener?: (e: GenerationProgressEvent) => void,
  ): void {
    session.status = phase;
    session.updatedAt = Date.now();
    const total = Math.max(1, session.units.length);
    const completedCount = session.completedUnitIds.length;
    const queuedUnitIds = session.units
      .map((u) => u.id)
      .filter(
        (id) =>
          !session.completedUnitIds.includes(id) &&
          !session.failedUnits[id] &&
          id !== session.currentUnitId,
      );

    let progressPercent = 5;
    if (phase === "ANALYZING") progressPercent = 8;
    else if (phase === "PLANNING" || phase === "PLAN_VALIDATION") progressPercent = 15;
    else if (phase === "COMPLETED") progressPercent = 100;
    else if (phase === "FINAL_VALIDATION" || phase === "FINALIZATION") progressPercent = 94;
    else if (session.units.length > 0) {
      progressPercent = Math.min(90, 18 + Math.round((completedCount / total) * 72));
    }

    const event: GenerationProgressEvent = {
      sessionId: session.sessionId,
      phase,
      statusMessage,
      workload: session.workload.classification,
      strategy: session.strategy,
      currentUnitId: session.currentUnitId ?? undefined,
      currentUnitTitle: session.units.find((u) => u.id === session.currentUnitId)?.title,
      completedUnitIds: [...session.completedUnitIds],
      queuedUnitIds,
      failedUnitIds: Object.keys(session.failedUnits),
      totalUnits: session.units.length,
      progressPercent,
      timestamp: Date.now(),
      ...extra,
    };

    runListener?.(event);
    for (const listener of this.progressListeners) {
      listener(event);
    }
  }

  async run(
    request: TeachingRequest,
    options: OrchestratorRunOptions = {},
  ): Promise<OrchestratorResult> {
    const sessionId =
      options.sessionId ||
      request.generationId ||
      `pgen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const abortController = new AbortController();
    this.activeAbortController = abortController;
    const onExternalAbort = () => abortController.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const tAnalyzeStart = Date.now();
      const workload = analyzeGenerationRequest(
        request.prompt,
        this.config.thresholds,
      );
      const analyzeDur = Math.max(1, Date.now() - tAnalyzeStart);
      globalPerformanceRecorder.record("intent_classification", analyzeDur);
      const watchdog = new GenerationWatchdog(sessionId, workload.classification);
      watchdog.recordStage({
        stage: "analyzing",
        durationMs: analyzeDur,
        approximateContextChars: request.prompt.length,
        isExactTokens: false,
      });

      const session: GenerationSessionState = {
        schemaVersion: 2,
        sessionId,
        originalPrompt: request.prompt,
        workload,
        strategy: workload.strategy,
        blueprint: null,
        units: [],
        dependencyGraph: null,
        completedUnitIds: [],
        failedUnits: {},
        currentUnitId: null,
        retryCounts: {},
        stagedLesson: createEmptyStagedLesson(request.prompt.slice(0, 72)),
        status: "REQUEST_RECEIVED",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        metrics: watchdog.getMetrics(),
      };
      this.activeSession = session;

      this.emitProgress(
        session,
        "ANALYZING",
        "Analyzing request complexity...",
        undefined,
        options.onProgress,
      );

      // Fast single-request path for SMALL prompts (no unnecessary blueprint overhead)
      if (workload.strategy === "FAST_SINGLE") {
        return await this.executeFastSinglePath(
          session,
          request,
          watchdog,
          abortController.signal,
          options.onProgress,
        );
      }

      // Stage: Blueprint Planning
      this.emitProgress(
        session,
        "PLANNING",
        "Planning visual lesson structure...",
        undefined,
        options.onProgress,
      );

      const blueprint = await this.generateAndValidateBlueprint(
        session,
        request,
        watchdog,
        abortController.signal,
        options.onProgress,
      );
      session.blueprint = blueprint;
      session.stagedLesson.title = blueprint.title;
      session.stagedLesson.concept = blueprint.title;

      // Stage: Dependency-Aware Unit Planning
      const { units, dependencyGraph } = planGenerationUnits(
        blueprint,
        workload,
        workload.strategy,
      );
      session.units = units;
      session.dependencyGraph = dependencyGraph;
      this.persistSessionIfEnabled(session);

      return await this.executeUnitQueue(
        session,
        request,
        watchdog,
        abortController.signal,
        options,
      );
    } finally {
      options.signal?.removeEventListener("abort", onExternalAbort);
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  /**
   * Resumes a previously persisted/interrupted GenerationSessionState without
   * re-executing completed units or duplicating commits.
   */
  async resume(
    savedSession: GenerationSessionState,
    requestContext?: Partial<TeachingRequest>,
    options: OrchestratorRunOptions = {},
  ): Promise<OrchestratorResult> {
    const abortController = new AbortController();
    this.activeAbortController = abortController;
    const onExternalAbort = () => abortController.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const session: GenerationSessionState = {
        ...savedSession,
        failedUnits: { ...savedSession.failedUnits },
        retryCounts: { ...savedSession.retryCounts },
        completedUnitIds: [...savedSession.completedUnitIds],
        units: savedSession.units.map((u) => ({ ...u })),
        stagedLesson: {
          ...savedSession.stagedLesson,
          completedUnitIds: [...savedSession.stagedLesson.completedUnitIds],
          unitArtifacts: { ...savedSession.stagedLesson.unitArtifacts },
        },
      };
      this.activeSession = session;

      const watchdog = new GenerationWatchdog(
        session.sessionId,
        session.workload.classification,
      );

      this.emitProgress(
        session,
        "UNIT_QUEUED",
        `Resuming generation (${session.completedUnitIds.length}/${session.units.length} sections completed)...`,
        undefined,
        options.onProgress,
      );

      const baseRequest: TeachingRequest = {
        prompt: session.originalPrompt,
        requestId: requestContext?.requestId || session.sessionId,
        generationId: session.sessionId,
        context: requestContext?.context,
      };

      return await this.executeUnitQueue(
        session,
        baseRequest,
        watchdog,
        abortController.signal,
        options,
      );
    } finally {
      options.signal?.removeEventListener("abort", onExternalAbort);
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  /**
   * Retries a specific failed unit on a paused/failed session.
   */
  async retryFailedUnit(
    savedSession: GenerationSessionState,
    unitId: string,
    options: OrchestratorRunOptions = {},
  ): Promise<OrchestratorResult> {
    delete savedSession.failedUnits[unitId];
    savedSession.retryCounts[unitId] = 0;
    return this.resume(savedSession, undefined, options);
  }

  private async executeFastSinglePath(
    session: GenerationSessionState,
    request: TeachingRequest,
    watchdog: GenerationWatchdog,
    signal: AbortSignal,
    onProgress?: (e: GenerationProgressEvent) => void,
  ): Promise<OrchestratorResult> {
    const unitId = "unit-fast-single";
    session.units = [
      {
        id: unitId,
        sectionId: "main",
        title: request.prompt.slice(0, 52) || "Visual Lesson",
        unitType: "diagram",
        scope: request.prompt,
        requiredOutput: "Full visual lesson",
        dependencies: [],
        relevantVisualSchemas: session.workload.requestedVisualTypes,
        expectedElements: [],
        estimatedComplexity: "low",
        maxRetries: 1,
        validationRequirements: ["valid_dsl"],
        order: 0,
      },
    ];
    session.currentUnitId = unitId;
    this.emitProgress(
      session,
      "UNIT_GENERATING",
      "Building visual explanation...",
      undefined,
      onProgress,
    );

    const tStart = Date.now();
    try {
      watchdog.incrementRequests();
      const response = await runWithTimeoutAndStallWatch(
        (stepSignal) =>
          this.executor(
            {
              ...request,
              requestType: "full",
              unitId,
              timeoutMs: this.retryPolicy.unitTimeoutMs,
            },
            {
              signal: stepSignal,
              timeoutMs: this.retryPolicy.unitTimeoutMs,
            },
          ),
        {
          timeoutMs: this.retryPolicy.unitTimeoutMs,
          stallThresholdMs: this.retryPolicy.stallThresholdMs,
          externalSignal: signal,
          onStall: (ms) => watchdog.markStallDetected("fast_single", unitId, ms),
        },
      );

      watchdog.recordStage({
        stage: "fast_single",
        unitId,
        durationMs: Math.max(1, Date.now() - tStart),
        approximateContextChars: request.prompt.length,
        approximateOutputChars: JSON.stringify(response).length,
        isExactTokens: false,
        validationPassed: true,
      });

      session.completedUnitIds.push(unitId);
      session.currentUnitId = null;
      session.metrics = watchdog.getMetrics();
      this.emitProgress(
        session,
        "COMPLETED",
        "Lesson ready.",
        undefined,
        onProgress,
      );
      this.clearSessionIfEnabled();
      return { success: true, response, session };
    } catch (err) {
      const classified = classifyGenerationFailure(err);
      session.failureCategory = classified.category;
      session.lastError = classified.userMessage;
      session.metrics = watchdog.getMetrics();
      const phase: GenerationPhase =
        classified.category === "CANCELLATION"
          ? "CANCELLED"
          : classified.recoverable
            ? "RECOVERABLE_FAILURE"
            : "FATAL_FAILURE";
      this.emitProgress(
        session,
        phase,
        classified.userMessage,
        {
          failureCategory: classified.category,
          recoverableError: classified.userMessage,
          diagnosticDetail: classified.diagnostic,
        },
        onProgress,
      );
      return {
        success: false,
        cancelled: classified.category === "CANCELLATION",
        session,
        error: {
          category: classified.category,
          message: classified.userMessage,
          diagnostic: classified.diagnostic,
        },
      };
    }
  }

  private async generateAndValidateBlueprint(
    session: GenerationSessionState,
    request: TeachingRequest,
    watchdog: GenerationWatchdog,
    signal: AbortSignal,
    onProgress?: (e: GenerationProgressEvent) => void,
  ): Promise<LessonBlueprint> {
    const bpPrompt = buildBlueprintPrompt(request.prompt, session.workload);
    const tStart = Date.now();
    try {
      watchdog.incrementRequests();
      const bpResp = await runWithTimeoutAndStallWatch(
        (stepSignal) =>
          this.executor(
            {
              prompt: bpPrompt,
              requestId: `${session.sessionId}-bp`,
              generationId: session.sessionId,
              requestType: "blueprint",
              timeoutMs: this.retryPolicy.blueprintTimeoutMs,
            },
            {
              signal: stepSignal,
              timeoutMs: this.retryPolicy.blueprintTimeoutMs,
            },
          ),
        {
          timeoutMs: this.retryPolicy.blueprintTimeoutMs,
          stallThresholdMs: this.retryPolicy.stallThresholdMs,
          externalSignal: signal,
          onStall: (ms) => watchdog.markStallDetected("blueprint", undefined, ms),
        },
      );

      this.emitProgress(
        session,
        "PLAN_VALIDATION",
        "Validating lesson structure...",
        undefined,
        onProgress,
      );

      let validated = validateAndRepairBlueprint(
        (bpResp as any).blueprint || bpResp,
        request.prompt,
        session.workload,
      );

      // If provider returned JSON inside message string
      if (!validated.valid && typeof bpResp.message === "string") {
        validated = parseBlueprintText(
          bpResp.message,
          request.prompt,
          session.workload,
        );
      }

      const bpDur = Math.max(1, Date.now() - tStart);
      globalPerformanceRecorder.record("blueprint_planning", bpDur);
      if (validated.blueprint) {
        const rawMaster = (bpResp as any).masterBlueprint;
        if (rawMaster) {
          const masterCheck = validateMasterBlueprint(rawMaster, {
            expectedTopicPrompt: request.prompt,
            allowBoundedRepair: true,
          });
          if (masterCheck.blueprint) {
            (validated.blueprint as any).masterBlueprint = masterCheck.blueprint;
          }
        } else if (!(validated.blueprint as any).masterBlueprint) {
          const fallbackMaster = buildDeterministicFallbackMasterBlueprint(request);
          const masterCheck = validateMasterBlueprint(fallbackMaster, {
            expectedTopicPrompt: request.prompt,
            allowBoundedRepair: true,
          });
          if (masterCheck.blueprint) {
            (validated.blueprint as any).masterBlueprint = masterCheck.blueprint;
          }
        }
      }

      watchdog.recordStage({
        stage: "blueprint",
        durationMs: bpDur,
        approximateContextChars: bpPrompt.length,
        approximateOutputChars: JSON.stringify(validated.blueprint).length,
        isExactTokens: false,
        validationPassed: validated.valid,
        recoveryApplied: validated.repaired,
      });

      return validated.blueprint;
    } catch (err) {
      if (signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        throw err;
      }
      const fallback = createFallbackBlueprintFromAnalysis(
        request.prompt,
        session.workload,
      );
      const fallbackMaster = buildDeterministicFallbackMasterBlueprint(request);
      const masterCheck = validateMasterBlueprint(fallbackMaster, {
        expectedTopicPrompt: request.prompt,
        allowBoundedRepair: true,
      });
      if (masterCheck.blueprint) {
        (fallback as any).masterBlueprint = masterCheck.blueprint;
      }
      watchdog.recordStage({
        stage: "blueprint_fallback",
        durationMs: Math.max(1, Date.now() - tStart),
        approximateContextChars: bpPrompt.length,
        isExactTokens: false,
        failureCategory: "INVALID_BLUEPRINT",
        recoveryApplied: true,
      });
      return fallback;
    }
  }

  private async executeUnitQueue(
    session: GenerationSessionState,
    baseRequest: TeachingRequest,
    watchdog: GenerationWatchdog,
    signal: AbortSignal,
    options: OrchestratorRunOptions,
  ): Promise<OrchestratorResult> {
    const blueprint = session.blueprint!;
    let oversizedSplitCount = 0;

    let cursor = 0;
    while (cursor < session.units.length) {
      if (signal.aborted) {
        session.status = "CANCELLED";
        session.failureCategory = "CANCELLATION";
        session.metrics = watchdog.getMetrics();
        this.persistSessionIfEnabled(session);
        this.emitProgress(
          session,
          "CANCELLED",
          "Generation cancelled.",
          undefined,
          options.onProgress,
        );
        return { success: false, cancelled: true, session };
      }

      const unit = session.units[cursor];
      cursor++;

      // Skip already-completed units cleanly (resume / no duplicate commit invariant)
      if (session.completedUnitIds.includes(unit.id)) {
        continue;
      }

      // Verify all dependencies succeeded before executing this unit
      const failedDep = unit.dependencies.find((depId) => Boolean(session.failedUnits[depId]));
      if (failedDep) {
        const depErr: FailedUnitRecord = {
          unitId: unit.id,
          title: unit.title,
          category: "DEPENDENCY_FAILURE",
          message: `Skipped because prerequisite "${failedDep}" failed.`,
          diagnostic: `Unresolved dependency "${failedDep}" for unit "${unit.id}"`,
          retryCount: 0,
          recoverable: false,
          timestamp: Date.now(),
        };
        session.failedUnits[unit.id] = depErr;
        session.metrics = watchdog.getMetrics();
        this.persistSessionIfEnabled(session);
        this.emitProgress(
          session,
          "UNIT_FAILED",
          `Prerequisite "${failedDep}" failed for ${unit.title}.`,
          {
            failureCategory: "DEPENDENCY_FAILURE",
            recoverableError: depErr.message,
            diagnosticDetail: depErr.diagnostic,
          },
          options.onProgress,
        );
        continue;
      }

      session.currentUnitId = unit.id;
      let retryErrors: string[] = [];
      let strictMinimized = false;
      let unitCommitted = false;
      let shouldRequeueSplit = false;

      const maxAttempts = 1 + Math.min(unit.maxRetries, this.retryPolicy.maxUnitRetries);

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (signal.aborted) break;

        if (attempt > 0) {
          watchdog.incrementRetries();
          session.retryCounts[unit.id] = attempt;
          this.emitProgress(
            session,
            "UNIT_RETRYING",
            `Recovering "${unit.title}" (attempt ${attempt + 1}/${maxAttempts})...`,
            { retryAttempt: attempt },
            options.onProgress,
          );
        } else {
          this.emitProgress(
            session,
            "UNIT_GENERATING",
            `Generating "${unit.title}"...`,
            undefined,
            options.onProgress,
          );
        }

        const tCtxStart = Date.now();
        const unitCtx = buildUnitGenerationContext({
          originalIntent: session.originalPrompt,
          blueprint,
          unit,
          stagedLesson: session.stagedLesson,
          retryErrors,
          manualOverrideHints: options.manualOverrideHints,
          strictMinimized,
        });
        watchdog.recordStage({
          stage: "context_build",
          unitId: unit.id,
          durationMs: Math.max(1, Date.now() - tCtxStart),
          approximateContextChars: unitCtx.approximateContextChars,
          isExactTokens: false,
        });

        const tUnitStart = Date.now();
        try {
          watchdog.incrementRequests();
          const unitResp = await runWithTimeoutAndStallWatch(
            (stepSignal) =>
              this.executor(
                {
                  prompt: unitCtx.formattedPrompt,
                  requestId: `${session.sessionId}-${unit.id}-a${attempt}`,
                  generationId: session.sessionId,
                  requestType: attempt > 0 ? "correction" : "unit",
                  unitId: unit.id,
                  timeoutMs: this.retryPolicy.unitTimeoutMs,
                  context: {
                    theme: baseRequest.context?.theme || "light",
                    existingAIElements: unitCtx.availableSemanticIds,
                  },
                },
                {
                  signal: stepSignal,
                  timeoutMs: this.retryPolicy.unitTimeoutMs,
                },
              ),
            {
              timeoutMs: this.retryPolicy.unitTimeoutMs,
              stallThresholdMs: this.retryPolicy.stallThresholdMs,
              externalSignal: signal,
              onStall: (ms) => watchdog.markStallDetected("unit", unit.id, ms),
            },
          );

          this.emitProgress(
            session,
            "UNIT_VALIDATING",
            `Validating "${unit.title}"...`,
            undefined,
            options.onProgress,
          );

          const normalized = normalizeTeachingResponse(unitResp);
          let validated = validateTeachingResponse(normalized);
          let recoveryApplied = false;

          if (!validated.valid) {
            const repaired = attemptDeterministicDslRepair(
              normalized,
              validated.errors,
            );
            if (repaired.repaired && repaired.data) {
              const recheck = validateTeachingResponse(repaired.data);
              if (recheck.valid) {
                validated = recheck;
                recoveryApplied = true;
              }
            }
          }

          if (!validated.valid || !validated.data) {
            retryErrors = validated.errors;
            watchdog.recordStage({
              stage: "unit_validation_failed",
              unitId: unit.id,
              durationMs: Math.max(1, Date.now() - tUnitStart),
              approximateContextChars: unitCtx.approximateContextChars,
              isExactTokens: false,
              retryCount: attempt,
              failureCategory: "INVALID_DSL",
              validationPassed: false,
            });
            if (attempt < maxAttempts - 1) {
              continue;
            }
            throw new Error(`Invalid DSL for unit "${unit.title}": ${validated.errors.join("; ")}`);
          }

          // Commit validated unit to StagedLessonState transactionally
          this.emitProgress(
            session,
            "UNIT_COMMITTING",
            `Committing "${unit.title}"...`,
            undefined,
            options.onProgress,
          );

          const { initialScene, transformations } = extractUnitSceneAndTransformations(
            validated.data,
            unit,
          );
          const exportedSemanticIds = extractSemanticIdsFromActions([
            ...initialScene,
            ...transformations.flatMap(
              (t) => (t.operations || []) as VisualAction[],
            ),
          ]);

          const artifact: StagedUnitArtifact = {
            unitId: unit.id,
            topic: validated.data.topic || unit.title,
            message: validated.data.message,
            initialScene,
            transformations,
            exportedSemanticIds,
            committedAt: Date.now(),
          };

          if (!session.completedUnitIds.includes(unit.id)) {
            delete session.failedUnits[unit.id];
            session.stagedLesson.unitArtifacts[unit.id] = artifact;
            session.completedUnitIds.push(unit.id);
            session.stagedLesson.completedUnitIds.push(unit.id);
            rebuildMergedLessonFromArtifacts(session.stagedLesson, session.units);
          }

          const unitDur = Math.max(1, Date.now() - tUnitStart);
          globalPerformanceRecorder.record("unit_generation", unitDur);
          watchdog.recordStage({
            stage: "unit_commit",
            unitId: unit.id,
            durationMs: unitDur,
            approximateContextChars: unitCtx.approximateContextChars,
            approximateOutputChars: JSON.stringify(validated.data).length,
            isExactTokens: false,
            retryCount: attempt,
            validationPassed: true,
            recoveryApplied,
          });

          unitCommitted = true;
          session.metrics = watchdog.getMetrics();
          this.persistSessionIfEnabled(session);
          this.emitProgress(
            session,
            "UNIT_COMPLETED",
            `Completed "${unit.title}".`,
            undefined,
            options.onProgress,
          );
          break;
        } catch (err) {
          const classified = classifyGenerationFailure(err);
          watchdog.recordStage({
            stage: "unit_error",
            unitId: unit.id,
            durationMs: Math.max(1, Date.now() - tUnitStart),
            approximateContextChars: unitCtx.approximateContextChars,
            isExactTokens: false,
            retryCount: attempt,
            failureCategory: classified.category,
            validationPassed: false,
          });

          if (classified.category === "CANCELLATION") {
            session.status = "CANCELLED";
            session.failureCategory = "CANCELLATION";
            session.metrics = watchdog.getMetrics();
            this.persistSessionIfEnabled(session);
            this.emitProgress(
              session,
              "CANCELLED",
              "Generation cancelled.",
              undefined,
              options.onProgress,
            );
            return { success: false, cancelled: true, session };
          }

          if (
            classified.category === "OUTPUT_TOO_LARGE" &&
            oversizedSplitCount < this.retryPolicy.maxOversizedSplits
          ) {
            const subUnits = splitOversizedUnit(unit, this.retryPolicy.maxOversizedSplits);
            if (subUnits) {
              oversizedSplitCount++;
              // Replace current unit with sub-units cleanly
              session.units.splice(cursor - 1, 1, ...subUnits);
              session.dependencyGraph = resolveDependencyGraph(session.units);
              cursor = cursor - 1;
              shouldRequeueSplit = true;
              this.persistSessionIfEnabled(session);
              this.emitProgress(
                session,
                "UNIT_RETRYING",
                `Splitting oversized section "${unit.title}" into smaller units...`,
                undefined,
                options.onProgress,
              );
              break;
            }
          }

          if (classified.category === "CONTEXT_TOO_LARGE" && !strictMinimized) {
            strictMinimized = true;
          }

          if (attempt < maxAttempts - 1 && classified.recoverable) {
            if (
              classified.category === "RATE_LIMIT" ||
              classified.category === "PROVIDER_UNAVAILABLE"
            ) {
              const delayMs = computeBackoffMs(attempt, this.retryPolicy);
              if (delayMs > 0) {
                await new Promise((r) => setTimeout(r, delayMs));
              }
            }
            continue;
          }

          // Exhausted retries for this unit
          session.failedUnits[unit.id] = {
            unitId: unit.id,
            title: unit.title,
            category: classified.category,
            message: classified.userMessage,
            diagnostic: classified.diagnostic,
            retryCount: attempt + 1,
            recoverable: classified.recoverable,
            timestamp: Date.now(),
          };
          session.failureCategory = classified.category;
          session.lastError = classified.userMessage;
          session.metrics = watchdog.getMetrics();
          this.persistSessionIfEnabled(session);
          this.emitProgress(
            session,
            "UNIT_FAILED",
            `Section "${unit.title}" failed: ${classified.userMessage}`,
            {
              failureCategory: classified.category,
              recoverableError: classified.userMessage,
              diagnosticDetail: classified.diagnostic,
            },
            options.onProgress,
          );
          break;
        }
      }

      if (shouldRequeueSplit) {
        continue;
      }

      if (!unitCommitted && session.failedUnits[unit.id]) {
        // Continue independent units when possible; dependent units will be marked skipped cleanly
        continue;
      }
    }

    session.currentUnitId = null;
    const failedList = Object.values(session.failedUnits);
    if (failedList.length > 0) {
      const primaryFail = failedList[0];
      session.metrics = watchdog.getMetrics();
      this.persistSessionIfEnabled(session);
      const terminalPhase: GenerationPhase = primaryFail.recoverable
        ? "RECOVERABLE_FAILURE"
        : "FATAL_FAILURE";
      this.emitProgress(
        session,
        terminalPhase,
        `${failedList.length} section(s) failed (${primaryFail.title}). Completed sections are saved and can be resumed.`,
        {
          failureCategory: primaryFail.category,
          recoverableError: primaryFail.message,
          diagnosticDetail: primaryFail.diagnostic,
        },
        options.onProgress,
      );
      return {
        success: false,
        session,
        error: {
          category: primaryFail.category,
          message: primaryFail.message,
          diagnostic: primaryFail.diagnostic,
        },
      };
    }

    // Final Consistency Validation & Finalization
    this.emitProgress(
      session,
      "FINAL_VALIDATION",
      "Running final consistency validation...",
      undefined,
      options.onProgress,
    );

    const summaryMessages = session.units
      .map((u) => session.stagedLesson.unitArtifacts[u.id]?.message)
      .filter((m): m is string => Boolean(m && m.trim()));

    const candidateResponse: TeachingResponse = {
      topic: blueprint.title,
      message:
        summaryMessages.join("\n\n") ||
        `Visual lesson for ${blueprint.title}`,
      generationId: session.sessionId,
      visual_actions: session.stagedLesson.mergedInitialScene,
      visualLesson: {
        id: session.stagedLesson.lessonId,
        title: blueprint.title,
        concept: blueprint.title,
        initialScene: session.stagedLesson.mergedInitialScene,
        transformations: session.stagedLesson.mergedTransformations,
      },
    };

    const finalCheck = validateTeachingResponse(normalizeTeachingResponse(candidateResponse));
    session.validationResults = {
      valid: finalCheck.valid,
      warnings: [],
      errors: finalCheck.errors,
    };

    if (!finalCheck.valid || !finalCheck.data) {
      session.failureCategory = "VALIDATION_FAILURE";
      session.lastError = "Final lesson consistency validation failed.";
      session.metrics = watchdog.getMetrics();
      this.persistSessionIfEnabled(session);
      this.emitProgress(
        session,
        "RECOVERABLE_FAILURE",
        session.lastError,
        {
          failureCategory: "VALIDATION_FAILURE",
          recoverableError: session.lastError,
          diagnosticDetail: finalCheck.errors.join("; "),
        },
        options.onProgress,
      );
      return {
        success: false,
        session,
        error: {
          category: "VALIDATION_FAILURE",
          message: session.lastError,
          diagnostic: finalCheck.errors.join("; "),
        },
      };
    }

    this.emitProgress(
      session,
      "FINALIZATION",
      "Finalizing lesson...",
      undefined,
      options.onProgress,
    );

    session.metrics = watchdog.getMetrics();
    this.emitProgress(
      session,
      "COMPLETED",
      "Visual lesson ready.",
      undefined,
      options.onProgress,
    );
    this.clearSessionIfEnabled();

    return {
      success: true,
      response: finalCheck.data,
      session,
    };
  }
}

export function createProgressiveGenerationOrchestrator(
  executor: ProgressiveProviderExecutor,
  config?: ProgressiveEngineConfig,
): ProgressiveGenerationOrchestrator {
  return new ProgressiveGenerationOrchestrator(executor, config);
}
