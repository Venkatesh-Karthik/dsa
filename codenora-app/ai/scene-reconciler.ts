/**
 * Scene Reconciler
 *
 * Reconciles a canonical SceneState with the Excalidraw canvas elements.
 * Maintains stable element identities, preserves selections, and ensures
 * connectors dynamically follow semantic entity movements.
 */

import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
  syncInvalidIndices,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type {
  ExcalidrawElement,
  ExcalidrawArrowElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import {
  computePerimeterPoint,
  detectObstaclesBetween,
  type ConnectorEndpoint,
  type BoundingBox,
} from "./connector-renderer";
import {
  createVisualPrimitive,
  updateVisualPrimitive,
  sanitizeDisplayLabel,
} from "./visual-primitives/primitive-factory";
import {
  TOKENS,
  mapSemanticStateToEdgeTokens,
} from "./visual-primitives/design-tokens";
import {
  computeOptimalRoute,
  planRelationshipLabel,
  computeOptimalCalloutPosition,
  sanitizeVisualText,
  isVisualDebugEnabled,
  generateDiagnosticsElements,
  type DiagnosticsBox,
} from "./visual-reasoning";

import type { SemanticEntityId } from "./scene-graph";
import type { SceneState } from "./scene-state";
import { preserveManualModifications } from "./canvas-manipulation/canvas-manipulation-engine";
import { VisualElementRegistry } from "./visual-elements/element-registry";

export interface ReconcileResult {
  elements: ExcalidrawElement[];
  entityElementMap: Map<SemanticEntityId, ExcalidrawElement[]>;
  primaryElementMap: Map<SemanticEntityId, ExcalidrawElement>;
}

/**
 * Reconciles a target SceneState against current canvas elements.
 */
export function reconcileSceneState(
  targetState: SceneState,
  currentElements: readonly ExcalidrawElement[],
  lessonId?: string,
  isFinalStep?: boolean,
): ReconcileResult {
  // Index existing elements by semanticId / dslId
  const existingBySemanticId = new Map<string, ExcalidrawElement[]>();
  const existingConnectors = new Map<string, ExcalidrawElement>();
  const existingEdgeLabels = new Map<string, ExcalidrawElement>();
  const existingAnnotations = new Map<string, ExcalidrawElement>();
  const unmanagedElements: ExcalidrawElement[] = [];

  for (const el of currentElements) {
    if (el.customData?.isEdgeLabel) {
      const dslId =
        (el.customData?.dslId as string | undefined) ??
        (el.customData?.semanticId as string | undefined) ??
        el.id;
      existingEdgeLabels.set(dslId, el);
    } else if (el.customData?.isAnnotation) {
      const dslId =
        (el.customData?.dslId as string | undefined) ??
        (el.customData?.semanticId as string | undefined) ??
        el.id;
      existingAnnotations.set(dslId, el);
    } else if (el.type === "arrow") {
      const semanticId =
        (el.customData?.semanticId as string | undefined) ??
        (el.customData?.dslId as string | undefined) ??
        (el.customData?.isAiTeaching ? el.id : undefined);
      if (semanticId) {
        existingConnectors.set(semanticId, el);
      }
    } else {
      const rawSemanticId =
        (el.customData?.semanticId as string | undefined) ??
        (el.customData?.dslId as string | undefined);
      if (rawSemanticId) {
        // Strip child sub-element suffixes (e.g. "-val", "-idx", "-label", "-group", "-divider")
        // so all sub-elements belong to the parent entity's element list.
        const normalizedSemanticId = rawSemanticId.replace(
          /-(?:val|idx|label|group|box|bg|divider)$/,
          "",
        );
        const list = existingBySemanticId.get(normalizedSemanticId) ?? [];
        list.push(el);
        existingBySemanticId.set(normalizedSemanticId, list);
        if (normalizedSemanticId !== rawSemanticId) {
          const rawList = existingBySemanticId.get(rawSemanticId) ?? [];
          rawList.push(el);
          existingBySemanticId.set(rawSemanticId, rawList);
        }
      } else {
        // User manual drawings or unmanaged elements
        unmanagedElements.push(el);
      }
    }
  }

  const resultElements: ExcalidrawElement[] = [];
  const entityElementMap = new Map<SemanticEntityId, ExcalidrawElement[]>();
  const primaryElementMap = new Map<SemanticEntityId, ExcalidrawElement>();

  const activeSemanticIds = new Set<string>();

  // 1. Reconcile Entities
  for (const [entityId, entity] of targetState.graph.entities.entries()) {
    if (entity.properties?.isAliasOf) {
      continue;
    }
    // Final state cleanup: omit temporary pointers or ephemeral artifacts from final scene
    if (
      isFinalStep &&
      (/^(?:pointer|temp|marker|callout[-_]temp)/i.test(entityId) ||
        entity.semanticRole === "pointer")
    ) {
      continue;
    }
    activeSemanticIds.add(entityId);
    if (entity.properties?.aliasIndex) {
      activeSemanticIds.add(String(entity.properties.aliasIndex));
    }
    const pos = targetState.layoutState?.get(entityId) ?? { x: 100, y: 100 };
    const existing = existingBySemanticId.get(entityId);

    let renderedEls: ExcalidrawElement[];
    let primaryEl: ExcalidrawElement;

    if (existing && existing.length > 0) {
      // Update existing primitive in place
      renderedEls = updateVisualPrimitive(existing, entity, pos);
      primaryEl =
        renderedEls.find((e) => e.type !== "text" && e.type !== "arrow") ??
        renderedEls[0];
    } else {
      // Create new primitive
      const primitive = createVisualPrimitive(entity, pos);
      renderedEls = primitive.allElements;
      primaryEl = primitive.primaryElement;
    }

    if (lessonId) {
      renderedEls = renderedEls.map((el) =>
        newElementWith(el, {
          customData: {
            ...(el.customData ?? {}),
            lessonId,
          },
        }),
      );
      primaryEl =
        renderedEls.find((e) => e.id === primaryEl.id) ?? renderedEls[0];
    }

    entityElementMap.set(entityId, renderedEls);
    primaryElementMap.set(entityId, primaryEl);
    if (entity.properties?.aliasIndex) {
      primaryElementMap.set(String(entity.properties.aliasIndex), primaryEl);
    }
    resultElements.push(...renderedEls);
  }

  // 1.5 Reconcile Stack Container Headers (e.g., "Peg A (Source)", "Call Stack")
  const activeAnnotationIds = new Set<string>();
  const stackHeaderMap = new Map<
    string,
    { label: string; minX: number; maxX: number; minY: number }
  >();
  let globalStackMinY = Infinity;
  for (const [entityId, entity] of targetState.graph.entities.entries()) {
    if (
      entity.primitiveType === "StackFrame" &&
      typeof entity.properties?.stackLabel === "string" &&
      entity.properties.stackLabel.trim()
    ) {
      const containerId =
        (entity.properties?.containerId as string | undefined) || "stack";
      const primaryEl = primaryElementMap.get(entityId);
      if (!primaryEl) continue;
      globalStackMinY = Math.min(globalStackMinY, primaryEl.y);
      const prev = stackHeaderMap.get(containerId);
      if (prev) {
        prev.minX = Math.min(prev.minX, primaryEl.x);
        prev.maxX = Math.max(prev.maxX, primaryEl.x + primaryEl.width);
        prev.minY = Math.min(prev.minY, primaryEl.y);
      } else {
        stackHeaderMap.set(containerId, {
          label: sanitizeDisplayLabel(
            entity.properties.stackLabel.trim(),
            entity.properties.stackLabel.trim(),
            containerId,
          ),
          minX: primaryEl.x,
          maxX: primaryEl.x + primaryEl.width,
          minY: primaryEl.y,
        });
      }
    }
  }

  if (stackHeaderMap.size > 0 && Number.isFinite(globalStackMinY)) {
    const headerY = globalStackMinY - 28;
    for (const [containerId, info] of stackHeaderMap.entries()) {
      const headerId = `stack-header-${containerId}`;
      activeAnnotationIds.add(headerId);
      const centerX = (info.minX + info.maxX) / 2;
      const existingHeader = existingAnnotations.get(headerId);
      if (existingHeader) {
        resultElements.push(
          newElementWith(existingHeader as any, {
            text: info.label,
            x: centerX - (existingHeader.width || 120) / 2,
            y: headerY,
            isDeleted: false,
            customData: {
              ...(existingHeader.customData ?? {}),
              dslId: headerId,
              semanticId: headerId,
              lessonId,
              isAiTeaching: true,
              isAnnotation: true,
            },
          }),
        );
      } else {
        resultElements.push(
          newTextElement({
            text: info.label,
            x: centerX,
            y: headerY,
            fontSize: 13,
            fontFamily: TOKENS.TYPOGRAPHY.Annotation.fontFamily,
            textAlign: "center",
            verticalAlign: "top",
            strokeColor: "#334155",
            roughness: 0,
            customData: {
              dslId: headerId,
              semanticId: headerId,
              lessonId,
              isAiTeaching: true,
              isAnnotation: true,
            },
          }),
        );
      }
    }
  }

  // 2. Mark removed entities as deleted
  for (const [semanticId, els] of existingBySemanticId.entries()) {
    if (!activeSemanticIds.has(semanticId)) {
      for (const el of els) {
        if (!el.isDeleted) {
          resultElements.push(newElementWith(el, { isDeleted: true }));
        }
      }
    }
  }

  // 3. Reconcile Relationships (Connectors follow entities)
  const activeRelationshipIds = new Set<string>();
  const activeEdgeLabelIds = new Set<string>();

  // Helper to resolve entity element with strict multi-pass priority:
  // 1. Authoritative semantic ID (exact)
  // 2. Case-insensitive exact ID
  // 3. Unique alias (rawId)
  // 4. Unique exact semantic reference (label or value)
  // Never guess when multiple candidates exist (reject ambiguous references).
  const resolvePrimaryElement = (
    idOrLabel: string,
  ): ExcalidrawElement | undefined => {
    if (!idOrLabel) {
      return undefined;
    }

    // Priority 1: Authoritative semantic ID (exact)
    if (primaryElementMap.has(idOrLabel)) {
      return primaryElementMap.get(idOrLabel);
    }

    const needle = idOrLabel.trim().toLowerCase();

    // Priority 2: Exact case-insensitive ID
    for (const [k, el] of primaryElementMap.entries()) {
      if (k.toLowerCase() === needle) {
        return el;
      }
    }

    // Priority 3: Unique alias (rawId)
    const aliasMatches: string[] = [];
    for (const [k, ent] of targetState.graph.entities.entries()) {
      const rawId = (
        ent.properties?.rawId as string | undefined
      )?.toLowerCase();
      if (rawId === needle) {
        aliasMatches.push(k);
      }
    }
    if (aliasMatches.length === 1) {
      return primaryElementMap.get(aliasMatches[0]);
    } else if (aliasMatches.length > 1) {
      // Ambiguous alias - do not guess
      return undefined;
    }

    // Priority 4: Unique exact semantic reference (label or value)
    const refMatches: string[] = [];
    for (const [k, ent] of targetState.graph.entities.entries()) {
      const entLabel = (ent.label || "").trim().toLowerCase();
      const entVal = String(ent.value ?? "")
        .trim()
        .toLowerCase();
      if (entLabel === needle || entVal === needle) {
        refMatches.push(k);
      }
    }
    if (refMatches.length === 1) {
      return primaryElementMap.get(refMatches[0]);
    }

    // No unique candidate found
    return undefined;
  };

  const placedLabelBoxes: BoundingBox[] = [];
  // Seed placedLabelBoxes with existing rendered Pointer/Annotation boxes so edge labels never collide with pointers
  for (const [entId, ent] of targetState.graph.entities.entries()) {
    if (
      ent.primitiveType === "Pointer" ||
      ent.primitiveType === "Annotation" ||
      ent.semanticRole === "pointer"
    ) {
      const els = entityElementMap.get(entId);
      if (els) {
        for (const el of els) {
          placedLabelBoxes.push({
            x: el.x,
            y: el.y,
            width: Math.max(24, el.width),
            height: Math.max(20, el.height),
          });
        }
      }
    }
  }
  const routedEdgePaths: Array<{
    points: Array<{ x: number; y: number }>;
  }> = [];

  // Pre-compute parallel lane assignments & fan-out/fan-in port offsets ONCE before the loop.
  // This guarantees stable, consistent lanes and separated perimeter attachment ports.
  const endpointPairCounts = new Map<string, number>();
  const relationshipLanes = new Map<
    string,
    { laneIndex: number; totalLanes: number }
  >();
  const sourcePortOffsets = new Map<string, number>();
  const targetPortOffsets = new Map<string, number>();
  let labeledRelationshipCount = 0;

  const arrowBindingsByTarget = new Map<string, Array<{ id: string; type: "arrow" }>>();
  if (targetState.graph.relationships) {
    const outgoingBySource = new Map<string, Array<{ relId: string; otherPos: { x: number; y: number } }>>();
    const incomingByTarget = new Map<string, Array<{ relId: string; otherPos: { x: number; y: number } }>>();

    for (const [rId, r] of targetState.graph.relationships.entries()) {
      const key = [r.sourceEntityId, r.targetEntityId].sort().join("<->");
      endpointPairCounts.set(key, (endpointPairCounts.get(key) ?? 0) + 1);
      if (r.label && r.label.trim()) {
        labeledRelationshipCount++;
      }
      const sEl = resolvePrimaryElement(r.sourceEntityId);
      const tEl = resolvePrimaryElement(r.targetEntityId);
      if (sEl && tEl && sEl.id !== tEl.id) {
        const outList = outgoingBySource.get(sEl.id) ?? [];
        outList.push({ relId: rId, otherPos: { x: tEl.x + tEl.width / 2, y: tEl.y + tEl.height / 2 } });
        outgoingBySource.set(sEl.id, outList);

        const inList = incomingByTarget.get(tEl.id) ?? [];
        inList.push({ relId: rId, otherPos: { x: sEl.x + sEl.width / 2, y: sEl.y + sEl.height / 2 } });
        incomingByTarget.set(tEl.id, inList);
      }
    }
    const currentLaneCounter = new Map<string, number>();
    for (const [rId, r] of targetState.graph.relationships.entries()) {
      const key = [r.sourceEntityId, r.targetEntityId].sort().join("<->");
      const laneIndex = currentLaneCounter.get(key) ?? 0;
      currentLaneCounter.set(key, laneIndex + 1);
      relationshipLanes.set(rId, {
        laneIndex,
        totalLanes: endpointPairCounts.get(key) ?? 1,
      });
    }

    for (const items of outgoingBySource.values()) {
      if (items.length <= 1) continue;
      items.sort((a, b) => a.otherPos.y - b.otherPos.y || a.otherPos.x - b.otherPos.x);
      items.forEach((item, idx) => {
        sourcePortOffsets.set(item.relId, (idx - (items.length - 1) / 2) * 12);
      });
    }
    for (const items of incomingByTarget.values()) {
      if (items.length <= 1) continue;
      items.sort((a, b) => a.otherPos.y - b.otherPos.y || a.otherPos.x - b.otherPos.x);
      items.forEach((item, idx) => {
        targetPortOffsets.set(item.relId, (idx - (items.length - 1) / 2) * 12);
      });
    }
  }

  if (targetState.graph.relationships) {
    // Route shortest-span adjacent connections before long skip/feedback edges
    // so inner corridors and label midpoints are claimed cleanly first.
    const sortedRelEntries = Array.from(
      targetState.graph.relationships.entries(),
    ).sort(([idA, relA], [idB, relB]) => {
      const spanOf = (r: typeof relA): number => {
        const s = resolvePrimaryElement(r.sourceEntityId);
        const t = resolvePrimaryElement(r.targetEntityId);
        if (!s || !t) return Number.MAX_SAFE_INTEGER;
        const sCx = s.x + s.width / 2;
        const sCy = s.y + s.height / 2;
        const tCx = t.x + t.width / 2;
        const tCy = t.y + t.height / 2;
        return Math.abs(tCx - sCx) + Math.abs(tCy - sCy);
      };
      const diff = spanOf(relA) - spanOf(relB);
      return diff !== 0 ? diff : idA.localeCompare(idB);
    });

    for (const [relId, rel] of sortedRelEntries) {
      const sourceEl = resolvePrimaryElement(rel.sourceEntityId);
      const targetEl = resolvePrimaryElement(rel.targetEntityId);

      // Connector Safety: strictly reject missing, self-referential, or deleted endpoints
      if (
        !sourceEl ||
        !targetEl ||
        sourceEl.id === targetEl.id ||
        sourceEl.isDeleted ||
        targetEl.isDeleted
      ) {
        const existingArrow = existingConnectors.get(relId);
        if (existingArrow && !existingArrow.isDeleted) {
          resultElements.push(
            newElementWith(existingArrow, { isDeleted: true }),
          );
        }
        continue;
      }

      activeRelationshipIds.add(relId);

      const sourceShape = sourceEl.type === "ellipse" ? "ellipse" : "rectangle";
      const targetShape = targetEl.type === "ellipse" ? "ellipse" : "rectangle";

      const startPt = computePerimeterPoint(
        {
          x: sourceEl.x,
          y: sourceEl.y,
          width: sourceEl.width,
          height: sourceEl.height,
        },
        {
          x: targetEl.x + targetEl.width / 2,
          y: targetEl.y + targetEl.height / 2,
        },
        sourceShape,
      );

      const endPt = computePerimeterPoint(
        {
          x: targetEl.x,
          y: targetEl.y,
          width: targetEl.width,
          height: targetEl.height,
        },
        {
          x: sourceEl.x + sourceEl.width / 2,
          y: sourceEl.y + sourceEl.height / 2,
        },
        targetShape,
      );

      const getEntityFullBounds = (
        entityId: string,
        fallbackEl: ExcalidrawElement,
      ): BoundingBox => {
        const els = entityElementMap.get(entityId);
        if (!els || els.length === 0) {
          return {
            x: fallbackEl.x,
            y: fallbackEl.y,
            width: fallbackEl.width,
            height: fallbackEl.height,
          };
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of els) {
          minX = Math.min(minX, el.x);
          minY = Math.min(minY, el.y);
          maxX = Math.max(maxX, el.x + el.width);
          maxY = Math.max(maxY, el.y + el.height);
        }
        return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
      };

      const sourceBounds: BoundingBox = {
        x: sourceEl.x,
        y: sourceEl.y,
        width: Math.max(1, sourceEl.width),
        height: Math.max(1, sourceEl.height),
      };
      const targetBounds: BoundingBox = {
        x: targetEl.x,
        y: targetEl.y,
        width: Math.max(1, targetEl.width),
        height: Math.max(1, targetEl.height),
      };

      // Obstacle avoidance check: include full entity footprints (both containers and text elements)
      const obstacleBoxes: BoundingBox[] = [];
      for (const [k, els] of entityElementMap.entries()) {
        if (k !== rel.sourceEntityId && k !== rel.targetEntityId) {
          for (const el of els) {
            obstacleBoxes.push({
              x: el.x,
              y: el.y,
              width: el.width,
              height: el.height,
            });
          }
        }
      }

      // Use pre-computed lane assignments (hoisted above this loop for consistency)
      const laneInfo = relationshipLanes.get(relId) || {
        laneIndex: 0,
        totalLanes: 1,
      };
      const route = computeOptimalRoute(
        sourceBounds,
        targetBounds,
        obstacleBoxes,
        {
          sourceShape,
          targetShape,
          laneIndex: laneInfo.laneIndex,
          totalLanes: laneInfo.totalLanes,
          sourcePortOffset: sourcePortOffsets.get(relId) ?? 0,
          targetPortOffset: targetPortOffsets.get(relId) ?? 0,
          preferredRouting: rel.properties?.elbowed ? "elbowed" : "auto",
          existingRoutes: routedEdgePaths,
          labelObstacles: placedLabelBoxes,
        },
      );
      routedEdgePaths.push({
        points: route.points.map(([px, py]) => ({
          x: route.startX + px,
          y: route.startY + py,
        })),
      });

      const arrowStartX = route.startX;
      const arrowStartY = route.startY;
      const points = route.points;
      const isElbowed = route.isElbowed;
      const clamp01 = (v: number) => Math.max(0.02, Math.min(0.98, v));
      const startFixedPoint: [number, number] = [
        clamp01((route.startX - sourceBounds.x) / sourceBounds.width),
        clamp01((route.startY - sourceBounds.y) / sourceBounds.height),
      ];
      const endFixedPoint: [number, number] = [
        clamp01((route.endX - targetBounds.x) / targetBounds.width),
        clamp01((route.endY - targetBounds.y) / targetBounds.height),
      ];

      const edgeStyle = mapSemanticStateToEdgeTokens(
        rel.properties?.highlight as string | undefined,
      );
      const strokeColor =
        (rel.properties?.color as string | undefined) ?? edgeStyle.stroke;
      const isDirected = rel.properties?.directed !== false;

      const existingArrow = existingConnectors.get(relId);

      if (existingArrow) {
        // Immutable update existing connector
        const updatedArrow = newElementWith(
          existingArrow as ExcalidrawArrowElement,
          {
            x: arrowStartX,
            y: arrowStartY,
            points,
            elbowed: isElbowed,
            strokeColor,
            strokeWidth: edgeStyle.strokeWidth,
            isDeleted: false,
            endArrowhead: isDirected ? "arrow" : null,
            startBinding: {
              elementId: sourceEl.id,
              fixedPoint: startFixedPoint,
              mode: "orbit",
            },
            endBinding: {
              elementId: targetEl.id,
              fixedPoint: endFixedPoint,
              mode: "orbit",
            },
            customData: {
              ...(existingArrow.customData ?? {}),
              dslId: relId,
              semanticId: relId,
              sourceEntityId: rel.sourceEntityId,
              targetEntityId: rel.targetEntityId,
              lessonId,
              isAiTeaching: true,
            },
          },
        );
        resultElements.push(updatedArrow);
        arrowBindingsByTarget.set(sourceEl.id, [
          ...(arrowBindingsByTarget.get(sourceEl.id) ?? []),
          { id: updatedArrow.id, type: "arrow" },
        ]);
        arrowBindingsByTarget.set(targetEl.id, [
          ...(arrowBindingsByTarget.get(targetEl.id) ?? []),
          { id: updatedArrow.id, type: "arrow" },
        ]);
      } else {
        // Create new connector arrow with native Excalidraw perimeter bindings
        const baseArrow = newArrowElement({
          type: "arrow",
          x: arrowStartX,
          y: arrowStartY,
          points,
          elbowed: isElbowed,
          strokeColor,
          strokeWidth: edgeStyle.strokeWidth,
          endArrowhead: isDirected ? "arrow" : null,
          roughness: 0,
          customData: {
            dslId: relId,
            semanticId: relId,
            sourceEntityId: rel.sourceEntityId,
            targetEntityId: rel.targetEntityId,
            lessonId,
            isAiTeaching: true,
          },
        });
        const newArrow = newElementWith(baseArrow, {
          startBinding: {
            elementId: sourceEl.id,
            fixedPoint: startFixedPoint,
            mode: "orbit",
          },
          endBinding: {
            elementId: targetEl.id,
            fixedPoint: endFixedPoint,
            mode: "orbit",
          },
        });
        resultElements.push(newArrow);
        arrowBindingsByTarget.set(sourceEl.id, [
          ...(arrowBindingsByTarget.get(sourceEl.id) ?? []),
          { id: newArrow.id, type: "arrow" },
        ]);
        arrowBindingsByTarget.set(targetEl.id, [
          ...(arrowBindingsByTarget.get(targetEl.id) ?? []),
          { id: newArrow.id, type: "arrow" },
        ]);
      }

      // Intelligent Information Visibility: on dense labeled graphs (>10 labeled edges),
      // display active/highlighted or actively focused edge labels and suppress redundant
      // passive mesh pills (note: "primary" is assigned statically to all baseline PRIMARY
      // nodes by VisualElementPlanner, so only active transition highlights reveal pills).
      const srcEnt = targetState.graph.entities.get(rel.sourceEntityId);
      const tgtEnt = targetState.graph.entities.get(rel.targetEntityId);
      const isActiveTransitionHighlight = (h: unknown): boolean => {
        if (typeof h !== "string") return false;
        const low = h.toLowerCase();
        return (
          low === "target" ||
          low === "mid" ||
          low === "found" ||
          low === "active" ||
          low === "failure" ||
          low === "recovery" ||
          low === "warning" ||
          low === "accent"
        );
      };
      const isRelHighlighted = isActiveTransitionHighlight(
        rel.properties?.highlight,
      );
      const isEndpointActivelyFocused =
        isActiveTransitionHighlight(srcEnt?.properties?.highlight) ||
        isActiveTransitionHighlight(tgtEnt?.properties?.highlight);
      const showEdgeLabel =
        Boolean(rel.label) &&
        (labeledRelationshipCount <= 10 ||
          isRelHighlighted ||
          isEndpointActivelyFocused);

      // Edge label rendering — intelligent collision-free capsule style
      if (showEdgeLabel && rel.label) {
        const labelResult = planRelationshipLabel({
          id: relId,
          rawLabel: rel.label,
          route,
          sourceBounds,
          targetBounds,
          obstacles: obstacleBoxes,
          existingLabels: placedLabelBoxes,
          highlight: rel.properties?.highlight as string | undefined,
          lessonId,
        });

        if (labelResult) {
          placedLabelBoxes.push({
            x: labelResult.x,
            y: labelResult.y,
            width: labelResult.width,
            height: labelResult.height,
          });

          for (const labelEl of labelResult.elements) {
            const dslId = (labelEl.customData?.dslId as string) || labelEl.id;
            activeEdgeLabelIds.add(dslId);
            const existing = existingEdgeLabels.get(dslId);
            if (existing) {
              resultElements.push(
                newElementWith(existing as any, {
                  x: labelEl.x,
                  y: labelEl.y,
                  width: labelEl.width,
                  height: labelEl.height,
                  strokeColor: labelEl.strokeColor,
                  backgroundColor: labelEl.backgroundColor,
                  ...(labelEl.type === "text"
                    ? { text: (labelEl as ExcalidrawTextElement).text }
                    : {}),
                  isDeleted: false,
                  customData: {
                    ...(existing.customData ?? {}),
                    ...(labelEl.customData ?? {}),
                    dslId,
                    lessonId,
                    isAiTeaching: true,
                    isEdgeLabel: true,
                  },
                }),
              );
            } else {
              resultElements.push(labelEl);
            }
          }
        }
      }
    }
  }

  // Mark removed edge labels as deleted
  for (const [labelDslId, labelEl] of existingEdgeLabels.entries()) {
    if (!activeEdgeLabelIds.has(labelDslId) && !labelEl.isDeleted) {
      resultElements.push(newElementWith(labelEl, { isDeleted: true }));
    }
  }

  // Synchronize boundElements on endpoint shapes so manual moves & Excalidraw drag preserve bindings
  if (arrowBindingsByTarget.size > 0) {
    const activeArrowIdSet = new Set<string>();
    for (const list of arrowBindingsByTarget.values()) {
      for (const b of list) activeArrowIdSet.add(b.id);
    }
    for (let i = 0; i < resultElements.length; i++) {
      const el = resultElements[i];
      if (el.isDeleted || el.type === "arrow" || el.type === "text") continue;
      const desired = arrowBindingsByTarget.get(el.id);
      const existingNonArrow = (el.boundElements || []).filter(
        (b) => b.type !== "arrow",
      );
      if (desired && desired.length > 0) {
        const merged = [...existingNonArrow, ...desired];
        const prevKey = JSON.stringify(el.boundElements || []);
        const nextKey = JSON.stringify(merged);
        if (prevKey !== nextKey) {
          resultElements[i] = newElementWith(el as any, { boundElements: merged });
        }
      } else if (
        (el.boundElements || []).some(
          (b) => b.type === "arrow" && !activeArrowIdSet.has(b.id),
        )
      ) {
        resultElements[i] = newElementWith(el as any, {
          boundElements: existingNonArrow.length > 0 ? existingNonArrow : null,
        });
      }
    }
  }

  // 3.5 Reconcile Annotations (Decision badges, constraint callouts, invariant markers)
  if (targetState.graph.annotations && targetState.graph.annotations.size > 0) {
    let annIdx = 0;
    for (const [annId, ann] of targetState.graph.annotations.entries()) {
      activeAnnotationIds.add(annId);
      let posX = 120;
      let posY = 60 + annIdx * 32;

      if (ann.targetEntityId) {
        const targetEl = resolvePrimaryElement(ann.targetEntityId);
        if (targetEl) {
          const anchorBounds: BoundingBox = {
            x: targetEl.x,
            y: targetEl.y,
            width: targetEl.width,
            height: targetEl.height,
          };
          const obstacleBoxes: BoundingBox[] = [...placedLabelBoxes];
          for (const [k, el] of primaryElementMap.entries()) {
            if (el.id !== targetEl.id) {
              obstacleBoxes.push({
                x: el.x,
                y: el.y,
                width: el.width,
                height: el.height,
              });
            }
          }
          const annW = Math.max(140, (ann.text || "").length * 7.5 + 24);
          const annH = (ann.text || "").split("\n").length > 1 ? 52 : 32;
          const calloutPos = computeOptimalCalloutPosition({
            anchorBounds,
            calloutWidth: annW,
            calloutHeight: annH,
            obstacles: obstacleBoxes,
            preferredPlacement: (ann.placement as any) || "above",
          });
          posX = calloutPos.x;
          posY = calloutPos.y;
          placedLabelBoxes.push({
            x: posX,
            y: posY,
            width: annW,
            height: annH,
          });
        }
      }

      const existingAnn = existingAnnotations.get(annId);
      if (existingAnn) {
        const updatedAnn = newElementWith(existingAnn as any, {
          text: ann.text,
          x: posX,
          y: posY,
          strokeColor: ann.color || "#9333ea",
          isDeleted: false,
          customData: {
            ...(existingAnn.customData ?? {}),
            dslId: annId,
            semanticId: annId,
            lessonId,
            isAiTeaching: true,
            isAnnotation: true,
          },
        });
        resultElements.push(updatedAnn);
      } else {
        const badgeTextEl = newTextElement({
          text: ann.text,
          x: posX,
          y: posY,
          fontSize: TOKENS.TYPOGRAPHY.Annotation.fontSize,
          fontFamily: TOKENS.TYPOGRAPHY.Annotation.fontFamily,
          textAlign: "left",
          verticalAlign: "middle",
          strokeColor: ann.color || "#9333ea",
          backgroundColor: "#faf5ff",
          fillStyle: "solid" as const,
          strokeWidth: 0,
          roughness: 0,
          customData: {
            dslId: annId,
            semanticId: annId,
            lessonId,
            isAiTeaching: true,
            isAnnotation: true,
          },
        });
        resultElements.push(badgeTextEl);
      }
      annIdx++;
    }
  }

  // Mark removed annotations as deleted
  for (const [annId, annEl] of existingAnnotations.entries()) {
    if (!activeAnnotationIds.has(annId) && !annEl.isDeleted) {
      resultElements.push(newElementWith(annEl, { isDeleted: true }));
    }
  }

  // 4. Mark removed connectors as deleted
  for (const [relId, arrow] of existingConnectors.entries()) {
    if (!activeRelationshipIds.has(relId) && !arrow.isDeleted) {
      resultElements.push(newElementWith(arrow, { isDeleted: true }));
    }
  }

  // 4.5. Reconcile unmanaged and orphan AI teaching elements
  for (const el of unmanagedElements) {
    if (
      el.customData?.isAiTeaching ||
      el.customData?.isDiagnostic ||
      (lessonId && el.customData?.lessonId === lessonId)
    ) {
      if (!el.isDeleted) {
        resultElements.push(newElementWith(el, { isDeleted: true }));
      }
    } else {
      // Preserve genuine user manual drawings
      resultElements.push(el);
    }
  }

  // 5. Developer Diagnostics Overlay
  if (isVisualDebugEnabled()) {
    const diagBoxes: DiagnosticsBox[] = [];
    for (const [entId, el] of primaryElementMap.entries()) {
      const ent = targetState.graph.entities.get(entId);
      diagBoxes.push({
        id: entId,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        primitiveType: ent?.primitiveType,
      });
    }
    const diagEls = generateDiagnosticsElements(diagBoxes);
    resultElements.push(...diagEls);
  }

  // 5.5 Pre-Render Semantic Consistency Assertion
  // Guarantee that every rendered element corresponding to a semantic entity with an explicit value
  // displays the exact authoritative semantic value (never 0, empty, or an ID).
  for (const [entityId, entity] of targetState.graph.entities.entries()) {
    const isCompoundRegistered =
      VisualElementRegistry.has(entity.primitiveType) ||
      (typeof entity.properties?.elementType === "string" &&
        VisualElementRegistry.has(entity.properties.elementType)) ||
      entity.primitiveType === "Table" ||
      entity.primitiveType === "TablePrimitive" ||
      entity.primitiveType === "Swimlane" ||
      entity.primitiveType === "Timeline";
    if (isCompoundRegistered) {
      const renderedList = entityElementMap.get(entityId);
      const textCount = renderedList
        ? renderedList.filter((e) => e.type === "text").length
        : 0;
      if (textCount !== 1) continue;
    }
    if ((entity.value !== undefined && entity.value !== null) || Boolean(entity.label)) {
      const renderedList = entityElementMap.get(entityId);
      if (renderedList) {
        const textEls = renderedList.filter(
          (e) => e.type === "text",
        ) as ExcalidrawTextElement[];
        const valTextEl =
          textEls.find(
            (t) =>
              t.customData?.subRole === "value" ||
              (t.customData?.dslId as string | undefined)?.endsWith("-val"),
          ) ||
          textEls.find(
            (t) =>
              !t.customData?.isSecondary && t.customData?.subRole !== "index",
          ) ||
          textEls[0];

        if (valTextEl) {
          const expectedValStr = sanitizeDisplayLabel(
            entity.value,
            entity.label,
            entityId,
          );
          if (valTextEl.text !== expectedValStr && expectedValStr !== "") {
            const updated = newElementWith(valTextEl, {
              text: expectedValStr,
              originalText: expectedValStr,
            });
            const idxInRendered = renderedList.findIndex(
              (e) => e.id === valTextEl.id,
            );
            if (idxInRendered >= 0) {
              renderedList[idxInRendered] = updated;
            }
            const idxInResults = resultElements.findIndex(
              (e) => e.id === valTextEl.id,
            );
            if (idxInResults >= 0) {
              resultElements[idxInResults] = updated;
            }
          }
        }
      }
    }
  }

  // 6. Deduplicate by element ID to strictly preserve ElementsDelta invariants
  const seenIds = new Set<string>();
  const deduplicated: ExcalidrawElement[] = [];
  for (const el of resultElements) {
    if (!seenIds.has(el.id)) {
      seenIds.add(el.id);
      deduplicated.push(el);
    }
  }

  const finalSynchronized = syncInvalidIndices(deduplicated);

  // Guarantee all rendered Excalidraw elements have strictly finite coordinates and positive dimensions
  const sanitizedElements = finalSynchronized.map((el) => {
    let changed = false;
    let newX = el.x;
    let newY = el.y;
    let newW = el.width;
    let newH = el.height;

    if (!Number.isFinite(el.x)) {
      newX = 100;
      changed = true;
    }
    if (!Number.isFinite(el.y)) {
      newY = 100;
      changed = true;
    }
    if (!Number.isFinite(el.width) || el.width < 0) {
      newW = 60;
      changed = true;
    }
    if (!Number.isFinite(el.height) || el.height < 0) {
      newH = 60;
      changed = true;
    }

    return changed
      ? newElementWith(el, { x: newX, y: newY, width: newW, height: newH })
      : el;
  });

  const preservedElements = preserveManualModifications(
    currentElements,
    sanitizedElements,
  );

  return {
    elements: preservedElements,
    entityElementMap,
    primaryElementMap,
  };
}
