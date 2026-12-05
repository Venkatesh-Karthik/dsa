import { describe, it, expect, vi } from "vitest";
import { DeterministicAlgorithmEngine } from "../ai/backend/deterministic-engine";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import {
  compileAndValidateVisualLesson,
  compileVisualLesson,
  relayoutCompiledTimeline,
} from "../ai/transformation-timeline";
import { computeSceneGraphLayout, computeGraphLayout } from "../ai/layout-engine";
import { createSceneGraphFromActions } from "../ai/scene-state";
import { reconcileSceneState } from "../ai/scene-reconciler";
import { segmentIntersectsBox } from "../ai/visual-reasoning/connector-router";
import { LessonPlaybackController } from "../ai/lesson-playback-controller";
import { OrderedOperationEngine } from "../ai/ordered-operation-engine";
import { normalizeUserIntent } from "../ai/intelligence/user-intent-normalizer";
import { focusOnElements } from "../ai/ai-canvas";
import { resolveSemanticFocus } from "../components/semantic-focus-resolver";
import { computeIntelligentOverlayPosition } from "../components/SmartZeroOverlayPlacement";
import { renderActions } from "../ai/visual-renderer";

interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function boxesOverlap(a: Box, b: Box, margin = -1): boolean {
  return !(
    a.x + a.width + margin <= b.x ||
    b.x + b.width + margin <= a.x ||
    a.y + a.height + margin <= b.y ||
    b.y + b.height + margin <= a.y
  );
}

function extractEntityFootprints(elements: readonly any[]): Box[] {
  const byGroup = new Map<string, Box>();
  for (const el of elements) {
    if (el.isDeleted || el.type === "arrow" || el.customData?.isDiagnostic) {
      continue;
    }
    if (el.customData?.isEdgeLabel) {
      continue;
    }
    const rawId =
      (el.customData?.semanticId as string | undefined) ||
      (el.customData?.dslId as string | undefined);
    if (!rawId) continue;

    // Group composite primitives (ArrayCell boxes, Table cells, Entity+Text) into one footprint per container/entity
    const groupKey =
      (el.customData?.containerId as string | undefined) ||
      rawId
        .replace(/-(?:val|idx|label|group|box|bg|divider)$/i, "")
        .replace(/-cell-\d+-\d+$/i, "")
        .replace(/-colhdr-\d+$/i, "")
        .replace(/-title$/i, "");

    const prev = byGroup.get(groupKey);
    if (!prev) {
      byGroup.set(groupKey, {
        id: groupKey,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
      });
    } else {
      const minX = Math.min(prev.x, el.x);
      const minY = Math.min(prev.y, el.y);
      const maxX = Math.max(prev.x + prev.width, el.x + el.width);
      const maxY = Math.max(prev.y + prev.height, el.y + el.height);
      byGroup.set(groupKey, {
        id: groupKey,
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      });
    }
  }
  return Array.from(byGroup.values());
}

function assertCleanRenderedScene(elements: readonly any[], contextLabel: string): void {
  const active = elements.filter((e) => !e.isDeleted);
  expect(active.length, `${contextLabel}: active elements`).toBeGreaterThan(0);

  for (const el of active) {
    expect(Number.isFinite(el.x), `${contextLabel}: finite x for ${el.id}`).toBe(true);
    expect(Number.isFinite(el.y), `${contextLabel}: finite y for ${el.id}`).toBe(true);
    expect(Number.isFinite(el.width), `${contextLabel}: finite w for ${el.id}`).toBe(true);
    expect(Number.isFinite(el.height), `${contextLabel}: finite h for ${el.id}`).toBe(true);
    expect(el.width, `${contextLabel}: non-negative w`).toBeGreaterThanOrEqual(0);
    expect(el.height, `${contextLabel}: non-negative h`).toBeGreaterThanOrEqual(0);
    if (el.type === "text") {
      expect(String(el.text || ""), `${contextLabel}: non-empty text`).not.toMatch(
        /\bundefined\b|\bNaN\b/,
      );
    }
  }

  // Distinct entity footprints must not overlap
  const footprints = extractEntityFootprints(active);
  for (let i = 0; i < footprints.length; i++) {
    for (let j = i + 1; j < footprints.length; j++) {
      // Allow stack header above its own container without false collision
      if (
        footprints[i].id.startsWith("stack-header-") ||
        footprints[j].id.startsWith("stack-header-")
      ) {
        if (boxesOverlap(footprints[i], footprints[j], -2)) {
          throw new Error(
            `${contextLabel}: Stack header overlap between ${footprints[i].id} and ${footprints[j].id}`,
          );
        }
        continue;
      }
      if (boxesOverlap(footprints[i], footprints[j], -1)) {
        throw new Error(
          `${contextLabel}: Overlapping rendered entities ${footprints[i].id} (${JSON.stringify(
            footprints[i],
          )}) and ${footprints[j].id} (${JSON.stringify(footprints[j])})`,
        );
      }
    }
  }

  // Edge label backdrops must never overlap each other
  const labelBoxes: Box[] = active
    .filter((e) => e.customData?.isEdgeLabel && e.customData?.isBackdrop)
    .map((e) => ({
      id: String(e.customData?.dslId || e.id),
      x: e.x,
      y: e.y,
      width: e.width,
      height: e.height,
    }));
  for (let i = 0; i < labelBoxes.length; i++) {
    for (let j = i + 1; j < labelBoxes.length; j++) {
      if (boxesOverlap(labelBoxes[i], labelBoxes[j], 0)) {
        throw new Error(
          `${contextLabel}: Overlapping edge labels ${labelBoxes[i].id} and ${labelBoxes[j].id}`,
        );
      }
    }
  }

  // Arrows must have finite points and avoid cutting through unrelated entity boxes
  const arrows = active.filter((e) => e.type === "arrow");
  const primaryBoxes = footprints.filter(
    (f) => !f.id.startsWith("stack-header-"),
  );
  for (const arrow of arrows) {
    const pts: Array<[number, number]> = arrow.points || [];
    expect(pts.length).toBeGreaterThanOrEqual(2);
    const srcId = arrow.customData?.sourceEntityId;
    const tgtId = arrow.customData?.targetEntityId;
    const unrelatedObstacles = primaryBoxes.filter(
      (b) => b.id !== srcId && b.id !== tgtId,
    );
    for (let k = 0; k < pts.length - 1; k++) {
      const p1 = { x: arrow.x + pts[k][0], y: arrow.y + pts[k][1] };
      const p2 = { x: arrow.x + pts[k + 1][0], y: arrow.y + pts[k + 1][1] };
      for (const obs of unrelatedObstacles) {
        if (segmentIntersectsBox(p1, p2, obs, -6)) {
          throw new Error(
            `${contextLabel}: Connector ${arrow.customData?.dslId || arrow.id} cuts through obstacle ${obs.id} (pts=${JSON.stringify(pts.map((pt) => [Math.round(arrow.x + pt[0]), Math.round(arrow.y + pt[1])]))}, obs=${JSON.stringify(obs)})`,
          );
        }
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
      if (scene.elements) elements = scene.elements;
    }),
    scrollToContent: vi.fn(),
  } as any;
}

describe("SYSTEM-WIDE VISUALIZATION, PLAYBACK, LAYOUT & TRACKING REGRESSION", () => {
  describe("A. Tower of Hanoi — 1:1 Step Parity, Zero Duplicated Disks, Horizontal Pegs & Full Playback", () => {
    it.each([3, 4, 5])(
      "produces exact 2^%i - 1 moves with matching timeline steps, unique disks, and clean horizontal peg layout",
      async (n) => {
        const expectedMoves = Math.pow(2, n) - 1;
        const prompt = `Visualize Tower of Hanoi with ${n} disks showing every move`;
        const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
        expect(res).not.toBeNull();
        expect(res!.visualLesson!.transformations.length).toBe(expectedMoves);

        // Pass through UniversalConceptIntelligenceEngine (the exact production path in AITeachingAgent)
        const processed = UniversalConceptIntelligenceEngine.processQuestion(
          prompt,
          res as any,
        );

        // CRITICAL INVARIANT: Must NEVER collapse 15 moves to "Step 2/2"
        expect(processed.model.transformations.length).toBe(expectedMoves);
        expect(processed.timeline.states.length).toBe(expectedMoves + 1);

        // Verify disk conservation, ordering, and non-duplication on every single state
        for (let sIdx = 0; sIdx < processed.timeline.states.length; sIdx++) {
          const st = processed.timeline.states[sIdx];
          const stackFrames = Array.from(st.graph.entities.values()).filter(
            (e) => e.primitiveType === "StackFrame",
          );
          const diskLabels = stackFrames
            .map((f) => String(f.value))
            .filter((v) => /^D\d+$/.test(v));

          // Exact disk count and uniqueness across all 3 pegs
          expect(diskLabels.length).toBe(n);
          expect(new Set(diskLabels).size).toBe(n);

          // Peg membership & monotonic ordering (smaller disk index always above larger disk on each peg)
          for (const pegId of ["peg-a", "peg-b", "peg-c"]) {
            const pegFrames = stackFrames
              .filter(
                (f) =>
                  f.properties?.containerId === pegId &&
                  /^D\d+$/.test(String(f.value)),
              )
              .sort(
                (a, b) =>
                  Number(a.properties?.index ?? 0) -
                  Number(b.properties?.index ?? 0),
              );
            for (let k = 1; k < pegFrames.length; k++) {
              const upper = parseInt(String(pegFrames[k - 1].value).slice(1), 10);
              const lower = parseInt(String(pegFrames[k].value).slice(1), 10);
              expect(upper).toBeLessThan(lower);
            }
          }

          // Multi-container horizontal peg X separation
          const pegXs = new Set(
            ["peg-a", "peg-b", "peg-c"]
              .map((peg) => {
                const frame = stackFrames.find(
                  (f) => f.properties?.containerId === peg,
                );
                return frame ? st.layoutState?.get(frame.id)?.x : undefined;
              })
              .filter((x) => x !== undefined),
          );
          expect(pegXs.size).toBe(3);
        }

        // Verify final state has all n disks stacked on peg-c
        const finalState =
          processed.timeline.states[processed.timeline.states.length - 1];
        const finalPegCDisks = Array.from(finalState.graph.entities.values())
          .filter(
            (e) =>
              e.primitiveType === "StackFrame" &&
              e.properties?.containerId === "peg-c" &&
              /^D\d+$/.test(String(e.value)),
          )
          .sort(
            (a, b) =>
              Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
          )
          .map((e) => String(e.value));
        expect(finalPegCDisks).toEqual(
          Array.from({ length: n }, (_, i) => `D${i + 1}`),
        );

        // Verify forward, backward, seek, and restart playback
        const api = createMockAPI();
        const ctrl = new LessonPlaybackController(api, processed.timeline, 0);
        await ctrl.next(false);
        expect(ctrl.getState().currentIndex).toBe(1);
        await ctrl.seek(expectedMoves, false);
        expect(ctrl.getState().currentIndex).toBe(expectedMoves);
        await ctrl.prev(false);
        expect(ctrl.getState().currentIndex).toBe(expectedMoves - 1);
        await ctrl.seek(0, false);
        expect(ctrl.getState().currentIndex).toBe(0);
        ctrl.destroy();
      },
    );
  });

  describe("B. Breadth-First Search (BFS) — Composition, Queue + Table Sync & Non-Vertical Graph Layout", () => {
    it("produces synchronized graph, queue & table without duplicate LinearSearch ArrayCells or narrow vertical stack", () => {
      const prompt = "Visualize Breadth-First Search (BFS) from node A step by step";
      const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
      expect(res).not.toBeNull();
      expect(res!.visualLesson?.concept).toBe("bfs");

      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        res as any,
      );
      expect(processed.model.transformations.length).toBe(
        res!.visualLesson!.transformations.length,
      );
      expect(processed.timeline.states.length).toBe(
        res!.visualLesson!.transformations.length + 1,
      );

      const midState = processed.timeline.states[1];
      const entities = Array.from(midState.graph.entities.values());

      // Never contains leaked LinearSearch ArrayCells
      const arrayCells = entities.filter((e) => e.primitiveType === "ArrayCell");
      expect(arrayCells.length).toBe(0);

      // Must contain GraphNodes, QueueItems, and Table
      const graphNodes = entities.filter((e) => e.primitiveType === "GraphNode");
      const queueItems = entities.filter((e) => e.primitiveType === "QueueItem");
      const tables = entities.filter((e) => e.primitiveType === "Table");
      expect(graphNodes.length).toBe(6);
      expect(queueItems.length).toBeGreaterThanOrEqual(1);
      expect(tables.length).toBe(1);

      // Graph must span 2D space cleanly (at least 2 distinct X positions among graph nodes)
      const nodeXs = new Set(
        graphNodes.map((n) => midState.layoutState?.get(n.id)?.x),
      );
      expect(nodeXs.size).toBeGreaterThanOrEqual(2);

      // Supporting region (table + queue) must not overlap GraphNodes
      const tablePos = midState.layoutState?.get(tables[0].id)!;
      const graphMaxX = Math.max(
        ...graphNodes.map((n) => (midState.layoutState?.get(n.id)?.x ?? 0) + 64),
      );
      expect(tablePos.x).toBeGreaterThanOrEqual(graphMaxX + 40);
    });

    it("handles custom undirected and disconnected graphs cleanly in computeGraphLayout without vertical collapse", () => {
      const nodes = ["S", "A", "B", "C", "D", "E"].map((id) => ({
        id,
        label: id,
      }));
      const edges = [
        { from: "S", to: "A", directed: false },
        { from: "S", to: "B", directed: false },
        { from: "C", to: "A", directed: false }, // reversed directed-looking input on undirected edge
        { from: "B", to: "D", directed: false },
        { from: "D", to: "E", directed: false },
      ];
      const layout = computeGraphLayout(nodes, edges, { x: 100, y: 100 }, "S");
      const uniqueYs = new Set(
        Array.from(layout.positions.values()).map((p) => p.y),
      );
      const uniqueXs = new Set(
        Array.from(layout.positions.values()).map((p) => p.x),
      );
      expect(uniqueYs.size).toBeLessThan(nodes.length); // Siblings share levels, NOT 6 vertical rows
      expect(uniqueXs.size).toBeGreaterThanOrEqual(2);
      expect(layout.bounds.width).toBeGreaterThan(150);
    });
  });

  describe("C. Water Cycle & Generalized Conceptual Cyclic Diagrams — Ring Layout, Readable Bounds & Legend Placement", () => {
    it("detects cyclic water-cycle topology (9 nodes + Sunlight source + Legend) cleanly with ring geometry & non-overlapping legend", () => {
      const actions = [
        { type: "create_box" as const, id: "sunlight", label: "Sunlight (Energy Input)" },
        { type: "create_box" as const, id: "ocean", label: "Ocean Reservoir" },
        { type: "create_box" as const, id: "evaporation", label: "Evaporation" },
        { type: "create_box" as const, id: "condensation", label: "Condensation" },
        { type: "create_box" as const, id: "clouds", label: "Cloud Formation" },
        { type: "create_box" as const, id: "precipitation", label: "Precipitation" },
        { type: "create_box" as const, id: "runoff", label: "Surface Runoff" },
        { type: "create_box" as const, id: "infiltration", label: "Groundwater Infiltration" },
        { type: "create_box" as const, id: "legend", role: "legend", label: "Legend: Blue=Water, Orange=Solar Heat" },
        { type: "create_arrow" as const, from: "sunlight", to: "evaporation", label: "Heats" },
        { type: "create_arrow" as const, from: "ocean", to: "evaporation" },
        { type: "create_arrow" as const, from: "evaporation", to: "condensation" },
        { type: "create_arrow" as const, from: "condensation", to: "clouds" },
        { type: "create_arrow" as const, from: "clouds", to: "precipitation" },
        { type: "create_arrow" as const, from: "precipitation", to: "runoff" },
        { type: "create_arrow" as const, from: "runoff", to: "infiltration" },
        { type: "create_arrow" as const, from: "infiltration", to: "ocean", label: "Return Flow" },
      ];

      const graph = createSceneGraphFromActions(actions as any);
      const layout = computeSceneGraphLayout(graph, { x: 100, y: 100 });

      // Bounds must form a genuine 2D ring (not a narrow 1-column strip)
      expect(layout.bounds.width).toBeGreaterThan(450);
      expect(layout.bounds.height).toBeGreaterThan(400);

      // Nodes must be spread across multiple X & Y columns (not narrow vertical stack)
      const cycleIds = [
        "ocean",
        "evaporation",
        "condensation",
        "clouds",
        "precipitation",
        "runoff",
        "infiltration",
      ];
      const cycleXs = cycleIds.map((id) => layout.positions.get(id)!.x);
      const xSpan = Math.max(...cycleXs) - Math.min(...cycleXs);
      expect(xSpan).toBeGreaterThan(350);

      // Legend MUST NOT be placed at the top colliding with top nodes
      const legendPos = layout.positions.get("legend")!;
      const maxCycleX = Math.max(...cycleXs);
      expect(legendPos.x).toBeGreaterThan(maxCycleX);
    });
  });

  describe("D. Dijkstra & Unseen Topic Structural Integrity + Semantic Tracking", () => {
    it("keeps Dijkstra distance table, priority queue, and tracking targets non-overlapping across 1:1 transitions", async () => {
      const prompt = "Visualize Dijkstra shortest path from A";
      const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
      expect(res).not.toBeNull();
      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        res as any,
      );
      expect(processed.timeline.states.length).toBe(
        res!.visualLesson!.transformations.length + 1,
      );

        // Verify Dijkstra 1:1 teaching moments parity and first-step extraction pop
        expect(processed.timeline.moments?.length).toBe(
          processed.timeline.states.length,
        );
      const step1Ops = res!.visualLesson!.transformations[0].operations;
      const { elements } = renderActions(step1Ops as any);
      const focus = resolveSemanticFocus(
        res!.visualLesson!.transformations[0] as any,
        elements,
      );
      expect(focus.primaryElement).not.toBeNull();

      const placement = computeIntelligentOverlayPosition({
        containerRect: { width: 1280, height: 800 },
        cardDimensions: { width: 300, height: 110 },
        targetElementId: focus.primaryTargetId,
        resolvedTargetElementId: focus.primaryElement?.id,
        sceneElements: elements,
        appState: {
          scrollX: 0,
          scrollY: 0,
          zoom: { value: 1 },
          offsetLeft: 0,
          offsetTop: 0,
        },
      });
      expect(placement.targetRect).not.toBeNull();

      // Step-by-step full Excalidraw scene reconciliation geometry audit
      const api = createMockAPI();
      const ctrl = new LessonPlaybackController(api, processed.timeline, 0);
      await ctrl.renderInitial();
      assertCleanRenderedScene(api.getSceneElements(), "Dijkstra step 0");
      for (let s = 1; s < processed.timeline.states.length; s++) {
        await ctrl.next(false);
        expect(ctrl.getState().currentIndex).toBe(s);
        assertCleanRenderedScene(api.getSceneElements(), `Dijkstra step ${s}`);
      }
      ctrl.destroy();
    });

    it("renders Tower of Hanoi peg headers, bottom-aligned peg baseline, and collision-free Excalidraw frames across every move", async () => {
      const prompt = "Visualize Tower of Hanoi with 3 disks";
      const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        res as any,
      );
      expect(processed.timeline.moments?.length).toBe(
        processed.timeline.states.length,
      );

      const api = createMockAPI();
      const ctrl = new LessonPlaybackController(api, processed.timeline, 0);
      await ctrl.renderInitial();

      for (let s = 0; s < processed.timeline.states.length; s++) {
        if (s > 0) {
          await ctrl.next(false);
        }
        const els = api.getSceneElements().filter((e: any) => !e.isDeleted);
        assertCleanRenderedScene(els, `Hanoi 3-disk step ${s}`);

        // Container headers must be present on canvas
        const headerTexts = els
          .filter(
            (e: any) =>
              e.type === "text" &&
              String(e.customData?.dslId || "").startsWith("stack-header-"),
          )
          .map((e: any) => e.text);
        expect(headerTexts).toEqual(
          expect.arrayContaining([
            "Peg A (Source)",
            "Peg B (Auxiliary)",
            "Peg C (Destination)",
          ]),
        );

        // Bottom frame of all 3 pegs must align on the exact same baseline Y
        const pegBottomYs = ["peg-a", "peg-b", "peg-c"].map((peg) => {
          const pegEls = els.filter(
            (e: any) =>
              e.type !== "text" && e.customData?.containerId === peg,
          );
          return Math.max(...pegEls.map((e: any) => Math.round(e.y + e.height)));
        });
        expect(new Set(pegBottomYs).size).toBe(1);
      }
      ctrl.destroy();
    });

    it("reconciles Water Cycle cyclic diagram with zero overlapping shapes, connectors, or edge-label pills", () => {
      const actions = [
        { type: "create_box" as const, id: "sunlight", label: "Sunlight (Energy Input)" },
        { type: "create_box" as const, id: "ocean", label: "Ocean Reservoir" },
        { type: "create_box" as const, id: "evaporation", label: "Evaporation" },
        { type: "create_box" as const, id: "condensation", label: "Condensation" },
        { type: "create_box" as const, id: "clouds", label: "Cloud Formation" },
        { type: "create_box" as const, id: "precipitation", label: "Precipitation" },
        { type: "create_box" as const, id: "runoff", label: "Surface Runoff" },
        { type: "create_box" as const, id: "infiltration", label: "Groundwater Infiltration" },
        { type: "create_box" as const, id: "legend", role: "legend", label: "Legend: Blue=Water, Orange=Solar Heat" },
        { type: "create_arrow" as const, from: "sunlight", to: "evaporation", label: "Heats" },
        { type: "create_arrow" as const, from: "ocean", to: "evaporation" },
        { type: "create_arrow" as const, from: "evaporation", to: "condensation" },
        { type: "create_arrow" as const, from: "condensation", to: "clouds" },
        { type: "create_arrow" as const, from: "clouds", to: "precipitation" },
        { type: "create_arrow" as const, from: "precipitation", to: "runoff" },
        { type: "create_arrow" as const, from: "runoff", to: "infiltration" },
        { type: "create_arrow" as const, from: "infiltration", to: "ocean", label: "Return Flow" },
      ];
      const graph = createSceneGraphFromActions(actions as any);
      const layout = computeSceneGraphLayout(graph, { x: 100, y: 100 });
      const reconciled = reconcileSceneState(
        { stepIndex: 0, graph, layoutState: layout.positions } as any,
        [],
        "water-cycle-test",
        false,
      );
      assertCleanRenderedScene(reconciled.elements, "Water Cycle rendered scene");
    });

    it("handles unseen dynamic topics (OS Process Lifecycle, Topological Sort DAG+Queue+Table, Cache Flow) with zero overlap and 1:1 moment sync", async () => {
      // Unseen Topic 1: OS Process State Lifecycle via natural-language engine + cyclic state graph
      const osProcessed = UniversalConceptIntelligenceEngine.processQuestion(
        "Explain OS Process State Transitions (New, Ready, Running, Waiting, Terminated) step by step",
      );
      expect(osProcessed.timeline.moments?.length).toBe(
        osProcessed.timeline.states.length,
      );
      const api1 = createMockAPI();
      const osCtrl = new LessonPlaybackController(api1, osProcessed.timeline, 0);
      await osCtrl.renderInitial();
      assertCleanRenderedScene(api1.getSceneElements(), "OS Process step 0");
      osCtrl.destroy();

      // Unseen Topic 2: Topological Sort (DAG + Queue + In-Degree Matrix)
      const topoLesson = {
        id: "topo-unseen-lesson",
        title: "Topological Sort (Kahn's Algorithm)",
        concept: "topological-sort",
        initialScene: [
          {
            type: "create_graph",
            id: "topo-dag",
            directed: true,
            nodes: [
              { id: "N1", label: "CS101", value: "deg=0", highlight: "mid" },
              { id: "N2", label: "CS102", value: "deg=1" },
              { id: "N3", label: "CS201", value: "deg=1" },
              { id: "N4", label: "CS301", value: "deg=2" },
            ],
            edges: [
              { from: "N1", to: "N2", directed: true },
              { from: "N1", to: "N3", directed: true },
              { from: "N2", to: "N4", directed: true },
              { from: "N3", to: "N4", directed: true },
            ],
          },
          {
            type: "create_queue",
            id: "topo-queue",
            label: "Zero In-Degree Queue",
            elements: [{ value: "CS101", highlight: "mid" }],
          },
          {
            type: "create_matrix",
            id: "topo-indeg",
            label: "In-Degree Table",
            colHeaders: ["Course", "InDeg"],
            rows: [
              ["CS101", "0"],
              ["CS102", "1"],
              ["CS201", "1"],
              ["CS301", "2"],
            ],
          },
        ],
        transformations: [
          {
            id: "topo-step-1",
            title: "Dequeue CS101 & Decrement Neighbors",
            explanation: "Process CS101 and decrement in-degrees of CS102 and CS201 to 0.",
            operations: [
              {
                type: "create_graph",
                id: "topo-dag",
                directed: true,
                nodes: [
                  { id: "N1", label: "CS101", value: "done", highlight: "found" },
                  { id: "N2", label: "CS102", value: "deg=0", highlight: "target" },
                  { id: "N3", label: "CS201", value: "deg=0", highlight: "target" },
                  { id: "N4", label: "CS301", value: "deg=2" },
                ],
                edges: [
                  { from: "N1", to: "N2", directed: true, highlight: "found" },
                  { from: "N1", to: "N3", directed: true, highlight: "found" },
                  { from: "N2", to: "N4", directed: true },
                  { from: "N3", to: "N4", directed: true },
                ],
              },
              {
                type: "create_queue",
                id: "topo-queue",
                label: "Zero In-Degree Queue",
                elements: [
                  { value: "CS102", highlight: "target" },
                  { value: "CS201", highlight: "target" },
                ],
              },
              {
                type: "create_matrix",
                id: "topo-indeg",
                label: "In-Degree Table",
                colHeaders: ["Course", "InDeg"],
                rows: [
                  ["CS101", "0"],
                  ["CS102", "0"],
                  ["CS201", "0"],
                  ["CS301", "2"],
                ],
              },
            ],
          },
        ],
      };
      const topoTimeline = compileVisualLesson(topoLesson as any);
      expect(topoTimeline.moments?.length).toBe(topoTimeline.states.length);
      const api2 = createMockAPI();
      const topoCtrl = new LessonPlaybackController(api2, topoTimeline, 0);
      await topoCtrl.renderInitial();
      assertCleanRenderedScene(api2.getSceneElements(), "TopoSort step 0");
      await topoCtrl.next(false);
      assertCleanRenderedScene(api2.getSceneElements(), "TopoSort step 1");
      topoCtrl.destroy();

      // Unseen Topic 3: Client-Server Request / Cache Miss Flow
      const cacheActions = [
        { type: "create_box" as const, id: "client", label: "Browser Client" },
        { type: "create_box" as const, id: "edge", label: "CDN Edge Cache" },
        { type: "create_box" as const, id: "api", label: "Origin API" },
        { type: "create_box" as const, id: "db", label: "Primary DB" },
        { type: "create_arrow" as const, from: "client", to: "edge", label: "GET /feed" },
        { type: "create_arrow" as const, from: "edge", to: "api", label: "Cache MISS" },
        { type: "create_arrow" as const, from: "api", to: "db", label: "SELECT" },
        { type: "create_arrow" as const, from: "db", to: "api", label: "Rows" },
      ];
      const cacheGraph = createSceneGraphFromActions(cacheActions as any);
      const cacheLayout = computeSceneGraphLayout(cacheGraph, { x: 100, y: 100 });
      const cacheRendered = reconcileSceneState(
        { stepIndex: 0, graph: cacheGraph, layoutState: cacheLayout.positions } as any,
        [],
        "cache-flow-test",
        false,
      );
      assertCleanRenderedScene(cacheRendered.elements, "Client-Server Cache Flow");
    });
  });

  describe("E. Adaptive Canvas Utilization, Dense Layered Mesh Visibility, Resize & Legend Focus Guard", () => {
    it("lays out dense multi-layer feedforward meshes with non-overlapping tier headers, filtered clutter, viewport resize adaptation, and real node focus", async () => {
      const layerHeaders = [
        { type: "create_box" as const, id: "hdr-in", label: "Input Layer" },
        { type: "create_box" as const, id: "hdr-h1", label: "Hidden Layer 1" },
        { type: "create_box" as const, id: "hdr-h2", label: "Hidden Layer 2" },
        { type: "create_box" as const, id: "hdr-out", label: "Output Layer" },
        {
          type: "create_box" as const,
          id: "legend-weights",
          role: "legend",
          label: "Arrows = weighted connections (w)",
        },
      ];
      const nodes = [
        { type: "create_circle" as const, id: "x1", label: "x1" },
        { type: "create_circle" as const, id: "x2", label: "x2" },
        { type: "create_circle" as const, id: "x3", label: "x3" },
        { type: "create_circle" as const, id: "h1", label: "h1" },
        { type: "create_circle" as const, id: "h2", label: "h2" },
        { type: "create_circle" as const, id: "h3", label: "h3" },
        { type: "create_circle" as const, id: "h4", label: "h4" },
        { type: "create_circle" as const, id: "h5", label: "h5" },
        { type: "create_circle" as const, id: "y1", label: "y1" },
        { type: "create_circle" as const, id: "y2", label: "y2" },
      ];
      const edges: any[] = [];
      for (const s of ["x1", "x2", "x3"]) {
        for (const t of ["h1", "h2", "h3"]) {
          edges.push({ type: "create_arrow", from: s, to: t, label: `w_${s}_${t}` });
        }
      }
      for (const s of ["h1", "h2", "h3"]) {
        for (const t of ["h4", "h5"]) {
          edges.push({ type: "create_arrow", from: s, to: t, label: `w_${s}_${t}` });
        }
      }
      for (const s of ["h4", "h5"]) {
        for (const t of ["y1", "y2"]) {
          edges.push({ type: "create_arrow", from: s, to: t, label: `w_${s}_${t}` });
        }
      }

      const initialOps = [...layerHeaders, ...nodes, ...edges];
      const step1Ops = [
        ...layerHeaders,
        ...nodes.map((n) =>
          n.id === "h4" || n.id === "y1"
            ? { ...n, style: { highlight: "target" } }
            : n,
        ),
        ...edges.map((e) =>
          e.from === "h4" && e.to === "y1"
            ? { ...e, style: { highlight: "target" } }
            : e,
        ),
      ];

      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        "Explain neural network backpropagation updating weights across layers",
        {
          topic: "Neural Network Backpropagation",
          visualLesson: {
            id: "nn-general-test",
            title: "Neural Network Layers & Backpropagation",
            concept: "neural-network",
            initialScene: initialOps as any,
            transformations: [
              {
                id: "nn-backprop",
                title: "Backpropagation Updates Weights (w)",
                explanation: "Update weights connected to y1 and h4.",
                operations: step1Ops as any,
              },
            ],
          },
        } as any,
        {
          viewport: {
            viewportWidth: 1440,
            viewportHeight: 900,
            topInset: 148,
            bottomInset: 230,
            leftInset: 88,
            rightInset: 28,
          },
        },
      );

      // 1. Landscape viewport utilizes horizontal canvas width (not cramped 300px column)
      const s0Bounds = processed.timeline.states[0].layoutBounds!;
      expect(s0Bounds.width).toBeGreaterThan(550);

      // 2. Render Step 0 & Step 1 via LessonPlaybackController and check zero overlaps
      const api = createMockAPI();
      const ctrl = new LessonPlaybackController(api, processed.timeline, 0);
      await ctrl.renderInitial(false);
      const step0Els = api.getSceneElements();
      assertCleanRenderedScene(step0Els, "Dense Layered Mesh Step 0");

      // Dense edge clutter filter suppresses excessive passive pills on Step 0 (> 10 edges)
      const step0EdgePills = step0Els.filter(
        (e: any) => !e.isDeleted && e.customData?.isEdgeLabel && e.customData?.isBackdrop,
      );
      expect(step0EdgePills.length).toBeLessThan(edges.length);

      // 3. Advance to Step 1 and verify semantic focus NEVER locks onto the Legend box
      await ctrl.next(false);
      const step1Els = api.getSceneElements();
      assertCleanRenderedScene(step1Els, "Dense Layered Mesh Step 1");
      const focus = resolveSemanticFocus(
        processed.visualLesson.transformations[0] as any,
        step1Els,
      );
      expect(focus.primaryElement).not.toBeNull();
      expect(focus.primaryElement.customData?.role).not.toBe("legend");
      expect(String(focus.primaryElement.customData?.dslId || "")).not.toContain("legend");

      // 4. Dynamic Resize Adaptation preserves step index & produces clean non-overlapping layout
      ctrl.updateViewportConstraints({
        viewportWidth: 780,
        viewportHeight: 920,
        topInset: 148,
        bottomInset: 230,
        leftInset: 88,
        rightInset: 28,
      });
      expect(ctrl.getState().currentIndex).toBe(1);
      assertCleanRenderedScene(api.getSceneElements(), "Dense Layered Mesh Resized Narrow");
      relayoutCompiledTimeline(processed.timeline, {
        viewportWidth: 1440,
        viewportHeight: 900,
      });
      expect(processed.timeline.states[0].layoutBounds!.width).toBeGreaterThan(550);
      ctrl.destroy();
    });
  });

  // --------------------------------------------------------------------------
  // F. Phase 5 Infrastructure Fixes: Routing, BF Badges, Heap, Overlay, Framing
  // --------------------------------------------------------------------------
  describe("F. Routing Precedence, Tree Badges, Heap Synthesis, Safe Framing & Overlay Grid", () => {
    it("routes Binary Search Tree prompts to BST (never 1D Binary Search) and preserves optional search steps", () => {
      const prompt =
        "Insert 50, 30, 70, 20, 40 into a Binary Search Tree and search for 40";
      const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
      expect(res).not.toBeNull();
      expect(res!.visualLesson?.concept).toBe("bst");
      expect(res!.topic?.toLowerCase()).toContain("binary search tree");
      expect(res!.visual_actions?.[0]?.type).toBe("create_tree");

      const searchStep = res!.visualLesson?.transformations?.find((t: any) =>
        String(t.title || "").toLowerCase().includes("search 40"),
      );
      expect(searchStep).toBeDefined();
    });

    it("renders AVL initial root 30 and keeps/updates BF badges on TreeNode primitives across steps", async () => {
      const prompt =
        "Insert 30, 20, 10, 25, 40, 50 into an initially empty AVL tree";
      const res = DeterministicAlgorithmEngine.tryExecute({ prompt });
      expect(res).not.toBeNull();
      const processed = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        res as any,
      );

      const api = createMockAPI();
      const ctrl = new LessonPlaybackController(api, processed.timeline, 0);
      await ctrl.renderInitial(false);

      // Step 0 must contain root 30 with BF badge
      const step0Els = api.getSceneElements().filter((e: any) => !e.isDeleted);
      expect(step0Els.some((e: any) => e.type === "text" && e.text === "30")).toBe(true);
      expect(
        step0Els.some(
          (e: any) =>
            e.customData?.subRole === "badge-text" &&
            String(e.text || "").startsWith("BF:"),
        ),
      ).toBe(true);

      // Step forward through imbalance step (Insert 10 -> LL Imbalance) and verify updated BF: +2 badge appears
      let foundImbalancedBadge = false;
      for (let i = 0; i < processed.timeline.states.length - 1; i++) {
        await ctrl.next(false);
        const els = api.getSceneElements().filter((e: any) => !e.isDeleted);
        if (
          els.some(
            (e: any) =>
              e.customData?.subRole === "badge-text" &&
              String(e.text || "").includes("+2"),
          )
        ) {
          foundImbalancedBadge = true;
          break;
        }
      }
      expect(foundImbalancedBadge).toBe(true);
      ctrl.destroy();
    });

    it("triggers multi-step Heap tree+array synthesis when existing heap steps are missing or collapsed", () => {
      const ops = [50, 30, 20, 40, 10].map((v) => ({
        op: "insert" as const,
        value: v,
      }));
      const shouldSynth = OrderedOperationEngine.shouldSynthesize(
        ops as any,
        [{ title: "Overview", explanation: "Heap" }],
        "min heap",
        "Insert 50, 30, 20, 40, 10 into a Min Heap",
      );
      expect(shouldSynth).toBe(true);

      const synthSteps = OrderedOperationEngine.synthesizeOrderedSteps(
        "min heap",
        ops as any,
        [],
        "Insert 50, 30, 20, 40, 10 into a Min Heap",
      );
      expect(synthSteps.length).toBeGreaterThanOrEqual(6);
      const hasTreeAction = synthSteps.some((s: any) =>
        (s.operations || []).some((op: any) => op.type === "create_tree"),
      );
      expect(hasTreeAction).toBe(true);
    });

    it("places callout overlay strictly inside safe toolbar/composer insets without overlapping horizontal mid-screen rows", () => {
      const containerW = 1440;
      const containerH = 900;
      // Simulate a horizontal row of Union-Find nodes spanning center screen at y=410..480
      const nodes = [0, 1, 2, 3, 4].map((idx) => ({
        id: `uf-${idx}`,
        type: "ellipse",
        x: 180 + idx * 210,
        y: 410,
        width: 72,
        height: 72,
        isDeleted: false,
        customData: { semanticId: `uf-${idx}`, isAiTeaching: true },
      }));

      const pos = computeIntelligentOverlayPosition({
        containerRect: { width: containerW, height: containerH },
        cardDimensions: { width: 320, height: 120 },
        targetElementId: "uf-3",
        resolvedTargetElementId: "uf-3",
        sceneElements: nodes as any,
        appState: { scrollX: 0, scrollY: 0, zoom: { value: 1 } },
        isInspectorOpen: false,
        isStudioOpen: false,
      });

      // Safe from top navbar (148px), left toolbar (96px), bottom playback/composer (containerH - 210)
      expect(pos.x).toBeGreaterThanOrEqual(96);
      expect(pos.y).toBeGreaterThanOrEqual(148);
      expect(pos.y + 120).toBeLessThanOrEqual(containerH - 210);

      // Must NOT overlap ANY horizontal row node [410..482]
      const cardBox = { id: "overlay-card", x: pos.x, y: pos.y, width: 320, height: 120 };
      for (const n of nodes) {
        expect(boxesOverlap(cardBox, n, -1)).toBe(false);
      }
    });

    it("passes chrome-safe viewport offsets to Excalidraw setViewport in focusOnElements", () => {
      const setViewportSpy = vi.fn();
      const mockApi = {
        isDestroyed: false,
        setViewport: setViewportSpy,
      } as any;
      focusOnElements(mockApi, [{ id: "el-1", x: 100, y: 100, width: 80, height: 80 } as any]);
      expect(setViewportSpy).toHaveBeenCalledTimes(1);
      const callArg = setViewportSpy.mock.calls[0][0];
      expect(callArg.offsets).toBeDefined();
      expect(callArg.offsets.top).toBeGreaterThanOrEqual(148);
      expect(callArg.offsets.left).toBeGreaterThanOrEqual(96);
      expect(callArg.offsets.bottom).toBeGreaterThanOrEqual(220);
    });

    it("never classifies Neural Network or AI/ML prompts as tcp_handshake", () => {
      const nnIntent = normalizeUserIntent("Explain how a neural network works");
      expect(nnIntent.concept).toBe("neural_network");
      expect(nnIntent.concept).not.toBe("tcp_handshake");

      const tcpIntent = normalizeUserIntent("Explain TCP three-way handshake");
      expect(tcpIntent.concept).toBe("tcp_handshake");
    });
  });
});
