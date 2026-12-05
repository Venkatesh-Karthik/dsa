import { describe, it, expect, vi } from "vitest";

import {
  computeSceneGraphLayout,
  computeGraphLayout,
  deriveEntityBounds,
  checkAABBCollision,
  resolveLayoutCollisions,
  type CollisionBox,
} from "../ai/layout-engine";
import {
  createEmptySceneGraph,
  addEntity,
  addRelationship,
  type SceneGraph,
} from "../ai/scene-graph";
import {
  compileVisualLesson,
  relayoutCompiledTimeline,
} from "../ai/transformation-timeline";
import { LessonPlaybackController } from "../ai/lesson-playback-controller";
import {
  computeOptimalRoute,
  segmentIntersectsBox,
} from "../ai/visual-reasoning/connector-router";
import { planRelationshipLabel } from "../ai/visual-reasoning/relationship-label-planner";
import { VisualCapabilityRegistry } from "../ai/visual-reasoning/visual-capability-registry";
import { computeGenericEntityDimensions } from "../ai/visual-primitives/generic-entity";
import { computeIntelligentOverlayPosition } from "../components/SmartZeroOverlayPlacement";
import { GenericDomainModule } from "../ai/domain-knowledge/generic";

interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function overlaps(a: Box, b: Box, margin = -1): boolean {
  return !(
    a.x + a.width + margin <= b.x ||
    b.x + b.width + margin <= a.x ||
    a.y + a.height + margin <= b.y ||
    b.y + b.height + margin <= a.y
  );
}

function getEntityBoxes(elements: readonly any[]): Box[] {
  const byEntity = new Map<string, Box>();
  for (const el of elements) {
    if (
      el.isDeleted ||
      el.type === "arrow" ||
      el.customData?.isDiagnostic ||
      el.customData?.isEdgeLabel
    ) {
      continue;
    }
    const id =
      (el.customData?.semanticId as string | undefined) ||
      (el.customData?.dslId as string | undefined);
    if (!id) {
      continue;
    }
    const key =
      (el.customData?.containerId as string | undefined) ||
      id.replace(/-(?:val|idx|label|group|box|bg|divider)$/i, "");
    const cur = byEntity.get(key);
    if (!cur) {
      byEntity.set(key, {
        id: key,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
      });
    } else {
      const minX = Math.min(cur.x, el.x);
      const minY = Math.min(cur.y, el.y);
      const maxX = Math.max(cur.x + cur.width, el.x + el.width);
      const maxY = Math.max(cur.y + cur.height, el.y + el.height);
      byEntity.set(key, {
        id: key,
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      });
    }
  }
  return Array.from(byEntity.values());
}

function assertNoRenderedCollisions(
  elements: readonly any[],
  label: string,
): void {
  const active = elements.filter((e) => !e.isDeleted);
  const entityBoxes = getEntityBoxes(active);
  expect(entityBoxes.length, `${label}: entity count`).toBeGreaterThan(0);

  for (let i = 0; i < entityBoxes.length; i++) {
    for (let j = i + 1; j < entityBoxes.length; j++) {
      if (overlaps(entityBoxes[i], entityBoxes[j], 0)) {
        throw new Error(
          `${label}: Overlapping entities ${
            entityBoxes[i].id
          } (${JSON.stringify(entityBoxes[i])}) and ${
            entityBoxes[j].id
          } (${JSON.stringify(entityBoxes[j])})`,
        );
      }
    }
  }

  const edgeLabels: Box[] = active
    .filter((e) => e.customData?.isEdgeLabel && e.customData?.isBackdrop)
    .map((e) => ({
      id: String(e.customData?.dslId || e.id),
      x: e.x,
      y: e.y,
      width: e.width,
      height: e.height,
    }));

  for (let i = 0; i < edgeLabels.length; i++) {
    for (let j = i + 1; j < edgeLabels.length; j++) {
      if (overlaps(edgeLabels[i], edgeLabels[j], 0)) {
        throw new Error(
          `${label}: Overlapping edge labels ${edgeLabels[i].id} and ${edgeLabels[j].id}`,
        );
      }
    }
    for (const ent of entityBoxes) {
      if (overlaps(edgeLabels[i], ent, -2)) {
        throw new Error(
          `${label}: Edge label ${edgeLabels[i].id} overlaps entity ${ent.id}`,
        );
      }
    }
  }
}

function createMockAPI() {
  let elements: any[] = [];
  return {
    isDestroyed: false,
    getSceneElements: () => elements,
    getSceneElementsIncludingDeleted: () => elements,
    getAppState: () => ({
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
      offsetLeft: 0,
      offsetTop: 0,
    }),
    updateScene: vi.fn((scene: { elements?: any[] }) => {
      if (scene.elements) {
        elements = scene.elements;
      }
    }),
    scrollToContent: vi.fn(),
  } as any;
}

describe("Systemic Progressive Layout Collapse, Collision, Routing & Overlay Regression", () => {
  describe("1. Progressive Multi-Layer Architecture Growth (1 -> 11 Steps)", () => {
    const buildProgressiveArchitectureLesson = () => ({
      id: "progressive-arch-regression",
      title: "Closed-Loop Perception & Planning Pipeline",
      concept: "pipeline",
      initialScene: [
        {
          type: "create_box" as const,
          id: "env",
          label:
            "4-Way Intersection\n• Traffic Signals\n• Pedestrians (3)\n• Emergency Vehicle",
          highlight: "primary",
        },
        {
          type: "create_box" as const,
          id: "sensors",
          label: "Sensor Suite\n• LiDAR (128-ch)\n• 8x Cameras\n• 5x Radar",
          highlight: "primary",
        },
        {
          type: "create_arrow" as const,
          id: "rel-obs",
          from: "env",
          to: "sensors",
          label: "Sensor Observations",
        },
      ],
      transformations: [
        {
          id: "step-2-perception",
          title: "Parallel Perception Modules",
          explanation:
            "LiDAR, Camera, and Radar process sensor streams in parallel.",
          operations: [
            {
              type: "create_box" as const,
              id: "lidar-perc",
              label: "LiDAR Perception\n3D Detection + Tracking",
              highlight: "found",
            },
            {
              type: "create_box" as const,
              id: "cam-perc",
              label: "Camera Perception\n2D Detection + Traffic Light",
              highlight: "found",
            },
            {
              type: "create_box" as const,
              id: "rad-perc",
              label: "Radar Perception\nVelocity Estimation",
              highlight: "found",
            },
            {
              type: "create_arrow" as const,
              id: "rel-pc",
              from: "sensors",
              to: "lidar-perc",
              label: "Point Cloud",
            },
            {
              type: "create_arrow" as const,
              id: "rel-rgb",
              from: "sensors",
              to: "cam-perc",
              label: "RGB Images",
            },
            {
              type: "create_arrow" as const,
              id: "rel-rad",
              from: "sensors",
              to: "rad-perc",
              label: "Radar Returns",
            },
          ],
        },
        {
          id: "step-3-fusion",
          title: "Sensor Fusion & Localization",
          explanation:
            "Fusion combines tracks while Localization aligns ego pose.",
          operations: [
            {
              type: "create_box" as const,
              id: "fusion",
              label:
                "Sensor Fusion\n• Track Association\n• Kalman Filter\n• Uncertainty Prop.",
              highlight: "target",
            },
            {
              type: "create_box" as const,
              id: "localization",
              label:
                "Localization\n• LiDAR Scan-Match\n• GNSS/IMU Fusion\n• HD Map Align",
              highlight: "active",
            },
            {
              type: "create_arrow" as const,
              id: "rel-l-f",
              from: "lidar-perc",
              to: "fusion",
              label: "3D Tracks",
            },
            {
              type: "create_arrow" as const,
              id: "rel-c-f",
              from: "cam-perc",
              to: "fusion",
              label: "2D + TL State",
            },
            {
              type: "create_arrow" as const,
              id: "rel-r-f",
              from: "rad-perc",
              to: "fusion",
              label: "Velocity Tracks",
            },
            {
              type: "create_arrow" as const,
              id: "rel-s-loc",
              from: "sensors",
              to: "localization",
              label: "IMU + GNSS",
            },
          ],
        },
        {
          id: "step-4-planning",
          title: "Prediction & Planning Stack",
          explanation:
            "Behavior, Motion Planning, Safety Monitor, Control, and End-to-End Flow.",
          operations: [
            {
              type: "create_box" as const,
              id: "behavior",
              label: "Behavior Planning\n• FSM / Rules\n• Emergency Yield",
              highlight: "mid",
            },
            {
              type: "create_box" as const,
              id: "motion",
              label: "Motion Planning\n• Trajectory Opt.\n• Collision Avoid.",
              highlight: "mid",
            },
            {
              type: "create_box" as const,
              id: "safety",
              label: "Safety Monitor\n• Rule Verification\n• Fallback Ready",
              highlight: "active",
            },
            {
              type: "create_box" as const,
              id: "control",
              label: "Vehicle Control\n• MPC / PID\n• 200Hz Loop",
              highlight: "found",
            },
            {
              type: "create_box" as const,
              id: "end-to-end-flow",
              role: "summary",
              label:
                "END-TO-END FLOW: Sensor -> Perception -> Fusion -> Localization -> Planning -> Safety -> Control -> (Loop)",
              highlight: "primary",
            },
            {
              type: "create_arrow" as const,
              id: "rel-f-b",
              from: "fusion",
              to: "behavior",
              label: "World Model",
            },
            {
              type: "create_arrow" as const,
              id: "rel-loc-b",
              from: "localization",
              to: "behavior",
              label: "Ego Pose",
            },
            {
              type: "create_arrow" as const,
              id: "rel-b-m",
              from: "behavior",
              to: "motion",
              label: "Maneuver",
            },
            {
              type: "create_arrow" as const,
              id: "rel-m-s",
              from: "motion",
              to: "safety",
              label: "Trajectory",
            },
            {
              type: "create_arrow" as const,
              id: "rel-s-c",
              from: "safety",
              to: "control",
              label: "Safe Cmd",
            },
            {
              type: "create_arrow" as const,
              id: "rel-loop-back",
              from: "control",
              to: "sensors",
              label: "Closed-Loop Feedback",
            },
          ],
        },
      ],
    });

    it("maintains zero overlaps, banner isolation, and bidirectional playback parity across both open and closed Inspector viewports", async () => {
      const lesson = buildProgressiveArchitectureLesson();
      const compiled = compileVisualLesson(lesson as any);

      for (const vp of [
        {
          name: "landscape",
          viewportWidth: 1440,
          viewportHeight: 900,
          rightInset: 24,
        },
        {
          name: "narrow-inspector",
          viewportWidth: 1280,
          viewportHeight: 800,
          rightInset: 420,
        },
      ]) {
        const relaid = relayoutCompiledTimeline(compiled, {
          viewportWidth: vp.viewportWidth,
          viewportHeight: vp.viewportHeight,
          leftInset: 96,
          rightInset: vp.rightInset,
          topInset: 148,
          bottomInset: 220,
        });

        const api = createMockAPI();
        const ctrl = new LessonPlaybackController(api, relaid, 0);
        await ctrl.renderInitial();

        const snapshotFootprints = new Map<number, Map<string, Box>>();

        const recordAndAudit = (stepIdx: number, passLabel: string) => {
          const els = api.getSceneElements();
          assertNoRenderedCollisions(
            els,
            `${vp.name} ${passLabel} step ${stepIdx}`,
          );
          const boxes = getEntityBoxes(els);
          const map = new Map<string, Box>();
          for (const b of boxes) {
            map.set(b.id, b);
          }
          if (!snapshotFootprints.has(stepIdx)) {
            snapshotFootprints.set(stepIdx, map);
          } else {
            const first = snapshotFootprints.get(stepIdx)!;
            expect(map.size).toBe(first.size);
            for (const [id, box] of map.entries()) {
              const prevBox = first.get(id)!;
              expect(Math.round(box.x)).toBe(Math.round(prevBox.x));
              expect(Math.round(box.y)).toBe(Math.round(prevBox.y));
              expect(Math.round(box.width)).toBe(Math.round(prevBox.width));
              expect(Math.round(box.height)).toBe(Math.round(prevBox.height));
            }
          }
        };

        recordAndAudit(0, "forward");
        for (let i = 1; i < relaid.states.length; i++) {
          await ctrl.next(false);
          recordAndAudit(i, "forward");
        }

        // Navigate backward all the way to 0 and verify exact layout restoration
        for (let i = relaid.states.length - 2; i >= 0; i--) {
          await ctrl.prev(false);
          recordAndAudit(i, "backward");
        }

        // Verify Inspector stage progression and dynamic focus sync
        for (let i = 0; i < relaid.states.length; i++) {
          const st = relaid.states[i];
          const tr = i === 0 ? undefined : lesson.transformations[i - 1];
          const inspector = GenericDomainModule.extractInspectorData(
            { ...st, stateIndex: i } as any,
            tr as any,
          );
          const stageMetric = inspector.metrics.find(
            (m) => m.label === "Stage",
          );
          const focusMetric = inspector.metrics.find(
            (m) => m.label === "Current Focus",
          );
          expect(stageMetric?.value).toBe(`Step ${i + 1}`);
          expect(focusMetric?.value).toBeTruthy();
        }

        ctrl.destroy();
      }
    });
  });

  describe("2. Adaptive Multi-Domain Progressive Layouts (Graphs, Trees, Neural Nets, Cycles)", () => {
    it("prevents horizontal pile-up when laying out large multi-line cards in computeGraphLayout", () => {
      const cards = [
        { id: "n1", label: "Input Gateway", width: 240, height: 100 },
        { id: "n2", label: "Auth Worker", width: 240, height: 100 },
        { id: "n3", label: "Cache Proxy", width: 240, height: 100 },
        { id: "n4", label: "Rule Engine", width: 240, height: 100 },
        { id: "n5", label: "Event Bus", width: 240, height: 100 },
        { id: "n6", label: "State Store", width: 240, height: 100 },
      ];
      const edges = [
        { from: "n1", to: "n2", label: "Verify" },
        { from: "n1", to: "n3", label: "Lookup" },
        { from: "n2", to: "n4", label: "Claims" },
        { from: "n3", to: "n4", label: "Hits" },
        { from: "n3", to: "n5", label: "Misses" },
        { from: "n4", to: "n6", label: "Commit" },
        { from: "n5", to: "n6", label: "Publish" },
        { from: "n6", to: "n1", label: "Ack" },
      ];

      const layout = computeGraphLayout(cards, edges, { x: 100, y: 100 });
      const boxes: Box[] = cards.map((c) => {
        const p = layout.positions.get(c.id)!;
        expect(p).toBeDefined();
        return { id: c.id, x: p.x, y: p.y, width: c.width, height: c.height };
      });

      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          expect(
            checkAABBCollision(boxes[i], boxes[j], 16),
            `Card ${boxes[i].id} must keep >=16px clearance from ${boxes[j].id}`,
          ).toBe(false);
        }
      }
    });

    it("recalculates cleanly across progressive Tree and Cycle additions without coordinate lock-in collisions", () => {
      // Progressive tree growth: 1 node -> 3 nodes -> 7 nodes
      let prevTreePos: Map<string, { x: number; y: number }> | undefined;
      for (const depthCount of [1, 3, 7]) {
        const tg: SceneGraph = createEmptySceneGraph({
          conceptType: "tree",
          layoutStrategy: "tree",
          rootEntityId: "t-0",
        });
        for (let i = 0; i < depthCount; i++) {
          addEntity(tg, {
            id: `t-${i}`,
            primitiveType: "TreeNode",
            semanticRole: i === 0 ? "root" : "tree-node",
            value: (i + 1) * 10,
            label: String((i + 1) * 10),
          });
        }
        for (let i = 0; i < depthCount; i++) {
          const leftIdx = 2 * i + 1;
          const rightIdx = 2 * i + 2;
          if (leftIdx < depthCount) {
            addRelationship(tg, {
              id: `te-${i}-${leftIdx}`,
              type: "leftOf",
              sourceEntityId: `t-${i}`,
              targetEntityId: `t-${leftIdx}`,
            });
          }
          if (rightIdx < depthCount) {
            addRelationship(tg, {
              id: `te-${i}-${rightIdx}`,
              type: "rightOf",
              sourceEntityId: `t-${i}`,
              targetEntityId: `t-${rightIdx}`,
            });
          }
        }
        const treeLayout = computeSceneGraphLayout(
          tg,
          { x: 120, y: 120 },
          prevTreePos,
        );
        prevTreePos = treeLayout.positions;
        const treeBounds = Array.from(tg.entities.values()).map((ent) =>
          deriveEntityBounds(ent, treeLayout.positions.get(ent.id)!),
        );
        for (let i = 0; i < treeBounds.length; i++) {
          for (let j = i + 1; j < treeBounds.length; j++) {
            expect(checkAABBCollision(treeBounds[i], treeBounds[j], 10)).toBe(
              false,
            );
          }
        }
      }

      // Progressive cycle graph: 3 nodes -> 6 nodes + external trigger
      let prevPos: Map<string, { x: number; y: number }> | undefined;
      for (const count of [3, 6]) {
        const g: SceneGraph = createEmptySceneGraph({
          conceptType: "cycle",
          layoutStrategy: "cycle",
        });
        for (let i = 0; i < count; i++) {
          addEntity(g, {
            id: `stage-${i}`,
            primitiveType: "GenericEntity",
            semanticRole: "stage",
            label: `Biological Stage ${i + 1}\n• Active Enzyme Step`,
          });
        }
        for (let i = 0; i < count; i++) {
          addRelationship(g, {
            id: `cycle-${i}`,
            type: "triggers",
            sourceEntityId: `stage-${i}`,
            targetEntityId: `stage-${(i + 1) % count}`,
            label: `Step ${i + 1}`,
          });
        }
        const layout = computeSceneGraphLayout(g, { x: 120, y: 120 }, prevPos);
        prevPos = layout.positions;

        const bounds = Array.from(g.entities.values()).map((ent) =>
          deriveEntityBounds(ent, layout.positions.get(ent.id)!),
        );
        for (let i = 0; i < bounds.length; i++) {
          for (let j = i + 1; j < bounds.length; j++) {
            expect(checkAABBCollision(bounds[i], bounds[j], 10)).toBe(false);
          }
        }
      }
    });

    it("resolves multi-node collision clusters cleanly in 4 directions", () => {
      const stacked: CollisionBox[] = Array.from({ length: 6 }, (_, i) => ({
        id: `box-${i}`,
        x: 200 + (i % 2) * 15,
        y: 200 + i * 10,
        width: 180,
        height: 80,
        fixed: false,
        priority: 5,
      }));
      const resolved = resolveLayoutCollisions(stacked, 20);
      const out = stacked.map((b) => ({
        ...b,
        x: resolved.get(b.id)!.x,
        y: resolved.get(b.id)!.y,
      }));
      for (let i = 0; i < out.length; i++) {
        for (let j = i + 1; j < out.length; j++) {
          expect(checkAABBCollision(out[i], out[j], 18)).toBe(false);
        }
      }
    });
  });

  describe("3. Connection Routing, Label Separation & Overlay Placement", () => {
    it("routes parallel/skip connectors away from obstacles, existing routes, and placed labels", () => {
      const src = { x: 100, y: 200, width: 140, height: 64 };
      const midObstacle = { x: 320, y: 185, width: 160, height: 96 };
      const tgt = { x: 560, y: 200, width: 140, height: 64 };

      const route1 = computeOptimalRoute(src, tgt, [midObstacle], {
        laneIndex: 0,
        totalLanes: 2,
      });
      const pts1 = route1.points.map(([dx, dy]) => ({
        x: route1.startX + dx,
        y: route1.startY + dy,
      }));
      expect(pts1.length).toBeGreaterThanOrEqual(3);

      const label1 = planRelationshipLabel({
        id: "e1",
        rawLabel: "Primary Stream",
        route: route1,
        sourceBounds: src,
        targetBounds: tgt,
        obstacles: [midObstacle],
        existingLabels: [],
      });
      expect(label1).not.toBeNull();

      const route2 = computeOptimalRoute(src, tgt, [midObstacle], {
        laneIndex: 1,
        totalLanes: 2,
        existingRoutes: [{ points: pts1 }],
        labelObstacles: label1
          ? [
              {
                x: label1.x,
                y: label1.y,
                width: label1.width,
                height: label1.height,
              },
            ]
          : [],
      });

      const label2 = planRelationshipLabel({
        id: "e2",
        rawLabel: "Feedback Path",
        route: route2,
        sourceBounds: src,
        targetBounds: tgt,
        obstacles: [midObstacle],
        existingLabels: label1
          ? [
              {
                x: label1.x,
                y: label1.y,
                width: label1.width,
                height: label1.height,
              },
            ]
          : [],
      });
      expect(label2).not.toBeNull();

      if (label1 && label2) {
        expect(
          overlaps(
            {
              id: "l1",
              x: label1.x,
              y: label1.y,
              width: label1.width,
              height: label1.height,
            },
            {
              id: "l2",
              x: label2.x,
              y: label2.y,
              width: label2.width,
              height: label2.height,
            },
            2,
          ),
        ).toBe(false);
      }
    });

    it("prevents floating callout overlay from anchoring across intervening nodes via stale previousPosition", () => {
      const target = {
        id: "target-node",
        type: "rectangle",
        x: 760,
        y: 260,
        width: 180,
        height: 90,
        isDeleted: false,
      };
      const barrierNode = {
        id: "middle-node",
        type: "rectangle",
        x: 470,
        y: 240,
        width: 210,
        height: 130,
        isDeleted: false,
      };
      const placement = computeIntelligentOverlayPosition({
        containerRect: { width: 1280, height: 800 },
        cardDimensions: { width: 280, height: 110 },
        targetElementId: "target-node",
        sceneElements: [barrierNode, target],
        appState: { scrollX: 0, scrollY: 0, zoom: { value: 1 } },
        isInspectorOpen: false,
        previousPosition: { x: 110, y: 250 },
      });

      // Overlay must stay near target or on a clear side, never across barrierNode with a huge crossing leader line
      const cardCenterX = placement.x + 140;
      const cardCenterY = placement.y + 55;
      const targetCenter = { x: target.x + 90, y: target.y + 45 };
      const crossesBarrier = segmentIntersectsBox(
        { x: cardCenterX, y: cardCenterY },
        targetCenter,
        barrierNode,
        0,
      );
      expect(crossesBarrier).toBe(false);
      expect(placement.x).toBeGreaterThan(250);
    });

    it("matches layout bounds with primitive dimensions and preserves multi-line cards containing 'intersection'", () => {
      const label =
        "4-Way Intersection\n• Traffic Signals\n• Pedestrians (3)\n• Emergency Vehicle";
      const cap = VisualCapabilityRegistry.resolveMatchingCapability(
        "environment",
        undefined,
        label,
      );
      expect(cap.id).not.toBe("GraphNode");

      const dims = computeGenericEntityDimensions(label, 140, 64);
      const entityBounds = deriveEntityBounds({
        id: "env",
        primitiveType: "GenericEntity",
        semanticRole: "environment",
        label,
      });
      expect(entityBounds.width).toBe(dims.width);
      expect(entityBounds.height).toBe(dims.height);
    });
  });
});
