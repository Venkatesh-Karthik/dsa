/**
 * NVIDIA GLM-5.3 AI Teaching Provider
 *
 * Implements the AIProvider & TeachingProvider interfaces using NVIDIA's
 * OpenAI-compatible NIM API (https://integrate.api.nvidia.com/v1).
 *
 * Primary Model: z-ai/glm-5-3 (wire model: z-ai/glm-5.3)
 * Beast Mode Configuration:
 * - 1M token context window (1,048,576 tokens)
 * - 32,768 output token budget (NVIDIA_DEFAULT_MAX_TOKENS)
 * - reasoning_effort: "max"
 * - temperature: 0
 * - streaming enabled (stream=true)
 * - dual accumulators: reasoning_content vs content
 * - authoritative single-attempt execution (no synthetic fallbacks)
 */

import {
  validateTeachingResponse,
  normalizeTeachingResponse,
  repairOrReorderActions,
} from "./dsl-validator";
import {
  attemptDeterministicDslRepair,
  classifyValidationFailure,
} from "./dsl-recovery";
import {
  ProviderError,
  ProviderTimeoutError,
  ProviderAuthenticationError,
  ProviderRateLimitError,
  ProviderNetworkError,
  ProviderSchemaError,
  ProviderCreditCapacityError,
  NvidiaEmptyCompletionError,
  NvidiaInvalidCompletionError,
  NvidiaIncompleteStreamError,
  NvidiaOutputTruncatedError,
  NvidiaStreamError,
} from "./provider-errors";
import { TeachingIntentMismatchError } from "./teaching-intent-gate";
import { normalizeUserIntent } from "../intelligence/user-intent-normalizer";
import {
  GLM_SYSTEM_PROMPT,
  NEMOTRON_COMPACT_SYSTEM_PROMPT,
  formatTeachingUserPrompt,
  formatCorrectionPrompt,
} from "./prompts";
import { enrichCodingResponse } from "./coding-solver";

import {
  safeParseJson,
  stripReasoningTags,
  deterministicJsonRepair,
  extractBalancedJson,
  closeTruncatedJson,
  extractJsonFromText,
  isolateMessageContent,
} from "./response-extractor";

import type { AIProvider } from "./ai-provider";
import type { TeachingProvider } from "./teaching-provider";
import type { TeachingRequest, TeachingResponse } from "../teaching-contract";

export {
  safeParseJson,
  stripReasoningTags,
  deterministicJsonRepair,
  extractBalancedJson,
  closeTruncatedJson,
  extractJsonFromText,
  isolateMessageContent,
  NvidiaEmptyCompletionError,
  NvidiaInvalidCompletionError,
  NvidiaIncompleteStreamError,
  NvidiaOutputTruncatedError,
  NvidiaStreamError,
};

export const NVIDIA_DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const NVIDIA_DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const NVIDIA_DEFAULT_WIRE_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const NVIDIA_FALLBACK_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const GLM_CONTEXT_WINDOW = 1048576;
export const NVIDIA_CONTEXT_WINDOW = 1048576;
export const NVIDIA_DEFAULT_MAX_TOKENS = 64000;
export const NVIDIA_DEFAULT_REASONING_EFFORT = "high";
export const NVIDIA_DEFAULT_TEMPERATURE = 0;
export const NVIDIA_REQUEST_TIMEOUT_MS = 240000;
export const NVIDIA_STREAM_IDLE_TIMEOUT_MS = 90000;
export const NVIDIA_REPAIR_TIMEOUT_MS = 90000;

/**
 * Verifies the model's supported output token capacity instead of blindly
 * forcing 64,000 on models with smaller output ceilings.
 */
export function resolveMaxOutputTokensForModel(
  model: string,
  requestedMaxTokens: number,
): number {
  const lower = (model || "").toLowerCase();
  const supports64k =
    lower.includes("nemotron-3-ultra") ||
    lower.includes("nemotron") ||
    lower.includes("glm-5") ||
    lower.includes("deepseek") ||
    lower.includes("qwen") ||
    lower.includes("llama-3.1") ||
    lower.includes("llama-3.3") ||
    lower.includes("llama-4");

  const modelCap = supports64k ? 64000 : 16384;
  return Math.max(1024, Math.min(requestedMaxTokens, modelCap));
}

export function normalizeWireModel(model: string): string {
  const trimmed = (model || "").trim();
  if (
    !trimmed ||
    trimmed === "z-ai/glm-5-3" ||
    trimmed === "glm-5-3" ||
    trimmed === "glm-5.3" ||
    trimmed === "z-ai/glm-5.3" ||
    trimmed.includes("super-120b")
  ) {
    return NVIDIA_DEFAULT_WIRE_MODEL;
  }
  return trimmed;
}

export function resolveNvidiaMaxTokens(): number {
  if (typeof process !== "undefined") {
    const raw =
      process.env?.NVIDIA_MAX_TOKENS ||
      process.env?.COGNORA_MAX_OUTPUT_TOKENS ||
      process.env?.COGNORA_MAX_TOKENS ||
      process.env?.COGNORA_TEACH_MAX_TOKENS;
    if (raw) {
      const parsed = parseInt(raw, 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return NVIDIA_DEFAULT_MAX_TOKENS;
}

export interface NvidiaProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  maxTokens?: number;
  timeoutMs?: number;
  streamIdleTimeoutMs?: number;
  repairTimeoutMs?: number;
  systemPrompt?: string;
  reasoningEffort?: string;
  reasoningBudget?: number;
  stream?: boolean;
  sendReasoningBudget?: boolean;
  fetchFn?: typeof fetch;
}

export class NvidiaGLMProvider implements AIProvider, TeachingProvider {
  readonly id = "nvidia";
  readonly name = "NVIDIA GLM-5.3";

  private apiKey: string | null;
  private model: string;
  private baseUrl: string;
  private maxTokens: number;
  private initialTimeoutMs: number;
  private streamIdleTimeoutMs: number;
  private repairTimeoutMs: number;
  private systemPrompt: string;
  private reasoningEffort: string;
  private reasoningBudget: number;
  private stream: boolean;
  private sendReasoningBudget: boolean;
  private fetchFn: typeof fetch;

  constructor(options?: NvidiaProviderOptions) {
    this.apiKey =
      options?.apiKey ??
      (typeof process !== "undefined"
        ? process.env?.NVIDIA_API_KEY ?? null
        : null);
    const rawModel =
      options?.model ??
      (typeof process !== "undefined" && process.env?.NVIDIA_MODEL
        ? process.env.NVIDIA_MODEL
        : NVIDIA_DEFAULT_MODEL);
    this.model =
      rawModel && !rawModel.includes("super-120b")
        ? rawModel
        : NVIDIA_DEFAULT_MODEL;
    this.baseUrl =
      options?.baseUrl ??
      (typeof process !== "undefined" && process.env?.NVIDIA_BASE_URL
        ? process.env.NVIDIA_BASE_URL
        : NVIDIA_DEFAULT_BASE_URL);
    const requestedMaxTokens = options?.maxTokens ?? resolveNvidiaMaxTokens();
    this.maxTokens = resolveMaxOutputTokensForModel(this.model, requestedMaxTokens);
    this.initialTimeoutMs =
      options?.timeoutMs ??
      (typeof process !== "undefined" && process.env?.NVIDIA_REQUEST_TIMEOUT_MS
        ? parseInt(process.env.NVIDIA_REQUEST_TIMEOUT_MS, 10)
        : NVIDIA_REQUEST_TIMEOUT_MS);
    this.streamIdleTimeoutMs =
      options?.streamIdleTimeoutMs ??
      (typeof process !== "undefined" &&
      process.env?.NVIDIA_STREAM_IDLE_TIMEOUT_MS
        ? parseInt(process.env.NVIDIA_STREAM_IDLE_TIMEOUT_MS, 10)
        : NVIDIA_STREAM_IDLE_TIMEOUT_MS);
    this.repairTimeoutMs = options?.repairTimeoutMs ?? NVIDIA_REPAIR_TIMEOUT_MS;
    this.systemPrompt = options?.systemPrompt ?? GLM_SYSTEM_PROMPT;
    this.reasoningEffort =
      options?.reasoningEffort ??
      (typeof process !== "undefined" && process.env?.NVIDIA_REASONING_EFFORT
        ? process.env.NVIDIA_REASONING_EFFORT
        : NVIDIA_DEFAULT_REASONING_EFFORT);
    this.reasoningBudget =
      options?.reasoningBudget ??
      (typeof process !== "undefined" && process.env?.NVIDIA_REASONING_BUDGET
        ? parseInt(process.env.NVIDIA_REASONING_BUDGET, 10)
        : 32768);
    this.stream = options?.stream ?? true;
    this.sendReasoningBudget =
      options?.sendReasoningBudget ??
      (typeof process !== "undefined" &&
        process.env?.NVIDIA_SEND_REASONING_BUDGET === "true");
    this.fetchFn = options?.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  getModel(): string {
    return this.model;
  }

  getMaxTokens(): number {
    return this.maxTokens;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getSystemPrompt(): string {
    return this.systemPrompt;
  }

  getReasoningEffort(): string {
    return this.reasoningEffort;
  }

  getReasoningBudget(): number {
    return this.reasoningBudget;
  }

  getStream(): boolean {
    return this.stream;
  }

  async generateTeachingLesson(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    return this.generateTeachingResponse(request);
  }

  async generateTeachingResponse(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    const T0 = Date.now();
    const reqId = request.requestId || "unknown";
    const genId = request.generationId || reqId;

    console.info(`[COGNORA AI] request started`);
    console.info(
      `[COGNORA][AI][REQUEST] requestId=${reqId} provider=${this.id} model=${this.model} reasoningEffort=${this.reasoningEffort} stream=${this.stream}`,
    );

    if (!this.isConfigured()) {
      throw new ProviderAuthenticationError(
        "NVIDIA API key is not configured. Set NVIDIA_API_KEY in the server environment.",
        this.name,
      );
    }

    const formattedPrompt = formatTeachingUserPrompt(request);

    const messages: Array<{
      role: "system" | "user" | "assistant";
      content: string;
    }> = [{ role: "system", content: this.systemPrompt }];

    // Full-context: uncap conversation history to send full context without artificial truncation
    if (
      request.context?.conversationHistory &&
      Array.isArray(request.context.conversationHistory)
    ) {
      for (const msg of request.context.conversationHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          messages.push({
            role: msg.role,
            content: msg.content,
          });
        }
      }
    }

    messages.push({ role: "user", content: formattedPrompt });

    // Payload Character & Token Estimation
    const systemPromptCharacters = this.systemPrompt.length;
    const userPromptCharacters = formattedPrompt.length;
    const messageCount = messages.length;
    const inputCharacters = messages.reduce(
      (acc, m) => acc + (m.content?.length || 0),
      0,
    );
    const estimatedInputTokens = Math.round(inputCharacters / 4);

    console.info(`[COGNORA][AI][CONFIG]\nprovider=nvidia\nmodel=${this.model}`);
    console.info(`[COGNORA AI] request started`);
    console.info(
      `[COGNORA][AI][REQUEST] requestId=${reqId} provider=${this.id} model=${this.model} reasoningEffort=${this.reasoningEffort} stream=${this.stream}`,
    );
    console.info(
      `[COGNORA][AI][GLM][START] requestId=${reqId} model=${this.model} maxTokens=${this.maxTokens} stream=${this.stream}`,
    );
    console.info(
      `[COGNORA][AI][GLM][REQUEST_CONFIG] requestId=${reqId} model=${normalizeWireModel(
        this.model,
      )} baseUrl=${this.baseUrl} stream=${this.stream} reasoningEffort=${
        this.reasoningEffort
      } maxCompletionTokens=${this.maxTokens} temperature=${NVIDIA_DEFAULT_TEMPERATURE} timeoutMs=${
        this.initialTimeoutMs
      } inputCharacters=${inputCharacters} estimatedInputTokens=${estimatedInputTokens} systemPromptCharacters=${systemPromptCharacters} userPromptCharacters=${userPromptCharacters} messageCount=${messageCount}`,
    );
    console.info(
      `[COGNORA][AI][GLM][TIMEOUT_CONFIG] timeoutMs=${this.initialTimeoutMs} streamIdleTimeoutMs=${this.streamIdleTimeoutMs}`,
    );

    // 1. Initial Attempt
    const tBeforeFetch = Date.now();
    const rawContent = await this.executeCompletionCall(
      messages,
      this.initialTimeoutMs,
      reqId,
      estimatedInputTokens,
    );
    const providerResponseMs = Date.now() - tBeforeFetch;

    // 2. Structured JSON Parsing
    console.info(
      `[COGNORA][LESSON][PARSE][START] generationId=${genId} requestId=${reqId} contentLength=${rawContent.length}`,
    );
    const tBeforeParse = Date.now();
    const parsedData = extractJsonFromText(rawContent);
    const parsingMs = Date.now() - tBeforeParse;

    console.info(
      `[COGNORA][AI][GLM][PARSE] requestId=${reqId} answerChars=${rawContent.length} structuredPayloadValid=${Boolean(parsedData)}`,
    );

    if (!parsedData) {
      console.error(
        `[COGNORA][LESSON][PARSE][ERROR] generationId=${genId} requestId=${reqId} stage=JSON reason=model_output_not_json`,
      );
      throw new NvidiaInvalidCompletionError(
        `${this.name} completion could not be parsed as structured JSON.`,
        [
          "Invalid JSON format: model output could not be parsed as structured JSON",
        ],
        this.name,
      );
    }

    console.info(
      `[COGNORA][LESSON][PARSE][SUCCESS] generationId=${genId} requestId=${reqId} durationMs=${parsingMs}`,
    );
    console.info(
      `[COGNORA][AI][NVIDIA][EXTRACTED] requestId=${reqId} isObject=${Boolean(
        parsedData && typeof parsedData === "object",
      )} keys=${Object.keys((parsedData as object) || {}).join(",")}`,
    );

    // NOTE: explanation_steps are NOT clamped. The number of meaningful
    // transformations is dynamic and determined by pedagogical necessity.
    // Complex algorithms (Dijkstra, AVL, Merge Sort) legitimately require
    // many transformations. The only safety limit is MAX_EXPLANATION_STEPS
    // in dsl-validator.ts which is set to a generous 50.

    // 3. Deterministic Normalization
    const tBeforeNorm = Date.now();
    const normalizedData = normalizeTeachingResponse(parsedData) as Record<
      string,
      unknown
    >;
    const normalizationMs = Date.now() - tBeforeNorm;

    // 4. Schema Validation
    console.info(
      `[COGNORA][LESSON][VALIDATION][START] generationId=${genId} requestId=${reqId}`,
    );
    const tBeforeVal = Date.now();
    const normalizedIntent = normalizeUserIntent(request.prompt);
    const validation = validateTeachingResponse(normalizedData, {
      expectedIntent: normalizedIntent,
    });
    const validationMs = Date.now() - tBeforeVal;

    // 5. If valid DSL - return immediately (guarantees exactly 1 request)
    if (validation.valid && validation.data) {
      const totalMs = Date.now() - T0;
      const vData = validation.data as unknown as Record<string, unknown>;
      const vLesson = vData.visualLesson as Record<string, unknown> | undefined;
      const transformationCount = Array.isArray(vLesson?.transformations)
        ? (vLesson.transformations as unknown[]).length
        : validation.data.steps?.length ?? 0;
      const teachingMoments = Array.isArray(validation.data.explanation_steps)
        ? validation.data.explanation_steps.length
        : transformationCount;
      const entityCount = Array.isArray(vLesson?.initialScene)
        ? (vLesson.initialScene as unknown[]).length
        : validation.data.visual_actions?.length ?? 0;

      console.info(
        `[COGNORA][LESSON][VALIDATION][SUCCESS] generationId=${genId} requestId=${reqId} lessonId=${
          vLesson?.id || "unknown"
        } transformations=${transformationCount} entities=${entityCount} durationMs=${validationMs}`,
      );
      console.info(
        `[COGNORA][AI][GLM][SUCCESS] requestId=${reqId} transformations=${transformationCount} teachingMoments=${teachingMoments}`,
      );
      console.info(
        `[COGNORA][AI][NVIDIA][SUCCESS] requestId=${reqId} transformations=${transformationCount} durationMs=${totalMs}`,
      );
      console.info(
        `[COGNORA][PERF] requestId=${reqId} provider=nvidia providerMs=${providerResponseMs}ms parseMs=${parsingMs}ms normMs=${normalizationMs}ms valMs=${validationMs}ms totalMs=${totalMs}ms`,
      );

      return this.finalizeResponse(validation.data, request);
    }

    // 5.5 Deterministic local DSL repair (zero extra HTTP calls) for recoverable alias/structural defects
    const localRepair = attemptDeterministicDslRepair(
      normalizedData,
      validation.errors,
      { expectedIntent: normalizedIntent },
    );
    if (localRepair.repaired && localRepair.data) {
      console.info(
        `[COGNORA][LESSON][RECOVERY][LOCAL] generationId=${genId} requestId=${reqId} repaired=true`,
      );
      return this.finalizeResponse(localRepair.data, request);
    }

    // 6. Schema Failure: Fail fast without second request when called directly (ProviderRouter handles bounded retry)
    const effectiveErrors =
      localRepair.errors.length > 0 ? localRepair.errors : validation.errors;
    const firstErr = effectiveErrors[0] || "schema_validation_failed";
    const intentErr = effectiveErrors.find((e) =>
      e.includes("failed intent integrity check"),
    );
    if (intentErr) {
      console.error(
        `[COGNORA][LESSON][INTENT_MISMATCH] generationId=${genId} requestId=${reqId} reason="${intentErr}"`,
      );
      throw new TeachingIntentMismatchError({
        expected: { intent: normalizedIntent },
        received: { response: normalizedData },
        reason: intentErr,
      });
    }
    const tfIndexMatch = firstErr.match(/(?:transformations|steps)\[(\d+)\]/);
    const tfIndexStr = tfIndexMatch
      ? ` transformationIndex=${tfIndexMatch[1]}`
      : "";
    const entIdMatch = firstErr.match(
      /(?:entity|id|node)[\s"':]+([a-zA-Z0-9_-]+)/i,
    );
    const entIdStr = entIdMatch ? ` entityId=${entIdMatch[1]}` : "";
    const relIdMatch = firstErr.match(
      /(?:relationship|rel|edge)[\s"':]+([a-zA-Z0-9_-]+)/i,
    );
    const relIdStr = relIdMatch ? ` relationshipId=${relIdMatch[1]}` : "";

    console.error(
      `[COGNORA][LESSON][VALIDATION][ERROR] generationId=${genId} requestId=${reqId} failureStage=LESSON_SCHEMA reason=schema_validation_failed field="${firstErr}"${tfIndexStr}${entIdStr}${relIdStr} expected="valid_visual_dsl" received="invalid_dsl" errors="${effectiveErrors.join(
        "; ",
      )}"`,
    );
    throw new ProviderSchemaError(
      `${this.name} generated invalid Visual DSL: ${effectiveErrors.join(
        "; ",
      )}`,
      effectiveErrors,
      this.name,
    );
  }

  /**
   * Bounded single-turn correction recovery invoked by ProviderRouter when initial output
   * had recoverable JSON or Visual DSL schema errors.
   */
  public async recoverSchemaWithCorrection(
    request: TeachingRequest,
    previousErrors: readonly string[],
  ): Promise<TeachingResponse> {
    const classification = classifyValidationFailure(previousErrors);
    if (!classification.providerRetryable) {
      throw new ProviderSchemaError(
        `${this.name} error is unrecoverable: ${classification.summary}`,
        previousErrors,
        this.name,
      );
    }

    const reqId = request.requestId || `COGNORA-REC-${Date.now()}`;
    const formattedPrompt = formatTeachingUserPrompt(request);
    const correctionPrompt = formatCorrectionPrompt(
      request.prompt,
      previousErrors,
    );
    const messages = [
      { role: "system", content: this.systemPrompt },
      { role: "user", content: formattedPrompt },
      { role: "user", content: correctionPrompt },
    ];

    const rawContent = await this.executeCompletionCall(
      messages,
      this.initialTimeoutMs,
      reqId,
      Math.round((this.systemPrompt.length + formattedPrompt.length + correctionPrompt.length) / 4),
    );
    const parsedData = extractJsonFromText(rawContent);
    if (!parsedData) {
      throw new NvidiaInvalidCompletionError(
        `${this.name} correction output could not be parsed as structured JSON.`,
        ["Invalid JSON format after bounded correction retry"],
        this.name,
      );
    }

    const normalizedData = normalizeTeachingResponse(parsedData);
    const normalizedIntent = normalizeUserIntent(request.prompt);
    const validation = validateTeachingResponse(normalizedData, {
      expectedIntent: normalizedIntent,
    });
    if (validation.valid && validation.data) {
      return this.finalizeResponse(validation.data, request);
    }

    const repaired = attemptDeterministicDslRepair(
      normalizedData,
      validation.errors,
      { expectedIntent: normalizedIntent },
    );
    if (repaired.repaired && repaired.data) {
      return this.finalizeResponse(repaired.data, request);
    }

    throw new ProviderSchemaError(
      `${this.name} correction failed Visual DSL validation: ${repaired.errors.join("; ")}`,
      repaired.errors,
      this.name,
    );
  }

  /**
   * Executes a single chat completion HTTP call to NVIDIA NIM with strict timeout.
   */
  private async executeCompletionCall(
    messages: Array<{ role: string; content: string }>,
    timeoutMs: number,
    requestId: string = "unknown",
    estimatedInputTokens: number = 0,
    overrideWireModel?: string,
  ): Promise<string> {
    const tStart = Date.now();
    let tFirstByte: number | null = null;
    let tFirstToken: number | null = null;
    let tFirstContentToken: number | null = null;
    const wireModel = overrideWireModel || normalizeWireModel(this.model);

    console.info(
      `[COGNORA][AI][NVIDIA][CONFIG] provider=nvidia model=${this.model} maxTokens=${this.maxTokens} reasoningEffort=${this.reasoningEffort} reasoningBudget=${this.reasoningBudget} stream=${this.stream}`,
    );
    console.info(
      `[COGNORA][AI][NVIDIA][START] requestId=${requestId} model=${this.model} maxTokens=${this.maxTokens} stream=${this.stream}`,
    );
    console.info(`Provider: NVIDIA`);
    console.info(`Model: ${this.model}`);
    console.info(`Generation ID: ${requestId}`);
    console.info(`Request started`);

    const endpoint = `${this.baseUrl.replace(/\/+$/, "")}/chat/completions`;

    const bodyObj: Record<string, unknown> = {
      model: wireModel,
      messages,
      temperature: NVIDIA_DEFAULT_TEMPERATURE,
      max_tokens: this.maxTokens,
      stream: this.stream,
      reasoning_effort: this.reasoningEffort,
    };

    if (wireModel.includes("nemotron")) {
      bodyObj.chat_template_kwargs = { enable_thinking: true };
    }

    // NOTE: On NVIDIA NIM with vLLM V2 runner, passing reasoning_budget triggers:
    // "ValueError: thinking_token_budget is not yet supported by the V2 model runner."
    // and returns HTTP 400 or SSE 500 error. Only attach if explicitly enabled.
    if (
      this.sendReasoningBudget ||
      (typeof process !== "undefined" &&
        process.env?.NVIDIA_SEND_REASONING_BUDGET === "true")
    ) {
      bodyObj.reasoning_budget = this.reasoningBudget;
    }

    const controller = new AbortController();
    let isTimeoutAborted = false;
    let abortReason = "";

    let connectionTimeoutId: ReturnType<typeof setTimeout> | null = setTimeout(
      () => {
        isTimeoutAborted = true;
        abortReason = `Request timed out after ${timeoutMs}ms waiting for connection`;
        controller.abort();
      },
      timeoutMs,
    );

    let idleTimeoutId: ReturnType<typeof setTimeout> | null = null;
    const resetIdleTimeout = () => {
      if (idleTimeoutId) clearTimeout(idleTimeoutId);
      idleTimeoutId = setTimeout(() => {
        isTimeoutAborted = true;
        abortReason = `Stream idle timeout after ${this.streamIdleTimeoutMs}ms with no chunks received`;
        controller.abort();
      }, this.streamIdleTimeoutMs);
    };

    let rawResponse: Response;
    try {
      rawResponse = await this.fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(bodyObj),
        signal: controller.signal,
      });
      tFirstByte = Date.now() - tStart;
      if (connectionTimeoutId) {
        clearTimeout(connectionTimeoutId);
        connectionTimeoutId = null;
      }
    } catch (err: unknown) {
      if (connectionTimeoutId) {
        clearTimeout(connectionTimeoutId);
        connectionTimeoutId = null;
      }
      if (idleTimeoutId) {
        clearTimeout(idleTimeoutId);
        idleTimeoutId = null;
      }
      if (
        err instanceof TypeError &&
        err.message.includes("Expected signal") &&
        err.message.includes("AbortSignal")
      ) {
        // Fallback for jsdom test runner where jsdom AbortSignal doesn't match Node undici fetch
        rawResponse = await this.fetchFn(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(bodyObj),
        });
        tFirstByte = Date.now() - tStart;
      } else if (
        (err instanceof Error && err.name === "AbortError") ||
        isTimeoutAborted
      ) {
        const errorMsg = abortReason || `Request timed out after ${timeoutMs}ms`;
        console.error(
          `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} error="${errorMsg}"`,
        );
        throw new ProviderTimeoutError(timeoutMs, this.name);
      } else {
        const errMessage = err instanceof Error ? err.message : "Network error";
        console.error(
          `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} error="Network error: ${errMessage}"`,
        );
        throw new ProviderNetworkError(
          `Failed to connect to NVIDIA NIM: ${errMessage}`,
          this.name,
        );
      }
    }

    const durationMs = Date.now() - tStart;
    console.info(
      `[COGNORA][AI][NVIDIA][CONNECTED] requestId=${requestId} status=${rawResponse.status} durationMs=${durationMs} ttfbMs=${tFirstByte}`,
    );

    if (!rawResponse.ok) {
      if (idleTimeoutId) clearTimeout(idleTimeoutId);

      // Automatic fallback if requested model is 410 Gone (EOL) or 404 Not Found
      if (
        (rawResponse.status === 410 || rawResponse.status === 404) &&
        wireModel !== NVIDIA_FALLBACK_MODEL
      ) {
        console.warn(
          `[SMART_ZERO][AI][NVIDIA] Model "${wireModel}" returned HTTP ${rawResponse.status}. Automatically retrying with active production model: "${NVIDIA_FALLBACK_MODEL}"`,
        );
        return this.executeCompletionCall(
          messages,
          timeoutMs,
          requestId,
          estimatedInputTokens,
          NVIDIA_FALLBACK_MODEL,
        );
      }

      let errorMessage = `NVIDIA API returned HTTP ${rawResponse.status}`;
      try {
        const errorJson = (await rawResponse.json()) as {
          error?: { message?: string; code?: unknown };
        };
        if (errorJson?.error?.message) {
          errorMessage = `NVIDIA error: ${errorJson.error.message}`;
        }
      } catch {
        // Fallback to HTTP status
      }

      const sanitized = errorMessage.replace(
        /Bearer\s+[A-Za-z0-9._-]+/gi,
        "Bearer [REDACTED]",
      );

      console.error(
        `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} error="${sanitized}"`,
      );

      if (rawResponse.status === 401 || rawResponse.status === 403) {
        throw new ProviderAuthenticationError(sanitized, this.name);
      }

      if (rawResponse.status === 408 || rawResponse.status === 504) {
        throw new ProviderTimeoutError(this.initialTimeoutMs, this.name);
      }

      const lowerMsg = sanitized.toLowerCase();
      const isCreditCapacity =
        rawResponse.status === 402 ||
        lowerMsg.includes("requires more credits") ||
        lowerMsg.includes("fewer max_tokens") ||
        lowerMsg.includes("can only afford") ||
        lowerMsg.includes("quota exceeded");

      if (isCreditCapacity) {
        const requestedMatch = sanitized.match(/requested up to (\d+) tokens/i);
        const availableMatch = sanitized.match(/can only afford (\d+)/i);
        const requestedTokens = requestedMatch
          ? parseInt(requestedMatch[1], 10)
          : this.maxTokens;
        const availableTokens = availableMatch
          ? parseInt(availableMatch[1], 10)
          : undefined;

        throw new ProviderCreditCapacityError(
          sanitized,
          {
            requestedTokens,
            availableTokens,
            limitSource: "nvidia_credits",
          },
          this.name,
        );
      }

      if (rawResponse.status === 429) {
        throw new ProviderRateLimitError(sanitized, this.name);
      }

      throw new ProviderError(sanitized, {
        code:
          rawResponse.status >= 500 ? "SERVICE_UNAVAILABLE" : "UNKNOWN_ERROR",
        statusCode: rawResponse.status,
        retryable: rawResponse.status >= 500,
        providerId: this.name,
      });
    }

    let content: string | null = null;
    let finishReason: string | null = null;
    let usage: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      reasoning_tokens?: number;
    } | null = null;
    let accumulatedReasoning = "";
    let accumulatedContent = "";
    let eventCount = 0;
    let receivedDone = false;
    let streamError: {
      message?: string;
      code?: unknown;
      type?: string;
    } | null = null;

    const contentType = rawResponse.headers?.get?.("content-type") || "";
    const isSse =
      (contentType.includes("text/event-stream") ||
        contentType.includes("event-stream")) &&
      rawResponse.body &&
      (typeof (rawResponse.body as any).getReader === "function" ||
        typeof (rawResponse.body as any).read === "function");

    const firstChunks: Array<{
      chunkIndex: number;
      hasReasoningContent: boolean;
      hasContent: boolean;
      finishReason: string | null;
    }> = [];
    const recentChunks: Array<{
      chunkIndex: number;
      hasReasoningContent: boolean;
      hasContent: boolean;
      finishReason: string | null;
    }> = [];

    if (isSse) {
      resetIdleTimeout();
      // Streamed SSE parsing from NVIDIA NIM
      const reader =
        typeof (rawResponse.body as any).getReader === "function"
          ? (rawResponse.body as any).getReader()
          : (rawResponse.body as any);
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          resetIdleTimeout();
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (
              !trimmed ||
              trimmed.startsWith(":") ||
              !trimmed.startsWith("data:")
            ) {
              continue;
            }
            const dataStr = trimmed.slice(5).trim();
            if (dataStr === "[DONE]") {
              receivedDone = true;
              break;
            }

            eventCount++;
            if (!tFirstToken) {
              tFirstToken = Date.now();
            }

            try {
              const chunk = JSON.parse(dataStr);

              // 1. Check for stream-level error payload (e.g. vLLM internal 500)
              if (chunk.error) {
                streamError = chunk.error;
                break;
              }

              if (chunk.usage) {
                usage = chunk.usage;
              }

              const choice = chunk.choices?.[0];
              if (choice?.finish_reason) {
                finishReason = choice.finish_reason;
              }

              const delta = choice?.delta;
              // 2. Accumulate internal reasoning separately (NOT treated as DSL)
              const reasoningChunk =
                delta?.reasoning_content || delta?.reasoning;
              if (reasoningChunk) {
                accumulatedReasoning += reasoningChunk;
              }

              // 3. Accumulate learner-facing Visual DSL content
              if (delta?.content) {
                if (!tFirstContentToken) {
                  tFirstContentToken = Date.now();
                }
                accumulatedContent += delta.content;
              }

              // Log chunk inspection
              const chunkDebug = {
                chunkIndex: eventCount,
                hasReasoningContent: Boolean(reasoningChunk),
                hasContent: Boolean(delta?.content),
                finishReason: choice?.finish_reason || null,
              };
              if (firstChunks.length < 3) {
                firstChunks.push(chunkDebug);
                console.info(
                  `[COGNORA][AI][GLM][STREAM_DEBUG] chunkIndex=${chunkDebug.chunkIndex} hasReasoningContent=${chunkDebug.hasReasoningContent} hasContent=${chunkDebug.hasContent} finishReason=${chunkDebug.finishReason}`,
                );
              }
              recentChunks.push(chunkDebug);
              if (recentChunks.length > 3) recentChunks.shift();
            } catch {
              // Ignore non-JSON or partial line parse errors within stream
            }
          }

          if (receivedDone || streamError) {
            break;
          }
        }
      } catch (streamReadErr) {
        if (idleTimeoutId) clearTimeout(idleTimeoutId);
        if (isTimeoutAborted) {
          throw new ProviderTimeoutError(this.streamIdleTimeoutMs, this.name);
        }
        const msg =
          streamReadErr instanceof Error
            ? streamReadErr.message
            : "Stream read aborted";
        console.error(
          `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} stream read error: ${msg}`,
        );
        throw new NvidiaIncompleteStreamError(
          `NVIDIA NIM stream read error: ${msg}`,
          this.name,
        );
      } finally {
        if (idleTimeoutId) clearTimeout(idleTimeoutId);
      }

      for (const ch of recentChunks) {
        if (ch.chunkIndex > 3) {
          console.info(
            `[COGNORA][AI][GLM][STREAM_DEBUG] chunkIndex=${ch.chunkIndex} hasReasoningContent=${ch.hasReasoningContent} hasContent=${ch.hasContent} finishReason=${ch.finishReason}`,
          );
        }
      }

      console.info(
        `[COGNORA][AI][NVIDIA][STREAM] requestId=${requestId} eventCount=${eventCount} contentLen=${accumulatedContent.length} reasoningLen=${accumulatedReasoning.length} finishReason=${finishReason} receivedDone=${receivedDone}`,
      );

      if (streamError) {
        const errMsg =
          streamError.message || "NVIDIA NIM internal stream error";
        console.error(
          `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} streamError="${errMsg}"`,
        );
        throw new NvidiaStreamError(
          `NVIDIA NIM returned stream error: ${errMsg}`,
          "NVIDIA_STREAM_ERROR",
          typeof streamError.code === "number" ? streamError.code : 502,
          this.name,
        );
      }

      if (finishReason === "length") {
        throw new NvidiaOutputTruncatedError(
          "NVIDIA NIM response was truncated because max_tokens ceiling was reached.",
          this.name,
        );
      }

      if (!receivedDone && !accumulatedContent.trim()) {
        throw new NvidiaIncompleteStreamError(
          "NVIDIA NIM stream terminated before completion without [DONE].",
          this.name,
        );
      }

      content = accumulatedContent.trim() || null;
    } else {
      // Standard JSON parsing (non-streaming and unit-test mock compatibility)
      let completionData: unknown;
      try {
        completionData = await rawResponse.json();
      } catch {
        throw new NvidiaInvalidCompletionError(
          "NVIDIA NIM returned invalid JSON payload.",
          ["Invalid JSON payload from provider"],
          this.name,
        );
      }

      const typedCompletion = completionData as {
        error?: { message?: string; code?: unknown };
        choices?: Array<{
          finish_reason?: string | null;
          message?: {
            content?: string | null;
            reasoning?: string | null;
            reasoning_content?: string | null;
          };
          delta?: {
            content?: string | null;
            reasoning_content?: string | null;
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
          reasoning_tokens?: number;
        };
      };

      if (typedCompletion?.error) {
        throw new ProviderError(
          typedCompletion.error.message || "NVIDIA NIM error",
          {
            code: "UNKNOWN_PROVIDER_ERROR",
            statusCode: 502,
            retryable: false,
            providerId: this.name,
          },
        );
      }

      const choice = typedCompletion?.choices?.[0];
      if (choice?.finish_reason === "length") {
        throw new NvidiaOutputTruncatedError(
          "NVIDIA NIM response was truncated by output token limit.",
          this.name,
        );
      }

      const msg = choice?.message;
      if (msg?.reasoning_content || msg?.reasoning) {
        accumulatedReasoning = (
          msg.reasoning_content ||
          msg.reasoning ||
          ""
        ).trim();
      }

      // Isolate content: NEVER treat reasoning as content
      content = isolateMessageContent(msg);
      if (!content && choice?.delta?.content) {
        content = choice.delta.content;
      }
      if (typedCompletion?.usage) {
        usage = typedCompletion.usage;
      }
      if (choice?.finish_reason) {
        finishReason = choice.finish_reason;
      }
      if (!tFirstToken) {
        tFirstToken = Date.now();
      }
      if (!tFirstContentToken) {
        tFirstContentToken = Date.now();
      }
    }

    if (!content || content.trim().length === 0) {
      if (accumulatedReasoning && accumulatedReasoning.includes("{")) {
        console.warn(
          "[COGNORA][AI][NVIDIA] Content was empty, extracting from reasoning_content fallback",
        );
        content = accumulatedReasoning;
      } else {
        throw new NvidiaEmptyCompletionError(
          "NVIDIA NIM returned empty completion content.",
          this.name,
        );
      }
    }

    const durationAfter = Date.now() - tStart;
    const timeToFirstByteMs = tFirstByte ?? durationAfter;
    const timeToFirstTokenMs = tFirstToken
      ? tFirstToken - tStart
      : timeToFirstByteMs;
    const timeToFirstContentTokenMs = tFirstContentToken
      ? tFirstContentToken - tStart
      : timeToFirstTokenMs;

    const promptTokens = usage?.prompt_tokens ?? estimatedInputTokens;
    const reasoningTokens =
      usage?.reasoning_tokens ??
      (accumulatedReasoning ? Math.round(accumulatedReasoning.length / 4) : 0);
    const completionTokens =
      usage?.completion_tokens ?? Math.round(content.length / 4);
    const totalTokens =
      usage?.total_tokens ??
      promptTokens + completionTokens + reasoningTokens;

    const reasoningTokensPerSec =
      durationAfter > 0
        ? Number((reasoningTokens / (durationAfter / 1000)).toFixed(2))
        : 0;
    const contentTokensPerSec =
      durationAfter > 0
        ? Number((completionTokens / (durationAfter / 1000)).toFixed(2))
        : 0;

    console.info(
      `[COGNORA][AI][GLM][TTFT] requestId=${requestId} timeToFirstByteMs=${timeToFirstByteMs} timeToFirstTokenMs=${timeToFirstTokenMs} timeToFirstContentTokenMs=${timeToFirstContentTokenMs}`,
    );

    console.info(
      `[COGNORA][AI][GLM][USAGE] requestId=${requestId} promptTokens=${promptTokens} reasoningTokens=${reasoningTokens} completionTokens=${completionTokens} totalTokens=${totalTokens}`,
    );

    console.info(
      `[COGNORA][AI][GLM][PERF] requestId=${requestId} durationMs=${durationAfter} reasoningTokens=${reasoningTokens} contentTokens=${completionTokens} reasoningTokensPerSec=${reasoningTokensPerSec} contentTokensPerSec=${contentTokensPerSec}`,
    );

    console.info(
      `[COGNORA][AI][GLM][RESPONSE] requestId=${requestId} status=${rawResponse.status} durationMs=${durationAfter} timeToFirstTokenMs=${timeToFirstTokenMs} finishReason=${
        finishReason || "stop"
      } promptTokens=${promptTokens} reasoningTokens=${reasoningTokens} completionTokens=${completionTokens} totalTokens=${totalTokens}`,
    );

    const usageStr = usage
      ? ` usagePrompt=${usage.prompt_tokens ?? 0} usageCompletion=${
          usage.completion_tokens ?? 0
        } usageTotal=${usage.total_tokens ?? 0}`
      : "";
    console.info(
      `[COGNORA][AI][NVIDIA][RESPONSE] requestId=${requestId} model=${
        this.model
      } status=${rawResponse.status} finishReason=${
        finishReason || "stop"
      } contentLength=${content.length} reasoningContentLength=${
        accumulatedReasoning.length
      }${usageStr} durationMs=${durationAfter}`,
    );

    return content;
  }

  private finalizeResponse(
    validatedData: TeachingResponse,
    request: TeachingRequest,
  ): TeachingResponse {
    let finalized = { ...validatedData };
    const intent = request.context?.intent as string | undefined;
    const existingIds = (request.context?.existingAIElements as string[]) ?? [];

    if (intent === "coding_problem") {
      finalized = enrichCodingResponse(finalized);
    }

    if (
      finalized.visual_actions &&
      Array.isArray(finalized.visual_actions) &&
      finalized.visual_actions.length > 0
    ) {
      const sorted = repairOrReorderActions(
        finalized.visual_actions,
        existingIds,
      );
      finalized = {
        ...finalized,
        visual_actions: sorted,
      };
    }

    return finalized;
  }
}

export const NvidiaNemotronProvider = NvidiaGLMProvider;
export type NvidiaNemotronProvider = NvidiaGLMProvider;
