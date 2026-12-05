import { describe, it, expect, vi, afterEach } from "vitest";
import { MockTeachingProvider } from "../ai/backend/mock-provider";
import { compileAndValidateVisualLesson } from "../ai/transformation-timeline";
import { BubbleSortExecutor } from "../ai/executors/dsa-executors";
import { normalizeUserIntent } from "../ai/intelligence/user-intent-normalizer";
import { SmartZeroWorldModel } from "../ai/intelligence/smart-zero-world-model";
import { requestTeachingExplanation } from "../ai/ai-service";
import { detectUserIntent } from "../ai/intent-router";

describe("AI Isolation, Reliability & Bubble Sort Visualization Regression", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("isolates sequential Binary Search -> Bubble Sort requests without state contamination", async () => {
    const provider = new MockTeachingProvider({ simulateDelayMs: 0 });
    const world = new SmartZeroWorldModel();

    // 1. Binary Search request
    const bsIntent = detectUserIntent("Explain binary search step by step");
    expect(bsIntent.intent).toBe("visual_teaching");
    const bsRes = await provider.generateTeachingResponse({
      prompt: "Explain binary search step by step",
      requestId: "req-bs-1",
    });
    expect(bsRes.topic).toBe("Binary Search");

    // 2. Bubble Sort request — must NOT be classified as follow_up or leak Binary Search
    const bubbleIntent = detectUserIntent("Explain bubble sort step by step");
    expect(bubbleIntent.intent).toBe("visual_teaching");

    world.reset();
    expect(world.getState().currentMoment).toBeNull();
    expect(world.getState().lesson).toBeNull();

    const bubbleRes = await provider.generateTeachingResponse({
      prompt: "Explain bubble sort step by step",
      requestId: "req-bubble-2",
    });

    expect(bubbleRes.topic).toBe("Bubble Sort");
    expect(bubbleRes.message).not.toContain("Old vs New State Comparison");
    expect(bubbleRes.message).not.toContain("Binary Search");
    expect(bubbleRes.visualLesson).toBeDefined();

    // Compile and verify every step from first to last
    const { timeline, validation } = compileAndValidateVisualLesson(bubbleRes.visualLesson!);
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThan(5);

    const firstArrayValues = Array.from(timeline.states[0].graph.entities.values())
      .filter((e) => /^arr-\d+$/.test(e.id))
      .map((e) => e.value);
    expect(firstArrayValues).toEqual([5, 3, 8, 4, 2]);

    const lastState = timeline.states[timeline.states.length - 1];
    const finalArrayValues = Array.from(lastState.graph.entities.values())
      .filter((e) => /^arr-\d+$/.test(e.id))
      .map((e) => e.value);
    expect(finalArrayValues).toEqual([2, 3, 4, 5, 8]);

    // Complexity appears at final stage
    const lastMeta = timeline.meta[timeline.meta.length - 1];
    expect(lastMeta?.calculations || "").toContain("O(n²)");
  });

  it("BubbleSortExecutor only swaps on swap ops and highlights without mutating on compare ops", () => {
    const executor = new BubbleSortExecutor();
    const intent = normalizeUserIntent("bubble sort [5, 3, 8]");
    const initial = executor.initialize({
      ...intent,
      concept: "bubble_sort",
      initialValues: [5, 3, 8],
    });

    const compareRes = executor.execute(initial, { type: "compare", first: 0, second: 1 });
    expect(compareRes.nextState.entities.get("arr-0")?.value).toBe(5);
    expect(compareRes.nextState.entities.get("arr-1")?.value).toBe(3);
    expect(compareRes.nextState.entities.get("arr-0")?.properties?.highlight).toBe("warning");

    const swapRes = executor.execute(compareRes.nextState, { type: "swap", first: 0, second: 1 });
    expect(swapRes.nextState.entities.get("arr-0")?.value).toBe(3);
    expect(swapRes.nextState.entities.get("arr-1")?.value).toBe(5);
    expect(swapRes.nextState.entities.get("arr-0")?.properties?.highlight).toBe("accent");
  });

  it("retries transient 'Failed to fetch' errors in ai-service before succeeding", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          topic: "Bubble Sort",
          message: "Bubble Sort explanation",
          visual_actions: [],
        }),
      } as Response);

    const res = await requestTeachingExplanation(
      { prompt: "Bubble Sort", requestId: "req-retry-1" },
      { retries: 1, timeoutMs: 5000 },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.topic).toBe("Bubble Sort");
  });
});
