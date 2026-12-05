/**
 * Frontend AI Teaching Service Client
 *
 * Provides a typed interface for frontend components to communicate with
 * the /api/ai/teach backend endpoint without coupling to the underlying
 * AI provider implementation.
 */

import { MockTeachingProvider } from "./backend/mock-provider";

import { TeachingServiceError } from "./teaching-contract";

import type {
  TeachingRequest,
  TeachingResponse,
  TeachingErrorResponse,
} from "./teaching-contract";

const TEACHING_API_ENDPOINT = "/api/ai/teach";

// Fallback provider for environments where the HTTP server is not available (e.g. offline unit tests)
const localFallbackProvider = new MockTeachingProvider({ simulateDelayMs: 0 });

export interface RequestTeachingOptions {
  /** Enable automatic offline fallback to local mock provider if network/backend fails */
  fallbackToLocalMock?: boolean;
  /** Optional AbortSignal to cancel in-flight request */
  signal?: AbortSignal;
  /** Client-side request timeout in milliseconds (default: 250000 to exceed backend 240s stream window) */
  timeoutMs?: number;
  /** Number of automatic retries on transient network/5xx errors (default: 1) */
  retries?: number;
}

function isTransientFetchError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "AbortError") return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("econnrefused") ||
    msg.includes("econnreset")
  );
}

/**
 * Dispatches a teaching explanation request to the backend service
 * with timeout protection, transient retry, and response validation.
 */
export async function requestTeachingExplanation(
  request: TeachingRequest,
  options?: RequestTeachingOptions,
): Promise<TeachingResponse> {
  const timeoutMs = options?.timeoutMs ?? 250000;
  const maxRetries = options?.retries ?? 1;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options?.signal?.aborted) {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      throw abortErr;
    }

    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener("abort", onExternalAbort, { once: true });
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (request.requestId) {
        headers["X-Request-Id"] = request.requestId;
      }
      if (request.generationId) {
        headers["X-Generation-Id"] = request.generationId;
      } else if (request.requestId) {
        headers["X-Generation-Id"] = request.requestId;
      }

      const response = await fetch(TEACHING_API_ENDPOINT, {
        method: "POST",
        headers,
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = `AI teaching service returned status ${response.status} (${response.statusText})`;
        let errorCode: string | undefined;
        let errorDetails: unknown | undefined;

        try {
          const errorData = (await response.json()) as TeachingErrorResponse;
          if (errorData.error) {
            errorMessage = errorData.error;
          }
          if (errorData.code) {
            errorCode = errorData.code;
          }
          if (errorData.details) {
            errorDetails = errorData.details;
          }
        } catch {
          // Body was not JSON, retain HTTP status message
        }

        const isRetryableStatus =
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504;

        if (isRetryableStatus && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }

        throw new TeachingServiceError(errorMessage, {
          statusCode: response.status,
          code: errorCode,
          details: errorDetails,
        });
      }

      const data = (await response.json()) as TeachingResponse;
      if (!data || typeof data !== "object") {
        throw new TeachingServiceError("AI service returned an empty or invalid response.", {
          statusCode: 502,
          code: "INVALID_RESPONSE",
        });
      }
      return data;
    } catch (error: unknown) {
      if (timedOut) {
        throw new TeachingServiceError(
          "AI generation timed out waiting for a response. Please try again.",
          { statusCode: 408, code: "TIMEOUT" },
        );
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw error;
      }

      if (isTransientFetchError(error) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }

      if (options?.fallbackToLocalMock) {
        // eslint-disable-next-line no-console
        console.warn(
          "[ai-service] Backend call failed, using local mock fallback:",
          error,
        );
        return localFallbackProvider.generateTeachingResponse(request);
      }

      if (error instanceof TeachingServiceError) {
        throw error;
      }

      const rawMsg = error instanceof Error ? error.message : String(error);
      const friendly =
        rawMsg.toLowerCase().includes("failed to fetch")
          ? "Unable to reach the AI teaching service. Please check your connection and try Retry."
          : rawMsg || "Failed to connect to AI teaching service.";
      throw new TeachingServiceError(friendly, {
        statusCode: 503,
        code: "NETWORK_ERROR",
      });
    } finally {
      clearTimeout(timeoutId);
      options?.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  throw new TeachingServiceError(
    "Unable to reach the AI teaching service. Please try Retry.",
    { statusCode: 503, code: "NETWORK_ERROR" },
  );
}

/**
 * Convenience helper that generates mock teaching responses directly.
 * Useful for tests and offline demonstrations.
 */
export async function getMockTeachingResponse(
  prompt: string,
): Promise<TeachingResponse> {
  return localFallbackProvider.generateTeachingResponse({ prompt });
}

export function createClientProgressiveExecutor(
  baseOptions?: RequestTeachingOptions,
) {
  return async (
    req: TeachingRequest & { timeoutMs?: number },
    execOptions?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<TeachingResponse> => {
    return requestTeachingExplanation(req, {
      ...baseOptions,
      signal: execOptions?.signal ?? baseOptions?.signal,
      timeoutMs: execOptions?.timeoutMs ?? req.timeoutMs ?? baseOptions?.timeoutMs,
      retries: req.requestType && req.requestType !== "full" ? 0 : baseOptions?.retries,
    });
  };
}
