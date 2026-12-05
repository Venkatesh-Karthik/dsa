import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "node:events";
import { DeterministicAlgorithmEngine } from "../ai/backend/deterministic-engine";
import { validateTeachingResponse } from "../ai/backend/dsl-validator";
import { compileAndValidateVisualLesson } from "../ai/transformation-timeline";
import { handleTeachingRequest } from "../ai/backend/server-handler";

function createMockHttpPair(bodyObj: unknown) {
  const req = new EventEmitter() as any;
  req.method = "POST";
  req.headers = { "content-type": "application/json" };
  req.socket = { setTimeout: vi.fn() };

  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    headersSent: false,
    body: "",
    setHeader(k: string, v: string) {
      this.headers[k.toLowerCase()] = v;
    },
    end(chunk: string) {
      this.body = chunk;
      this.headersSent = true;
    },
  };

  setTimeout(() => {
    req.emit("data", JSON.stringify(bodyObj));
    req.emit("end");
  }, 0);

  return { req, res };
}

describe("Deterministic Algorithm Engine & Pipeline Upgrade", () => {
  it("executes the 20-node AVL insertion sequence accurately without LLM timeout", () => {
    const prompt =
      "40, 20, 60, 10, 30, 50, 70, 5, 15, 25, 35, 45, 55, 65, 75, 1, 8, 12, 18, 27. Visualize every insertion step, show the tree after each insertion, calculate balance factors for affected nodes, identify every imbalance, and demonstrate all required rotations with clear before-and-after states.";

    const t0 = performance.now();
    const res = DeterministicAlgorithmEngine.tryExecute({
      prompt,
      requestId: "req-avl-20",
      generationId: "gen-avl-20",
    });
    const elapsedMs = performance.now() - t0;

    expect(res).not.toBeNull();
    expect(elapsedMs).toBeLessThan(500);
    expect(res!.topic).toBe("AVL Tree (20 Insertions)");
    expect(res!.visualLesson).toBeDefined();

    const dslCheck = validateTeachingResponse(res!);
    expect(dslCheck.valid).toBe(true);

    const { timeline, validation } = compileAndValidateVisualLesson(
      res!.visualLesson!,
    );
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThanOrEqual(20);

    // Final tree contains all 20 unique nodes
    const lastState = timeline.states[timeline.states.length - 1];
    const treeNodes = Array.from(lastState.graph.entities.values()).filter(
      (e) => e.primitiveType === "TreeNode",
    );
    expect(treeNodes).toHaveLength(20);

    // Final step includes complexity summary
    const lastMeta = timeline.meta[timeline.meta.length - 1];
    expect(lastMeta?.calculations).toContain("O(n log n)");
  });

  it("executes Bubble Sort, Selection Sort, Insertion Sort, Binary Search, and BST deterministically", () => {
    const prompts = [
      { p: "Bubble sort [9, 4, 7, 2, 1]", expectedTopic: "Bubble Sort" },
      { p: "Selection sort [64, 25, 12, 22, 11]", expectedTopic: "Selection Sort" },
      { p: "Insertion sort [12, 11, 13, 5, 6]", expectedTopic: "Insertion Sort" },
      { p: "Binary search [10, 20, 30, 40, 50, 60, 70] target 50", expectedTopic: "Binary Search" },
      { p: "BST insert 50, 30, 70, 20, 40", expectedTopic: "Binary Search Tree (5 Insertions)" },
    ];

    for (const { p, expectedTopic } of prompts) {
      const res = DeterministicAlgorithmEngine.tryExecute({ prompt: p });
      expect(res).not.toBeNull();
      expect(res!.topic).toBe(expectedTopic);
      expect(validateTeachingResponse(res!).valid).toBe(true);
      const { validation } = compileAndValidateVisualLesson(res!.visualLesson!);
      expect(validation.valid).toBe(true);
    }
  });

  it("defers non-deterministic conceptual/systems prompts to the LLM provider", () => {
    const conceptual = DeterministicAlgorithmEngine.tryExecute({
      prompt: "Explain TCP 3-way handshake and congestion control",
    });
    expect(conceptual).toBeNull();
  });

  it("serves 20-node AVL via handleTeachingRequest HTTP handler with status 200", async () => {
    const { req, res } = createMockHttpPair({
      prompt:
        "AVL tree insertions: 40, 20, 60, 10, 30, 50, 70, 5, 15, 25, 35, 45, 55, 65, 75, 1, 8, 12, 18, 27",
      requestId: "http-avl-20",
    });

    await handleTeachingRequest(req, res);
    expect(res.statusCode).toBe(200);
    const parsed = JSON.parse(res.body);
    expect(parsed.topic).toBe("AVL Tree (20 Insertions)");
    expect(parsed.visualLesson.transformations.length).toBeGreaterThanOrEqual(19);
  });
});
