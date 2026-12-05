/**
 * Scene State Management
 *
 * Encapsulates complete, immutable semantic scene snapshots.
 * Every timeline step is represented by a complete SceneState.
 */

import {
  type SceneGraph,
  type SemanticEntity,
  type SemanticRelationship,
  type SemanticAnnotation,
  type SemanticEntityId,
  createEmptySceneGraph,
  cloneSceneGraph,
  addEntity,
  addRelationship,
} from "./scene-graph";

import type { LayoutPoint, LayoutBounds } from "./layout-engine";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { VisualElementRegistry } from "./visual-elements/element-registry";
import { isInternalIdentifierText } from "./visual-reasoning/text-sanitizer";
import type {
  VisualAction,
  CreateTreeAction,
  CreateArrayAction,
  CreateGraphAction,
  CreateLinkedListAction,
  CreateStackAction,
  CreateQueueAction,
  CreateMatrixAction,
  CreateBoxAction,
  CreateCircleAction,
  CreateTextAction,
  CreateArrowAction,
  AnnotatePointerAction,
} from "./visual-dsl";

/**
 * Removes all entities and attached relationships belonging to a container ID
 * so updated container snapshots never retain stale or duplicated items.
 */
export function purgeContainerFromGraph(
  graph: SceneGraph,
  containerId: string,
  primitiveTypes?: string[],
): void {
  const toDelete: string[] = [];
  for (const [eId, ent] of graph.entities.entries()) {
    const matchesContainer =
      ent.properties?.containerId === containerId ||
      ent.properties?.listId === containerId ||
      ent.properties?.treeId === containerId ||
      ent.properties?.graphId === containerId ||
      eId === containerId ||
      eId.startsWith(`${containerId}-`);
    const matchesType =
      !primitiveTypes || primitiveTypes.includes(ent.primitiveType);
    if (matchesContainer && matchesType) {
      toDelete.push(eId);
    }
  }
  for (const id of toDelete) {
    graph.entities.delete(id);
    for (const [rId, rel] of graph.relationships.entries()) {
      if (rel.sourceEntityId === id || rel.targetEntityId === id) {
        graph.relationships.delete(rId);
      }
    }
    for (const [aId, ann] of graph.annotations.entries()) {
      if (ann.targetEntityId === id) {
        graph.annotations.delete(aId);
      }
    }
  }
}

export interface SceneState {
  /** The complete semantic graph of entities and relationships */
  graph: SceneGraph;
  /** Spatial layout positions assigned deterministically to each entity */
  layoutState?: Map<SemanticEntityId, LayoutPoint>;
  /** Overall bounding box of the visual scene */
  layoutBounds?: LayoutBounds;
  /** Timestamp / version index of this state */
  version?: number;
}

/**
 * Creates a new SceneState instance
 */
export function createSceneState(
  graph: SceneGraph,
  layoutState?: Map<SemanticEntityId, LayoutPoint>,
  layoutBounds?: LayoutBounds,
  version?: number,
): SceneState {
  return {
    graph,
    layoutState: layoutState ? new Map(layoutState) : undefined,
    layoutBounds: layoutBounds ? { ...layoutBounds } : undefined,
    version,
  };
}

/**
 * Performs a deep clone of a SceneState ensuring absolute immutability
 */
export function cloneSceneState(state: SceneState): SceneState {
  return {
    graph: cloneSceneGraph(state.graph),
    layoutState: state.layoutState ? new Map(state.layoutState) : undefined,
    layoutBounds: state.layoutBounds ? { ...state.layoutBounds } : undefined,
    version: state.version,
  };
}

/**
 * Normalizes an entity ID so semantic references remain stable whether prefixed or bare
 */
export function normalizeEntityId(containerId: string, nodeId: string): string {
  if (nodeId.startsWith(`${containerId}-`)) {
    return nodeId;
  }
  return `${containerId}-${nodeId}`;
}

/**
 * Compiles legacy or action-based VisualAction[] into a canonical SceneGraph
 */
export function createSceneGraphFromActions(
  actions: readonly VisualAction[],
  metadata?: SceneGraph["metadata"],
): SceneGraph {
  const graph = createEmptySceneGraph(metadata);

  for (const action of actions) {
    switch ((action as any).type) {
      case "create_tree": {
        const tree = action as CreateTreeAction;
        const treeId = tree.id || "tree";
        graph.metadata = {
          ...(graph.metadata || {}),
          conceptType: "tree",
          rootEntityId: normalizeEntityId(treeId, tree.root),
        };

        for (const node of tree.nodes) {
          const entityId = normalizeEntityId(treeId, node.id);
          const rawNodeLabel =
            typeof (node as any).label === "string"
              ? (node as any).label
              : undefined;
          const bfMatch = rawNodeLabel?.match(/bf\s*[:=]\s*([+-]?\d+)/i);
          const balanceFactor =
            typeof (node as any).balanceFactor === "number"
              ? (node as any).balanceFactor
              : bfMatch
              ? parseInt(bfMatch[1], 10)
              : undefined;
          const entity: SemanticEntity = {
            id: entityId,
            primitiveType: "TreeNode",
            semanticRole: node.id === tree.root ? "root" : "tree-node",
            value: node.value,
            label: String(node.value),
            properties: {
              rawId: node.id,
              treeId,
              highlight: node.highlight,
              balanceFactor,
              left: node.left
                ? normalizeEntityId(treeId, node.left)
                : undefined,
              right: node.right
                ? normalizeEntityId(treeId, node.right)
                : undefined,
              children: node.children
                ? node.children.map((c) => normalizeEntityId(treeId, c))
                : undefined,
            },
          };
          addEntity(graph, entity);
        }

        // Establish first-class relationships for tree edges
        for (const node of tree.nodes) {
          const fromId = normalizeEntityId(treeId, node.id);
          if (node.left) {
            const toId = normalizeEntityId(treeId, node.left);
            addRelationship(graph, {
              id: `edge-${fromId}-${toId}`,
              type: "leftOf",
              sourceEntityId: fromId,
              targetEntityId: toId,
              properties: { directed: true },
            });
          }
          if (node.right) {
            const toId = normalizeEntityId(treeId, node.right);
            addRelationship(graph, {
              id: `edge-${fromId}-${toId}`,
              type: "rightOf",
              sourceEntityId: fromId,
              targetEntityId: toId,
              properties: { directed: true },
            });
          }
          if (node.children) {
            for (const child of node.children) {
              const toId = normalizeEntityId(treeId, child);
              addRelationship(graph, {
                id: `edge-${fromId}-${toId}`,
                type: "parentOf",
                sourceEntityId: fromId,
                targetEntityId: toId,
                properties: { directed: true },
              });
            }
          }
        }
        break;
      }

      case "create_array": {
        const arr = action as CreateArrayAction;
        const arrId = arr.id || "array";
        purgeContainerFromGraph(graph, arrId, ["ArrayCell"]);
        if (!graph.metadata?.conceptType) {
          graph.metadata = {
            ...(graph.metadata || {}),
            conceptType: "array",
            title: arr.label,
          };
        }

        for (let i = 0; i < arr.elements.length; i++) {
          const el = arr.elements[i];
          const cellId = `${arrId}-${i}`;
          addEntity(graph, {
            id: cellId,
            primitiveType: "ArrayCell",
            semanticRole: "array-element",
            value: el.value,
            label: String(el.value),
            properties: {
              index: i,
              containerId: arrId,
              highlight: el.highlight,
              arrayTitle: arr.label,
            },
          });
        }
        break;
      }

      case "create_graph": {
        const g = action as CreateGraphAction;
        const graphId = g.id || "graph";
        purgeContainerFromGraph(graph, graphId, ["GraphNode"]);
        graph.metadata = {
          ...(graph.metadata || {}),
          conceptType: "graph",
          title: g.label,
        };

        for (const node of g.nodes) {
          const nodeId = normalizeEntityId(graphId, node.id);
          addEntity(graph, {
            id: nodeId,
            primitiveType: "GraphNode",
            semanticRole: "graph-node",
            value: node.value ?? node.label,
            label: node.label,
            properties: {
              rawId: node.id,
              graphId,
              highlight: node.highlight,
              value: node.value,
            },
          });
        }

        for (const edge of g.edges) {
          const fromId = normalizeEntityId(graphId, edge.from);
          const toId = normalizeEntityId(graphId, edge.to);
          addRelationship(graph, {
            id: `edge-${fromId}-${toId}`,
            type: edge.directed ? "sendsTo" : "connects",
            sourceEntityId: fromId,
            targetEntityId: toId,
            label:
              edge.label ||
              (edge.weight != null ? String(edge.weight) : undefined),
            properties: {
              directed: edge.directed ?? g.directed ?? true,
              weight: edge.weight,
              highlight: edge.highlight,
            },
          });
        }
        break;
      }

      case "create_linked_list": {
        const list = action as CreateLinkedListAction;
        const listId = list.id || "list";
        graph.metadata = {
          ...(graph.metadata || {}),
          conceptType: "linked_list",
          title: list.label,
        };

        let prevId: string | null = null;
        for (let i = 0; i < list.elements.length; i++) {
          const el = list.elements[i];
          const rawId = (el as any).id ? String((el as any).id) : undefined;
          const nodeId =
            rawId ||
            (el.value !== undefined ? `node-${el.value}` : `${listId}-${i}`);
          const indexAlias = `${listId}-${i}`;
          const entData = {
            id: nodeId,
            primitiveType: "LinkedListNode" as const,
            semanticRole: i === 0 ? ("head" as const) : ("list-node" as const),
            value: el.value,
            label: String(el.value),
            properties: {
              index: i,
              containerId: listId,
              listId,
              rawId: rawId || String(el.value ?? i),
              highlight: el.highlight,
              aliasIndex: indexAlias,
            },
          };
          addEntity(graph, entData);

          if (indexAlias !== nodeId && !graph.entities.has(indexAlias)) {
            addEntity(graph, {
              ...entData,
              id: indexAlias,
              properties: {
                ...entData.properties,
                isAliasOf: nodeId,
              },
            });
          }

          if (rawId) {
            const aliasId = `${listId}-${rawId}`;
            if (aliasId !== nodeId && !graph.entities.has(aliasId)) {
              addEntity(graph, {
                ...entData,
                id: aliasId,
                properties: {
                  ...entData.properties,
                  isAliasOf: nodeId,
                },
              });
            }
          }

          if (prevId) {
            addRelationship(graph, {
              id: `edge-${prevId}-${nodeId}`,
              type: "next",
              sourceEntityId: prevId,
              targetEntityId: nodeId,
              properties: { directed: true },
            });
            if (list.variant === "doubly") {
              addRelationship(graph, {
                id: `edge-${nodeId}-${prevId}`,
                type: "previous",
                sourceEntityId: nodeId,
                targetEntityId: prevId,
                properties: { directed: true },
              });
            }
          }
          prevId = nodeId;
        }
        break;
      }

      case "create_stack": {
        const stack = action as CreateStackAction;
        const stackId = stack.id || "stack";
        purgeContainerFromGraph(graph, stackId, ["StackFrame"]);
        if (!graph.metadata?.conceptType) {
          graph.metadata = {
            ...(graph.metadata || {}),
            conceptType: "stack",
            title: stack.label,
          };
        }

        for (let i = 0; i < stack.elements.length; i++) {
          const el = stack.elements[i];
          const frameId = `${stackId}-${i}`;
          addEntity(graph, {
            id: frameId,
            primitiveType: "StackFrame",
            semanticRole: i === 0 ? "top" : "stack-element",
            value: el.value,
            label: String(el.value),
            properties: {
              index: i,
              containerId: stackId,
              stackLabel: stack.label,
              highlight: el.highlight,
            },
          });
        }
        break;
      }

      case "create_queue": {
        const queue = action as CreateQueueAction;
        const queueId = queue.id || "queue";
        purgeContainerFromGraph(graph, queueId, ["QueueElement", "QueueItem"]);
        if (!graph.metadata?.conceptType) {
          graph.metadata = {
            ...(graph.metadata || {}),
            conceptType: "queue",
            title: queue.label,
          };
        }

        for (let i = 0; i < queue.elements.length; i++) {
          const el = queue.elements[i];
          const cellId = `${queueId}-${i}`;
          addEntity(graph, {
            id: cellId,
            primitiveType: "QueueItem",
            semanticRole:
              i === 0
                ? "front"
                : i === queue.elements.length - 1
                ? "back"
                : "queue-element",
            value: el.value,
            label: String(el.value),
            properties: {
              index: i,
              containerId: queueId,
              queueLabel: queue.label,
              highlight: el.highlight,
              isSupporting: true,
            },
          });
        }
        break;
      }

      case "create_matrix": {
        const matrix = action as CreateMatrixAction;
        const matrixId = matrix.id || "matrix";
        purgeContainerFromGraph(graph, matrixId, ["Table"]);
        const rows = Array.isArray(matrix.rows) ? matrix.rows : [];
        const rawHighlight = matrix.highlights?.[0]?.row;
        const rowHighlight =
          typeof rawHighlight === "number" && rows.length > 0
            ? Math.max(0, Math.min(rawHighlight, rows.length - 1))
            : undefined;
        addEntity(graph, {
          id: matrixId,
          primitiveType: "Table",
          semanticRole: "table",
          label: matrix.label || "Table",
          value: matrix.label || "Table",
          properties: {
            tableName: matrix.label || "Table",
            columns: matrix.colHeaders || [],
            headers: matrix.colHeaders || [],
            rows,
            highlights: matrix.highlights || [],
            highlightRowIndex: rowHighlight,
            isSupporting: true,
          },
        });
        break;
      }

      case "create_table": {
        const tbl = action as any;
        const tblId = tbl.id || "table-main";
        purgeContainerFromGraph(graph, tblId, ["Table"]);
        const rows = Array.isArray(tbl.rows) ? tbl.rows : [];
        const rawHighlight = tbl.highlightRowIndex;
        const rowHighlight =
          typeof rawHighlight === "number" && rows.length > 0
            ? Math.max(0, Math.min(rawHighlight, rows.length - 1))
            : undefined;
        addEntity(graph, {
          id: tblId,
          primitiveType: "Table",
          semanticRole: "table",
          label: tbl.label || tbl.tableName || "Table",
          value: tbl.label || tbl.tableName || "Table",
          properties: {
            tableName: tbl.label || tbl.tableName || "Table",
            columns: tbl.columns || tbl.headers || [],
            headers: tbl.headers || tbl.columns || [],
            rows,
            highlightRowIndex: rowHighlight,
            isSupporting: true,
          },
        });
        break;
      }

      case "create_box":
      case "create_circle": {
        const box = action as CreateBoxAction | CreateCircleAction;
        const entityId = box.id;
        if (
          /^t\d+[-_]op\d+/i.test(entityId) ||
          /^op-\d+/i.test(entityId) ||
          /^step-\d+/i.test(entityId) ||
          /^conn-/i.test(entityId) ||
          /^trans-/i.test(entityId) ||
          /^arrow/i.test(entityId) ||
          /^edge/i.test(entityId) ||
          /^rel-/i.test(entityId) ||
          /^ptr-/i.test(entityId) ||
          /^callout/i.test(entityId) ||
          entityId.toLowerCase() === "focuscomponent" ||
          entityId.toLowerCase() === "activecomponents" ||
          entityId.toLowerCase() === "create_arrow" ||
          entityId.toLowerCase() === "root"
        ) {
          break;
        }
        const isCircle = action.type === "create_circle";
        const boxAny = box as any;
        addEntity(graph, {
          id: entityId,
          primitiveType: "GenericEntity",
          semanticRole: box.role || "entity",
          label: "label" in box ? box.label : undefined,
          properties: {
            shape: isCircle ? "ellipse" : "rectangle",
            color: box.style?.color,
            fill: box.style?.fill,
            relativeTo: boxAny.relativeTo ?? boxAny.position?.relativeTo,
            placement: boxAny.placement ?? boxAny.position?.placement,
          },
        });
        break;
      }

      case "create_text": {
        const text = action as CreateTextAction;
        const textAny = text as any;
        addEntity(graph, {
          id: text.id,
          primitiveType: "Annotation",
          semanticRole: text.role || "label",
          label: text.text,
          properties: {
            color: text.style?.color,
            relativeTo: textAny.relativeTo ?? textAny.position?.relativeTo,
            placement: textAny.placement ?? textAny.position?.placement,
          },
        });
        break;
      }

      case "create_visual_element": {
        const ve = action as any;
        const elementTypeStr = String(ve.elementType || "rectangle");
        const regDef = VisualElementRegistry.get(elementTypeStr);
        const isConnectorType =
          regDef?.category === "connectors" ||
          /^(?:co[nm]n?|connector)_(?:straight|elbow|curved|orthogonal|bidirectional|dashed)$/i.test(
            elementTypeStr,
          );
        const from = String(
          ve.from || ve.source || ve.properties?.from || ve.properties?.source || "",
        ).trim();
        const to = String(
          ve.to || ve.target || ve.properties?.to || ve.properties?.target || "",
        ).trim();
        if (isConnectorType) {
          if (from && to) {
            const rawEdgeLabel =
              ve.label && !isInternalIdentifierText(String(ve.label))
                ? String(ve.label)
                : ve.title && !isInternalIdentifierText(String(ve.title))
                ? String(ve.title)
                : undefined;
            addRelationship(graph, {
              id: ve.id || `conn-${from}-${to}`,
              type: ve.role || "connects",
              sourceEntityId: from,
              targetEntityId: to,
              label: rawEdgeLabel,
              properties: {
                directed: ve.direction !== "none",
                color: ve.style?.color,
                elbowed: elementTypeStr.includes("elbow") || ve.style?.elbowed,
              },
            });
          }
          break;
        }
        const candidateLabel = [ve.label, ve.title, ve.properties?.title, ve.properties?.label]
          .find((v) => typeof v === "string" && v.trim() && !isInternalIdentifierText(v));
        const safeLabel =
          (candidateLabel ? String(candidateLabel).trim() : "") ||
          regDef?.displayName ||
          "";
        addEntity(graph, {
          id: ve.id,
          primitiveType: elementTypeStr,
          semanticRole: ve.properties?.semanticRole || "visual-element",
          label: safeLabel,
          value: safeLabel,
          properties: {
            ...(ve.properties || {}),
            title:
              ve.title && !isInternalIdentifierText(String(ve.title))
                ? ve.title
                : ve.properties?.title,
            elementType: elementTypeStr,
            color: ve.style?.color,
            fill: ve.style?.fill,
            relativeTo: ve.relativeTo ?? ve.position?.relativeTo ?? ve.properties?.relativeTo,
            placement: ve.placement ?? ve.position?.placement ?? ve.properties?.placement,
          },
        });
        break;
      }

      case "create_arrow":
      case "connect": {
        const arrow = action as any;
        const from = String(arrow.from || arrow.source || "").trim();
        const to = String(arrow.to || arrow.target || "").trim();
        if (!from || !to) break;
        const relType = arrow.role || "connects";
        const duplicate = Array.from(graph.relationships.values()).find(
          (r) =>
            r.sourceEntityId === from &&
            r.targetEntityId === to &&
            r.type === relType &&
            (!arrow.label || r.label === arrow.label),
        );
        if (duplicate) {
          if (arrow.label && !duplicate.label) duplicate.label = arrow.label;
          break;
        }
        const rawArrowLabel =
          arrow.label && !isInternalIdentifierText(String(arrow.label))
            ? arrow.label
            : undefined;
        addRelationship(graph, {
          id: arrow.id || `conn-${from}-${to}`,
          type: relType,
          sourceEntityId: from,
          targetEntityId: to,
          label: rawArrowLabel,
          properties: {
            directed: arrow.direction !== "none",
            color: arrow.style?.color,
            elbowed: arrow.style?.elbowed,
          },
        });
        break;
      }

      case "annotate_pointer": {
        const ptr = action as AnnotatePointerAction;
        graph.annotations.set(ptr.id, {
          id: ptr.id,
          targetEntityId: ptr.target,
          type: "pointer",
          text: ptr.label,
          placement: ptr.placement,
          color: ptr.color,
          properties: {
            offset: ptr.offset,
          },
        });
        break;
      }

      case "highlight": {
        // Apply highlight directly to the target entity in the graph
        const hl = action as any;
        const target = graph.entities.get(hl.target);
        if (target) {
          target.properties = {
            ...(target.properties || {}),
            highlight: hl.color || hl.emphasis || "accent",
          };
        }
        break;
      }
    }
  }

  return graph;
}

/**
 * Counts authoritative visible domain elements represented by a SceneState
 * (expanding compound VisualElement entities like mind maps, science organelles,
 * molecules, comparison cards, and timelines into their semantic unit counts
 * so Inspector metrics match the rendered whiteboard).
 */
export function countAuthoritativeVisibleEntities(
  state: SceneState | null | undefined,
  liveElements?: readonly ExcalidrawElement[],
): number {
  const entities = state?.graph?.entities;
  if (entities && entities.size > 0) {
    let total = 0;
    for (const ent of entities.values()) {
      const props = ent.properties || {};
      const elType = String(props.elementType || ent.primitiveType || "");
      const regDef = VisualElementRegistry.get(elType);
      if (regDef) {
        if (Array.isArray(props.nodes) && props.nodes.length > 0) {
          total += props.nodes.length;
        } else if (Array.isArray(props.atoms) && props.atoms.length > 0) {
          total += props.atoms.length;
        } else if (Array.isArray(props.components) && props.components.length > 0) {
          total += props.components.length;
        } else if (Array.isArray(props.forces) && props.forces.length > 0) {
          total += props.forces.length + 1;
        } else if (Array.isArray(props.items) && props.items.length > 0) {
          total += props.items.length;
        } else if (Array.isArray(props.lanes) && props.lanes.length > 0) {
          total += props.lanes.length;
        } else if (Array.isArray(props.branches) && props.branches.length > 0) {
          total += props.branches.length + 1;
        } else if (Array.isArray(props.labels) && props.labels.length > 0) {
          total += props.labels.length + 1;
        } else if (Array.isArray(props.rows) && props.rows.length > 0) {
          total += props.rows.length;
        } else if (
          Array.isArray(props.leftItems) ||
          Array.isArray(props.rightItems)
        ) {
          total += 2;
        } else {
          total += 1;
        }
      } else {
        total += 1;
      }
    }
    if (total > 0) return total;
  }

  if (liveElements && liveElements.length > 0) {
    const active = liveElements.filter((e) => !e.isDeleted);
    const nonHelper = active.filter(
      (e) =>
        e.type !== "text" &&
        e.type !== "arrow" &&
        e.type !== "line" &&
        e.customData?.subId !== "container",
    );
    if (nonHelper.length > 0) return nonHelper.length;
    const semIds = new Set(
      active
        .map((e) => e.customData?.semanticId || e.customData?.dslId || e.id)
        .filter(Boolean),
    );
    return semIds.size;
  }

  return 0;
}
