import { describe, it, expect, beforeEach, vi } from "vitest";

import {
  ProgressiveGenerationOrchestrator,
  loadGenerationSession,
} from "../ai/progressive";
import { ProviderTimeoutError } from "../ai/backend/provider-errors";
import type { TeachingResponse, VisualAction } from "../ai/teaching-contract";
import type { ProgressiveProviderExecutor } from "../ai/progressive/types";

describe("Progressive Generation Large-Prompt Stress Suite (Levels 1–6)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  const makeExecutor = (options?: { failOnceUnitIdx?: number }): ProgressiveProviderExecutor => {
    let unitCalls = 0;
    return vi.fn(async (req) => {
      if (req.requestType === "blueprint") {
        // Parse numbered sections from prompt or generate proportional sections
        const lines = req.prompt
          .split("\n")
          .filter((l: string) => /^\d+\./.test(l.trim()));
        const count = Math.max(2, Math.min(8, lines.length || 4));
        const sections = Array.from({ length: count }, (_, idx) => ({
          id: `sec-${idx + 1}`,
          title: `Section ${idx + 1}`,
          description: `Generated unit ${idx + 1}`,
          dependsOn: idx > 0 ? [`sec-${idx}`] : [],
          visualTypes:
            idx % 4 === 1
              ? ["table"]
              : idx % 4 === 2
                ? ["chart"]
                : idx % 4 === 3
                  ? ["timeline"]
                  : ["diagram"],
          estimatedWorkload: "medium",
        }));
        return {
          topic: "Stress Lesson",
          message: "Blueprint created",
          visual_actions: [],
          blueprint: {
            id: "bp-stress",
            title: "Stress Test Lesson",
            sections,
          },
        } as unknown as TeachingResponse;
      }

      unitCalls++;
      if (options?.failOnceUnitIdx && unitCalls === options.failOnceUnitIdx) {
        throw new ProviderTimeoutError(5000, "mock-stress");
      }

      const uid = req.unitId || `unit-${unitCalls}`;
      return {
        topic: uid,
        message: `Completed ${uid}`,
        visual_actions: [{ type: "create_box", id: `${uid}-node`, label: uid }] as VisualAction[],
        visualLesson: {
          id: `lesson-${uid}`,
          title: uid,
          concept: uid,
          initialScene: [{ type: "create_box", id: `${uid}-node`, label: uid }] as VisualAction[],
          transformations: [
            {
              id: `${uid}-t1`,
              title: `Step ${uid}`,
              explanation: `Transition for ${uid}`,
              operations: [{ type: "highlight" as const, target: `${uid}-node`, color: "success" as const }],
            },
          ],
        },
      };
    });
  };

  it("Level 1–2: Small & focused prompts execute with minimal request count", async () => {
    const exec1 = makeExecutor();
    const res1 = await new ProgressiveGenerationOrchestrator(exec1, {
      storageWindow: window,
    }).run({ prompt: "Explain Queue FIFO" });

    expect(res1.success).toBe(true);
    expect(res1.session.workload.classification).toBe("SMALL");
    expect(res1.session.metrics.requestCount).toBe(1);

    const exec2 = makeExecutor();
    const res2 = await new ProgressiveGenerationOrchestrator(exec2, {
      storageWindow: window,
    }).run({ prompt: "Explain Stack push and pop with a diagram and trace steps" });
    expect(res2.success).toBe(true);
    expect(res2.session.metrics.requestCount).toBeLessThanOrEqual(3);
  });

  it("Level 3–4: Multi-visual prompts use staged planning and bounded unit contexts", async () => {
    const prompt = [
      "Teach Graph BFS and DFS:",
      "1. Graph diagram with nodes A-E",
      "2. Comparison table of BFS vs DFS time/space",
      "3. Bar chart comparing visited count",
      "4. Queue timeline steps",
    ].join("\n");

    const exec = makeExecutor();
    const res = await new ProgressiveGenerationOrchestrator(exec, {
      storageWindow: window,
    }).run({ prompt });

    expect(res.success).toBe(true);
    expect(["MEDIUM", "LARGE", "VERY_LARGE"]).toContain(
      res.session.workload.classification,
    );
    expect(res.session.metrics.requestCount).toBeGreaterThan(1);
    expect(res.response?.visualLesson?.initialScene.length).toBeGreaterThanOrEqual(2);
    expect(
      res.session.metrics.stages.every(
        (s) => s.isExactTokens === false && typeof s.durationMs === "number",
      ),
    ).toBe(true);
  });

  it("Level 5–6: Very large chapter-level prompt succeeds across incremental units and recovers from mid-generation timeout", async () => {
    const hugePrompt = [
      "Design a complete university chapter on Distributed Consensus & Operating Systems:",
      "1. Raft Leader Election state diagram and node roles",
      "2. Log Replication flowchart with term numbers and commit index",
      "3. Comparison table: Paxos vs Raft vs Zab",
      "4. Throughput and latency bar chart under partition scenarios",
      "5. Timeline of failover recovery milestones",
      "6. Physics energy/circuit analogy diagram and biological feedback loop comparison",
      "7. Truth table of quorum intersection invariants",
      "8. Final synthesis network linking all sections",
      "\nAdditional detailed requirements: ".repeat(35),
    ].join("\n");

    const execWithFault = makeExecutor({ failOnceUnitIdx: 3 });
    const res = await new ProgressiveGenerationOrchestrator(execWithFault, {
      storageWindow: window,
      retryPolicy: { maxUnitRetries: 2, baseBackoffMs: 1, maxBackoffMs: 5 },
    }).run({ prompt: hugePrompt });

    expect(res.success).toBe(true);
    expect(res.session.workload.classification).toBe("VERY_LARGE");
    expect(res.session.strategy).toBe("GRANULAR_RESUMABLE");
    expect(res.session.metrics.retryCount).toBe(1);
    expect(res.session.completedUnitIds.length).toBeGreaterThanOrEqual(4);
    expect(res.response?.visualLesson?.transformations.length).toBeGreaterThanOrEqual(4);
    expect(loadGenerationSession(window)).toBeNull();
  });
});
