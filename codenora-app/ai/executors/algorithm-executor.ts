/**
 * Cognora Deterministic Algorithm Executor Layer
 *
 * Formalizes the boundary where:
 * GLM-5.3 = TEACHER / PLANNER
 * Cognora code = AUTHORITATIVE EXECUTOR / CORRECTNESS ENGINE
 *
 * Fundamental teaching unit:
 * STATE A -> OPERATION -> EXECUTOR -> INVARIANT VALIDATION -> VERIFIED STATE B -> TEACHING MOMENT -> VISUAL STATE
 */

import type { NormalizedUserIntent } from "../intelligence/user-intent-normalizer";
import type {
  Entity,
  Relationship,
  SemanticState,
} from "../semantic-world";

export interface InvariantCheckResult {
  name: string;
  passed: boolean;
  message?: string;
  details?: Record<string, any>;
}

export interface InvariantValidationResult {
  valid: boolean;
  checks: InvariantCheckResult[];
  errors: string[];
}

export interface ExecutionResult {
  nextState: SemanticState;
  operation: any;
  affectedEntities: string[];
  affectedRelationships: string[];
  derivedValues?: Record<string, any>;
  invariantChecks?: InvariantCheckResult[];
  whatChanged: string;
  why?: string;
  explanation?: string;
  calculations?: string;
  insight?: string;
  codeContext?: {
    language: string;
    code: string;
    highlightLines?: number[];
  };
  valid: boolean;
  errors?: string[];
}

export interface AlgorithmExecutor {
  readonly id: string;
  readonly supportedConcepts: string[];
  canExecute(intent: NormalizedUserIntent): boolean;
  initialize(intent: NormalizedUserIntent): SemanticState;
  execute(
    state: SemanticState,
    operation: any,
    context?: {
      intent?: NormalizedUserIntent;
      stepNumber?: number;
      aiNarrative?: {
        title?: string;
        explanation?: string;
        calculations?: string;
        insight?: string;
      };
    },
  ): ExecutionResult;
  validate(state: SemanticState): InvariantValidationResult;
}

export class AlgorithmValidationError extends Error {
  public readonly code = "ALGORITHM_VALIDATION_ERROR";
  public readonly details: Record<string, any>;

  constructor(message: string, details: Record<string, any> = {}) {
    super(`Algorithm invariant validation failed: ${message}`);
    this.name = "AlgorithmValidationError";
    this.details = details;
  }
}

/**
 * Global Registry of Deterministic Algorithm Executors
 */
export class AlgorithmExecutorRegistry {
  private static executors: Map<string, AlgorithmExecutor> = new Map();

  public static register(executor: AlgorithmExecutor): void {
    this.executors.set(executor.id, executor);
    for (const concept of executor.supportedConcepts) {
      this.executors.set(`concept:${concept}`, executor);
    }
  }

  public static findExecutor(
    intent: NormalizedUserIntent,
  ): AlgorithmExecutor | undefined {
    // 1. Exact concept match
    const byConcept = this.executors.get(`concept:${intent.concept}`);
    if (byConcept && byConcept.canExecute(intent)) {
      return byConcept;
    }

    // 2. Iterate all registered executors
    for (const executor of new Set(this.executors.values())) {
      if (executor.canExecute(intent)) {
        return executor;
      }
    }

    return undefined;
  }

  public static getAllExecutors(): AlgorithmExecutor[] {
    return Array.from(new Set(this.executors.values()));
  }

  public static clear(): void {
    this.executors.clear();
  }
}
