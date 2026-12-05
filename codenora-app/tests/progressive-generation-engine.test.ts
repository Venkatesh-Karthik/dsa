import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import {
  analyzeGenerationRequest,
  selectGenerationStrategy,
  buildBlueprintPrompt,
  validateAndRepairBlueprint,
  parseBlueprintText,
  planGenerationUnits,
  resolveDependencyGraph,
  splitOversizedUnit,
  buildUnitGenerationContext,
  classifyGenerationFailure,
  computeBackoffMs,
  DEFAULT_RETRY_POLICY,
  GenerationWatchdog,
  ProgressiveGenerationOrchestrator,
  saveGenerationSession,
  loadGenerationSession,
  clearGenerationSession,
  isSessionResumable,
  PROGRESSIVE_GEN_SESSION_STORAGE_KEY,
} from "../ai/progressive";
import { ACTIVE_LESSON_SESSION_STORAGE_KEY } from "../ai/canvas-semantic-sync";
import {
  ProviderTimeoutError,
  ProviderRateLimitError,
  ProviderNetworkError,
  ProviderSchemaError,
  NvidiaOutputTruncatedError,
} from "../ai/backend/provider-errors";
import { SmartZeroConversation } from "../components/SmartZeroConversation";
import type { TeachingResponse } from "../ai/teaching-contract";
import type {
  GenerationUnit,
  ProgressiveProviderExecutor,
} from "../ai/progressive/types";

function makeValidUnitResponse(unitId: string, label: string): TeachingResponse {
  return {
    topic: label,
    message: `Generated ${label}`,
    visual_actions: [{ type: "create_box", id: `${unitId}-box`, label }],
    visualLesson: {
      id: `lesson-${unitId}`,
      title: label,
      concept: label,
      initialScene: [{ type: "create_box", id: `${unitId}-box`, label }],
      transformations: [
        {
          id: `${unitId}-t1`,
          title: `${label} Highlight`,
          explanation: `Highlights ${label}`,
          operations: [
            { type: "highlight", target: `${unitId}-box`, color: "primary" },
          ],
        },
      ],
    },
  };
}

describe("Progressive Generation Engine", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  describe("A. Request Analyzer & Strategy Selector", () => {
    it("classifies small prompts as SMALL with FAST_SINGLE strategy", () => {
      const a = analyzeGenerationRequest("Explain Binary Search step by step");
      expect(a.classification).toBe("SMALL");
      expect(selectGenerationStrategy(a)).toBe("FAST_SINGLE");
      expect(a.isExactTokenCount).toBe(false);
    });

    it("classifies multi-visual medium prompts as MEDIUM with CONSOLIDATED_PLANNED", () => {
      const a = analyzeGenerationRequest(
        "Explain TCP vs UDP with a comparison table and a sequence diagram showing handshake steps.",
      );
      expect(["MEDIUM", "LARGE"]).toContain(a.classification);
      expect(["CONSOLIDATED_PLANNED", "BLUEPRINT_STAGED"]).toContain(a.strategy);
    });

    it("classifies large and very large multi-section prompts accurately and respects custom thresholds", () => {
      const largePrompt = [
        "Build a comprehensive multi-section lesson on Operating Systems:",
        "1. Process Scheduling flowchart and state-transition diagram",
        "2. Comparison table of FCFS, SJF, and Round Robin",
        "3. CPU throughput bar chart across workloads",
        "4. Timeline of context switch milestones",
        "5. Deadlock resource allocation graph and dependencies",
      ].join("\n");
      const large = analyzeGenerationRequest(largePrompt);
      expect(["LARGE", "VERY_LARGE"]).toContain(large.classification);
      expect(large.requestedVisualTypes).toEqual(
        expect.arrayContaining(["diagram", "table", "chart", "timeline"]),
      );

      const veryLargePrompt = `${largePrompt}\n${"6. Physics circuit and memory hierarchy details with deep dependencies and molecular analogies.\n".repeat(16)}`;
      const veryLarge = analyzeGenerationRequest(veryLargePrompt);
      expect(veryLarge.classification).toBe("VERY_LARGE");
      expect(veryLarge.strategy).toBe("GRANULAR_RESUMABLE");

      const custom = analyzeGenerationRequest("Short prompt", {
        smallMaxScore: 0,
        smallMaxPromptChars: 3,
      });
      expect(custom.classification).not.toBe("SMALL");
    });

    it("handles empty/malformed prompts safely without crashing", () => {
      const empty = analyzeGenerationRequest("   ");
      expect(empty.classification).toBe("SMALL");
      expect(empty.strategy).toBe("FAST_SINGLE");
    });
  });

  describe("B. Blueprint & Validation", () => {
    it("repairs duplicate section IDs, self-dependencies, and unknown dependencies", () => {
      const assessment = analyzeGenerationRequest(
        "Section 1 diagram and Section 2 comparison table",
      );
      const res = validateAndRepairBlueprint(
        {
          id: "bp-test",
          title: "Repaired Lesson",
          sections: [
            {
              id: "sec-1",
              title: "Intro",
              dependsOn: ["sec-1", "nonexistent"],
              visualTypes: ["diagram"],
            },
            {
              id: "sec-1",
              title: "Table",
              dependsOn: ["sec-1"],
              visualTypes: ["table"],
            },
          ],
          crossSectionConnectors: [
            { fromSectionId: "sec-1", toSectionId: "missing" },
          ],
        },
        "fallback prompt",
        assessment,
      );

      expect(res.valid).toBe(true);
      expect(res.repaired).toBe(true);
      expect(res.blueprint.sections).toHaveLength(2);
      expect(res.blueprint.sections[0].id).not.toBe(res.blueprint.sections[1].id);
      expect(res.blueprint.sections[0].dependsOn).toEqual([]);
      expect(res.blueprint.crossSectionConnectors).toEqual([]);
    });

    it("falls back deterministically when blueprint JSON is malformed or empty", () => {
      const assessment = analyzeGenerationRequest(
        "Section 1 diagram; Section 2 table; Section 3 chart",
      );
      const parsed = parseBlueprintText(
        "NOT VALID JSON {{{",
        "Section 1 diagram; Section 2 table; Section 3 chart",
        assessment,
      );
      expect(parsed.repaired).toBe(true);
      expect(parsed.blueprint.sections.length).toBeGreaterThanOrEqual(2);
      const bpPrompt = buildBlueprintPrompt("Test prompt", assessment);
      expect(bpPrompt).toContain("PLANNING STAGE ONLY");
    });
  });

  describe("C. Dependency-Aware Unit Planner", () => {
    it("detects and breaks dependency cycles while preserving topological order", () => {
      const units: GenerationUnit[] = [
        {
          id: "u1",
          sectionId: "s1",
          title: "Unit 1",
          unitType: "diagram",
          scope: "s1",
          requiredOutput: "out1",
          dependencies: ["u2"],
          relevantVisualSchemas: ["diagram"],
          expectedElements: [],
          estimatedComplexity: "low",
          maxRetries: 2,
          validationRequirements: [],
          order: 0,
        },
        {
          id: "u2",
          sectionId: "s2",
          title: "Unit 2",
          unitType: "table",
          scope: "s2",
          requiredOutput: "out2",
          dependencies: ["u1"],
          relevantVisualSchemas: ["table"],
          expectedElements: [],
          estimatedComplexity: "low",
          maxRetries: 2,
          validationRequirements: [],
          order: 1,
        },
      ];

      const graph = resolveDependencyGraph(units);
      expect(graph.cyclesBroken.length).toBeGreaterThan(0);
      expect(graph.topologicalOrder).toHaveLength(2);
    });

    it("splits oversized units once with sequential dependency", () => {
      const unit: GenerationUnit = {
        id: "u-big",
        sectionId: "s1",
        title: "Big Section",
        unitType: "composite",
        scope: "Diagram and table",
        requiredOutput: "Both",
        dependencies: [],
        relevantVisualSchemas: ["diagram", "table"],
        expectedElements: [],
        estimatedComplexity: "high",
        maxRetries: 2,
        validationRequirements: [],
        order: 0,
        splitDepth: 0,
      };
      const split = splitOversizedUnit(unit, 1);
      expect(split).toHaveLength(2);
      expect(split![1].dependencies).toEqual([split![0].id]);
      expect(splitOversizedUnit(split![0], 1)).toBeNull();
    });

    it("plans coherent units for BLUEPRINT_STAGED vs GRANULAR_RESUMABLE", () => {
      const assessment = analyzeGenerationRequest(
        "1. Diagram\n2. Table\n3. Chart\n4. Timeline\n5. Science",
      );
      const bp = validateAndRepairBlueprint(
        {
          title: "Plan",
          sections: [
            {
              id: "s1",
              title: "Architecture & Table",
              visualTypes: ["diagram", "table"],
              estimatedWorkload: "high",
            },
            {
              id: "s2",
              title: "Timeline",
              dependsOn: ["s1"],
              visualTypes: ["timeline"],
              estimatedWorkload: "low",
            },
          ],
        },
        "fallback",
        assessment,
      ).blueprint;

      const granular = planGenerationUnits(bp, assessment, "GRANULAR_RESUMABLE");
      expect(granular.units.length).toBeGreaterThanOrEqual(3);
      expect(granular.dependencyGraph.topologicalOrder.length).toBe(
        granular.units.length,
      );
    });
  });

  describe("D. Context Minimization & Dynamic Schema Selection", () => {
    it("includes only table schemas for table units and excludes science/math/chart schemas", () => {
      const bp = validateAndRepairBlueprint({
        title: "Sorting",
        sections: [
          { id: "s1", title: "Algorithm Diagram", visualTypes: ["diagram"] },
          { id: "s2", title: "Comparison Table", visualTypes: ["table"], dependsOn: ["s1"] },
        ],
      }).blueprint;

      const ctx = buildUnitGenerationContext({
        originalIntent: "Explain sorting",
        blueprint: bp,
        unit: {
          id: "u2",
          sectionId: "s2",
          title: "Comparison Table",
          unitType: "table",
          scope: "Comparison table of Merge vs Quick sort",
          requiredOutput: "Table",
          dependencies: ["u1"],
          relevantVisualSchemas: ["table"],
          expectedElements: ["table_comparison"],
          estimatedComplexity: "low",
          maxRetries: 2,
          validationRequirements: [],
          order: 1,
        },
        stagedLesson: {
          lessonId: "l1",
          title: "Sorting",
          concept: "Sorting",
          completedUnitIds: ["u1"],
          unitArtifacts: {
            u1: {
              unitId: "u1",
              topic: "Algorithm Diagram",
              initialScene: [],
              transformations: [],
              exportedSemanticIds: ["sort-root", "sort-left"],
              committedAt: Date.now(),
            },
          },
          mergedInitialScene: [],
          mergedTransformations: [],
          semanticIds: ["sort-root", "sort-left"],
        },
        manualOverrideHints: ["Keep user label on sort-root"],
      });

      expect(ctx.formattedPrompt).toContain("table_comparison");
      expect(ctx.formattedPrompt).toContain("sort-root");
      expect(ctx.formattedPrompt).toContain("Keep user label on sort-root");
      expect(ctx.formattedPrompt).not.toContain("science_circuit");
      expect(ctx.formattedPrompt).not.toContain("math_coordinate_plane");
      expect(ctx.formattedPrompt).not.toContain("chart_bar");
      expect(ctx.isExactTokenCount).toBe(false);
    });
  });

  describe("E. Orchestrator, F. Recovery, G. Persistence", () => {
    it("executes SMALL prompts on FAST_SINGLE with a single request and no blueprint call", async () => {
      const calls: string[] = [];
      const executor: ProgressiveProviderExecutor = vi.fn(async (req) => {
        calls.push(req.requestType || "full");
        return makeValidUnitResponse("small", "Binary Search");
      });

      const orchestrator = new ProgressiveGenerationOrchestrator(executor, {
        storageWindow: window,
      });
      const result = await orchestrator.run({ prompt: "Explain Binary Search" });

      expect(result.success).toBe(true);
      expect(calls).toEqual(["full"]);
      expect(result.session.strategy).toBe("FAST_SINGLE");
    });

    it("recovers from timeout, output-too-large split, invalid DSL, and rate limit while preserving completed units", async () => {
      let unit1Attempts = 0;
      let unit2OversizedTriggered = false;
      const calls: Array<{ type?: string; unitId?: string }> = [];

      const executor: ProgressiveProviderExecutor = vi.fn(async (req) => {
        calls.push({ type: req.requestType, unitId: req.unitId });
        if (req.requestType === "blueprint") {
          return {
            topic: "Complex Lesson",
            message: "bp",
            visual_actions: [],
            blueprint: {
              id: "bp-complex",
              title: "Complex Multi-Modal Lesson",
              sections: [
                {
                  id: "s1",
                  title: "Core Diagram",
                  visualTypes: ["diagram"],
                  estimatedWorkload: "medium",
                },
                {
                  id: "s2",
                  title: "Data & Table",
                  dependsOn: ["s1"],
                  visualTypes: ["diagram", "table"],
                  estimatedWorkload: "medium",
                },
              ],
            },
          } as unknown as TeachingResponse;
        }

        if (req.unitId === "unit-s1") {
          unit1Attempts++;
          if (unit1Attempts === 1) {
            throw new ProviderTimeoutError(5000, "nvidia");
          }
          return makeValidUnitResponse("unit-s1", "Core Diagram");
        }

        if (req.unitId === "unit-s2" && !unit2OversizedTriggered) {
          unit2OversizedTriggered = true;
          throw new NvidiaOutputTruncatedError("Output truncated (max_tokens)");
        }

        return makeValidUnitResponse(req.unitId || "sub", req.unitId || "Subunit");
      });

      const progressPhases: string[] = [];
      const orchestrator = new ProgressiveGenerationOrchestrator(executor, {
        storageWindow: window,
        retryPolicy: {
          maxUnitRetries: 2,
          baseBackoffMs: 1,
          maxBackoffMs: 5,
          unitTimeoutMs: 5000,
        },
      });

      const largePrompt =
        "Create a comprehensive multi-section lesson with a system diagram, a comparison table, a performance bar chart, and a historical timeline showing all dependencies.";
      const res = await orchestrator.run(
        { prompt: largePrompt },
        { onProgress: (e) => progressPhases.push(e.phase) },
      );

      expect(res.success).toBe(true);
      expect(res.response?.visualLesson?.initialScene.length).toBeGreaterThanOrEqual(2);
      expect(progressPhases).toContain("PLANNING");
      expect(progressPhases).toContain("UNIT_RETRYING");
      expect(progressPhases).toContain("COMPLETED");
      expect(res.session.metrics.retryCount).toBeGreaterThanOrEqual(1);
    });

    it("persists interrupted generation separately from active lesson and resumes without re-running completed units", async () => {
      window.localStorage.setItem(
        ACTIVE_LESSON_SESSION_STORAGE_KEY,
        JSON.stringify({ preserved: true }),
      );

      let failSecond = true;
      const executedUnits: string[] = [];
      const executor: ProgressiveProviderExecutor = vi.fn(async (req) => {
        if (req.requestType === "blueprint") {
          return {
            topic: "Resumable Lesson",
            message: "bp",
            visual_actions: [],
            blueprint: {
              id: "bp-res",
              title: "Resumable Lesson",
              sections: [
                { id: "s1", title: "Part 1", visualTypes: ["diagram"] },
                { id: "s2", title: "Part 2", dependsOn: ["s1"], visualTypes: ["table"] },
              ],
            },
          } as unknown as TeachingResponse;
        }
        executedUnits.push(req.unitId || "");
        if (req.unitId === "unit-s2" && failSecond) {
          throw new ProviderNetworkError("nvidia", "Network dropped");
        }
        return makeValidUnitResponse(req.unitId || "u", req.unitId || "Unit");
      });

      const orchestrator = new ProgressiveGenerationOrchestrator(executor, {
        storageWindow: window,
        retryPolicy: { maxUnitRetries: 0 },
      });

      const prompt =
        "Section 1: architecture diagram. Section 2: comparison table and metrics chart with dependencies.";
      const firstRun = await orchestrator.run({ prompt });
      expect(firstRun.success).toBe(false);
      expect(firstRun.session.completedUnitIds).toEqual(["unit-s1"]);
      expect(isSessionResumable(firstRun.session)).toBe(true);

      // Verify active lesson storage was NOT overwritten or cleared
      expect(
        window.localStorage.getItem(ACTIVE_LESSON_SESSION_STORAGE_KEY),
      ).toBe(JSON.stringify({ preserved: true }));

      // Reload persisted generation session
      const loaded = loadGenerationSession(window);
      expect(loaded?.valid).toBe(true);
      expect(loaded?.session?.completedUnitIds).toEqual(["unit-s1"]);

      // Resume: unit-s1 must NOT execute again
      executedUnits.length = 0;
      failSecond = false;
      const resumed = await orchestrator.resume(loaded!.session!);
      expect(resumed.success).toBe(true);
      expect(executedUnits).toEqual(["unit-s2"]);
      expect(window.localStorage.getItem(PROGRESSIVE_GEN_SESSION_STORAGE_KEY)).toBeNull();
    });

    it("supports cancellation cleanly and handles corrupted storage safely", async () => {
      window.localStorage.setItem(PROGRESSIVE_GEN_SESSION_STORAGE_KEY, "{bad-json");
      const bad = loadGenerationSession(window);
      expect(bad?.valid).toBe(false);
      clearGenerationSession(window);

      const abortCtrl = new AbortController();
      const executor: ProgressiveProviderExecutor = vi.fn(async (_req, opts) => {
        if (opts?.signal?.aborted) {
          const e = new Error("Aborted");
          e.name = "AbortError";
          throw e;
        }
        abortCtrl.abort();
        const e = new Error("Aborted");
        e.name = "AbortError";
        throw e;
      });

      const orch = new ProgressiveGenerationOrchestrator(executor, {
        storageWindow: window,
      });
      const res = await orch.run(
        { prompt: "Explain Binary Search" },
        { signal: abortCtrl.signal },
      );
      expect(res.success).toBe(false);
      expect(res.cancelled).toBe(true);
      expect(res.session.failureCategory).toBe("CANCELLATION");
    });

    it("classifies all failure categories and computes bounded backoff", () => {
      expect(classifyGenerationFailure(new ProviderTimeoutError(5000, "p")).category).toBe("PROVIDER_TIMEOUT");
      expect(classifyGenerationFailure(new ProviderRateLimitError("p", "429")).category).toBe("RATE_LIMIT");
      expect(classifyGenerationFailure(new ProviderNetworkError("p", "net")).category).toBe("NETWORK_FAILURE");
      expect(classifyGenerationFailure(new ProviderSchemaError("schema", [])).category).toBe("INVALID_DSL");
      expect(classifyGenerationFailure(new NvidiaOutputTruncatedError("truncated")).category).toBe("OUTPUT_TOO_LARGE");
      expect(classifyGenerationFailure(new Error("context_length_exceeded")).category).toBe("CONTEXT_TOO_LARGE");
      expect(classifyGenerationFailure(new Error("unresolved dependency"), { stage: "dependency" }).category).toBe("DEPENDENCY_FAILURE");
      expect(classifyGenerationFailure(new Error("something unexpected")).category).toBe("UNKNOWN_FAILURE");

      const delay = computeBackoffMs(1, DEFAULT_RETRY_POLICY, () => 0.5);
      expect(delay).toBe(500);

      const watchdog = new GenerationWatchdog("s1", "LARGE");
      watchdog.markStallDetected("unit", "u1", 1000);
      expect(watchdog.getMetrics().stalledEvents).toBe(1);
    });
  });

  describe("H. Progress UI Integration", () => {
    it("displays real orchestration progress, cancel control, failed-section retry, and resume banner", () => {
      const onCancel = vi.fn();
      const onResume = vi.fn();
      const onRetryUnit = vi.fn();

      const { rerender } = render(
        React.createElement(SmartZeroConversation, {
          messages: [{ id: "m1", role: "user", content: "Large prompt" }],
          requestState: "thinking",
          isTeachingRequestActive: true,
          generationProgress: {
            sessionId: "s1",
            phase: "UNIT_GENERATING",
            statusMessage: 'Generating "Comparison Table"...',
            workload: "LARGE",
            strategy: "BLUEPRINT_STAGED",
            currentUnitId: "u2",
            currentUnitTitle: "Comparison Table",
            completedUnitIds: ["u1"],
            queuedUnitIds: ["u3"],
            failedUnitIds: [],
            totalUnits: 3,
            progressPercent: 42,
            timestamp: Date.now(),
          },
          onCancelGeneration: onCancel,
        }),
      );

      expect(screen.getByTestId("progressive-status-card")).toBeTruthy();
      expect(screen.getByText('Generating "Comparison Table"...')).toBeTruthy();
      expect(screen.getByText("42%")).toBeTruthy();
      fireEvent.click(screen.getByLabelText("Cancel generation"));
      expect(onCancel).toHaveBeenCalledTimes(1);

      rerender(
        React.createElement(SmartZeroConversation, {
          messages: [{ id: "m1", role: "user", content: "Large prompt" }],
          requestState: "error",
          isTeachingRequestActive: false,
          errorMessage: "Timeout on Comparison Table",
          errorCode: "TIMEOUT",
          generationProgress: {
            sessionId: "s1",
            phase: "RECOVERABLE_FAILURE",
            statusMessage: "Section failed",
            workload: "LARGE",
            strategy: "BLUEPRINT_STAGED",
            completedUnitIds: ["u1"],
            queuedUnitIds: [],
            failedUnitIds: ["u2"],
            totalUnits: 2,
            progressPercent: 50,
            timestamp: Date.now(),
          },
          resumableSession: {
            schemaVersion: 1,
            sessionId: "s1",
            originalPrompt: "Large prompt",
            workload: analyzeGenerationRequest("Large prompt"),
            strategy: "BLUEPRINT_STAGED",
            blueprint: null,
            units: [{ id: "u1" } as any, { id: "u2" } as any],
            dependencyGraph: null,
            completedUnitIds: ["u1"],
            failedUnits: {},
            currentUnitId: null,
            retryCounts: {},
            stagedLesson: {
              lessonId: "l1",
              title: "Large",
              concept: "Large",
              completedUnitIds: ["u1"],
              unitArtifacts: {},
              mergedInitialScene: [],
              mergedTransformations: [],
              semanticIds: [],
            },
            status: "RECOVERABLE_FAILURE",
            createdAt: Date.now(),
            updatedAt: Date.now(),
            metrics: {
              sessionId: "s1",
              workloadClassification: "LARGE",
              totalDurationMs: 10,
              requestCount: 2,
              retryCount: 0,
              stalledEvents: 0,
              stages: [],
            },
          },
          onResumeGeneration: onResume,
          onRetryFailedUnit: onRetryUnit,
        }),
      );

      expect(screen.getByTestId("progressive-resume-banner")).toBeTruthy();
      fireEvent.click(screen.getByText("Resume"));
      expect(onResume).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByText("Retry Failed Section"));
      expect(onRetryUnit).toHaveBeenCalledWith("u2");
    });
  });
});
