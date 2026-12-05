/**
 * SMART ZERO — Master Teaching Blueprint Contract (v1.0.0)
 *
 * Single source of truth for intended lesson structure, visual composition,
 * transformation plan, validation requirements, and expected final state.
 * Downstream generation, execution, layout, and persistence adhere strictly
 * to the validated MasterTeachingBlueprint.
 */

import { CONTRACT_VERSIONS } from "./versions";
import type {
  CompositionStrategyKind,
  SubjectDomainCategory,
  TeachingIntentCategory,
} from "./teaching-specification";
import type {
  BlueprintConnectorSpec,
  BlueprintSection,
  LessonBlueprint,
} from "../progressive/types";

export interface BlueprintRequestUnderstanding {
  topic: string;
  userIntent: TeachingIntentCategory;
  subjectDomain: SubjectDomainCategory;
  scope: "focused" | "standard" | "comprehensive";
  difficultyLevel: "introductory" | "intermediate" | "advanced";
  prerequisites: string[];
  learningObjectives: string[];
  assumptions: string[];
  explicitInputs?: Record<string, unknown>;
}

export interface BlueprintOrderedStep {
  stepId: string;
  sectionId: string;
  order: number;
  title: string;
  explanation: string;
  keyConcepts: string[];
  expectedOutcome: string;
}

export interface BlueprintTeachingStructure {
  introduction: string;
  sections: BlueprintSection[];
  orderedSteps: BlueprintOrderedStep[];
  keyConcepts: string[];
  expectedLearningOutcomes: string[];
  finalSummary: string;
}

export interface BlueprintVisualElementSpec {
  id: string;
  elementType: string;
  role: "primary" | "supporting" | "annotation" | "group";
  label?: string;
  properties: Record<string, unknown>;
  initialValues?: unknown;
  groupId?: string;
  relativeTo?: string;
  placement?: "right_of" | "left_of" | "above" | "below" | "inside" | "center";
}

export interface BlueprintRelationshipSpec {
  id: string;
  from: string;
  to: string;
  relationType: string;
  label?: string;
  directed: boolean;
}

export interface BlueprintGroupSpec {
  id: string;
  label: string;
  memberIds: string[];
  hierarchyLevel?: number;
}

export interface BlueprintVisualComposition {
  selectedElementTypes: string[];
  elements: BlueprintVisualElementSpec[];
  semanticRelationships: BlueprintRelationshipSpec[];
  groups: BlueprintGroupSpec[];
  visualHierarchy: {
    primaryIds: string[];
    supportingIds: string[];
    annotationIds: string[];
  };
  compositionStrategy: CompositionStrategyKind;
  layoutStrategy: CompositionStrategyKind;
  annotations: Array<{
    id: string;
    targetId?: string;
    text: string;
    placement?: "above" | "below" | "left" | "right";
  }>;
  crossSectionConnectors: BlueprintConnectorSpec[];
}

export interface BlueprintPlannedOperation {
  operationId: string;
  operationVersion: string;
  stepId: string;
  targetIds: string[];
  inputs: Record<string, unknown>;
  expectedOutputs?: Record<string, unknown>;
  preconditions: string[];
  dependencies: string[];
  expectedStateChanges: string[];
  explanation: string;
  calculations?: string;
}

export interface BlueprintValidationRequirements {
  semanticInvariants: string[];
  expectedCalculations: Array<{
    expression: string;
    expectedResult: string | number | boolean | number[];
  }>;
  expectedFinalResult?: unknown;
  requiredElementRefs: string[];
  requiredRelationships: string[];
  supportedOperations: string[];
}

export interface BlueprintFinalLessonState {
  expectedVisualComposition: string;
  expectedFinalSemanticState: Record<string, unknown>;
  finalExplanation: string;
  summary: string;
}

export interface MasterTeachingBlueprint {
  version: string;
  specVersion: string;
  manifestVersion: string;
  registryVersion: number;
  blueprintId: string;
  createdAt: number;
  understanding: BlueprintRequestUnderstanding;
  teachingStructure: BlueprintTeachingStructure;
  visualComposition: BlueprintVisualComposition;
  transformationPlan: BlueprintPlannedOperation[];
  validationRequirements: BlueprintValidationRequirements;
  finalLessonState: BlueprintFinalLessonState;
}

/**
 * Converts a MasterTeachingBlueprint into the LessonBlueprint structure
 * consumed by ProgressiveGenerationOrchestrator's unit planner, preserving
 * full backward compatibility while establishing MasterTeachingBlueprint as
 * the single authoritative source.
 */
export function toProgressiveLessonBlueprint(
  master: MasterTeachingBlueprint,
): LessonBlueprint {
  const sections = master.teachingStructure.sections;
  return {
    id: master.blueprintId,
    title: master.understanding.topic,
    objectives: master.understanding.learningObjectives,
    sections,
    sharedReferences: master.visualComposition.elements.map((e) => e.id),
    crossSectionConnectors: master.visualComposition.crossSectionConnectors,
    ordering: sections.map((s) => s.id),
    masterBlueprint: master,
  } as LessonBlueprint & { masterBlueprint: MasterTeachingBlueprint };
}

export function createBaseMasterBlueprintSkeleton(params: {
  blueprintId: string;
  topic: string;
  userIntent: TeachingIntentCategory;
  subjectDomain: SubjectDomainCategory;
  registryVersion: number;
  compositionStrategy?: CompositionStrategyKind;
}): MasterTeachingBlueprint {
  const comp = params.compositionStrategy ?? "mixed_composition";
  return {
    version: CONTRACT_VERSIONS.MASTER_BLUEPRINT,
    specVersion: CONTRACT_VERSIONS.TEACHING_SPEC,
    manifestVersion: CONTRACT_VERSIONS.CAPABILITY_MANIFEST,
    registryVersion: params.registryVersion,
    blueprintId: params.blueprintId,
    createdAt: Date.now(),
    understanding: {
      topic: params.topic,
      userIntent: params.userIntent,
      subjectDomain: params.subjectDomain,
      scope: "standard",
      difficultyLevel: "intermediate",
      prerequisites: [],
      learningObjectives: [`Understand ${params.topic}`],
      assumptions: [],
    },
    teachingStructure: {
      introduction: `Visual lesson on ${params.topic}.`,
      sections: [],
      orderedSteps: [],
      keyConcepts: [params.topic],
      expectedLearningOutcomes: [`Explain and trace ${params.topic}`],
      finalSummary: `Summary of ${params.topic}.`,
    },
    visualComposition: {
      selectedElementTypes: [],
      elements: [],
      semanticRelationships: [],
      groups: [],
      visualHierarchy: {
        primaryIds: [],
        supportingIds: [],
        annotationIds: [],
      },
      compositionStrategy: comp,
      layoutStrategy: comp,
      annotations: [],
      crossSectionConnectors: [],
    },
    transformationPlan: [],
    validationRequirements: {
      semanticInvariants: [],
      expectedCalculations: [],
      requiredElementRefs: [],
      requiredRelationships: [],
      supportedOperations: [],
    },
    finalLessonState: {
      expectedVisualComposition: comp,
      expectedFinalSemanticState: {},
      finalExplanation: `Completed lesson for ${params.topic}.`,
      summary: `Completed ${params.topic}.`,
    },
  };
}
