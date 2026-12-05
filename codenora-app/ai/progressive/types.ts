import type {
  TeachingRequest,
  TeachingResponse,
  VisualAction,
} from "../teaching-contract";

export type WorkloadClassification =
  | "SMALL"
  | "MEDIUM"
  | "LARGE"
  | "VERY_LARGE";

export type GenerationStrategy =
  | "FAST_SINGLE"
  | "CONSOLIDATED_PLANNED"
  | "BLUEPRINT_STAGED"
  | "GRANULAR_RESUMABLE";

export type GenerationRequestType =
  | "full"
  | "blueprint"
  | "unit"
  | "correction"
  | "replan";

export type GenerationPhase =
  | "REQUEST_RECEIVED"
  | "ANALYZING"
  | "PLANNING"
  | "PLAN_VALIDATION"
  | "UNIT_QUEUED"
  | "UNIT_GENERATING"
  | "UNIT_VALIDATING"
  | "UNIT_COMMITTING"
  | "UNIT_COMPLETED"
  | "UNIT_RETRYING"
  | "UNIT_FAILED"
  | "FINAL_VALIDATION"
  | "FINALIZATION"
  | "COMPLETED"
  | "CANCELLED"
  | "PAUSED"
  | "RECOVERABLE_FAILURE"
  | "FATAL_FAILURE";

export type GenerationFailureCategory =
  | "PROVIDER_TIMEOUT"
  | "NETWORK_FAILURE"
  | "RATE_LIMIT"
  | "PROVIDER_UNAVAILABLE"
  | "INVALID_DSL"
  | "INVALID_BLUEPRINT"
  | "OUTPUT_TOO_LARGE"
  | "CONTEXT_TOO_LARGE"
  | "VALIDATION_FAILURE"
  | "DEPENDENCY_FAILURE"
  | "PARSING_FAILURE"
  | "CANCELLATION"
  | "UNKNOWN_FAILURE";

export interface WorkloadThresholds {
  smallMaxScore: number;
  mediumMaxScore: number;
  largeMaxScore: number;
  smallMaxPromptChars: number;
  mediumMaxPromptChars: number;
  largeMaxPromptChars: number;
}

export interface WorkloadAssessment {
  promptLength: number;
  estimatedTopics: number;
  estimatedConcepts: number;
  requestedSections: number;
  requestedVisualTypes: string[];
  explicitCounts: {
    diagrams: number;
    tables: number;
    charts: number;
    timelines: number;
    science: number;
    math: number;
  };
  dependencyComplexity: "low" | "medium" | "high";
  expectedOutputSizeClass: "compact" | "moderate" | "large" | "extensive";
  approximateInputTokens: number;
  isExactTokenCount: false;
  workloadScore: number;
  classification: WorkloadClassification;
  strategy: GenerationStrategy;
  reasons: string[];
}

export interface BlueprintSection {
  id: string;
  title: string;
  description: string;
  dependsOn: string[];
  visualTypes: string[];
  requiredElementTypes: string[];
  expectedContent: string[];
  sharedConcepts: string[];
  expectedTransitions: number;
  estimatedWorkload: "low" | "medium" | "high";
}

export interface BlueprintConnectorSpec {
  fromSectionId: string;
  toSectionId: string;
  label?: string;
}

export interface LessonBlueprint {
  id: string;
  title: string;
  objectives: string[];
  sections: BlueprintSection[];
  sharedReferences: string[];
  crossSectionConnectors: BlueprintConnectorSpec[];
  ordering: string[];
}

export interface BlueprintValidationResult {
  valid: boolean;
  repaired: boolean;
  blueprint: LessonBlueprint;
  errors: string[];
  warnings: string[];
}

export type UnitType =
  | "diagram"
  | "table"
  | "chart"
  | "timeline"
  | "science"
  | "math"
  | "comparison"
  | "overview"
  | "composite";

export interface GenerationUnit {
  id: string;
  sectionId: string;
  title: string;
  unitType: UnitType;
  scope: string;
  requiredOutput: string;
  dependencies: string[];
  relevantVisualSchemas: string[];
  expectedElements: string[];
  estimatedComplexity: "low" | "medium" | "high";
  maxRetries: number;
  validationRequirements: string[];
  order: number;
  splitDepth?: number;
}

export interface DependencyGraph {
  nodes: string[];
  edges: Array<{ from: string; to: string }>;
  topologicalOrder: string[];
  cyclesBroken: Array<{ from: string; to: string }>;
  warnings: string[];
}

export interface UnitGenerationContext {
  unitId: string;
  originalIntent: string;
  blueprintSummary: {
    title: string;
    sectionTitles: Array<{ id: string; title: string }>;
    sharedReferences: string[];
  };
  unit: GenerationUnit;
  dependencySummaries: Array<{
    unitId: string;
    title: string;
    exportedSemanticIds: string[];
  }>;
  relevantElementTypes: string[];
  relevantActionSchemas: string[];
  availableSemanticIds: string[];
  retryErrors: string[];
  manualOverrideHints: string[];
  strictMinimized: boolean;
  approximateContextChars: number;
  approximateContextTokens: number;
  isExactTokenCount: false;
  formattedPrompt: string;
}

export interface StagedUnitArtifact {
  unitId: string;
  topic?: string;
  message?: string;
  initialScene: VisualAction[];
  transformations: NonNullable<
    NonNullable<TeachingResponse["visualLesson"]>["transformations"]
  >;
  exportedSemanticIds: string[];
  committedAt: number;
}

export interface StagedLessonState {
  lessonId: string;
  title: string;
  concept: string;
  completedUnitIds: string[];
  unitArtifacts: Record<string, StagedUnitArtifact>;
  mergedInitialScene: VisualAction[];
  mergedTransformations: NonNullable<
    NonNullable<TeachingResponse["visualLesson"]>["transformations"]
  >;
  semanticIds: string[];
}

export interface FailedUnitRecord {
  unitId: string;
  title: string;
  category: GenerationFailureCategory;
  message: string;
  diagnostic: string;
  retryCount: number;
  recoverable: boolean;
  timestamp: number;
}

export interface WatchdogStageMetric {
  stage: string;
  unitId?: string;
  durationMs: number;
  provider?: string;
  approximateContextChars?: number;
  approximateOutputChars?: number;
  actualTokens?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  isExactTokens: boolean;
  retryCount?: number;
  failureCategory?: GenerationFailureCategory;
  validationPassed?: boolean;
  recoveryApplied?: boolean;
  timestamp: number;
}

export interface WatchdogMetrics {
  sessionId: string;
  workloadClassification: WorkloadClassification;
  totalDurationMs: number;
  requestCount: number;
  retryCount: number;
  stalledEvents: number;
  stages: WatchdogStageMetric[];
}

export interface RetryPolicyConfig {
  maxUnitRetries: number;
  maxValidationRepairs: number;
  maxOversizedSplits: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
  jitterRatio: number;
  blueprintTimeoutMs: number;
  unitTimeoutMs: number;
  validationTimeoutMs: number;
  finalizationTimeoutMs: number;
  stallThresholdMs: number;
}

export interface GenerationProgressEvent {
  sessionId: string;
  phase: GenerationPhase;
  statusMessage: string;
  workload: WorkloadClassification;
  strategy: GenerationStrategy;
  currentUnitId?: string;
  currentUnitTitle?: string;
  completedUnitIds: string[];
  queuedUnitIds: string[];
  failedUnitIds: string[];
  totalUnits: number;
  progressPercent: number;
  retryAttempt?: number;
  failureCategory?: GenerationFailureCategory;
  recoverableError?: string;
  diagnosticDetail?: string;
  timestamp: number;
}

export interface GenerationSessionState {
  schemaVersion: 1 | 2;
  sessionId: string;
  originalPrompt: string;
  workload: WorkloadAssessment;
  strategy: GenerationStrategy;
  blueprint: LessonBlueprint | null;
  masterBlueprint?: Record<string, unknown> | null;
  units: GenerationUnit[];
  dependencyGraph: DependencyGraph | null;
  completedUnitIds: string[];
  failedUnits: Record<string, FailedUnitRecord>;
  currentUnitId: string | null;
  retryCounts: Record<string, number>;
  stagedLesson: StagedLessonState;
  status: GenerationPhase;
  failureCategory?: GenerationFailureCategory;
  lastError?: string;
  providerMetadata?: {
    providerId?: string;
    model?: string;
  };
  createdAt: number;
  updatedAt: number;
  validationResults?: {
    valid: boolean;
    warnings: string[];
    errors: string[];
  };
  metrics: WatchdogMetrics;
}

export type ProgressiveProviderExecutor = (
  request: TeachingRequest & {
    requestType?: GenerationRequestType;
    unitId?: string;
    timeoutMs?: number;
  },
  options?: {
    signal?: AbortSignal;
    timeoutMs?: number;
  },
) => Promise<TeachingResponse>;

export interface ProgressiveEngineConfig {
  thresholds?: Partial<WorkloadThresholds>;
  retryPolicy?: Partial<RetryPolicyConfig>;
  enableSessionPersistence?: boolean;
  storageWindow?: Window | null;
}
