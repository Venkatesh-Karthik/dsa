/**
 * SMART ZERO Platform — Lesson & Activity Builder Types
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ScaffoldLevel } from "../../components/whiteboard/types";
import type {
  LessonRecord,
  LessonActivityRecord,
  LessonWithActivities,
  LessonStatus,
  DbActivityType,
  PedagogicalActivityType,
  LessonMetadata,
  RubricCriterion,
  ActivityRubric,
  ScaffoldTier,
  ScaffoldConfig,
  CreateLessonPayload,
  UpdateLessonPayload,
  CreateActivityPayload,
  UpdateActivityPayload,
} from "../../platform/api/lessonApi";

export type {
  LessonRecord,
  LessonActivityRecord,
  LessonWithActivities,
  LessonStatus,
  DbActivityType,
  PedagogicalActivityType,
  LessonMetadata,
  RubricCriterion,
  ActivityRubric,
  ScaffoldTier,
  ScaffoldConfig,
  CreateLessonPayload,
  UpdateLessonPayload,
  CreateActivityPayload,
  UpdateActivityPayload,
};

export const PEDAGOGICAL_TYPE_DETAILS: Record<
  PedagogicalActivityType,
  {
    label: string;
    description: string;
    icon: string;
    dbType: DbActivityType;
    defaultInstructions: string;
  }
> = {
  code: {
    label: "Code Challenge",
    description: "Algorithmic starter code, test assertions & monospace terminal",
    icon: "code",
    dbType: "coding_challenge",
    defaultInstructions: "Complete the algorithm according to the problem prompt.",
  },
  math: {
    label: "Math & Geometry",
    description: "Cartesian coordinate planes, geometric proofs & graphing",
    icon: "math",
    dbType: "whiteboard_prompt",
    defaultInstructions: "Plot the curve or solve the geometric proof below.",
  },
  diagram: {
    label: "Diagram & Architecture",
    description: "System topology, flowcharts, circuit layouts & containers",
    icon: "diagram",
    dbType: "whiteboard_prompt",
    defaultInstructions: "Draw the architecture diagram connecting the nodes.",
  },
  freeform: {
    label: "Freeform Exploration",
    description: "Open whiteboard canvas for ideation, brainstorming & sketching",
    icon: "freeform",
    dbType: "free_draw",
    defaultInstructions: "Use the whiteboard tools to freely explore and demonstrate your work.",
  },
  quiz: {
    label: "Interactive Quiz",
    description: "Target answer slots and multiple-choice visual containers",
    icon: "quiz",
    dbType: "quiz",
    defaultInstructions: "Place your answers into the designated target slots.",
  },
  fill_blank: {
    label: "Fill-in-the-Blank",
    description: "Prompt containers with dashed drop slots for tokens",
    icon: "fill_blank",
    dbType: "fill_in_the_blank",
    defaultInstructions: "Fill in the blank fields to complete the equation.",
  },
};

export function toDbActivityType(type: PedagogicalActivityType): DbActivityType {
  return PEDAGOGICAL_TYPE_DETAILS[type]?.dbType || "whiteboard_prompt";
}

export function toPedagogicalType(
  dbType: DbActivityType,
  instructions?: string | null,
): PedagogicalActivityType {
  switch (dbType) {
    case "coding_challenge":
      return "code";
    case "free_draw":
      return "freeform";
    case "quiz":
      return "quiz";
    case "fill_in_the_blank":
      return "fill_blank";
    case "whiteboard_prompt":
    default:
      if (instructions && /coordinate|geometry|plot|math/i.test(instructions)) {
        return "math";
      }
      return "diagram";
  }
}

export interface LessonBuilderProps {
  token?: string;
  baseUrl?: string;
  selectedLessonId?: string | null;
  onSelectLesson?: (lessonId: string | null) => void;
  onLaunchSession?: (lesson: LessonWithActivities) => void;
  ownerDocument?: Document;
  className?: string;
}

export interface LessonListProps {
  lessons: LessonRecord[];
  isLoading: boolean;
  error: string | null;
  onSelectLesson: (id: string) => void;
  onCreateLesson: (payload: CreateLessonPayload) => Promise<LessonRecord>;
  onDeleteLesson: (id: string) => Promise<void>;
  onLaunchSession?: (lessonId: string) => void;
  ownerDocument?: Document;
}

export interface LessonEditorProps {
  lesson: LessonWithActivities;
  token?: string;
  onBackToList: () => void;
  onUpdateLesson: (updates: UpdateLessonPayload) => Promise<LessonRecord>;
  onDeleteLesson: () => Promise<void>;
  onAddActivity: (payload: CreateActivityPayload) => Promise<LessonActivityRecord>;
  onUpdateActivity: (
    activityId: string,
    updates: UpdateActivityPayload,
  ) => Promise<LessonActivityRecord>;
  onDeleteActivity: (activityId: string) => Promise<void>;
  onReorderActivities: (activities: LessonActivityRecord[]) => Promise<void>;
  onLaunchSession?: (lesson: LessonWithActivities) => void;
  ownerDocument?: Document;
}

export interface ActivitySequenceListProps {
  activities: LessonActivityRecord[];
  activeActivityId: string | null;
  onSelectActivity: (id: string) => void;
  onAddActivity: (type: PedagogicalActivityType) => void;
  onReorderActivities: (newOrder: LessonActivityRecord[]) => void;
  onDeleteActivity: (id: string) => void;
  ownerDocument?: Document;
}

export interface ActivityEditorProps {
  lessonId: string;
  activity: LessonActivityRecord;
  onUpdateActivity: (updates: UpdateActivityPayload) => Promise<LessonActivityRecord | void>;
  onDeleteActivity: () => Promise<void>;
  ownerDocument?: Document;
}

export interface TemplateCanvasAuthoringProps {
  activityId: string;
  initialElements?: readonly ExcalidrawElement[];
  onElementsChange: (elements: readonly ExcalidrawElement[]) => void;
  ownerDocument?: Document;
  className?: string;
}

export interface RubricEditorProps {
  rubric: ActivityRubric | null;
  onChange: (rubric: ActivityRubric) => void;
  ownerDocument?: Document;
}

export interface ScaffoldConfigPanelProps {
  config: ScaffoldConfig | null;
  currentElements: readonly ExcalidrawElement[];
  onChange: (config: ScaffoldConfig) => void;
  ownerDocument?: Document;
}
