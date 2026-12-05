/**
 * SMART ZERO — Formal Transformation Operation Contract
 *
 * Defines strict, allowlisted, inspectable transformation operations with:
 * - operationId & contract version
 * - target IDs, preconditions, inputs, expectedOutputs
 * - semanticChanges & relationshipChanges
 * - inverse operation descriptors for deterministic undo/redo & replay
 * - postconditions & recoverable failure reporting
 *
 * No arbitrary JS/eval execution is permitted anywhere in transformation execution.
 */

import { CONTRACT_VERSIONS } from "./versions";
import { checkOperationCapability } from "./capability-manifest";
import { sanitizeModelPayload, sanitizeUntrustedString } from "./security-sanitizer";

export interface TransformationCondition {
  kind:
    | "entity_exists"
    | "entity_absent"
    | "relationship_exists"
    | "relationship_absent"
    | "non_empty_input"
    | "custom";
  targetId?: string;
  field?: string;
  description: string;
}

export interface SemanticChangeRecord {
  entityId: string;
  changeType: "create" | "update" | "highlight" | "move" | "resize" | "delete" | "group" | "ungroup";
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface RelationshipChangeRecord {
  relationshipId: string;
  changeType: "create" | "update" | "delete";
  from?: string;
  to?: string;
  relationType?: string;
}

export interface FormalTransformationOperation {
  operationId: string;
  operationVersion: string;
  stepId?: string;
  targetIds: string[];
  inputs: Record<string, unknown>;
  preconditions: TransformationCondition[];
  expectedOutputs?: Record<string, unknown>;
  semanticChanges?: SemanticChangeRecord[];
  relationshipChanges?: RelationshipChangeRecord[];
  inverse?: {
    operationId: string;
    targetIds: string[];
    inputs: Record<string, unknown>;
  };
  postconditions: TransformationCondition[];
  onFailure: "abort_step" | "rollback_operation" | "skip_with_warning";
}

export interface OperationExecutionState {
  entities: Map<string, any>;
  relationships: Map<string, any>;
  groups: Map<string, any>;
}

export interface OperationHandlerResult {
  success: boolean;
  error?: string;
  semanticChanges: SemanticChangeRecord[];
  relationshipChanges: RelationshipChangeRecord[];
  inverse?: {
    operationId: string;
    targetIds: string[];
    inputs: Record<string, unknown>;
  };
}

export type FormalOperationExecutor = (
  state: OperationExecutionState,
  op: FormalTransformationOperation,
) => OperationHandlerResult;

export interface RegisteredOperationContract {
  operationId: string;
  version: string;
  requiredInputs: string[];
  defaultPreconditions: (op: FormalTransformationOperation) => TransformationCondition[];
  defaultPostconditions: (op: FormalTransformationOperation) => TransformationCondition[];
  execute: FormalOperationExecutor;
}

function cloneEntitySnapshot(entity: any): Record<string, unknown> | undefined {
  if (!entity || typeof entity !== "object") return undefined;
  return JSON.parse(JSON.stringify(entity));
}

function ensureTargetId(op: FormalTransformationOperation, prefix: string): string {
  if (op.targetIds.length > 0 && op.targetIds[0]) {
    return op.targetIds[0];
  }
  const inputId = typeof op.inputs.id === "string" && op.inputs.id ? op.inputs.id : undefined;
  if (inputId) return inputId;
  const targetId = typeof op.inputs.target === "string" && op.inputs.target ? op.inputs.target : undefined;
  if (targetId) return targetId;
  return `${prefix}-${Date.now().toString(36)}`;
}

function upsertSemanticEntity(
  state: OperationExecutionState,
  id: string,
  entity: Record<string, unknown>,
  changeType: SemanticChangeRecord["changeType"],
): OperationHandlerResult {
  const existing = state.entities.get(id);
  const before = cloneEntitySnapshot(existing);
  const nextEntity = existing
    ? {
        ...existing,
        ...entity,
        id,
        properties: {
          ...(existing.properties || {}),
          ...((entity.properties as Record<string, unknown>) || {}),
        },
      }
    : { ...entity, id };

  state.entities.set(id, nextEntity);

  return {
    success: true,
    semanticChanges: [
      {
        entityId: id,
        changeType: existing ? "update" : changeType,
        before,
        after: cloneEntitySnapshot(nextEntity),
      },
    ],
    relationshipChanges: [],
    inverse: existing
      ? {
          operationId: "update",
          targetIds: [id],
          inputs: { target: id, ...(before || {}) },
        }
      : {
          operationId: "delete",
          targetIds: [id],
          inputs: { target: id },
        },
  };
}

class TransformationOperationRegistryImpl {
  private readonly contracts = new Map<string, RegisteredOperationContract>();

  register(contract: RegisteredOperationContract): void {
    this.contracts.set(contract.operationId, contract);
  }

  get(operationId: string): RegisteredOperationContract | undefined {
    return this.contracts.get(operationId);
  }

  has(operationId: string): boolean {
    return this.contracts.has(operationId);
  }

  listIds(): string[] {
    return Array.from(this.contracts.keys());
  }
}

export const TransformationOperationRegistry = new TransformationOperationRegistryImpl();

// Register deterministic create_* entity handlers
const SIMPLE_UPSERT_KINDS: Array<{
  opId: string;
  entityType: string;
  semanticRole: string;
  buildProps: (inputs: Record<string, unknown>) => { label: string; properties: Record<string, unknown> };
}> = [
  {
    opId: "create_array",
    entityType: "ArrayCell",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Array"),
      properties: { elements: Array.isArray(i.elements) ? i.elements : [], style: i.style },
    }),
  },
  {
    opId: "create_tree",
    entityType: "TreeNode",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Tree"),
      properties: { root: i.root, nodes: i.nodes, style: i.style },
    }),
  },
  {
    opId: "create_graph",
    entityType: "GraphNode",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Graph"),
      properties: { nodes: i.nodes, edges: i.edges, directed: Boolean(i.directed), style: i.style },
    }),
  },
  {
    opId: "create_linked_list",
    entityType: "ListNode",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Linked List"),
      properties: { elements: i.elements, variant: i.variant || "singly", style: i.style },
    }),
  },
  {
    opId: "create_stack",
    entityType: "ArrayCell",
    semanticRole: "stack",
    buildProps: (i) => ({
      label: String(i.label || "Stack"),
      properties: { elements: Array.isArray(i.elements) ? i.elements : [], structure: "stack", style: i.style },
    }),
  },
  {
    opId: "create_queue",
    entityType: "ArrayCell",
    semanticRole: "queue",
    buildProps: (i) => ({
      label: String(i.label || "Queue"),
      properties: { elements: Array.isArray(i.elements) ? i.elements : [], structure: "queue", style: i.style },
    }),
  },
  {
    opId: "create_matrix",
    entityType: "Table",
    semanticRole: "table",
    buildProps: (i) => ({
      label: String(i.label || "Matrix"),
      properties: {
        tableName: String(i.label || "Matrix"),
        variant: "matrix",
        columns: i.colHeaders || i.columns || [],
        headers: i.colHeaders || i.columns || [],
        rowHeaders: i.rowHeaders || [],
        rows: i.rows || [],
        highlights: i.highlights || [],
        isSupporting: true,
      },
    }),
  },
  {
    opId: "create_box",
    entityType: "Box",
    semanticRole: "container",
    buildProps: (i) => ({
      label: String(i.label || ""),
      properties: {
        role: i.role,
        style: i.style,
        relativeTo: i.relativeTo,
        placement: i.placement,
      },
    }),
  },
  {
    opId: "create_circle",
    entityType: "Circle",
    semanticRole: "node",
    buildProps: (i) => ({
      label: String(i.label || ""),
      properties: {
        role: i.role,
        style: i.style,
        relativeTo: i.relativeTo,
        placement: i.placement,
      },
    }),
  },
  {
    opId: "create_text",
    entityType: "Annotation",
    semanticRole: "label",
    buildProps: (i) => ({
      label: String(i.text || i.label || ""),
      properties: {
        color: (i.style as Record<string, unknown> | undefined)?.color,
        highlight: i.highlight,
        relativeTo: i.relativeTo,
        placement: i.placement,
      },
    }),
  },
  {
    opId: "create_divider",
    entityType: "Divider",
    semanticRole: "divider",
    buildProps: (i) => ({
      label: String(i.label || ""),
      properties: { width: i.width, style: i.style },
    }),
  },
  {
    opId: "create_explanation_block",
    entityType: "ExplanationBlock",
    semanticRole: "explanation",
    buildProps: (i) => ({
      label: String(i.title || i.label || "Explanation"),
      properties: {
        title: i.title,
        explanation: i.explanation,
        calculations: i.calculations,
        insight: i.insight,
        relativeTo: i.relativeTo,
        placement: i.placement || "below",
        isSupporting: true,
      },
    }),
  },
  {
    opId: "create_visual_element",
    entityType: "VisualElement",
    semanticRole: "visual_element",
    buildProps: (i) => ({
      label: String(i.label || i.title || i.elementType || "Element"),
      properties: {
        ...(typeof i.properties === "object" && i.properties ? (i.properties as Record<string, unknown>) : {}),
        elementType: i.elementType,
        title: i.title,
        relativeTo: i.relativeTo,
        placement: i.placement,
        style: i.style,
      },
    }),
  },
];

for (const cfg of SIMPLE_UPSERT_KINDS) {
  TransformationOperationRegistry.register({
    operationId: cfg.opId,
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["id"],
    defaultPreconditions: () => [],
    defaultPostconditions: (op) => [
      {
        kind: "entity_exists",
        targetId: ensureTargetId(op, cfg.opId),
        description: `Entity created/updated by ${cfg.opId}`,
      },
    ],
    execute: (state, op) => {
      const id = ensureTargetId(op, cfg.opId);
      const { label, properties } = cfg.buildProps(op.inputs);
      return upsertSemanticEntity(
        state,
        id,
        {
          id,
          type: cfg.entityType,
          label,
          semanticRole: cfg.semanticRole,
          properties,
        },
        "create",
      );
    },
  });
}

// Connection creation (`create_arrow`, `connect`)
for (const connOp of ["create_arrow", "connect"] as const) {
  TransformationOperationRegistry.register({
    operationId: connOp,
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["from", "to"],
    defaultPreconditions: () => [],
    defaultPostconditions: (op) => {
      const relId =
        ensureTargetId(op, "rel") ||
        `${String(op.inputs.from)}->${String(op.inputs.to)}`;
      return [
        {
          kind: "relationship_exists",
          targetId: relId,
          description: `Relationship ${relId} must exist after ${connOp}`,
        },
      ];
    },
    execute: (state, op) => {
      const from = String(op.inputs.from || "");
      const to = String(op.inputs.to || "");
      if (!from || !to) {
        return {
          success: false,
          error: `${connOp} requires 'from' and 'to'`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      const id =
        (typeof op.inputs.id === "string" && op.inputs.id) ||
        op.targetIds[0] ||
        `rel-${from}-${to}-${Date.now().toString(36)}`;
      const rel = {
        id,
        type: String(op.inputs.role || op.inputs.relationType || "connects"),
        sourceId: from,
        targetId: to,
        label: op.inputs.label ? String(op.inputs.label) : undefined,
        directed: op.inputs.direction !== "none",
      };
      state.relationships.set(id, rel);
      return {
        success: true,
        semanticChanges: [],
        relationshipChanges: [
          {
            relationshipId: id,
            changeType: "create",
            from,
            to,
            relationType: rel.type,
          },
        ],
        inverse: {
          operationId: "disconnect",
          targetIds: [id],
          inputs: { target: id, from, to },
        },
      };
    },
  });
}

TransformationOperationRegistry.register({
  operationId: "disconnect",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: [],
  defaultPreconditions: () => [],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const target = typeof op.inputs.target === "string" ? op.inputs.target : op.targetIds[0];
    const from = typeof op.inputs.from === "string" ? op.inputs.from : undefined;
    const to = typeof op.inputs.to === "string" ? op.inputs.to : undefined;
    const removed: RelationshipChangeRecord[] = [];
    let firstRemoved: any;

    if (target && state.relationships.has(target)) {
      firstRemoved = state.relationships.get(target);
      state.relationships.delete(target);
      removed.push({
        relationshipId: target,
        changeType: "delete",
        from: firstRemoved?.sourceId,
        to: firstRemoved?.targetId,
      });
    } else if (from && to) {
      for (const [id, rel] of Array.from(state.relationships.entries())) {
        if (rel.sourceId === from && rel.targetId === to) {
          if (!firstRemoved) firstRemoved = rel;
          state.relationships.delete(id);
          removed.push({ relationshipId: id, changeType: "delete", from, to });
        }
      }
    }

    return {
      success: true,
      semanticChanges: [],
      relationshipChanges: removed,
      inverse: firstRemoved
        ? {
            operationId: "connect",
            targetIds: [firstRemoved.id],
            inputs: {
              id: firstRemoved.id,
              from: firstRemoved.sourceId,
              to: firstRemoved.targetId,
              label: firstRemoved.label,
            },
          }
        : undefined,
    };
  },
});

TransformationOperationRegistry.register({
  operationId: "annotate_pointer",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["id", "label", "target", "placement"],
  defaultPreconditions: (op) =>
    typeof op.inputs.target === "string"
      ? [
          {
            kind: "entity_exists",
            targetId: op.inputs.target,
            description: `Pointer target '${op.inputs.target}' exists`,
          },
        ]
      : [],
  defaultPostconditions: (op) => [
    {
      kind: "entity_exists",
      targetId: ensureTargetId(op, "ptr"),
      description: "Pointer annotation exists",
    },
  ],
  execute: (state, op) => {
    const id = ensureTargetId(op, "ptr");
    const target = String(op.inputs.target || "");
    const label = String(op.inputs.label || "PTR");
    const placement = String(op.inputs.placement || "above");
    return upsertSemanticEntity(
      state,
      id,
      {
        id,
        type: "Pointer",
        label,
        semanticRole: "pointer",
        properties: {
          targetId: target,
          placement,
          color: op.inputs.color,
          offset: op.inputs.offset,
          relativeTo: target,
        },
      },
      "create",
    );
  },
});

TransformationOperationRegistry.register({
  operationId: "highlight",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target"],
  defaultPreconditions: (op) => [
    {
      kind: "entity_exists",
      targetId: ensureTargetId(op, "target"),
      description: "Target entity exists to highlight",
    },
  ],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const targetId = ensureTargetId(op, "target");
    const existing = state.entities.get(targetId);
    if (!existing) {
      return {
        success: false,
        error: `highlight: target '${targetId}' not found`,
        semanticChanges: [],
        relationshipChanges: [],
      };
    }
    const before = cloneEntitySnapshot(existing);
    const next = {
      ...existing,
      properties: {
        ...(existing.properties || {}),
        highlighted: true,
        highlightColor: op.inputs.color || "yellow",
        emphasis: op.inputs.emphasis || "primary",
        message: op.inputs.message,
      },
    };
    state.entities.set(targetId, next);
    return {
      success: true,
      semanticChanges: [
        { entityId: targetId, changeType: "highlight", before, after: cloneEntitySnapshot(next) },
      ],
      relationshipChanges: [],
      inverse: {
        operationId: "unhighlight",
        targetIds: [targetId],
        inputs: { target: targetId },
      },
    };
  },
});

TransformationOperationRegistry.register({
  operationId: "unhighlight",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target"],
  defaultPreconditions: () => [],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const targetId = ensureTargetId(op, "target");
    const existing = state.entities.get(targetId);
    if (!existing) {
      return { success: true, semanticChanges: [], relationshipChanges: [] };
    }
    const before = cloneEntitySnapshot(existing);
    const props = { ...(existing.properties || {}) };
    const prevColor = props.highlightColor;
    props.highlighted = false;
    delete props.highlightColor;
    delete props.emphasis;
    const next = { ...existing, properties: props };
    state.entities.set(targetId, next);
    return {
      success: true,
      semanticChanges: [
        { entityId: targetId, changeType: "highlight", before, after: cloneEntitySnapshot(next) },
      ],
      relationshipChanges: [],
      inverse: {
        operationId: "highlight",
        targetIds: [targetId],
        inputs: { target: targetId, color: prevColor || "yellow" },
      },
    };
  },
});

for (const updateOp of ["update", "update_visual_element"] as const) {
  TransformationOperationRegistry.register({
    operationId: updateOp,
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target"],
    defaultPreconditions: (op) => [
      {
        kind: "entity_exists",
        targetId: ensureTargetId(op, "target"),
        description: `Entity must exist for ${updateOp}`,
      },
    ],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const existing = state.entities.get(targetId);
      if (!existing) {
        return {
          success: false,
          error: `${updateOp}: target '${targetId}' not found`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      const before = cloneEntitySnapshot(existing);
      const nextProps: Record<string, unknown> = { ...(existing.properties || {}) };
      for (const key of ["value", "state", "style", "rows", "columns", "series", "title"]) {
        if (op.inputs[key] !== undefined) nextProps[key] = op.inputs[key];
      }
      if (op.inputs.properties && typeof op.inputs.properties === "object") {
        Object.assign(nextProps, op.inputs.properties as Record<string, unknown>);
      }
      const next = {
        ...existing,
        label: op.inputs.label !== undefined ? String(op.inputs.label) : existing.label,
        properties: nextProps,
      };
      state.entities.set(targetId, next);
      return {
        success: true,
        semanticChanges: [
          { entityId: targetId, changeType: "update", before, after: cloneEntitySnapshot(next) },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "update",
          targetIds: [targetId],
          inputs: { target: targetId, label: before?.label, properties: before?.properties },
        },
      };
    },
  });
}

TransformationOperationRegistry.register({
  operationId: "move",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target", "destination"],
  defaultPreconditions: (op) => [
    {
      kind: "entity_exists",
      targetId: ensureTargetId(op, "target"),
      description: "Target exists to move",
    },
  ],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const targetId = ensureTargetId(op, "target");
    const existing = state.entities.get(targetId);
    if (!existing) {
      return {
        success: false,
        error: `move: target '${targetId}' not found`,
        semanticChanges: [],
        relationshipChanges: [],
      };
    }
    const before = cloneEntitySnapshot(existing);
    const dest = op.inputs.destination as Record<string, unknown> | undefined;
    const next = {
      ...existing,
      properties: {
        ...(existing.properties || {}),
        relativeTo: dest?.relativeTo,
        placement: dest?.placement,
      },
    };
    state.entities.set(targetId, next);
    return {
      success: true,
      semanticChanges: [
        { entityId: targetId, changeType: "move", before, after: cloneEntitySnapshot(next) },
      ],
      relationshipChanges: [],
      inverse: {
        operationId: "move",
        targetIds: [targetId],
        inputs: {
          target: targetId,
          destination: {
            relativeTo: (before?.properties as Record<string, unknown> | undefined)?.relativeTo,
            placement: (before?.properties as Record<string, unknown> | undefined)?.placement,
          },
        },
      },
    };
  },
});

TransformationOperationRegistry.register({
  operationId: "resize",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target", "size"],
  defaultPreconditions: (op) => [
    {
      kind: "entity_exists",
      targetId: ensureTargetId(op, "target"),
      description: "Target exists to resize",
    },
  ],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const targetId = ensureTargetId(op, "target");
    const existing = state.entities.get(targetId);
    if (!existing) {
      return {
        success: false,
        error: `resize: target '${targetId}' not found`,
        semanticChanges: [],
        relationshipChanges: [],
      };
    }
    const before = cloneEntitySnapshot(existing);
    const next = {
      ...existing,
      properties: {
        ...(existing.properties || {}),
        sizeToken: op.inputs.size,
      },
    };
    state.entities.set(targetId, next);
    return {
      success: true,
      semanticChanges: [
        { entityId: targetId, changeType: "resize", before, after: cloneEntitySnapshot(next) },
      ],
      relationshipChanges: [],
      inverse: {
        operationId: "resize",
        targetIds: [targetId],
        inputs: {
          target: targetId,
          size: (before?.properties as Record<string, unknown> | undefined)?.sizeToken || "md",
        },
      },
    };
  },
});

TransformationOperationRegistry.register({
  operationId: "delete",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target"],
  defaultPreconditions: () => [],
  defaultPostconditions: (op) => [
    {
      kind: "entity_absent",
      targetId: ensureTargetId(op, "target"),
      description: "Deleted entity is no longer present",
    },
  ],
  execute: (state, op) => {
    const targetId = ensureTargetId(op, "target");
    const existing = state.entities.get(targetId);
    if (!existing) {
      return { success: true, semanticChanges: [], relationshipChanges: [] };
    }
    const before = cloneEntitySnapshot(existing);
    state.entities.delete(targetId);
    return {
      success: true,
      semanticChanges: [{ entityId: targetId, changeType: "delete", before }],
      relationshipChanges: [],
      inverse: {
        operationId: "update",
        targetIds: [targetId],
        inputs: { target: targetId, ...(before || {}) },
      },
    };
  },
});

TransformationOperationRegistry.register({
  operationId: "reorder",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target"],
  defaultPreconditions: () => [],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const targetId = ensureTargetId(op, "target");
    const swapWith = typeof op.inputs.swapWith === "string" ? op.inputs.swapWith : undefined;
    const a = state.entities.get(targetId);
    if (!a) {
      return {
        success: false,
        error: `reorder: target '${targetId}' not found`,
        semanticChanges: [],
        relationshipChanges: [],
      };
    }
    if (swapWith) {
      const b = state.entities.get(swapWith);
      if (!b) {
        return {
          success: false,
          error: `reorder: swapWith '${swapWith}' not found`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      const beforeA = cloneEntitySnapshot(a);
      const beforeB = cloneEntitySnapshot(b);
      const nextA = { ...a, label: b.label, properties: { ...(a.properties || {}), value: b.properties?.value } };
      const nextB = { ...b, label: a.label, properties: { ...(b.properties || {}), value: a.properties?.value } };
      state.entities.set(targetId, nextA);
      state.entities.set(swapWith, nextB);
      return {
        success: true,
        semanticChanges: [
          { entityId: targetId, changeType: "update", before: beforeA, after: cloneEntitySnapshot(nextA) },
          { entityId: swapWith, changeType: "update", before: beforeB, after: cloneEntitySnapshot(nextB) },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "reorder",
          targetIds: [targetId, swapWith],
          inputs: { target: targetId, swapWith },
        },
      };
    }
    return { success: true, semanticChanges: [], relationshipChanges: [] };
  },
});

TransformationOperationRegistry.register({
  operationId: "group",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["id", "targets"],
  defaultPreconditions: () => [],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const groupId = ensureTargetId(op, "group");
    const targets = Array.isArray(op.inputs.targets)
      ? op.inputs.targets.map(String)
      : op.targetIds;
    state.groups.set(groupId, {
      id: groupId,
      label: String(op.inputs.label || groupId),
      memberIds: targets,
      style: op.inputs.style,
    });
    return {
      success: true,
      semanticChanges: [{ entityId: groupId, changeType: "group", after: { memberIds: targets } }],
      relationshipChanges: [],
      inverse: {
        operationId: "ungroup",
        targetIds: [groupId],
        inputs: { target: groupId },
      },
    };
  },
});

TransformationOperationRegistry.register({
  operationId: "ungroup",
  version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
  requiredInputs: ["target"],
  defaultPreconditions: () => [],
  defaultPostconditions: () => [],
  execute: (state, op) => {
    const groupId = ensureTargetId(op, "group");
    const existing = state.groups.get(groupId);
    state.groups.delete(groupId);
    return {
      success: true,
      semanticChanges: existing ? [{ entityId: groupId, changeType: "ungroup", before: existing }] : [],
      relationshipChanges: [],
      inverse: existing
        ? {
            operationId: "group",
            targetIds: existing.memberIds || [],
            inputs: { id: groupId, targets: existing.memberIds || [], label: existing.label },
          }
        : undefined,
    };
  },
});

/**
 * Evaluates preconditions or postconditions deterministically against current state.
 */
export function evaluateConditions(
  state: OperationExecutionState,
  conditions: TransformationCondition[],
): { satisfied: boolean; failures: string[] } {
  const failures: string[] = [];
  for (const cond of conditions) {
    if (cond.kind === "entity_exists" && cond.targetId) {
      if (!state.entities.has(cond.targetId)) {
        failures.push(`Precondition/postcondition failed: entity '${cond.targetId}' must exist (${cond.description})`);
      }
    } else if (cond.kind === "entity_absent" && cond.targetId) {
      if (state.entities.has(cond.targetId)) {
        failures.push(`Precondition/postcondition failed: entity '${cond.targetId}' must be absent (${cond.description})`);
      }
    } else if (cond.kind === "relationship_exists" && cond.targetId) {
      if (!state.relationships.has(cond.targetId)) {
        failures.push(`Relationship '${cond.targetId}' must exist (${cond.description})`);
      }
    } else if (cond.kind === "relationship_absent" && cond.targetId) {
      if (state.relationships.has(cond.targetId)) {
        failures.push(`Relationship '${cond.targetId}' must be absent (${cond.description})`);
      }
    }
  }
  return { satisfied: failures.length === 0, failures };
}

/**
 * Converts a legacy Visual DSL action object into a validated FormalTransformationOperation.
 */
export function toFormalTransformationOperation(
  rawOp: Record<string, unknown>,
  stepId?: string,
): FormalTransformationOperation | null {
  const { value: sanitized } = sanitizeModelPayload<Record<string, unknown>>(rawOp);
  const opId = sanitizeUntrustedString(
    String(sanitized.type || sanitized.op || sanitized.operationId || ""),
    100,
  ).value.trim();
  if (!opId) return null;

  const contract = TransformationOperationRegistry.get(opId);
  const targetIds: string[] = [];
  if (typeof sanitized.target === "string" && sanitized.target) targetIds.push(sanitized.target);
  if (typeof sanitized.id === "string" && sanitized.id && !targetIds.includes(sanitized.id)) {
    targetIds.push(sanitized.id);
  }
  if (Array.isArray(sanitized.targets)) {
    for (const t of sanitized.targets) {
      if (typeof t === "string" && t && !targetIds.includes(t)) targetIds.push(t);
    }
  }

  const formal: FormalTransformationOperation = {
    operationId: opId,
    operationVersion: contract?.version || CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    stepId,
    targetIds,
    inputs: sanitized,
    preconditions: [],
    postconditions: [],
    onFailure: "rollback_operation",
  };
  if (contract) {
    formal.preconditions = contract.defaultPreconditions(formal);
    formal.postconditions = contract.defaultPostconditions(formal);
  }
  return formal;
}

export interface FormalExecutionReport {
  success: boolean;
  operationId: string;
  errors: string[];
  semanticChanges: SemanticChangeRecord[];
  relationshipChanges: RelationshipChangeRecord[];
  inverse?: FormalTransformationOperation["inverse"];
}

/**
 * Executes a FormalTransformationOperation deterministically with:
 * - Capability manifest allowlist enforcement
 * - Precondition verification
 * - Snapshot & automatic rollback on failure/postcondition violation
 * - Inverse metadata generation for undo/redo & replay
 */
export function executeFormalOperation(
  state: OperationExecutionState,
  operation: FormalTransformationOperation,
): FormalExecutionReport {
  const capCheck = checkOperationCapability(operation.operationId);
  if (!capCheck.supported) {
    return {
      success: false,
      operationId: operation.operationId,
      errors: [capCheck.reason || `Unsupported operation '${operation.operationId}'`],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  const contract = TransformationOperationRegistry.get(operation.operationId);
  if (!contract) {
    return {
      success: false,
      operationId: operation.operationId,
      errors: [`No deterministic handler registered for '${operation.operationId}'`],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  const preCheck = evaluateConditions(state, operation.preconditions || []);
  if (!preCheck.satisfied) {
    return {
      success: false,
      operationId: operation.operationId,
      errors: preCheck.failures,
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  // Snapshot affected state for atomic rollback if postconditions fail
  const prevEntities = new Map(state.entities);
  const prevRelationships = new Map(state.relationships);
  const prevGroups = new Map(state.groups);

  const result = contract.execute(state, operation);
  if (!result.success) {
    state.entities = prevEntities;
    state.relationships = prevRelationships;
    state.groups = prevGroups;
    return {
      success: false,
      operationId: operation.operationId,
      errors: [result.error || `Operation '${operation.operationId}' failed`],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  const postCheck = evaluateConditions(state, operation.postconditions || []);
  if (!postCheck.satisfied) {
    state.entities = prevEntities;
    state.relationships = prevRelationships;
    state.groups = prevGroups;
    return {
      success: false,
      operationId: operation.operationId,
      errors: postCheck.failures,
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  return {
    success: true,
    operationId: operation.operationId,
    errors: [],
    semanticChanges: result.semanticChanges,
    relationshipChanges: result.relationshipChanges,
    inverse: result.inverse || operation.inverse,
  };
}

/**
 * Deterministically reverses a previously executed FormalTransformationOperation
 * using its recorded inverse descriptor (supporting undo/redo and step rollback).
 */
export function rollbackFormalOperation(
  state: OperationExecutionState,
  inverse: FormalTransformationOperation["inverse"],
): FormalExecutionReport {
  if (!inverse) {
    return {
      success: false,
      operationId: "rollback",
      errors: ["No inverse operation recorded for rollback"],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  // Note: for entity recreation via inverse "update" after delete, ensure placeholder exists
  if (
    inverse.operationId === "update" &&
    inverse.targetIds[0] &&
    !state.entities.has(inverse.targetIds[0])
  ) {
    const id = inverse.targetIds[0];
    state.entities.set(id, {
      id,
      type: String(inverse.inputs.type || "Box"),
      label: String(inverse.inputs.label || ""),
      properties: (inverse.inputs.properties as Record<string, unknown>) || {},
    });
    return {
      success: true,
      operationId: "rollback:restore_entity",
      errors: [],
      semanticChanges: [{ entityId: id, changeType: "create" }],
      relationshipChanges: [],
    };
  }

  const formalInverse: FormalTransformationOperation = {
    operationId: inverse.operationId,
    operationVersion: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    targetIds: inverse.targetIds,
    inputs: inverse.inputs,
    preconditions: [],
    postconditions: [],
    onFailure: "skip_with_warning",
  };
  return executeFormalOperation(state, formalInverse);
}
