import { describe, it, expect, vi, afterEach } from "vitest";
import {
  NvidiaGLMProvider,
  NVIDIA_DEFAULT_MAX_TOKENS,
  NVIDIA_REQUEST_TIMEOUT_MS,
  NVIDIA_STREAM_IDLE_TIMEOUT_MS,
  resolveMaxOutputTokensForModel,
} from "../ai/backend/nvidia-provider";
import { MockTeachingProvider } from "../ai/backend/mock-provider";
import { validateTeachingResponse } from "../ai/backend/dsl-validator";
import { compileAndValidateVisualLesson } from "../ai/transformation-timeline";
import { requestTeachingExplanation } from "../ai/ai-service";
import { TeachingServiceError } from "../ai/teaching-contract";

describe("AI Timeout, 64K Token Capacity & 13-Node AVL Insertion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("configures 64,000 max tokens for supported models and caps smaller models safely", () => {
    expect(NVIDIA_DEFAULT_MAX_TOKENS).toBe(64000);
    expect(NVIDIA_REQUEST_TIMEOUT_MS).toBe(240000);
    expect(NVIDIA_STREAM_IDLE_TIMEOUT_MS).toBe(90000);

    expect(
      resolveMaxOutputTokensForModel("nvidia/nemotron-3-ultra-550b-a55b", 64000),
    ).toBe(64000);
    expect(resolveMaxOutputTokensForModel("some-small-model", 64000)).toBe(
      16384,
    );

    const provider = new NvidiaGLMProvider({
      apiKey: "test-key",
      model: "nvidia/nemotron-3-ultra-550b-a55b",
      maxTokens: 64000,
    });
    expect(provider.getMaxTokens()).toBe(64000);
  });

  it("generates and validates a complete 13-node AVL insertion visualization", async () => {
    const provider = new MockTeachingProvider({ simulateDelayMs: 0 });
    const prompt =
      "Visualize AVL tree with 13 insertions: 50, 25, 75, 10, 30, 60, 80, 5, 15, 27, 55, 1, 20";

    const response = await provider.generateTeachingResponse({
      prompt,
      requestId: "req-avl-13",
    });

    expect(response.topic).toContain("13 Insertions");
    expect(response.visualLesson).toBeDefined();

    const dslValidation = validateTeachingResponse(response);
    expect(dslValidation.valid).toBe(true);

    const { timeline, validation } = compileAndValidateVisualLesson(
      response.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThanOrEqual(13);

    // Final tree state contains all 13 nodes
    const lastState = timeline.states[timeline.states.length - 1];
    const treeNodes = Array.from(lastState.graph.entities.values()).filter(
      (e) => e.primitiveType === "TreeNode",
    );
    expect(treeNodes).toHaveLength(13);
  });

  it("does not duplicate-retry client timeouts and surfaces clear TIMEOUT error", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      });

    await expect(
      requestTeachingExplanation(
        { prompt: "AVL 13 insertions", requestId: "req-timeout-1" },
        { timeoutMs: 25, retries: 2 },
      ),
    ).rejects.toMatchObject({
      name: "TeachingServiceError",
      code: "TIMEOUT",
    });

    // Timeout must not automatically re-fire multiple slow requests
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("streams SSE completion from NvidiaGLMProvider with max_tokens=64000", async () => {
    const lessonPayload = JSON.stringify({
      topic: "AVL Tree",
      message: "AVL insertion complete.",
      explanation_steps: ["Insert 10", "Insert 20"],
      visualLesson: {
        id: "avl-stream-test",
        title: "AVL Tree",
        initialScene: [
          {
            type: "create_tree",
            id: "avl-tree",
            root: "n10",
            nodes: [{ id: "n10", value: 10 }],
          },
        ],
        transformations: [
          {
            id: "step-1",
            title: "Insert 20",
            explanation: "Inserted 20 as right child of 10.",
            operations: [
              {
                type: "create_tree",
                id: "avl-tree",
                root: "n10",
                nodes: [
                  { id: "n10", value: 10, right: "n20" },
                  { id: "n20", value: 20 },
                ],
              },
            ],
          },
        ],
      },
    });

    const sseBody = [
      `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: "Planning AVL..." } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: lessonPayload } }] })}\n\n`,
      `data: [DONE]\n\n`,
    ].join("");

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(sseBody));
        controller.close();
      },
    });

    const fetchSpy = vi.fn().mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const provider = new NvidiaGLMProvider({
      apiKey: "test-key",
      model: "nvidia/nemotron-3-ultra-550b-a55b",
      maxTokens: 64000,
      stream: true,
      fetchFn: fetchSpy as unknown as typeof fetch,
    });

    const result = await provider.generateTeachingResponse({
      prompt: "Explain AVL tree insertion 20",
      requestId: "req-stream-1",
    });

    expect(result.topic).toBe("AVL Tree");
    const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body as string);
    expect(sentBody.max_tokens).toBe(64000);
    expect(sentBody.stream).toBe(true);
  });
});
