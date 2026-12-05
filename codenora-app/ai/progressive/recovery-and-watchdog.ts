import {
  ProviderTimeoutError,
  ProviderRateLimitError,
  ProviderNetworkError,
  ProviderSchemaError,
  NvidiaOutputTruncatedError,
  NvidiaEmptyCompletionError,
  NvidiaIncompleteStreamError,
  NvidiaInvalidCompletionError,
} from "../backend/provider-errors";
import { TeachingIntentMismatchError } from "../backend/teaching-intent-gate";
import { TeachingServiceError } from "../teaching-contract";

import type {
  GenerationFailureCategory,
  RetryPolicyConfig,
  WatchdogMetrics,
  WatchdogStageMetric,
  WorkloadClassification,
} from "./types";

export const DEFAULT_RETRY_POLICY: RetryPolicyConfig = {
  maxUnitRetries: 2,
  maxValidationRepairs: 1,
  maxOversizedSplits: 1,
  baseBackoffMs: 250,
  maxBackoffMs: 4000,
  jitterRatio: 0.2,
  blueprintTimeoutMs: 60000,
  unitTimeoutMs: 90000,
  validationTimeoutMs: 15000,
  finalizationTimeoutMs: 15000,
  stallThresholdMs: 45000,
};

export function classifyGenerationFailure(
  err: unknown,
  hint?: { stage?: string },
): {
  category: GenerationFailureCategory;
  recoverable: boolean;
  userMessage: string;
  diagnostic: string;
} {
  const msg = err instanceof Error ? err.message : String(err || "Unknown error");
  const lower = msg.toLowerCase();

  if (
    (err instanceof Error && err.name === "AbortError") ||
    lower.includes("aborted") ||
    lower.includes("cancelled")
  ) {
    return {
      category: "CANCELLATION",
      recoverable: true,
      userMessage: "Generation was cancelled.",
      diagnostic: msg,
    };
  }

  if (
    err instanceof ProviderTimeoutError ||
    (err instanceof TeachingServiceError && err.code === "TIMEOUT") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("408")
  ) {
    return {
      category: "PROVIDER_TIMEOUT",
      recoverable: true,
      userMessage: "This section took too long to respond and can be retried.",
      diagnostic: msg,
    };
  }

  if (
    err instanceof ProviderRateLimitError ||
    (err instanceof TeachingServiceError && err.code === "RATE_LIMIT") ||
    lower.includes("429") ||
    lower.includes("rate limit")
  ) {
    return {
      category: "RATE_LIMIT",
      recoverable: true,
      userMessage: "AI rate limit reached. Waiting briefly before retrying.",
      diagnostic: msg,
    };
  }

  if (
    err instanceof NvidiaOutputTruncatedError ||
    lower.includes("output too large") ||
    lower.includes("max_tokens") ||
    lower.includes("truncated")
  ) {
    return {
      category: "OUTPUT_TOO_LARGE",
      recoverable: true,
      userMessage: "Section output was too large; splitting into smaller parts.",
      diagnostic: msg,
    };
  }

  if (
    lower.includes("context length") ||
    lower.includes("context_length_exceeded") ||
    lower.includes("too many tokens") ||
    lower.includes("context too large") ||
    lower.includes("prompt is too long")
  ) {
    return {
      category: "CONTEXT_TOO_LARGE",
      recoverable: true,
      userMessage: "Minimizing section context and retrying.",
      diagnostic: msg,
    };
  }

  if (
    err instanceof ProviderNetworkError ||
    (err instanceof TeachingServiceError && err.code === "NETWORK_ERROR") ||
    lower.includes("failed to fetch") ||
    lower.includes("econnrefused") ||
    lower.includes("econnreset") ||
    lower.includes("network")
  ) {
    return {
      category: "NETWORK_FAILURE",
      recoverable: true,
      userMessage: "Network interruption detected. Progress has been saved.",
      diagnostic: msg,
    };
  }

  if (
    (err instanceof TeachingServiceError &&
      (err.code === "PROVIDER_UNAVAILABLE" || err.code === "SERVICE_UNAVAILABLE")) ||
    lower.includes("503") ||
    lower.includes("504") ||
    lower.includes("service unavailable") ||
    lower.includes("overloaded")
  ) {
    return {
      category: "PROVIDER_UNAVAILABLE",
      recoverable: true,
      userMessage: "AI provider is temporarily unavailable.",
      diagnostic: msg,
    };
  }

  if (hint?.stage === "blueprint") {
    return {
      category: "INVALID_BLUEPRINT",
      recoverable: true,
      userMessage: "Could not parse lesson plan; using deterministic planner.",
      diagnostic: msg,
    };
  }

  if (hint?.stage === "dependency" || lower.includes("dependency") || lower.includes("unresolved reference")) {
    return {
      category: "DEPENDENCY_FAILURE",
      recoverable: false,
      userMessage: "A required prerequisite section failed to generate.",
      diagnostic: msg,
    };
  }

  if (
    err instanceof NvidiaEmptyCompletionError ||
    err instanceof NvidiaIncompleteStreamError ||
    err instanceof NvidiaInvalidCompletionError ||
    lower.includes("json") ||
    lower.includes("parse")
  ) {
    return {
      category: "PARSING_FAILURE",
      recoverable: true,
      userMessage: "Model response could not be parsed; retrying section.",
      diagnostic: msg,
    };
  }

  if (
    err instanceof ProviderSchemaError ||
    err instanceof TeachingIntentMismatchError ||
    lower.includes("visual dsl") ||
    lower.includes("schema")
  ) {
    return {
      category: "INVALID_DSL",
      recoverable: true,
      userMessage: "Generated diagram structure needed repair.",
      diagnostic: msg,
    };
  }

  if (lower.includes("validation") || lower.includes("invariant")) {
    return {
      category: "VALIDATION_FAILURE",
      recoverable: true,
      userMessage: "Section failed visual validation.",
      diagnostic: msg,
    };
  }

  return {
    category: "UNKNOWN_FAILURE",
    recoverable: false,
    userMessage: "Unexpected generation error occurred.",
    diagnostic: msg,
  };
}

export function computeBackoffMs(
  attempt: number,
  policy: RetryPolicyConfig,
  randomFn: () => number = Math.random,
): number {
  const exp = Math.min(
    policy.maxBackoffMs,
    policy.baseBackoffMs * Math.pow(2, Math.max(0, attempt)),
  );
  const jitterSpan = exp * policy.jitterRatio;
  const jitter = (randomFn() * 2 - 1) * jitterSpan;
  return Math.max(0, Math.round(exp + jitter));
}

export class GenerationWatchdog {
  private readonly sessionId: string;
  private readonly workload: WorkloadClassification;
  private readonly startedAt: number;
  private readonly stages: WatchdogStageMetric[] = [];
  private requestCount = 0;
  private retryCount = 0;
  private stalledEvents = 0;

  constructor(sessionId: string, workload: WorkloadClassification) {
    this.sessionId = sessionId;
    this.workload = workload;
    this.startedAt = Date.now();
  }

  incrementRequests(): void {
    this.requestCount++;
  }

  incrementRetries(): void {
    this.retryCount++;
  }

  recordStage(metric: Omit<WatchdogStageMetric, "timestamp">): void {
    this.stages.push({
      ...metric,
      timestamp: Date.now(),
    });
  }

  markStallDetected(stage: string, unitId?: string, elapsedMs?: number): void {
    this.stalledEvents++;
    this.recordStage({
      stage: `stall:${stage}`,
      unitId,
      durationMs: elapsedMs ?? 0,
      isExactTokens: false,
      failureCategory: "PROVIDER_TIMEOUT",
    });
  }

  getMetrics(): WatchdogMetrics {
    return {
      sessionId: this.sessionId,
      workloadClassification: this.workload,
      totalDurationMs: Math.max(0, Date.now() - this.startedAt),
      requestCount: this.requestCount,
      retryCount: this.retryCount,
      stalledEvents: this.stalledEvents,
      stages: [...this.stages],
    };
  }
}

export async function runWithTimeoutAndStallWatch<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  options: {
    timeoutMs: number;
    stallThresholdMs?: number;
    externalSignal?: AbortSignal;
    onStall?: (elapsedMs: number) => void;
  },
): Promise<T> {
  if (options.externalSignal?.aborted) {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }

  const localController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => localController.abort();
  options.externalSignal?.addEventListener("abort", onExternalAbort, {
    once: true,
  });

  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    localController.abort();
  }, Math.max(10, options.timeoutMs));

  const stallMs = options.stallThresholdMs ?? Math.floor(options.timeoutMs * 0.75);
  const stallTimer =
    stallMs > 0 && stallMs < options.timeoutMs && options.onStall
      ? setTimeout(() => {
          options.onStall?.(stallMs);
        }, stallMs)
      : null;

  try {
    return await fn(localController.signal);
  } catch (err) {
    if (timedOut) {
      throw new ProviderTimeoutError(
        options.timeoutMs,
        "progressive-orchestrator",
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutTimer);
    if (stallTimer) clearTimeout(stallTimer);
    options.externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}
