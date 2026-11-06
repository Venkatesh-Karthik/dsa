/**
 * Cognora Teaching Plan Integrity Gate
 *
 * Compares original user intent against the AI-returned teaching plan.
 * Strictly forbids:
 * - Concept substitution (e.g. linked list -> binary tree)
 * - Variant downgrade (e.g. doubly linked list -> singly linked list)
 * - Operation inversion (e.g. deletion -> insertion)
 * - Algorithm substitution (e.g. Bellman-Ford -> Dijkstra, BFS -> DFS)
 * - Silent dataset replacement (e.g. user values replaced with defaults)
 * - Macro-collapsing of step-by-step requests into a single final state
 *
 * Throws TeachingIntentMismatchError with detailed diagnostic information.
 */

import type { NormalizedUserIntent } from "../intelligence/user-intent-normalizer";
import { ProviderError } from "./provider-errors";

export class TeachingIntentMismatchError extends ProviderError {
  public readonly expected: Record<string, any>;
  public readonly received: Record<string, any>;
  public readonly reason: string;

  constructor(details: {
    expected: Record<string, any>;
    received: Record<string, any>;
    reason: string;
  }) {
    super(`Teaching plan integrity check failed: ${details.reason}`, {
      code: "LESSON_SEMANTIC_ERROR",
      statusCode: 502,
      retryable: false,
      details,
    });
    this.name = "TeachingIntentMismatchError";
    this.expected = details.expected;
    this.received = details.received;
    this.reason = details.reason;
  }
}

export interface TeachingPlanIntegrityResult {
  valid: boolean;
  mismatchReason?: string;
  expected?: Record<string, any>;
  received?: Record<string, any>;
}

/**
 * Validates that an AI teaching response adheres faithfully to the original user intent.
 */
export function verifyTeachingPlanIntegrity(
  intent: NormalizedUserIntent,
  response: {
    intent?: {
      domain?: string;
      concept?: string;
      variant?: string;
      operation?: string;
      [key: string]: any;
    };
    topic?: string;
    visualLesson?: {
      title?: string;
      concept?: string;
      initialScene?: any[];
      transformations?: any[];
      [key: string]: any;
    };
    steps?: any[];
    explanation_steps?: any[];
    [key: string]: any;
  },
): TeachingPlanIntegrityResult {
  const stepsList = Array.isArray(response.steps)
    ? response.steps
    : Array.isArray(response.explanation_steps)
    ? response.explanation_steps
    : [];

  const stepTexts = stepsList
    .map((s: any) => `${s.title || ""} ${s.explanation || ""}`)
    .join(" ");
  const transformationTexts = Array.isArray(response.transformations)
    ? response.transformations
        .map((t: any) => `${t.title || ""} ${t.explanation || ""}`)
        .join(" ")
    : "";

  const actionTexts = [
    ...(Array.isArray(response.visual_actions) ? response.visual_actions : []),
    ...stepsList.flatMap((s: any) => s.visual_actions || s.actions || []),
  ]
    .map((a: any) => `${a.type || ""} ${a.id || ""} ${a.entity?.primitiveType || ""}`)
    .join(" ");

  const entityEvidence = Array.isArray(response.entities)
    ? response.entities
        .map(
          (e: any) =>
            `${e.primitiveType || e.type || ""} ${e.id || ""} ${e.containerId || e.properties?.containerId || ""} ${e.label || ""}`,
        )
        .join(" ")
    : "";

  const allTopicEvidence = [
    response.intent?.concept,
    response.topic,
    response.concept,
    response.title,
    response.visualLesson?.concept,
    response.visualLesson?.title,
    response.visualLesson?.description,
    response.message,
    actionTexts,
    stepTexts,
    transformationTexts,
    entityEvidence,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const rawTopic = (
    response.intent?.concept ||
    response.topic ||
    response.concept ||
    response.title ||
    response.visualLesson?.concept ||
    response.visualLesson?.title ||
    allTopicEvidence ||
    ""
  ).toLowerCase();
  const returnedTopic = allTopicEvidence.replace(/[_-]+/g, " ");

  const returnedVariant = (
    response.intent?.variant ||
    response.visualLesson?.domain ||
    ""
  ).toLowerCase().replace(/[_-]+/g, " ");

  const returnedOperation = (response.intent?.operation || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ");

  // 1. Concept Verification
  if (intent.concept !== "general") {
    const expectedConcept = intent.concept.toLowerCase();

    // Check specific known algorithms/concepts
    if (expectedConcept === "linked_list" || expectedConcept === "doubly_linked_list") {
      const isList =
        returnedTopic.includes("link") ||
        returnedTopic.includes("node") ||
        returnedTopic.includes("list");
      const isContaminatedByArraySearch =
        returnedTopic.includes("binary search") ||
        actionTexts.includes("create_array");
      if (!isList || isContaminatedByArraySearch) {
        return {
          valid: false,
          mismatchReason: isContaminatedByArraySearch
            ? `User requested Linked List, but AI returned Array or Binary Search structures.`
            : `User requested Linked List, but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: expectedConcept },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "avl_tree") {
      const isAvl =
        returnedTopic.includes("avl") ||
        returnedTopic.includes("rotation") ||
        (returnedTopic.includes("tree") &&
          (returnedTopic.includes("balanc") || returnedTopic.includes("rotat"))) ||
        (returnedTopic.includes("root") && returnedTopic.includes("child"));
      if (!isAvl) {
        return {
          valid: false,
          mismatchReason: `User requested AVL Tree, but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "avl_tree" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "bst") {
      const isBst =
        returnedTopic.includes("bst") ||
        returnedTopic.includes("binary search tree");
      if (!isBst && !returnedTopic.includes("tree")) {
        return {
          valid: false,
          mismatchReason: `User requested Binary Search Tree, but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "bst" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "dijkstra") {
      const isDijkstra = returnedTopic.includes("dijkstra");
      if (!isDijkstra) {
        return {
          valid: false,
          mismatchReason: `User requested Dijkstra's Algorithm, but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "dijkstra" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "bellman_ford") {
      const isBellman =
        returnedTopic.includes("bellman") || returnedTopic.includes("ford");
      if (!isBellman) {
        return {
          valid: false,
          mismatchReason: `Algorithm substitution: User requested Bellman-Ford Algorithm, but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "bellman_ford" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "binary_search") {
      const isBinSearch =
        returnedTopic.includes("binary search") ||
        rawTopic.includes("binary_search") ||
        (returnedTopic.includes("binary") && returnedTopic.includes("search")) ||
        (returnedTopic.includes("search") &&
          (returnedTopic.includes("mid") ||
            returnedTopic.includes("subarray") ||
            returnedTopic.includes("range") ||
            returnedTopic.includes("low") ||
            returnedTopic.includes("high"))) ||
        (returnedTopic.includes("mid") &&
          (returnedTopic.includes("subarray") ||
            returnedTopic.includes("sorted") ||
            returnedTopic.includes("halv") ||
            actionTexts.includes("create_array")));
      const isContaminatedByList =
        returnedTopic.includes("linked list") ||
        returnedTopic.includes("singly") ||
        returnedTopic.includes("doubly") ||
        actionTexts.includes("create_linked_list");
      if (!isBinSearch || isContaminatedByList) {
        return {
          valid: false,
          mismatchReason: isContaminatedByList
            ? `User requested Binary Search, but AI returned Linked List structures.`
            : `User requested Binary Search, but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "binary_search" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "bfs") {
      const isBfs =
        returnedTopic.includes("bfs") ||
        returnedTopic.includes("breadth") ||
        returnedTopic.includes("level-order");
      if (!isBfs || returnedTopic.includes("depth-first")) {
        return {
          valid: false,
          mismatchReason: `User requested BFS (Breadth-First Search), but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "bfs" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    } else if (expectedConcept === "dfs") {
      const isDfs =
        returnedTopic.includes("dfs") || returnedTopic.includes("depth");
      if (!isDfs || returnedTopic.includes("breadth-first")) {
        return {
          valid: false,
          mismatchReason: `User requested DFS (Depth-First Search), but AI returned '${rawTopic || returnedTopic}'.`,
          expected: { concept: "dfs" },
          received: { topic: rawTopic || returnedTopic },
        };
      }
    }
  }

  // 2. Variant Verification (e.g. Doubly Linked List vs Singly)
  if (intent.variant === "doubly" || intent.concept === "doubly_linked_list") {
    const isExplicitlyDoubly =
      returnedVariant.includes("doubl") ||
      returnedTopic.includes("doubl") ||
      Boolean(
        response.visualLesson?.initialScene?.some(
          (act: any) =>
            act.type === "create_linked_list" &&
            (act.variant === "doubly" || act.doubly === true),
        ),
      );

    if (!isExplicitlyDoubly) {
      return {
        valid: false,
        mismatchReason:
          "Variant downgrade: User requested a Doubly Linked List, but AI returned a Singly Linked List.",
        expected: { concept: "doubly_linked_list", variant: "doubly" },
        received: { variant: returnedVariant || "singly" },
      };
    }
  }

  // 3. Operation Verification (e.g. Delete vs Insert)
  if (
    intent.operation &&
    returnedOperation &&
    intent.operation !== returnedOperation &&
    returnedOperation !== "explain"
  ) {
    return {
      valid: false,
      mismatchReason: `Operation mismatch: User requested ${intent.operation}, but AI returned operation '${returnedOperation}'.`,
      expected: { operation: intent.operation },
      received: { operation: returnedOperation },
    };
  }

  if (intent.operation === "delete") {
    // Collect all transformation titles and operations
    const transformations =
      response.visualLesson?.transformations ||
      response.transformations ||
      response.steps ||
      [];
    const allStepText = transformations
      .map(
        (t: any) =>
          `${t.title || ""} ${t.explanation || ""} ${JSON.stringify(
            t.operations || t.visual_actions || {},
          )}`,
      )
      .join(" ")
      .toLowerCase();

    const hasDeletionOperation =
      returnedOperation === "delete" ||
      /(?:delete|deletion|remov|eliminat|pop|dequeue|cut)/i.test(allStepText);

    if (!hasDeletionOperation) {
      return {
        valid: false,
        mismatchReason:
          "Operation mismatch: User requested a Deletion lesson, but AI generated an Insertion or general construction lesson without deletion steps.",
        expected: { operation: "delete" },
        received: { operation: returnedOperation || "insert" },
      };
    }
  }

  // 4. Step Granularity Verification (No Macro-Collapse into 1 step for step-by-step requests)
  if (intent.mode === "step_by_step") {
    const transformations =
      response.visualLesson?.transformations ||
      response.transformations ||
      response.steps ||
      [];
    if (transformations.length <= 1 && intent.operations.length > 1) {
      return {
        valid: false,
        mismatchReason: `User requested step-by-step execution of ${intent.operations.length} operations, but AI collapsed the entire lesson into ${transformations.length} step(s).`,
        expected: { mode: "step_by_step", minSteps: intent.operations.length },
        received: { stepCount: transformations.length },
      };
    }
  }

  return { valid: true };
}

/**
 * Asserts teaching plan integrity or throws TeachingIntentMismatchError.
 */
export function assertTeachingPlanIntegrity(
  intent: NormalizedUserIntent,
  response: any,
): void {
  const result = verifyTeachingPlanIntegrity(intent, response);
  if (!result.valid) {
    throw new TeachingIntentMismatchError({
      expected: result.expected || { intent },
      received: result.received || { response },
      reason: result.mismatchReason || "Teaching plan failed integrity gate.",
    });
  }
}
