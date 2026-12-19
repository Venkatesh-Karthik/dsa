/**
 * SMART ZERO — Two-Way Canvas & Authoritative Semantic State Synchronization
 *
 * Maintains a single coherent source of truth between:
 * - Live Excalidraw canvas elements (including manual drags, resizes, text edits,
 *   style edits, deletions, additions, connector edits, and undo/redo)
 * - Specialized VisualElementRegistry structured data (tables, charts, math, science, mind maps, timelines)
 * - CompiledTimeline SceneStates & ManualCanvasOverrides (preserved across playback)
 * - AuthoritativeSemanticModel & SmartZeroWorldModel
 */

import { CaptureUpdateAction, newElementWith } from "@excalidraw/element";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { createVisualElementByType } from "./visual-elements/canvas-element-inserter";
import { syncAttachedConnectors } from "./canvas-manipulation/canvas-manipulation-engine";
import { reconcileSceneState } from "./scene-reconciler";
import type { SceneState } from "./scene-state";
import type { CompiledTimeline } from "./transformation-timeline";
import type { AuthoritativeSemanticModel } from "./authoritative-model";
import type { VisualLesson } from "./visual-dsl";
import { CONTRACT_VERSIONS } from "./architecture/versions";
import { VisualElementRegistry } from "./visual-elements/element-registry";
import type { MasterTeachingBlueprint } from "./architecture/master-blueprint";

export interface ManualEntityOverride {
  semanticId: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  strokeColor?: string;
  backgroundColor?: string;
  opacity?: number;
  locked?: boolean;
  groupIds?: readonly string[];
  text?: string;
  label?: string;
  value?: unknown;
  visualElementType?: string;
  visualProps?: Record<string, unknown>;
  editedAtStep: number;
  fields: string[];
  updatedAt: number;
}

export interface ManualConnectorOverride {
  id: string;
  startBinding?: any;
  endBinding?: any;
  points?: any;
  x?: number;
  y?: number;
  strokeColor?: string;
  strokeStyle?: string;
  label?: string;
  updatedAt: number;
}

export interface ManualCanvasOverrides {
  modifiedEntities: Map<string, ManualEntityOverride>;
  deletedEntityIds: Set<string>;
  userElements: ExcalidrawElement[];
  modifiedConnectors: Map<string, ManualConnectorOverride>;
  conflicts: Array<{
    semanticId: string;
    stepIndex: number;
    reason: string;
    timestamp: number;
  }>;
}

export function createEmptyManualOverrides(): ManualCanvasOverrides {
  return {
    modifiedEntities: new Map(),
    deletedEntityIds: new Set(),
    userElements: [],
    modifiedConnectors: new Map(),
    conflicts: [],
  };
}

export function getSemanticKey(el: ExcalidrawElement): string {
  const raw =
    (el.customData?.semanticId as string | undefined) ||
    (el.customData?.dslId as string | undefined);
  if (!raw) return el.id;
  return raw.replace(/-(?:val|idx|label|group|box|bg|divider)$/, "");
}

function isManagedAiElement(el: ExcalidrawElement): boolean {
  if (el.customData?.isDsaMcp) {
    return false;
  }
  return Boolean(
    el.customData?.dslId ||
      el.customData?.semanticId ||
      el.customData?.isAiTeaching ||
      el.customData?.isAI,
  );
}

/**
 * Synchronizes manual Excalidraw canvas changes (including native undo/redo)
 * back into the active SceneState, AuthoritativeSemanticModel, and CompiledTimeline.manualOverrides.
 */
export function syncCanvasChangesToSemanticModel(params: {
  currentElements: readonly ExcalidrawElement[];
  previousElements: readonly ExcalidrawElement[];
  timeline?: CompiledTimeline | null;
  authoritativeModel?: AuthoritativeSemanticModel | null;
  currentIndex: number;
}): {
  changed: boolean;
  stampedElements: ExcalidrawElement[] | null;
  overrides: ManualCanvasOverrides;
} {
  const {
    currentElements,
    previousElements,
    timeline,
    authoritativeModel,
    currentIndex,
  } = params;

  const overrides: ManualCanvasOverrides =
    timeline?.manualOverrides || createEmptyManualOverrides();
  if (timeline && !timeline.manualOverrides) {
    timeline.manualOverrides = overrides;
  }

  const prevById = new Map(previousElements.map((e) => [e.id, e]));
  const currById = new Map(currentElements.map((e) => [e.id, e]));
  const currentState: SceneState | undefined = timeline?.states?.[currentIndex];
  const authState = authoritativeModel?.states?.[currentIndex];

  let changed = false;
  let needsElementStamp = false;
  const nextElements = [...currentElements];

  // Collect bound text lookup
  const textByContainer = new Map<string, ExcalidrawTextElement>();
  for (const el of currentElements) {
    if (!el.isDeleted && el.type === "text" && (el as ExcalidrawTextElement).containerId) {
      textByContainer.set(
        (el as ExcalidrawTextElement).containerId!,
        el as ExcalidrawTextElement,
      );
    }
  }

  // 1. Detect modified or newly added elements
  for (let i = 0; i < nextElements.length; i++) {
    const el = nextElements[i];
    if (el.customData?.isDsaMcp) {
      continue;
    }
    const prev = prevById.get(el.id);

    // Handle manual user additions (non-AI elements or manually inserted registry elements)
    if (!prev && !el.isDeleted && !el.customData?.lessonId) {
      changed = true;
      continue;
    }

    if (!prev) continue;

    const semKey = getSemanticKey(el);

    // Detect deletion of a managed element
    if (!prev.isDeleted && el.isDeleted && isManagedAiElement(el)) {
      if (!overrides.deletedEntityIds.has(semKey)) {
        overrides.deletedEntityIds.add(semKey);
        changed = true;
      }
      if (currentState?.graph.entities.has(semKey)) {
        currentState.graph.entities.delete(semKey);
      }
      if (authState?.entities.has(semKey)) {
        authState.entities.delete(semKey);
      }
      continue;
    }

    // Detect undo of a deletion (restored from deleted -> active)
    if (prev.isDeleted && !el.isDeleted && overrides.deletedEntityIds.has(semKey)) {
      overrides.deletedEntityIds.delete(semKey);
      changed = true;
    }

    if (el.isDeleted) continue;

    const geomChanged =
      Math.round(prev.x) !== Math.round(el.x) ||
      Math.round(prev.y) !== Math.round(el.y) ||
      Math.round(prev.width) !== Math.round(el.width) ||
      Math.round(prev.height) !== Math.round(el.height);
    const styleChanged =
      prev.strokeColor !== el.strokeColor ||
      prev.backgroundColor !== el.backgroundColor ||
      prev.opacity !== el.opacity ||
      prev.locked !== el.locked ||
      JSON.stringify(prev.groupIds) !== JSON.stringify(el.groupIds);
    const textChanged =
      el.type === "text" &&
      prev.type === "text" &&
      (el as ExcalidrawTextElement).text !== (prev as ExcalidrawTextElement).text;
    const visualPropsChanged =
      JSON.stringify(prev.customData?.visualProps) !==
      JSON.stringify(el.customData?.visualProps);
    const connectorChanged =
      el.type === "arrow" &&
      prev.type === "arrow" &&
      (JSON.stringify((prev as any).startBinding) !==
        JSON.stringify((el as any).startBinding) ||
        JSON.stringify((prev as any).endBinding) !==
          JSON.stringify((el as any).endBinding) ||
        JSON.stringify((prev as any).points) !== JSON.stringify((el as any).points));

    if (
      !geomChanged &&
      !styleChanged &&
      !textChanged &&
      !visualPropsChanged &&
      !connectorChanged
    ) {
      continue;
    }

    changed = true;

    // Stamp userModified if not already stamped so reconciler preserves it
    if (!el.customData?.userModified && isManagedAiElement(el)) {
      nextElements[i] = newElementWith(el, {
        customData: {
          ...(el.customData || {}),
          userModified: true,
          modifiedAt: Date.now(),
        },
      });
      needsElementStamp = true;
    }

    if (el.type === "arrow") {
      const relId =
        (el.customData?.semanticId as string | undefined) ||
        (el.customData?.dslId as string | undefined) ||
        el.id;
      overrides.modifiedConnectors.set(relId, {
        id: relId,
        startBinding: (el as any).startBinding,
        endBinding: (el as any).endBinding,
        points: (el as any).points,
        x: el.x,
        y: el.y,
        strokeColor: el.strokeColor,
        strokeStyle: el.strokeStyle,
        updatedAt: Date.now(),
      });
      // Sync connector endpoint bindings back to SceneGraph & AuthoritativeState
      const startId = (el as any).startBinding?.elementId as string | undefined;
      const endId = (el as any).endBinding?.elementId as string | undefined;
      if (currentState?.graph.relationships.has(relId)) {
        const rel = currentState.graph.relationships.get(relId)!;
        const startEl = startId ? currById.get(startId) : undefined;
        const endEl = endId ? currById.get(endId) : undefined;
        if (startEl) rel.sourceEntityId = getSemanticKey(startEl);
        if (endEl) rel.targetEntityId = getSemanticKey(endEl);
      }
      if (authState?.relationships.has(relId)) {
        const rel = authState.relationships.get(relId)!;
        const startEl = startId ? currById.get(startId) : undefined;
        const endEl = endId ? currById.get(endId) : undefined;
        if (startEl) rel.source = getSemanticKey(startEl);
        if (endEl) rel.target = getSemanticKey(endEl);
      }
      continue;
    }

    const existingOverride = overrides.modifiedEntities.get(semKey);
    const fields = new Set(existingOverride?.fields || []);
    const nextOverride: ManualEntityOverride = {
      ...(existingOverride || {
        semanticId: semKey,
        editedAtStep: currentIndex,
        fields: [],
        updatedAt: Date.now(),
      }),
      updatedAt: Date.now(),
    };

    const isPrimaryOrStandalone =
      el.customData?.subId === "container" ||
      el.customData?.subId === "primary" ||
      !el.customData?.subId;

    if (geomChanged && isPrimaryOrStandalone) {
      nextOverride.x = el.x;
      nextOverride.y = el.y;
      nextOverride.width = el.width;
      nextOverride.height = el.height;
      fields.add("geometry");
      if (currentState?.layoutState) {
        currentState.layoutState.set(semKey, { x: el.x, y: el.y });
      }
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt) {
        graphEnt.properties = {
          ...(graphEnt.properties || {}),
          userPositioned: true,
        };
      }
    }

    if (styleChanged && isPrimaryOrStandalone) {
      nextOverride.strokeColor = el.strokeColor;
      nextOverride.backgroundColor = el.backgroundColor;
      nextOverride.opacity = el.opacity;
      nextOverride.locked = el.locked;
      nextOverride.groupIds = el.groupIds;
      fields.add("style");
    }

    if (textChanged) {
      const nextText = (el as ExcalidrawTextElement).text;
      nextOverride.text = nextText;
      nextOverride.label = nextText;
      nextOverride.value = nextText;
      fields.add("text");
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt) {
        graphEnt.label = nextText;
        graphEnt.value = nextText;
      }
      const authEnt = authState?.entities.get(semKey);
      if (authEnt) {
        authEnt.label = nextText;
        authEnt.value = nextText;
      }
    } else if (isPrimaryOrStandalone && textByContainer.has(el.id)) {
      const boundText = textByContainer.get(el.id)!.text;
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt && graphEnt.label !== boundText && boundText) {
        nextOverride.text = boundText;
        nextOverride.label = boundText;
        nextOverride.value = boundText;
        fields.add("text");
        graphEnt.label = boundText;
        graphEnt.value = boundText;
      }
    }

    if (visualPropsChanged && el.customData?.visualProps) {
      nextOverride.visualElementType = el.customData.visualElementType as string | undefined;
      nextOverride.visualProps = { ...(el.customData.visualProps as Record<string, unknown>) };
      fields.add("visualProps");
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt) {
        graphEnt.properties = {
          ...(graphEnt.properties || {}),
          ...nextOverride.visualProps,
          visualProps: nextOverride.visualProps,
        };
      }
      const authEnt = authState?.entities.get(semKey);
      if (authEnt) {
        authEnt.properties = {
          ...(authEnt.properties || {}),
          ...nextOverride.visualProps,
          visualProps: nextOverride.visualProps,
        };
      }
    }

    nextOverride.fields = Array.from(fields);
    if (isManagedAiElement(el)) {
      overrides.modifiedEntities.set(semKey, nextOverride);
    }
  }

  // 2. Detect elements completely removed from array (not just marked isDeleted)
  for (const [prevId, prevEl] of prevById.entries()) {
    if (!prevEl.isDeleted && !currById.has(prevId) && isManagedAiElement(prevEl)) {
      const semKey = getSemanticKey(prevEl);
      if (!overrides.deletedEntityIds.has(semKey)) {
        overrides.deletedEntityIds.add(semKey);
        changed = true;
      }
      currentState?.graph.entities.delete(semKey);
      authState?.entities.delete(semKey);
    }
  }

  // 3. Persist current non-lesson user elements (manually drawn or manually inserted from palette)
  const lessonOwnedId = timeline?.lessonId;
  const userEls = nextElements.filter(
    (el) =>
      !el.isDeleted &&
      (!lessonOwnedId || el.customData?.lessonId !== lessonOwnedId) &&
      !el.customData?.isDiagnostic,
  );
  if (userEls.length !== overrides.userElements.length) {
    changed = true;
  }
  overrides.userElements = userEls;

  return {
    changed,
    stampedElements: needsElementStamp ? nextElements : null,
    overrides,
  };
}

/**
 * Reconciles a target SceneState while preserving user manual edits, user-added elements,
 * specialized visualProps edits, connector edits, and manual deletions across playback steps.
 */
export function reconcileWithManualOverrides(params: {
  targetState: SceneState;
  previousState?: SceneState;
  currentElements: readonly ExcalidrawElement[];
  lessonId?: string;
  isFinalStep?: boolean;
  overrides?: ManualCanvasOverrides;
  stepIndex?: number;
}): {
  elements: ExcalidrawElement[];
} {
  const {
    targetState,
    previousState,
    currentElements,
    lessonId,
    isFinalStep,
    overrides,
    stepIndex = 0,
  } = params;

  const base = reconcileSceneState(
    targetState,
    currentElements,
    lessonId,
    isFinalStep,
  );

  if (!overrides) {
    return { elements: base.elements };
  }

  const movedIds = new Set<string>();
  let result: ExcalidrawElement[] = [];

  for (const el of base.elements) {
    if (el.isDeleted) {
      result.push(el);
      continue;
    }

    const semKey = getSemanticKey(el);

    // 1. Respect manual deletions
    if (overrides.deletedEntityIds.has(semKey)) {
      result.push(newElementWith(el, { isDeleted: true }));
      continue;
    }

    // 2. Apply connector overrides
    if (el.type === "arrow") {
      const connId =
        (el.customData?.semanticId as string | undefined) ||
        (el.customData?.dslId as string | undefined) ||
        el.id;
      const connOv = overrides.modifiedConnectors.get(connId);
      if (connOv) {
        result.push(
          newElementWith(el as any, {
            startBinding: connOv.startBinding ?? (el as any).startBinding,
            endBinding: connOv.endBinding ?? (el as any).endBinding,
            points: connOv.points ?? (el as any).points,
            x: connOv.x ?? el.x,
            y: connOv.y ?? el.y,
            strokeColor: connOv.strokeColor ?? el.strokeColor,
            strokeStyle: (connOv.strokeStyle as any) ?? el.strokeStyle,
            customData: { ...(el.customData || {}), userModified: true },
          }),
        );
        continue;
      }
    }

    const ov = overrides.modifiedEntities.get(semKey);
    if (!ov) {
      result.push(el);
      continue;
    }

    // Conflict check: did the AI explicitly mutate this entity's value between previousState and targetState?
    const prevEnt = previousState?.graph.entities.get(semKey);
    const targetEnt = targetState.graph.entities.get(semKey);
    const aiMutatedValue =
      prevEnt &&
      targetEnt &&
      String(prevEnt.value ?? prevEnt.label ?? "") !==
        String(targetEnt.value ?? targetEnt.label ?? "");

    const patch: Record<string, any> = {
      customData: {
        ...(el.customData || {}),
        userModified: true,
      },
    };

    if (
      ov.fields.includes("geometry") &&
      (el.customData?.subId === "container" ||
        el.customData?.subId === "primary" ||
        !el.customData?.subId)
    ) {
      if (ov.x !== undefined) patch.x = ov.x;
      if (ov.y !== undefined) patch.y = ov.y;
      if (ov.width !== undefined) patch.width = ov.width;
      if (ov.height !== undefined) patch.height = ov.height;
      movedIds.add(el.id);
    }

    if (ov.fields.includes("style")) {
      if (ov.strokeColor !== undefined) patch.strokeColor = ov.strokeColor;
      if (ov.backgroundColor !== undefined)
        patch.backgroundColor = ov.backgroundColor;
      if (ov.opacity !== undefined) patch.opacity = ov.opacity;
      if (ov.locked !== undefined) patch.locked = ov.locked;
      if (ov.groupIds !== undefined) patch.groupIds = ov.groupIds;
    }

    if (ov.fields.includes("text") && ov.text !== undefined) {
      if (aiMutatedValue) {
        overrides.conflicts.push({
          semanticId: semKey,
          stepIndex,
          reason: `AI updated '${semKey}' value while preserving layout/style overrides.`,
          timestamp: Date.now(),
        });
      } else if (el.type === "text") {
        patch.text = ov.text;
      }
    }

    if (ov.fields.includes("visualProps") && ov.visualProps) {
      patch.customData = {
        ...patch.customData,
        visualProps: ov.visualProps,
      };
    }

    result.push(newElementWith(el as any, patch));
  }

  // Re-render specialized VisualElementRegistry bundles whose visualProps were edited by user
  for (const [semKey, ov] of overrides.modifiedEntities.entries()) {
    if (
      !overrides.deletedEntityIds.has(semKey) &&
      ov.fields.includes("visualProps") &&
      ov.visualProps &&
      ov.visualElementType
    ) {
      const existingBundle = result.filter(
        (e) => !e.isDeleted && getSemanticKey(e) === semKey,
      );
      const primary =
        existingBundle.find((e) => e.customData?.subId === "container") ||
        existingBundle.find((e) => e.type !== "text" && e.type !== "arrow") ||
        existingBundle[0];
      if (primary) {
        const rebuilt = createVisualElementByType(ov.visualElementType, {
          ...ov.visualProps,
          id: semKey,
          x: ov.x ?? primary.x,
          y: ov.y ?? primary.y,
        });
        if (rebuilt) {
          const dropIds = new Set(existingBundle.map((e) => e.id));
          const lessonIdMeta = primary.customData?.lessonId;
          const stamped = rebuilt.allElements.map((reEl) =>
            newElementWith(reEl, {
              customData: {
                ...(reEl.customData || {}),
                ...(lessonIdMeta ? { lessonId: lessonIdMeta } : {}),
                userModified: true,
              },
            }),
          );
          result = [...result.filter((e) => !dropIds.has(e.id)), ...stamped];
        }
      }
    }
  }

  // Re-sync attached connectors for any manually repositioned entities
  if (movedIds.size > 0) {
    result = syncAttachedConnectors(result, movedIds);
  }

  // Ensure manually added elements (including manually inserted specialized elements) survive step transitions
  const existingIds = new Set(result.map((e) => e.id));
  for (const userEl of overrides.userElements) {
    if (!userEl.isDeleted && !existingIds.has(userEl.id)) {
      result.push(userEl);
      existingIds.add(userEl.id);
    }
  }

  return { elements: result };
}

/**
 * Applies a structured edit to any specialized VisualElementRegistry bundle on the canvas,
 * updating the canvas with CaptureUpdateAction.IMMEDIATELY (for native Undo/Redo) and
 * syncing back into the semantic model + manualOverrides.
 */
export function applySpecializedElementEdit(params: {
  excalidrawAPI: any;
  semanticId: string;
  elementType: string;
  nextProps: Record<string, unknown>;
  timeline?: CompiledTimeline | null;
  authoritativeModel?: AuthoritativeSemanticModel | null;
  currentIndex?: number;
}): {
  success: boolean;
  elements: ExcalidrawElement[];
  primaryElement?: ExcalidrawElement;
} {
  const {
    excalidrawAPI,
    semanticId,
    elementType,
    nextProps,
    timeline,
    authoritativeModel,
    currentIndex = 0,
  } = params;

  if (!excalidrawAPI || typeof excalidrawAPI.getSceneElements !== "function") {
    return { success: false, elements: [] };
  }

  const currentElements: readonly ExcalidrawElement[] =
    excalidrawAPI.getSceneElements();
  const matching = currentElements.filter(
    (el) =>
      !el.isDeleted &&
      (el.customData?.semanticId === semanticId ||
        el.customData?.dslId === semanticId ||
        el.id === semanticId),
  );
  const primary =
    matching.find((el) => el.customData?.subId === "container") ||
    matching.find((el) => el.type !== "text" && el.type !== "arrow") ||
    matching[0];

  if (!primary) {
    return { success: false, elements: [...currentElements] };
  }

  const rebuilt = createVisualElementByType(elementType, {
    ...nextProps,
    id: semanticId,
    x: primary.x,
    y: primary.y,
  });
  if (!rebuilt) {
    return { success: false, elements: [...currentElements] };
  }

  const lessonId = primary.customData?.lessonId as string | undefined;
  const stampedRebuilt = rebuilt.allElements.map((el) =>
    newElementWith(el, {
      customData: {
        ...(el.customData || {}),
        ...(lessonId ? { lessonId } : {}),
        userModified: true,
        modifiedAt: Date.now(),
      },
    }),
  );

  const matchingIds = new Set(matching.map((m) => m.id));
  const preservedOthers = currentElements.filter((el) => !matchingIds.has(el.id));
  const nextScene = [...preservedOthers, ...stampedRebuilt];

  excalidrawAPI.updateScene({
    elements: nextScene,
    appState: {
      selectedElementIds: { [rebuilt.primaryElement.id]: true },
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  // Sync structured update into semantic model & manual overrides
  if (timeline) {
    const overrides = timeline.manualOverrides || createEmptyManualOverrides();
    timeline.manualOverrides = overrides;
    const prevOv = overrides.modifiedEntities.get(semanticId);
    const fields = new Set(prevOv?.fields || []);
    fields.add("visualProps");
    overrides.modifiedEntities.set(semanticId, {
      ...(prevOv || {
        semanticId,
        editedAtStep: currentIndex,
        fields: [],
        updatedAt: Date.now(),
      }),
      visualElementType: elementType,
      visualProps: { ...nextProps },
      label: (nextProps.title as string) || (nextProps.label as string) || prevOv?.label,
      fields: Array.from(fields),
      updatedAt: Date.now(),
    });

    const curState = timeline.states?.[currentIndex];
    const ent = curState?.graph.entities.get(semanticId);
    if (ent) {
      ent.properties = {
        ...(ent.properties || {}),
        ...nextProps,
        visualProps: { ...nextProps },
      };
      if (typeof nextProps.title === "string") ent.label = nextProps.title;
      else if (typeof nextProps.label === "string") ent.label = nextProps.label;
    }
  }

  const authEnt = authoritativeModel?.states?.[currentIndex]?.entities.get(semanticId);
  if (authEnt) {
    authEnt.properties = {
      ...(authEnt.properties || {}),
      ...nextProps,
      visualProps: { ...nextProps },
    };
    if (typeof nextProps.title === "string") authEnt.label = nextProps.title;
    else if (typeof nextProps.label === "string") authEnt.label = nextProps.label;
  }

  return {
    success: true,
    elements: nextScene,
    primaryElement: stampedRebuilt[0],
  };
}

export interface SerializedLessonSession {
  version: 1 | 2;
  specVersion?: string;
  manifestVersion?: string;
  registryVersion?: number;
  savedAt: number;
  lesson: VisualLesson | null;
  masterBlueprint?: MasterTeachingBlueprint | null;
  currentIndex: number;
  elements: ExcalidrawElement[];
  semanticStateSummary?: {
    topic?: string;
    concept?: string;
    totalSteps: number;
    entityCount: number;
  };
  transformationHistory?: Array<{ id: string; title: string }>;
  manualOverrides: {
    modifiedEntities: Array<[string, ManualEntityOverride]>;
    deletedEntityIds: string[];
    userElements: ExcalidrawElement[];
    modifiedConnectors: Array<[string, ManualConnectorOverride]>;
  };
}

export function serializeLessonSession(params: {
  lesson: VisualLesson | null;
  currentIndex: number;
  elements: readonly ExcalidrawElement[];
  overrides?: ManualCanvasOverrides;
  masterBlueprint?: MasterTeachingBlueprint | null;
}): string {
  const ov = params.overrides || createEmptyManualOverrides();
  const activeElements = params.elements.filter((e) => !e.isDeleted);
  const transformations = params.lesson?.transformations || [];
  const executedSlice = transformations.slice(
    0,
    Math.max(0, Math.min(params.currentIndex, transformations.length)),
  );
  const payload: SerializedLessonSession = {
    version: CONTRACT_VERSIONS.PERSISTENCE_SESSION,
    specVersion: CONTRACT_VERSIONS.TEACHING_SPEC,
    manifestVersion: CONTRACT_VERSIONS.CAPABILITY_MANIFEST,
    registryVersion: VisualElementRegistry.getVersion(),
    savedAt: Date.now(),
    lesson: params.lesson,
    masterBlueprint: params.masterBlueprint ?? null,
    currentIndex: params.currentIndex,
    elements: activeElements,
    semanticStateSummary: {
      topic: params.lesson?.title,
      concept: params.lesson?.concept,
      totalSteps: transformations.length,
      entityCount: activeElements.length,
    },
    transformationHistory: executedSlice.map((t, i) => ({
      id: t.id || `step-${i}`,
      title: t.title || `Step ${i + 1}`,
    })),
    manualOverrides: {
      modifiedEntities: Array.from(ov.modifiedEntities.entries()),
      deletedEntityIds: Array.from(ov.deletedEntityIds.values()),
      userElements: ov.userElements.filter((e) => !e.isDeleted),
      modifiedConnectors: Array.from(ov.modifiedConnectors.entries()),
    },
  };
  return JSON.stringify(payload);
}

export const ACTIVE_LESSON_SESSION_STORAGE_KEY =
  "smart_zero_active_lesson_session_v1";

export function applyManualOverridesToTimelineAndModel(
  timeline: CompiledTimeline,
  authoritativeModel: AuthoritativeSemanticModel | null | undefined,
  overrides: ManualCanvasOverrides,
  stepIndex: number,
): void {
  timeline.manualOverrides = overrides;
  const st = timeline.states?.[stepIndex];
  const authSt = authoritativeModel?.states?.[stepIndex];

  for (const deletedId of overrides.deletedEntityIds) {
    st?.graph.entities.delete(deletedId);
    authSt?.entities.delete(deletedId);
  }

  for (const [semKey, ov] of overrides.modifiedEntities.entries()) {
    if (overrides.deletedEntityIds.has(semKey)) continue;
    if (st?.layoutState && ov.x !== undefined && ov.y !== undefined) {
      st.layoutState.set(semKey, { x: ov.x, y: ov.y });
    }
    const graphEnt = st?.graph.entities.get(semKey);
    if (graphEnt) {
      if (ov.label !== undefined) graphEnt.label = ov.label;
      if (ov.value !== undefined) graphEnt.value = ov.value;
      if (ov.visualProps) {
        graphEnt.properties = {
          ...(graphEnt.properties || {}),
          ...ov.visualProps,
          visualProps: ov.visualProps,
        };
      }
    }
    const authEnt = authSt?.entities.get(semKey);
    if (authEnt) {
      if (ov.label !== undefined) authEnt.label = ov.label;
      if (ov.value !== undefined) authEnt.value = ov.value;
      if (ov.visualProps) {
        authEnt.properties = {
          ...(authEnt.properties || {}),
          ...ov.visualProps,
          visualProps: ov.visualProps,
        };
      }
    }
  }
}

export function restoreLessonSession(rawJson: string): {
  valid: boolean;
  migratedFromV1?: boolean;
  version?: number;
  specVersion?: string;
  manifestVersion?: string;
  masterBlueprint?: MasterTeachingBlueprint | null;
  semanticStateSummary?: SerializedLessonSession["semanticStateSummary"];
  transformationHistory?: Array<{ id: string; title: string }>;
  lesson: VisualLesson | null;
  currentIndex: number;
  elements: ExcalidrawElement[];
  manualOverrides: ManualCanvasOverrides;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (parsed.version !== 1 && parsed.version !== 2)
    ) {
      return {
        valid: false,
        lesson: null,
        currentIndex: 0,
        elements: [],
        manualOverrides: createEmptyManualOverrides(),
        error: "Unsupported or invalid serialized lesson session format.",
      };
    }

    if (
      parsed.lesson !== null &&
      parsed.lesson !== undefined &&
      (typeof parsed.lesson !== "object" ||
        !Array.isArray(parsed.lesson.initialScene) ||
        !Array.isArray(parsed.lesson.transformations))
    ) {
      return {
        valid: false,
        lesson: null,
        currentIndex: 0,
        elements: [],
        manualOverrides: createEmptyManualOverrides(),
        error: "Serialized lesson is missing required initialScene or transformations.",
      };
    }

    if (!Array.isArray(parsed.elements)) {
      return {
        valid: false,
        lesson: null,
        currentIndex: 0,
        elements: [],
        manualOverrides: createEmptyManualOverrides(),
        error: "Serialized session is missing elements array.",
      };
    }

    const validElements = parsed.elements.filter(
      (el: any) =>
        el &&
        typeof el === "object" &&
        typeof el.id === "string" &&
        typeof el.type === "string" &&
        Number.isFinite(el.x) &&
        Number.isFinite(el.y),
    );

    const overrides = createEmptyManualOverrides();
    if (parsed.manualOverrides && typeof parsed.manualOverrides === "object") {
      if (Array.isArray(parsed.manualOverrides.modifiedEntities)) {
        for (const entry of parsed.manualOverrides.modifiedEntities) {
          if (Array.isArray(entry) && typeof entry[0] === "string" && entry[1]) {
            overrides.modifiedEntities.set(entry[0], entry[1]);
          }
        }
      }
      if (Array.isArray(parsed.manualOverrides.deletedEntityIds)) {
        for (const id of parsed.manualOverrides.deletedEntityIds) {
          if (typeof id === "string") overrides.deletedEntityIds.add(id);
        }
      }
      if (Array.isArray(parsed.manualOverrides.userElements)) {
        overrides.userElements = parsed.manualOverrides.userElements.filter(
          (el: any) => el && typeof el === "object" && typeof el.id === "string",
        );
      }
      if (Array.isArray(parsed.manualOverrides.modifiedConnectors)) {
        for (const entry of parsed.manualOverrides.modifiedConnectors) {
          if (Array.isArray(entry) && typeof entry[0] === "string" && entry[1]) {
            overrides.modifiedConnectors.set(entry[0], entry[1]);
          }
        }
      }
    }

    const maxStep = parsed.lesson
      ? Math.max(0, parsed.lesson.transformations.length)
      : 0;
    const rawIdx =
      typeof parsed.currentIndex === "number" && Number.isFinite(parsed.currentIndex)
        ? Math.floor(parsed.currentIndex)
        : 0;
    const clampedIndex = Math.max(0, Math.min(rawIdx, maxStep));

    const migratedFromV1 = parsed.version === 1;
    return {
      valid: true,
      migratedFromV1,
      version: CONTRACT_VERSIONS.PERSISTENCE_SESSION,
      specVersion: parsed.specVersion || CONTRACT_VERSIONS.TEACHING_SPEC,
      manifestVersion: parsed.manifestVersion || CONTRACT_VERSIONS.CAPABILITY_MANIFEST,
      masterBlueprint: parsed.masterBlueprint ?? null,
      semanticStateSummary: parsed.semanticStateSummary ?? {
        topic: parsed.lesson?.title,
        concept: parsed.lesson?.concept,
        totalSteps: Array.isArray(parsed.lesson?.transformations)
          ? parsed.lesson.transformations.length
          : 0,
        entityCount: validElements.length,
      },
      transformationHistory: Array.isArray(parsed.transformationHistory)
        ? parsed.transformationHistory
        : [],
      lesson: parsed.lesson ?? null,
      currentIndex: clampedIndex,
      elements: validElements,
      manualOverrides: overrides,
    };
  } catch (err) {
    return {
      valid: false,
      lesson: null,
      currentIndex: 0,
      elements: [],
      manualOverrides: createEmptyManualOverrides(),
      error: err instanceof Error ? err.message : "Failed to parse session JSON.",
    };
  }
}

export function persistActiveLessonSession(
  win: Window | null | undefined,
  params: {
    lesson: VisualLesson | null;
    currentIndex: number;
    elements: readonly ExcalidrawElement[];
    overrides?: ManualCanvasOverrides;
  },
): boolean {
  try {
    const storage = win?.localStorage;
    if (!storage) return false;
    storage.setItem(
      ACTIVE_LESSON_SESSION_STORAGE_KEY,
      serializeLessonSession(params),
    );
    return true;
  } catch {
    return false;
  }
}

export function loadSavedLessonSession(win: Window | null | undefined) {
  try {
    const storage = win?.localStorage;
    if (!storage) return null;
    const raw = storage.getItem(ACTIVE_LESSON_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const restored = restoreLessonSession(raw);
    if (!restored.valid) {
      storage.removeItem(ACTIVE_LESSON_SESSION_STORAGE_KEY);
      return null;
    }
    return restored;
  } catch {
    return null;
  }
}

export function clearSavedLessonSession(win: Window | null | undefined): void {
  try {
    win?.localStorage?.removeItem(ACTIVE_LESSON_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
