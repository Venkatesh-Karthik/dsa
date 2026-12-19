/**
 * DSA Notebook — Canonical Stateful DSA Model & Engine
 *
 * Single authoritative, coordinate-free state model for Data Structures & Algorithms.
 * Excalidraw elements are a live projection of this state, never the source of truth
 * for semantic structure or pointer bindings.
 */

import {
  createSemanticEntity,
  createSemanticRelationship,
  createSemanticState,
  type Entity,
  type Relationship,
  type SemanticState,
} from "../../codenora-app/ai/semantic-world";

// ============================================================================
// Core Semantic Types
// ============================================================================

export type DsaPrimitiveValue = string | number | boolean | null;

export interface ArrayElementNode {
  elementId: string;
  index: number;
  value: DsaPrimitiveValue;
}

export interface ArrayStructure {
  kind: "array";
  id: string;
  label?: string;
  elements: ArrayElementNode[];
  createdAt: number;
  updatedAt: number;
}

/**
 * Extensible union for future DSA structures (linked_list, stack, queue, tree, heap, graph).
 */
export type DsaStructure = ArrayStructure;

export type PointerBindingMode = "element" | "index";

export type PointerPlacement = "above" | "below";

export interface DsaPointer {
  id: string;
  name: string;
  targetStructureId: string;
  targetElementId: string | null;
  targetIndex: number | null;
  bindingMode: PointerBindingMode;
  placement: PointerPlacement;
  color?: string;
  detachedReason?: string;
  updatedAt: number;
}

export type DsaHighlightStyle =
  | "current"
  | "target"
  | "found"
  | "visited"
  | "compare"
  | "warning"
  | "eliminated"
  | "accent";

export interface DsaVariable {
  id: string;
  name: string;
  value: DsaPrimitiveValue;
  label?: string;
  highlight?: DsaHighlightStyle;
  updatedAt: number;
}

export interface DsaHighlight {
  id: string;
  structureId: string;
  elementId: string;
  index: number;
  style: DsaHighlightStyle;
  label?: string;
}

export type ComparisonOperandRef =
  | {
      kind: "array_element";
      arrayId: string;
      index: number;
    }
  | {
      kind: "variable";
      variableName: string;
    };

export type ComparisonOperandResolved =
  | {
      kind: "array_element";
      arrayId: string;
      elementId: string;
      index: number;
      value: DsaPrimitiveValue;
      displayLabel: string;
    }
  | {
      kind: "variable";
      variableName: string;
      value: DsaPrimitiveValue;
      displayLabel: string;
    };

export type ComparisonOperator = "<" | "<=" | ">" | ">=" | "==" | "!=";

export interface DsaComparison {
  id: string;
  left: ComparisonOperandResolved;
  right: ComparisonOperandResolved;
  operator?: ComparisonOperator;
  relation: "<" | ">" | "==";
  result?: boolean;
  label?: string;
  summary: string;
  createdAt: number;
}

export interface CanvasUserAnnotation {
  id: string;
  type: string;
  text?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasSelectionTarget {
  kind: "array_element" | "pointer" | "variable" | "annotation";
  structureId?: string;
  elementId?: string;
  index?: number;
  pointerId?: string;
  variableName?: string;
  annotationId?: string;
}

export interface CanvasSelectionSummary {
  elementIds: string[];
  dsaTargets: CanvasSelectionTarget[];
}

export interface DsaNotebookState {
  notebookId: string;
  pageId: string;
  version: number;
  updatedAt: number;
  structures: Record<string, DsaStructure>;
  pointers: Record<string, DsaPointer>;
  variables: Record<string, DsaVariable>;
  highlights: Record<string, DsaHighlight>;
  comparisons: DsaComparison[];
  userAnnotations: CanvasUserAnnotation[];
  selection: CanvasSelectionSummary;
}

export interface UserCanvasSyncPayload {
  elementValueEdits?: Array<{
    arrayId: string;
    elementId: string;
    index: number;
    value: string;
  }>;
  variableValueEdits?: Array<{
    name: string;
    value: string;
  }>;
  deletedStructureIds?: string[];
  deletedPointerIds?: string[];
  deletedVariableNames?: string[];
  userAnnotations?: CanvasUserAnnotation[];
  selection?: CanvasSelectionSummary;
}

// ============================================================================
// Structured Error Class
// ============================================================================

export class DsaStateError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DsaStateError";
    this.code = code;
    this.details = details;
  }
}

// ============================================================================
// Helpers
// ============================================================================

function cloneValue<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function slugifyId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseEditedPrimitive(
  rawText: string,
  previousValue: DsaPrimitiveValue,
): DsaPrimitiveValue {
  const trimmed = rawText.replace(/\r?\n/g, "").trim();
  if (trimmed === "null") {
    return null;
  }
  if (trimmed === "true") {
    return true;
  }
  if (trimmed === "false") {
    return false;
  }
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    // Preserve numeric type when edited text is numeric
    if (typeof previousValue === "number" || /^-?\d+(\.\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return rawText;
}

function comparePrimitiveValues(
  a: DsaPrimitiveValue,
  b: DsaPrimitiveValue,
): "<" | ">" | "==" {
  const aNum =
    typeof a === "number"
      ? a
      : typeof a === "string" && a.trim() !== "" && !Number.isNaN(Number(a))
        ? Number(a)
        : null;
  const bNum =
    typeof b === "number"
      ? b
      : typeof b === "string" && b.trim() !== "" && !Number.isNaN(Number(b))
        ? Number(b)
        : null;

  if (aNum !== null && bNum !== null) {
    if (aNum < bNum) return "<";
    if (aNum > bNum) return ">";
    return "==";
  }

  const aStr = String(a);
  const bStr = String(b);
  if (aStr < bStr) return "<";
  if (aStr > bStr) return ">";
  return "==";
}

function evaluateOperator(
  relation: "<" | ">" | "==",
  operator: ComparisonOperator,
): boolean {
  switch (operator) {
    case "<":
      return relation === "<";
    case "<=":
      return relation === "<" || relation === "==";
    case ">":
      return relation === ">";
    case ">=":
      return relation === ">" || relation === "==";
    case "==":
      return relation === "==";
    case "!=":
      return relation !== "==";
  }
}

// ============================================================================
// Canonical Stateful DSA Engine
// ============================================================================

export class DsaStateEngine {
  private state: DsaNotebookState;
  private elementSeq = 0;
  private arraySeq = 0;
  private comparisonSeq = 0;

  constructor(notebookId = "default", pageId = "page-1") {
    const now = Date.now();
    this.state = {
      notebookId,
      pageId,
      version: 1,
      updatedAt: now,
      structures: {},
      pointers: {},
      variables: {},
      highlights: {},
      comparisons: [],
      userAnnotations: [],
      selection: { elementIds: [], dsaTargets: [] },
    };
  }

  public getNotebookId(): string {
    return this.state.notebookId;
  }

  public getPageId(): string {
    return this.state.pageId;
  }

  public isEmpty(): boolean {
    return (
      Object.keys(this.state.structures).length === 0 &&
      Object.keys(this.state.pointers).length === 0 &&
      Object.keys(this.state.variables).length === 0 &&
      this.state.userAnnotations.length === 0
    );
  }

  public getSnapshot(): DsaNotebookState {
    return cloneValue(this.state);
  }

  public loadSnapshot(snapshot: DsaNotebookState): void {
    this.state = cloneValue(snapshot);
  }

  private bumpVersion(): void {
    this.state.version += 1;
    this.state.updatedAt = Date.now();
  }

  private nextElementId(arrayId: string): string {
    this.elementSeq += 1;
    return `${arrayId}_el_${this.elementSeq}`;
  }

  private requireArray(arrayId: string): ArrayStructure {
    const structure = this.state.structures[arrayId];
    if (!structure) {
      throw new DsaStateError(
        "ARRAY_NOT_FOUND",
        `Array '${arrayId}' was not found on the canvas.`,
        {
          arrayId,
          availableArrays: Object.keys(this.state.structures),
        },
      );
    }
    if (structure.kind !== "array") {
      throw new DsaStateError(
        "INVALID_STRUCTURE_KIND",
        `Structure '${arrayId}' is '${structure.kind}', expected 'array'.`,
        { arrayId, kind: structure.kind },
      );
    }
    return structure;
  }

  private validateIndex(
    array: ArrayStructure,
    index: number,
    allowEnd = false,
  ): void {
    const max = allowEnd ? array.elements.length : array.elements.length - 1;
    if (!Number.isInteger(index) || index < 0 || index > max) {
      throw new DsaStateError(
        "INDEX_OUT_OF_BOUNDS",
        `Index ${index} is out of bounds for array '${array.id}' (length ${array.elements.length}).`,
        {
          arrayId: array.id,
          index,
          length: array.elements.length,
          validRange: allowEnd
            ? `0..${array.elements.length}`
            : array.elements.length > 0
              ? `0..${array.elements.length - 1}`
              : "empty",
        },
      );
    }
  }

  private findPointer(pointerIdOrName: string): DsaPointer {
    if (this.state.pointers[pointerIdOrName]) {
      return this.state.pointers[pointerIdOrName];
    }
    const byName = Object.values(this.state.pointers).find(
      (p) => p.name === pointerIdOrName,
    );
    if (byName) {
      return byName;
    }
    throw new DsaStateError(
      "POINTER_NOT_FOUND",
      `Pointer '${pointerIdOrName}' was not found.`,
      {
        pointerId: pointerIdOrName,
        availablePointers: Object.values(this.state.pointers).map((p) => ({
          id: p.id,
          name: p.name,
        })),
      },
    );
  }

  private resyncIndicesAndHighlights(array: ArrayStructure): void {
    const indexByElementId = new Map<string, number>();
    array.elements.forEach((el, idx) => {
      el.index = idx;
      indexByElementId.set(el.elementId, idx);
    });

    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId !== array.id) continue;
      const newIdx = indexByElementId.get(hl.elementId);
      if (newIdx === undefined) {
        delete this.state.highlights[hlId];
      } else {
        hl.index = newIdx;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Array Operations
  // --------------------------------------------------------------------------

  public createArray(input: {
    id?: string;
    label?: string;
    values: DsaPrimitiveValue[];
    overwrite?: boolean;
  }): {
    array: ArrayStructure;
  } {
    if (!Array.isArray(input.values) || input.values.length === 0) {
      throw new DsaStateError(
        "INVALID_VALUES",
        "create_array requires a non-empty 'values' array.",
      );
    }

    let id = input.id ? slugifyId(input.id) : "";
    if (!id && input.label) {
      id = slugifyId(input.label);
    }
    if (!id) {
      this.arraySeq += 1;
      id = `arr_${this.arraySeq}`;
    }

    if (this.state.structures[id] && !input.overwrite) {
      throw new DsaStateError(
        "STRUCTURE_ALREADY_EXISTS",
        `Structure '${id}' already exists. Pass overwrite: true to replace it or choose a different id.`,
        { arrayId: id },
      );
    }

    if (this.state.structures[id] && input.overwrite) {
      this.removeStructureDependents(id);
    }

    const now = Date.now();
    const elements: ArrayElementNode[] = input.values.map((value, index) => ({
      elementId: this.nextElementId(id),
      index,
      value,
    }));

    const array: ArrayStructure = {
      kind: "array",
      id,
      label: input.label ?? id,
      elements,
      createdAt: now,
      updatedAt: now,
    };

    this.state.structures[id] = array;
    this.bumpVersion();

    return { array: cloneValue(array) };
  }

  public getArray(arrayId: string): {
    array: ArrayStructure;
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const array = this.requireArray(arrayId);
    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === arrayId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === arrayId,
    );
    return {
      array: cloneValue(array),
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public updateArrayElement(input: {
    arrayId: string;
    index: number;
    value: DsaPrimitiveValue;
  }): {
    array: ArrayStructure;
    updatedElement: ArrayElementNode;
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, false);

    const target = array.elements[input.index];
    target.value = input.value;
    array.updatedAt = Date.now();
    this.bumpVersion();

    return {
      array: cloneValue(array),
      updatedElement: cloneValue(target),
    };
  }

  public renameArray(input: { arrayId: string; label: string }): {
    array: ArrayStructure;
  } {
    const array = this.requireArray(input.arrayId);
    const trimmed = input.label.trim();
    if (!trimmed) {
      throw new DsaStateError("INVALID_INPUT", "Array label must be non-empty.");
    }
    array.label = trimmed;
    array.updatedAt = Date.now();
    this.bumpVersion();
    return { array: cloneValue(array) };
  }

  public duplicateArray(input: {
    arrayId: string;
    newId?: string;
    label?: string;
  }): {
    array: ArrayStructure;
  } {
    const source = this.requireArray(input.arrayId);
    const baseLabel = source.label || source.id;
    return this.createArray({
      id: input.newId,
      label: input.label ?? `${baseLabel}_copy`,
      values: source.elements.map((el) => el.value),
    });
  }

  public removeArray(input: { arrayId: string }): {
    removedArrayId: string;
  } {
    const array = this.requireArray(input.arrayId);
    this.removeStructureDependents(array.id);
    delete this.state.structures[array.id];
    this.bumpVersion();
    return { removedArrayId: array.id };
  }

  public insertElement(input: {
    arrayId: string;
    index: number;
    value: DsaPrimitiveValue;
  }): {
    array: ArrayStructure;
    insertedElement: ArrayElementNode;
    updatedPointers: DsaPointer[];
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, true);

    const insertedElement: ArrayElementNode = {
      elementId: this.nextElementId(array.id),
      index: input.index,
      value: input.value,
    };

    array.elements.splice(input.index, 0, insertedElement);
    this.resyncIndicesAndHighlights(array);

    const indexByElementId = new Map<string, number>();
    for (const el of array.elements) {
      indexByElementId.set(el.elementId, el.index);
    }

    const updatedPointers: DsaPointer[] = [];
    const now = Date.now();
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId !== array.id) continue;

      if (ptr.bindingMode === "element") {
        if (ptr.targetElementId) {
          const newIdx = indexByElementId.get(ptr.targetElementId);
          if (newIdx !== undefined) {
            ptr.targetIndex = newIdx;
            ptr.detachedReason = undefined;
          }
        }
      } else {
        // bindingMode === "index": stay pinned to numeric index
        if (ptr.targetIndex !== null && ptr.targetIndex < array.elements.length) {
          ptr.targetElementId = array.elements[ptr.targetIndex].elementId;
          ptr.detachedReason = undefined;
        }
      }
      ptr.updatedAt = now;
      updatedPointers.push(cloneValue(ptr));
    }

    array.updatedAt = now;
    this.bumpVersion();

    return {
      array: cloneValue(array),
      insertedElement: cloneValue(insertedElement),
      updatedPointers,
    };
  }

  public removeElement(input: {
    arrayId: string;
    index: number;
  }): {
    array: ArrayStructure;
    removedElement: ArrayElementNode;
    updatedPointers: DsaPointer[];
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, false);

    const [removedElement] = array.elements.splice(input.index, 1);
    this.resyncIndicesAndHighlights(array);

    const indexByElementId = new Map<string, number>();
    for (const el of array.elements) {
      indexByElementId.set(el.elementId, el.index);
    }

    const updatedPointers: DsaPointer[] = [];
    const now = Date.now();
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId !== array.id) continue;

      if (ptr.bindingMode === "element") {
        if (ptr.targetElementId === removedElement.elementId) {
          ptr.targetElementId = null;
          ptr.targetIndex = null;
          ptr.detachedReason = `Element at index ${input.index} (${String(removedElement.value)}) was removed.`;
        } else if (ptr.targetElementId) {
          const newIdx = indexByElementId.get(ptr.targetElementId);
          if (newIdx !== undefined) {
            ptr.targetIndex = newIdx;
          }
        }
      } else {
        // bindingMode === "index"
        if (ptr.targetIndex !== null) {
          if (ptr.targetIndex < array.elements.length) {
            ptr.targetElementId = array.elements[ptr.targetIndex].elementId;
            ptr.detachedReason = undefined;
          } else {
            ptr.targetElementId = null;
            ptr.targetIndex = null;
            ptr.detachedReason = `Index is out of bounds after removing element at index ${input.index} (new length ${array.elements.length}).`;
          }
        }
      }
      ptr.updatedAt = now;
      updatedPointers.push(cloneValue(ptr));
    }

    array.updatedAt = now;
    this.bumpVersion();

    return {
      array: cloneValue(array),
      removedElement: cloneValue(removedElement),
      updatedPointers,
    };
  }

  public swapElements(input: {
    arrayId: string;
    indexA: number;
    indexB: number;
  }): {
    array: ArrayStructure;
    swappedIndices: [number, number];
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.indexA, false);
    this.validateIndex(array, input.indexB, false);

    if (input.indexA !== input.indexB) {
      const aVal = array.elements[input.indexA].value;
      const bVal = array.elements[input.indexB].value;
      array.elements[input.indexA].value = bVal;
      array.elements[input.indexB].value = aVal;
      array.updatedAt = Date.now();
      this.bumpVersion();
    }

    return {
      array: cloneValue(array),
      swappedIndices: [input.indexA, input.indexB],
    };
  }

  // --------------------------------------------------------------------------
  // Pointer Operations (Semantic References)
  // --------------------------------------------------------------------------

  public createPointer(input: {
    id?: string;
    name: string;
    arrayId: string;
    index: number;
    bindingMode?: PointerBindingMode;
    placement?: PointerPlacement;
    color?: string;
    overwrite?: boolean;
  }): {
    pointer: DsaPointer;
  } {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new DsaStateError(
        "INVALID_POINTER_NAME",
        "Pointer name must be a non-empty string.",
      );
    }

    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, false);

    const id = input.id ? slugifyId(input.id) : slugifyId(trimmedName);
    if (!id) {
      throw new DsaStateError(
        "INVALID_POINTER_ID",
        `Cannot derive valid pointer id from '${input.name}'.`,
      );
    }

    if (this.state.pointers[id] && !input.overwrite) {
      throw new DsaStateError(
        "POINTER_ALREADY_EXISTS",
        `Pointer '${id}' already exists. Use move_pointer to reposition it or pass overwrite: true.`,
        { pointerId: id },
      );
    }

    const targetEl = array.elements[input.index];
    const pointer: DsaPointer = {
      id,
      name: trimmedName,
      targetStructureId: array.id,
      targetElementId: targetEl.elementId,
      targetIndex: input.index,
      bindingMode: input.bindingMode ?? "element",
      placement: input.placement ?? "above",
      color: input.color,
      updatedAt: Date.now(),
    };

    this.state.pointers[id] = pointer;
    this.bumpVersion();

    return { pointer: cloneValue(pointer) };
  }

  public movePointer(input: {
    pointerId: string;
    index: number;
    arrayId?: string;
    placement?: PointerPlacement;
  }): {
    pointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const targetArrayId = input.arrayId ?? pointer.targetStructureId;
    const array = this.requireArray(targetArrayId);
    this.validateIndex(array, input.index, false);

    const targetEl = array.elements[input.index];
    pointer.targetStructureId = array.id;
    pointer.targetElementId = targetEl.elementId;
    pointer.targetIndex = input.index;
    if (input.placement) {
      pointer.placement = input.placement;
    }
    pointer.detachedReason = undefined;
    pointer.updatedAt = Date.now();
    this.bumpVersion();

    return { pointer: cloneValue(pointer) };
  }

  public removePointer(input: { pointerId: string }): {
    removedPointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const snapshot = cloneValue(pointer);
    delete this.state.pointers[pointer.id];
    this.bumpVersion();

    return { removedPointer: snapshot };
  }

  public updatePointer(input: {
    pointerId: string;
    name?: string;
    arrayId?: string;
    index?: number;
    bindingMode?: PointerBindingMode;
  }): {
    pointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const targetArrayId = input.arrayId ?? pointer.targetStructureId;
    const array = this.requireArray(targetArrayId);
    const targetIndex =
      input.index !== undefined
        ? input.index
        : pointer.targetIndex !== null
          ? Math.min(pointer.targetIndex, Math.max(0, array.elements.length - 1))
          : 0;
    this.validateIndex(array, targetIndex, false);

    if (input.name !== undefined) {
      const nextName = input.name.trim();
      if (!nextName) {
        throw new DsaStateError(
          "INVALID_INPUT",
          "Pointer name must be non-empty.",
        );
      }
      pointer.name = nextName;
    }

    if (input.bindingMode !== undefined) {
      pointer.bindingMode = input.bindingMode;
    }

    const targetEl = array.elements[targetIndex];
    pointer.targetStructureId = array.id;
    pointer.targetElementId = targetEl.elementId;
    pointer.targetIndex = targetIndex;
    pointer.detachedReason = undefined;
    pointer.updatedAt = Date.now();
    this.bumpVersion();

    return { pointer: cloneValue(pointer) };
  }

  // --------------------------------------------------------------------------
  // Variable Operations
  // --------------------------------------------------------------------------

  public createVariable(input: {
    name: string;
    value: DsaPrimitiveValue;
    label?: string;
    highlight?: DsaHighlightStyle;
    overwrite?: boolean;
  }): {
    variable: DsaVariable;
  } {
    const name = input.name.trim();
    if (!name) {
      throw new DsaStateError(
        "INVALID_VARIABLE_NAME",
        "Variable name must be non-empty.",
      );
    }

    if (this.state.variables[name] && !input.overwrite) {
      throw new DsaStateError(
        "VARIABLE_ALREADY_EXISTS",
        `Variable '${name}' already exists. Use set_variable to update it or pass overwrite: true.`,
        { name },
      );
    }

    const variable: DsaVariable = {
      id: `var_${slugifyId(name) || name}`,
      name,
      value: input.value,
      label: input.label,
      highlight: input.highlight,
      updatedAt: Date.now(),
    };

    this.state.variables[name] = variable;
    this.bumpVersion();

    return { variable: cloneValue(variable) };
  }

  public setVariable(input: {
    name: string;
    value: DsaPrimitiveValue;
    highlight?: DsaHighlightStyle;
    createIfMissing?: boolean;
  }): {
    variable: DsaVariable;
    created: boolean;
  } {
    const name = input.name.trim();
    const existing = this.state.variables[name];
    if (!existing) {
      if (input.createIfMissing) {
        const res = this.createVariable({
          name,
          value: input.value,
          highlight: input.highlight,
        });
        return { variable: res.variable, created: true };
      }
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${name}' was not found. Call create_variable first or pass createIfMissing: true.`,
        {
          name,
          availableVariables: Object.keys(this.state.variables),
        },
      );
    }

    existing.value = input.value;
    if (input.highlight !== undefined) {
      existing.highlight = input.highlight;
    }
    existing.updatedAt = Date.now();
    this.bumpVersion();

    return { variable: cloneValue(existing), created: false };
  }

  public renameVariable(input: { oldName: string; newName: string }): {
    variable: DsaVariable;
  } {
    const oldName = input.oldName.trim();
    const newName = input.newName.trim();
    const existing = this.state.variables[oldName];
    if (!existing) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${oldName}' was not found.`,
      );
    }
    if (!newName) {
      throw new DsaStateError(
        "INVALID_VARIABLE_NAME",
        "Variable name must be non-empty.",
      );
    }
    if (oldName !== newName) {
      if (this.state.variables[newName]) {
        throw new DsaStateError(
          "VARIABLE_ALREADY_EXISTS",
          `Variable '${newName}' already exists.`,
        );
      }
      delete this.state.variables[oldName];
      existing.name = newName;
      existing.id = `var_${slugifyId(newName) || newName}`;
      this.state.variables[newName] = existing;
    }
    existing.updatedAt = Date.now();
    this.bumpVersion();
    return { variable: cloneValue(existing) };
  }

  public removeVariable(input: { name: string }): {
    removedVariableName: string;
  } {
    const name = input.name.trim();
    if (!this.state.variables[name]) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${name}' was not found.`,
      );
    }
    delete this.state.variables[name];
    this.state.comparisons = this.state.comparisons.filter(
      (cmp) =>
        !(cmp.left.kind === "variable" && cmp.left.variableName === name) &&
        !(cmp.right.kind === "variable" && cmp.right.variableName === name),
    );
    this.bumpVersion();
    return { removedVariableName: name };
  }

  // --------------------------------------------------------------------------
  // Comparison & Highlight Operations
  // --------------------------------------------------------------------------

  private resolveComparisonOperand(
    ref: ComparisonOperandRef,
  ): ComparisonOperandResolved {
    if (ref.kind === "array_element") {
      const array = this.requireArray(ref.arrayId);
      this.validateIndex(array, ref.index, false);
      const el = array.elements[ref.index];
      return {
        kind: "array_element",
        arrayId: array.id,
        elementId: el.elementId,
        index: ref.index,
        value: el.value,
        displayLabel: `${array.label || array.id}[${ref.index}]`,
      };
    }

    const variable = this.state.variables[ref.variableName];
    if (!variable) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${ref.variableName}' was not found for comparison.`,
        {
          variableName: ref.variableName,
          availableVariables: Object.keys(this.state.variables),
        },
      );
    }

    return {
      kind: "variable",
      variableName: variable.name,
      value: variable.value,
      displayLabel: variable.name,
    };
  }

  public compareElements(input: {
    left: ComparisonOperandRef;
    right: ComparisonOperandRef;
    operator?: ComparisonOperator;
    label?: string;
    highlightOperands?: boolean;
    append?: boolean;
  }): {
    comparison: DsaComparison;
  } {
    const left = this.resolveComparisonOperand(input.left);
    const right = this.resolveComparisonOperand(input.right);
    const relation = comparePrimitiveValues(left.value, right.value);
    const result = input.operator
      ? evaluateOperator(relation, input.operator)
      : undefined;

    const opText = input.operator ?? relation;
    const resultSuffix = result !== undefined ? ` -> ${result}` : "";
    const summary = `${left.displayLabel} (${String(left.value)}) ${opText} ${right.displayLabel} (${String(right.value)})${resultSuffix}`;

    this.comparisonSeq += 1;
    const comparison: DsaComparison = {
      id: `cmp_${this.comparisonSeq}`,
      left,
      right,
      operator: input.operator,
      relation,
      result,
      label: input.label,
      summary,
      createdAt: Date.now(),
    };

    if (input.append) {
      this.state.comparisons.push(comparison);
    } else {
      this.state.comparisons = [comparison];
    }

    if (input.highlightOperands !== false) {
      if (left.kind === "array_element") {
        this.state.highlights[left.elementId] = {
          id: left.elementId,
          structureId: left.arrayId,
          elementId: left.elementId,
          index: left.index,
          style: "compare",
          label: input.label,
        };
      }
      if (right.kind === "array_element") {
        this.state.highlights[right.elementId] = {
          id: right.elementId,
          structureId: right.arrayId,
          elementId: right.elementId,
          index: right.index,
          style: "compare",
          label: input.label,
        };
      }
    }

    this.bumpVersion();
    return { comparison: cloneValue(comparison) };
  }

  public highlightElements(input: {
    arrayId: string;
    indices: number[];
    style?: DsaHighlightStyle;
    label?: string;
    replace?: boolean;
  }): {
    highlights: DsaHighlight[];
  } {
    const array = this.requireArray(input.arrayId);
    if (!Array.isArray(input.indices) || input.indices.length === 0) {
      throw new DsaStateError(
        "INVALID_INDICES",
        "highlight_elements requires a non-empty 'indices' array.",
      );
    }

    for (const idx of input.indices) {
      this.validateIndex(array, idx, false);
    }

    if (input.replace) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === array.id) {
          delete this.state.highlights[hlId];
        }
      }
    }

    const style = input.style ?? "current";
    const updated: DsaHighlight[] = [];
    for (const idx of input.indices) {
      const el = array.elements[idx];
      const highlight: DsaHighlight = {
        id: el.elementId,
        structureId: array.id,
        elementId: el.elementId,
        index: idx,
        style,
        label: input.label,
      };
      this.state.highlights[el.elementId] = highlight;
      updated.push(cloneValue(highlight));
    }

    this.bumpVersion();
    return { highlights: updated };
  }

  public clearHighlights(input?: {
    arrayId?: string;
    clearComparisons?: boolean;
  }): {
    clearedHighlights: number;
    clearedComparisons: number;
  } {
    let clearedHighlights = 0;
    if (input?.arrayId) {
      this.requireArray(input.arrayId);
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === input.arrayId) {
          delete this.state.highlights[hlId];
          clearedHighlights += 1;
        }
      }
    } else {
      clearedHighlights = Object.keys(this.state.highlights).length;
      this.state.highlights = {};
    }

    let clearedComparisons = 0;
    if (input?.clearComparisons !== false) {
      clearedComparisons = this.state.comparisons.length;
      this.state.comparisons = [];
    }

    if (clearedHighlights > 0 || clearedComparisons > 0) {
      this.bumpVersion();
    }

    return { clearedHighlights, clearedComparisons };
  }

  // --------------------------------------------------------------------------
  // Inspection & Listing
  // --------------------------------------------------------------------------

  public listStructures(): {
    notebookId: string;
    pageId: string;
    version: number;
    structures: Array<{
      id: string;
      kind: string;
      label?: string;
      length: number;
      values: DsaPrimitiveValue[];
    }>;
    pointers: Array<{
      id: string;
      name: string;
      targetStructureId: string;
      targetIndex: number | null;
      bindingMode: PointerBindingMode;
      detachedReason?: string;
    }>;
    variables: Array<{
      name: string;
      value: DsaPrimitiveValue;
    }>;
  } {
    return {
      notebookId: this.state.notebookId,
      pageId: this.state.pageId,
      version: this.state.version,
      structures: Object.values(this.state.structures).map((s) => ({
        id: s.id,
        kind: s.kind,
        label: s.label,
        length: s.elements.length,
        values: s.elements.map((e) => e.value),
      })),
      pointers: Object.values(this.state.pointers).map((p) => ({
        id: p.id,
        name: p.name,
        targetStructureId: p.targetStructureId,
        targetIndex: p.targetIndex,
        bindingMode: p.bindingMode,
        detachedReason: p.detachedReason,
      })),
      variables: Object.values(this.state.variables).map((v) => ({
        name: v.name,
        value: v.value,
      })),
    };
  }

  public getCanvasState(): DsaNotebookState {
    return this.getSnapshot();
  }

  // --------------------------------------------------------------------------
  // Manual Browser Canvas Synchronization (Human -> Canonical State)
  // --------------------------------------------------------------------------

  private removeStructureDependents(structureId: string): void {
    for (const [ptrId, ptr] of Object.entries(this.state.pointers)) {
      if (ptr.targetStructureId === structureId) {
        delete this.state.pointers[ptrId];
      }
    }
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === structureId) {
        delete this.state.highlights[hlId];
      }
    }
    this.state.comparisons = this.state.comparisons.filter((cmp) => {
      const leftMatches =
        cmp.left.kind === "array_element" && cmp.left.arrayId === structureId;
      const rightMatches =
        cmp.right.kind === "array_element" && cmp.right.arrayId === structureId;
      return !leftMatches && !rightMatches;
    });
  }

  public applyUserCanvasSync(payload: UserCanvasSyncPayload): {
    semanticChanged: boolean;
    state: DsaNotebookState;
  } {
    let semanticChanged = false;

    if (payload.deletedStructureIds) {
      for (const structureId of payload.deletedStructureIds) {
        if (this.state.structures[structureId]) {
          delete this.state.structures[structureId];
          this.removeStructureDependents(structureId);
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedPointerIds) {
      for (const pointerId of payload.deletedPointerIds) {
        if (this.state.pointers[pointerId]) {
          delete this.state.pointers[pointerId];
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedVariableNames) {
      for (const varName of payload.deletedVariableNames) {
        if (this.state.variables[varName]) {
          delete this.state.variables[varName];
          semanticChanged = true;
        }
      }
    }

    if (payload.elementValueEdits) {
      for (const edit of payload.elementValueEdits) {
        const array = this.state.structures[edit.arrayId];
        if (!array) continue;
        const target =
          array.elements.find((e) => e.elementId === edit.elementId) ??
          array.elements[edit.index];
        if (!target) continue;

        const nextVal = parseEditedPrimitive(edit.value, target.value);
        if (nextVal !== target.value) {
          target.value = nextVal;
          array.updatedAt = Date.now();
          semanticChanged = true;
        }
      }
    }

    if (payload.variableValueEdits) {
      for (const edit of payload.variableValueEdits) {
        const variable = this.state.variables[edit.name];
        if (!variable) continue;
        const nextVal = parseEditedPrimitive(edit.value, variable.value);
        if (nextVal !== variable.value) {
          variable.value = nextVal;
          variable.updatedAt = Date.now();
          semanticChanged = true;
        }
      }
    }

    if (payload.userAnnotations !== undefined) {
      const prevJson = JSON.stringify(this.state.userAnnotations);
      const nextJson = JSON.stringify(payload.userAnnotations);
      if (prevJson !== nextJson) {
        this.state.userAnnotations = cloneValue(payload.userAnnotations);
        semanticChanged = true;
      }
    }

    if (payload.selection !== undefined) {
      const prevSel = JSON.stringify(this.state.selection);
      const nextSel = JSON.stringify(payload.selection);
      if (prevSel !== nextSel) {
        this.state.selection = cloneValue(payload.selection);
        semanticChanged = true;
      }
    }

    if (semanticChanged) {
      this.bumpVersion();
    }

    return {
      semanticChanged,
      state: this.getSnapshot(),
    };
  }

  // --------------------------------------------------------------------------
  // Projection to Existing SemanticWorld Model (codenora-app/ai/semantic-world)
  // --------------------------------------------------------------------------

  public projectToSemanticState(): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (const array of Object.values(this.state.structures)) {
      entities.set(
        array.id,
        createSemanticEntity(
          array.id,
          "ArrayContainer",
          array.label || array.id,
          { length: array.elements.length },
          { semanticRole: "CONTAINER" },
        ),
      );

      for (const el of array.elements) {
        const hl = this.state.highlights[el.elementId];
        entities.set(
          el.elementId,
          createSemanticEntity(
            el.elementId,
            "ArrayElement",
            String(el.value),
            {
              index: el.index,
              containerId: array.id,
              highlight: hl?.style,
            },
            {
              value: el.value,
              state: hl?.style,
              semanticRole: "VALUE",
            },
          ),
        );
        relationships.set(
          `contains_${array.id}_${el.elementId}`,
          createSemanticRelationship(
            `contains_${array.id}_${el.elementId}`,
            array.id,
            el.elementId,
            "contains",
          ),
        );
      }
    }

    for (const ptr of Object.values(this.state.pointers)) {
      entities.set(
        ptr.id,
        createSemanticEntity(
          ptr.id,
          "Pointer",
          ptr.name,
          {
            bindingMode: ptr.bindingMode,
            targetStructureId: ptr.targetStructureId,
            targetIndex: ptr.targetIndex ?? undefined,
          },
          {
            value: ptr.targetIndex,
            state: ptr.detachedReason ? "detached" : "bound",
            semanticRole: "REFERENCE",
          },
        ),
      );
      if (ptr.targetElementId) {
        relationships.set(
          `points_${ptr.id}_${ptr.targetElementId}`,
          createSemanticRelationship(
            `points_${ptr.id}_${ptr.targetElementId}`,
            ptr.id,
            ptr.targetElementId,
            "points-to",
          ),
        );
      }
    }

    for (const variable of Object.values(this.state.variables)) {
      entities.set(
        variable.id,
        createSemanticEntity(
          variable.id,
          "Variable",
          `${variable.name} = ${String(variable.value)}`,
          { highlight: variable.highlight },
          {
            value: variable.value,
            semanticRole: "VARIABLE",
          },
        ),
      );
    }

    return createSemanticState(this.state.version, `dsa-state-${this.state.version}`, {
      name: `Notebook ${this.state.notebookId}`,
      entities,
      relationships,
      observations: this.state.comparisons.map((c) => c.summary),
    });
  }
}
