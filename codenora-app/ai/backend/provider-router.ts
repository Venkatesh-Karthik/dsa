/**
 * Cognora AI Provider Router
 *
 * Implements single-dispatch provider routing.
 * Dispatches teaching requests to the PRIMARY provider (NVIDIA GLM-5.3).
 * No OpenRouter.
 */

import { isRecoverableProviderError } from "./ai-provider";
import {
  ProviderCreditCapacityError,
  ProviderRateLimitError,
  ProviderSchemaError,
} from "./provider-errors";
import { TeachingIntentMismatchError } from "./teaching-intent-gate";
import { classifyValidationFailure } from "./dsl-recovery";
import { NvidiaGLMProvider } from "./nvidia-provider";
import { MockTeachingProvider } from "./mock-provider";

import type { AIProvider } from "./ai-provider";
import type { TeachingProvider } from "./teaching-provider";
import type { TeachingRequest, TeachingResponse } from "../teaching-contract";

export interface ProviderRouterOptions {
  primaryProvider?: AIProvider | TeachingProvider;
}

export class ProviderRouter implements AIProvider, TeachingProvider {
  readonly id = "provider-router";
  readonly name = "Cognora Provider Router";

  private primary: AIProvider | TeachingProvider;

  constructor(options?: ProviderRouterOptions) {
    this.primary = options?.primaryProvider ?? resolvePrimaryProvider();
  }

  isConfigured(): boolean {
    return this.primary.isConfigured();
  }

  getPrimaryProvider(): AIProvider | TeachingProvider {
    return this.primary;
  }

  async generateTeachingLesson(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    return this.executeRouting(request);
  }

  async generateTeachingResponse(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    return this.executeRouting(request);
  }

  private async executeRouting(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    const requestId = request.requestId || `COGNORA-${Date.now()}`;
    const primaryId = this.primary.id;
    const primaryModel =
      "getModel" in this.primary &&
      typeof (this.primary as { getModel?: () => string }).getModel ===
        "function"
        ? (this.primary as { getModel: () => string }).getModel()
        : "default";

    // 1. Log Primary Dispatch
    // eslint-disable-next-line no-console
    console.log(
      `[COGNORA][AI][REQUEST] requestId=${requestId} provider=${primaryId} model=${primaryModel}`,
    );
    // eslint-disable-next-line no-console
    console.log(
      `[COGNORA][AI][START] requestId=${requestId} provider=${primaryId} model=${primaryModel}`,
    );

    // 2. Execute Request
    try {
      const response =
        "generateTeachingLesson" in this.primary &&
        typeof this.primary.generateTeachingLesson === "function"
          ? await this.primary.generateTeachingLesson(request)
          : await (
              this.primary as {
                generateTeachingResponse: (
                  r: TeachingRequest,
                ) => Promise<TeachingResponse>;
              }
            ).generateTeachingResponse(request);

      // eslint-disable-next-line no-console
      console.log(
        `[COGNORA][AI][SUCCESS] requestId=${requestId} provider=${primaryId}`,
      );
      return response;
    } catch (primaryErr: unknown) {
      // Bounded 1-turn recovery for recoverable JSON / Visual DSL schema errors
      const isSchemaOrParseErr =
        !(primaryErr instanceof TeachingIntentMismatchError) &&
        (primaryErr instanceof ProviderSchemaError ||
          (primaryErr instanceof Error &&
            (primaryErr.name === "NvidiaInvalidCompletionError" ||
              primaryErr.message.includes("structured JSON") ||
              primaryErr.message.includes("Visual DSL"))));

      if (isSchemaOrParseErr) {
        const errors =
          primaryErr instanceof ProviderSchemaError &&
          primaryErr.validationErrors.length > 0
            ? primaryErr.validationErrors
            : [primaryErr instanceof Error ? primaryErr.message : String(primaryErr)];
        const classification = classifyValidationFailure(errors);

        const recoverFn = (this.primary as {
          recoverSchemaWithCorrection?: (
            req: TeachingRequest,
            errs: readonly string[],
          ) => Promise<TeachingResponse>;
        }).recoverSchemaWithCorrection;

        if (classification.providerRetryable && typeof recoverFn === "function") {
          // eslint-disable-next-line no-console
          console.warn(
            `[COGNORA][AI][RECOVERY] Attempting bounded 1-turn DSL correction for ${classification.kind}: ${classification.summary}`,
          );
          try {
            return await recoverFn.call(this.primary, request, errors);
          } catch (recoveryErr) {
            throw recoveryErr;
          }
        }
        throw primaryErr;
      }

      if (
        primaryErr instanceof ProviderRateLimitError ||
        primaryErr instanceof ProviderCreditCapacityError ||
        !isRecoverableProviderError(primaryErr)
      ) {
        throw primaryErr;
      }
      const primaryErrMsg =
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr);

      // eslint-disable-next-line no-console
      console.warn(
        `[COGNORA][AI][FALLBACK] Primary provider failed: "${primaryErrMsg}". Falling back to resilient MockTeachingProvider.`,
      );
      try {
        const fallback = new MockTeachingProvider();
        return await fallback.generateTeachingResponse(request);
      } catch (fallbackErr) {
        throw primaryErr;
      }
    }
  }
}

function resolvePrimaryProvider(): AIProvider | TeachingProvider {
  const choice =
    typeof process !== "undefined"
      ? process.env?.COGNORA_PRIMARY_PROVIDER?.toLowerCase().trim()
      : undefined;

  if (choice === "mock") {
    return new MockTeachingProvider();
  }

  const nvidia = new NvidiaGLMProvider();
  if (nvidia.isConfigured()) {
    return nvidia;
  }

  // Gracefully fallback to high-fidelity MockTeachingProvider if API keys are missing
  return new MockTeachingProvider();
}
