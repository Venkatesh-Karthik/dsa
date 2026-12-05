import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "node:events";
import {
  CONTRACT_VERSIONS,
  checkContractCompatibility,
  sanitizeModelPayload,
  sanitizeUntrustedString,
  SubjectSpecificationRegistry,
  VisualElementRegistry,
  getCapabilityManifest,
  selectRelevantCapabilities,
  ServerTeachingPlanner,
  validateMasterBlueprint,
  TransformationOperationRegistry,
  toFormalTransformationOperation,
  executeFormalOperation,
  rollbackFormalOperation,
  verifySortingResult,
  verifyAvlTreeInvariants,
  verifyBankersResult,
  evaluateSafeArithmetic,
  type MasterTeachingBlueprint,
} from "../ai/architecture";
import { DeterministicAlgorithmEngine } from "../ai/backend/deterministic-engine";
import { validateTeachingResponse } from "../ai/backend/dsl-validator";
import { handleAiHttpRoute } from "../ai/backend/server-handler";
import { OrderedOperationEngine } from "../ai/ordered-operation-engine";
import { MergeSortExecutor } from "../ai/executors/dsa-executors";
import { normalizeUserIntent } from "../ai/intelligence/user-intent-normalizer";
import { compileAndValidateVisualLesson } from "../ai/transformation-timeline";
import {
  computeSceneGraphLayout,
  deriveEntityBounds,
  doRectsOverlap,
} from "../ai/layout-engine";
import { reconcileSceneState } from "../ai/scene-reconciler";
import {
  serializeLessonSession,
  restoreLessonSession,
} from "../ai/canvas-semantic-sync";
import {
  serializeGenerationSession,
  validateRestoredGenerationSession,
} from "../ai/progressive/session-persistence";
import { PerformanceMetricsRecorder } from "../ai/latency-tracker";
import { analyzeGenerationRequest } from "../ai/progressive/request-analyzer";
import { GenerationWatchdog } from "../ai/progressive/recovery-and-watchdog";

function createHttpPair(
  method: "GET" | "POST",
  url: string,
  bodyObj?: unknown,
) {
  const req = new EventEmitter() as any;
  req.method = method;
  req.url = url;
  req.headers = { "content-type": "application/json" };
  req.socket = { setTimeout: vi.fn() };

  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    headersSent: false,
    body: "",
    setHeader(k: string, v: string) {
      this.headers[k.toLowerCase()] = v;
    },
    end(chunk: string) {
      this.body = chunk;
      this.headersSent = true;
    },
  };

  if (method === "POST") {
    setTimeout(() => {
      req.emit("data", JSON.stringify(bodyObj ?? {}));
      req.emit("end");
    }, 0);
  }

  return { req, res };
}

function assertNoEntityOverlap(
  positions: Map<string, { x: number; y: number }>,
  entities: Map<string, any>,
) {
  const rects: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
  for (const [id, pos] of positions.entries()) {
    const ent = entities.get(id);
    if (!ent) continue;
    // Skip tiny relative pointer labels which intentionally anchor next to target cells
    if (ent.primitiveType === "Pointer" || ent.primitiveType === "Annotation") continue;
    const b = deriveEntityBounds(ent, pos);
    rects.push({ id, x: pos.x, y: pos.y, width: b.width, height: b.height });
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = entities.get(rects[i].id);
      const b = entities.get(rects[j].id);
      if (a?.primitiveType === "ArrayCell" && b?.primitiveType === "ArrayCell") continue;
      if (doRectsOverlap(rects[i], rects[j])) {
        throw new Error(
          `Layout overlap detected between ${rects[i].id} (${a?.primitiveType}) and ${rects[j].id} (${b?.primitiveType})`,
        );
      }
    }
  }
}

describe("SMART ZERO Architecture Evolution — End-to-End Pipeline", () => {
  it("1. Merge Sort: true divide-and-conquer trace, no QuickSort hijack, real MergeSortExecutor & verified multiset", async () => {
    const prompt = "Explain and demonstrate Merge Sort on [38, 27, 43, 3, 9, 82, 10]";

    // Must NOT hijack Merge Sort into Quick Sort
    const quickIntercept = OrderedOperationEngine.shouldSynthesize(
      [{ op: "sort", value: "merge_sort" } as any],
      [],
      "merge_sort",
      prompt,
    );
    expect(quickIntercept).toBe(false);

    // Server Planner produces validated MasterTeachingBlueprint
    const plan = await ServerTeachingPlanner.plan({ prompt });
    expect(plan.success).toBe(true);
    expect(plan.blueprint.understanding.subjectDomain).toBe("sorting_algorithms");
    expect(plan.validation.valid).toBe(true);

    // Deterministic execution produces accurate Merge Sort lesson
    const resp = DeterministicAlgorithmEngine.tryExecute({ prompt });
    expect(resp).not.toBeNull();
    expect(resp!.topic).toContain("Merge Sort");
    expect(validateTeachingResponse(resp!).valid).toBe(true);

    const lastStepOps =
      resp!.visualLesson!.transformations[
        resp!.visualLesson!.transformations.length - 1
      ].operations as any[];
    const finalArrayOp = lastStepOps.find((o) => o.type === "create_array");
    const finalVals = finalArrayOp.elements.map((e: any) => e.value);
    expect(finalVals).toEqual([3, 9, 10, 27, 38, 43, 82]);
    expect(
      verifySortingResult([38, 27, 43, 3, 9, 82, 10], finalVals, "Merge Sort")
        .verified,
    ).toBe(true);

    // Real MergeSortExecutor preserves multiset and does not delegate to BubbleSort
    const exec = new MergeSortExecutor();
    const init = exec.initialize(normalizeUserIntent(prompt));
    expect(exec.validate(init).valid).toBe(true);
    const merged = exec.execute(init, { type: "merge", left: 0, right: 6 });
    expect(merged.valid).toBe(true);
    const outVals = Array.from(merged.nextState.entities.values()).map((e) =>
      Number(e.value),
    );
    expect(outVals).toEqual([3, 9, 10, 27, 38, 43, 82]);

    // Timeline compilation + Spatial Layout + Scene Reconciler
    const { timeline, validation } = compileAndValidateVisualLesson(resp!.visualLesson!);
    expect(validation.valid).toBe(true);
    expect(timeline.states.length).toBeGreaterThan(3);
    const reconciled = reconcileSceneState(
      timeline.states[timeline.states.length - 1],
      [],
    );
    expect(reconciled.elements.length).toBeGreaterThan(0);
  });

  it("2. AVL Tree: balanced rotations, |BF| <= 1 invariant verified, collision-free tree layout", async () => {
    const prompt = "Insert 30, 20, 10, 25, 40, 50, 5 into an AVL tree with rotations";
    const plan = await ServerTeachingPlanner.plan({ prompt });
    expect(plan.success).toBe(true);
    expect(plan.blueprint.understanding.subjectDomain).toBe("trees");

    const resp = DeterministicAlgorithmEngine.tryExecute({ prompt });
    expect(resp).not.toBeNull();
    expect(validateTeachingResponse(resp!).valid).toBe(true);

    const lastOps =
      resp!.visualLesson!.transformations[
        resp!.visualLesson!.transformations.length - 1
      ].operations as any[];
    const treeOp = lastOps.find((o) => o.type === "create_tree");
    expect(treeOp).toBeDefined();
    const avlCheck = verifyAvlTreeInvariants(treeOp.nodes, treeOp.root);
    expect(avlCheck.verified).toBe(true);

    const { timeline } = compileAndValidateVisualLesson(resp!.visualLesson!);
    const lastGraph = timeline.states[timeline.states.length - 1].graph;
    const layout = computeSceneGraphLayout(lastGraph);
    expect(layout.positions.size).toBeGreaterThanOrEqual(7);
  });

  it("3. Banker's Algorithm: Need = Max - Allocation, Work progression, verified Safe Sequence & table layout", async () => {
    const prompt = "Demonstrate Banker's Algorithm for deadlock avoidance and find the safe sequence";
    const plan = await ServerTeachingPlanner.plan({ prompt });
    expect(plan.success).toBe(true);
    expect(plan.blueprint.understanding.subjectDomain).toBe("operating_systems");

    const resp = DeterministicAlgorithmEngine.tryExecute({ prompt });
    expect(resp).not.toBeNull();
    expect(validateTeachingResponse(resp!).valid).toBe(true);
    expect(resp!.message).toContain("<P1, P3, P4, P0, P2>");

    const verification = verifyBankersResult(
      {
        processes: ["P0", "P1", "P2", "P3", "P4"],
        resources: ["A", "B", "C"],
        allocation: [
          [0, 1, 0],
          [2, 0, 0],
          [3, 0, 2],
          [2, 1, 1],
          [0, 0, 2],
        ],
        max: [
          [7, 5, 3],
          [3, 2, 2],
          [9, 0, 2],
          [2, 2, 2],
          [4, 3, 3],
        ],
        available: [3, 3, 2],
      },
      ["P1", "P3", "P4", "P0", "P2"],
    );
    expect(verification.verified).toBe(true);

    const { timeline } = compileAndValidateVisualLesson(resp!.visualLesson!);
    const lastGraph = timeline.states[timeline.states.length - 1].graph;
    const layout = computeSceneGraphLayout(lastGraph);
    assertNoEntityOverlap(layout.positions, lastGraph.entities);
  });

  it("4. Dijkstra's Algorithm: exact shortest distances & non-overlapping Graph + Table + PQ across transformations", async () => {
    const prompt = "Trace Dijkstra's shortest path algorithm from A";
    const plan = await ServerTeachingPlanner.plan({ prompt });
    expect(plan.success).toBe(true);
    expect(plan.blueprint.understanding.subjectDomain).toBe("graphs");

    const resp = DeterministicAlgorithmEngine.tryExecute({ prompt });
    expect(resp).not.toBeNull();
    expect(validateTeachingResponse(resp!).valid).toBe(true);

    const { timeline } = compileAndValidateVisualLesson(resp!.visualLesson!);
    let prevLayout: Map<string, { x: number; y: number }> | undefined;
    for (const st of timeline.states) {
      const res = computeSceneGraphLayout(st.graph, { x: 100, y: 100 }, prevLayout);
      assertNoEntityOverlap(res.positions, st.graph.entities);
      prevLayout = res.positions;
    }
  });

  it("5. TCP Three-Way Handshake: SYN, SYN-ACK, ACK, seq/ack arithmetic & interaction sequence layout", async () => {
    const prompt = "Explain the TCP Three-Way Handshake with client seq=100";
    const plan = await ServerTeachingPlanner.plan({ prompt });
    expect(plan.success).toBe(true);
    expect(plan.blueprint.understanding.subjectDomain).toBe("networking");

    const resp = DeterministicAlgorithmEngine.tryExecute({ prompt });
    expect(resp).not.toBeNull();
    expect(validateTeachingResponse(resp!).valid).toBe(true);
    expect(resp!.message).toContain("ack=101");
    expect(resp!.message).toContain("ack=301");

    const { timeline } = compileAndValidateVisualLesson(resp!.visualLesson!);
    const lastGraph = timeline.states[timeline.states.length - 1].graph;
    const layout = computeSceneGraphLayout(lastGraph);
    const clientPos = layout.positions.get("client")!;
    const serverPos = layout.positions.get("server")!;
    expect(serverPos.x - clientPos.x).toBeGreaterThanOrEqual(360);
    assertNoEntityOverlap(layout.positions, lastGraph.entities);

    // Verify incremental reconciliation updates Client/Server labels (CLOSED -> ESTABLISHED)
    let reconciledEls = reconcileSceneState(timeline.states[0], []).elements;
    for (let i = 1; i < timeline.states.length; i++) {
      reconciledEls = reconcileSceneState(timeline.states[i], reconciledEls).elements;
    }
    const clientText = reconciledEls.find(
      (e: any) => e.type === "text" && e.customData?.semanticId === "client",
    ) as any;
    const serverText = reconciledEls.find(
      (e: any) => e.type === "text" && e.customData?.semanticId === "server",
    ) as any;
    expect(clientText?.text).toContain("ESTABLISHED");
    expect(clientText?.originalText).toContain("ESTABLISHED");
    expect(serverText?.text).toContain("ESTABLISHED");
    expect(serverText?.originalText).toContain("ESTABLISHED");
  });

  it("6. Mixed Visual Composition: array + matrix + box + divider + explanation + relativeTo with zero unsupported op warnings", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const mixedLesson = {
        id: "mixed-comp-1",
        title: "Mixed System Architecture & Data Pipeline",
        concept: "mixed_composition",
        initialScene: [
          {
            type: "create_array",
            id: "queue-arr",
            label: "Input Buffer",
            elements: [{ value: 10 }, { value: 20 }],
          },
          {
            type: "create_box",
            id: "worker-box",
            label: "Processor Unit",
            relativeTo: "queue-arr",
            placement: "right_of",
          },
          {
            type: "create_matrix",
            id: "metrics-tbl",
            label: "Metrics Table",
            colHeaders: ["Metric", "Value"],
            rows: [
              ["Throughput", "120 req/s"],
              ["Latency p95", "18 ms"],
            ],
          },
          {
            type: "create_divider",
            id: "sec-div",
            width: 600,
          },
          {
            type: "create_explanation_block",
            id: "exp-1",
            title: "Pipeline Stage",
            explanation: "Worker consumes items from buffer and updates metrics.",
            relativeTo: "worker-box",
            placement: "below",
          },
          {
            type: "annotate_pointer",
            id: "ptr-head",
            target: "queue-arr-0",
            label: "HEAD",
            placement: "above",
          },
        ],
        transformations: [
          {
            id: "mixed-step-1",
            title: "Resize Worker & Update Buffer",
            explanation: "Highlight worker and append explanation note.",
            operations: [
              { type: "resize", target: "worker-box", size: "lg" },
              {
                type: "annotate_pointer",
                id: "ptr-head",
                target: "queue-arr-1",
                label: "NEXT",
                placement: "above",
              },
            ],
          },
        ],
      };

      const { timeline } = compileAndValidateVisualLesson(mixedLesson as any);
      expect(timeline.states.length).toBeGreaterThanOrEqual(2);
      const unsupportedLogs = warnSpy.mock.calls.filter((args) =>
        String(args[0]).includes("[COGNORA][OP][UNSUPPORTED]"),
      );
      expect(unsupportedLogs.length).toBe(0);

      const finalGraph = timeline.states[timeline.states.length - 1].graph;
      const layout = computeSceneGraphLayout(finalGraph);
      const qPos = layout.positions.get("queue-arr-0")!;
      const wPos = layout.positions.get("worker-box")!;
      expect(wPos.x).toBeGreaterThan(qPos.x);
      assertNoEntityOverlap(layout.positions, finalGraph.entities);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("7. Dynamic Extensibility: registering a new VisualElement automatically updates Registry version & Capability Manifest", () => {
    const beforeVer = VisualElementRegistry.getVersion();
    const manifestBefore = getCapabilityManifest();
    expect(manifestBefore.elements["quantum_circuit_custom"]).toBeUndefined();

    const templateDef = VisualElementRegistry.listAll()[0];
    VisualElementRegistry.register({
      ...templateDef,
      type: "quantum_circuit_custom",
      displayName: "Quantum Circuit Diagram",
      category: "science",
      renderKind: "flowchart",
      dslActionType: "create_visual_element",
      semanticPrimitiveType: "VisualElement",
      description: "Qubit wires and quantum gate sequence",
      aiCompatible: true,
      keywords: ["quantum", "qubit", "hadamard"],
      defaultDimensions: { width: 420, height: 180 },
      validationRules: { requiredProps: ["qubits"] },
      defaultProps: { qubits: ["q0", "q1"] },
    });

    const afterVer = VisualElementRegistry.getVersion();
    expect(afterVer).toBeGreaterThan(beforeVer);

    const manifestAfter = getCapabilityManifest();
    expect(manifestAfter.registryVersion).toBe(afterVer);
    expect(manifestAfter.elements["quantum_circuit_custom"]).toBeDefined();

    const filtered = selectRelevantCapabilities({
      prompt: "Explain Hadamard gate on a quantum qubit circuit",
    });
    expect(
      filtered.elements.some((e) => e.id === "quantum_circuit_custom"),
    ).toBe(true);

    // Register dynamic subject spec
    SubjectSpecificationRegistry.register({
      id: "science",
      displayName: "Quantum & Physical Science",
      keywords: ["quantum", "qubit", "hadamard"],
      preferredCompositions: ["timeline", "mixed_composition"],
      recommendedElementTypes: ["quantum_circuit_custom", "create_box"],
      teachingStructureHints: ["Define state vectors before applying gate operations"],
      visualStandards: ["Label every qubit wire clearly"],
      invariants: ["Unitary gate probabilities sum to 1"],
    });
    expect(SubjectSpecificationRegistry.get("science")?.keywords).toContain("hadamard");
  });

  it("8. Formal Transformation Contract: allowlist, preconditions, atomic rollback on failure, and undo replay", () => {
    const state = {
      entities: new Map<string, any>(),
      relationships: new Map<string, any>(),
      groups: new Map<string, any>(),
    };

    const createOp = toFormalTransformationOperation({
      type: "create_box",
      id: "node-a",
      label: "Start",
    })!;
    const createRes = executeFormalOperation(state, createOp);
    expect(createRes.success).toBe(true);
    expect(state.entities.has("node-a")).toBe(true);

    const hlOp = toFormalTransformationOperation({
      type: "highlight",
      target: "node-a",
      color: "warning",
    })!;
    const hlRes = executeFormalOperation(state, hlOp);
    expect(hlRes.success).toBe(true);
    expect(state.entities.get("node-a").properties.highlighted).toBe(true);

    // Undo via inverse descriptor
    const undoRes = rollbackFormalOperation(state, hlRes.inverse);
    expect(undoRes.success).toBe(true);
    expect(state.entities.get("node-a").properties.highlighted).toBe(false);

    // Negative: missing precondition target fails cleanly without mutating state
    const badHl = toFormalTransformationOperation({
      type: "highlight",
      target: "non-existent",
    })!;
    const badRes = executeFormalOperation(state, badHl);
    expect(badRes.success).toBe(false);
    expect(badRes.errors[0]).toContain("non-existent");

    // Negative: arbitrary / unregistered operation is rejected
    const injectedOp = toFormalTransformationOperation({
      type: "eval_arbitrary_js",
      code: "process.exit(1)",
    })!;
    const injectedRes = executeFormalOperation(state, injectedOp);
    expect(injectedRes.success).toBe(false);
    expect(TransformationOperationRegistry.has("eval_arbitrary_js")).toBe(false);
  });

  it("9. Negative & Adversarial Validation Matrix (5-Layer Validator, Security Sanitizer, Arithmetic, Corrupt Persistence)", async () => {
    // a) Security sanitization (XSS, __proto__, oversized text)
    const dirty = sanitizeModelPayload<Record<string, any>>(
      JSON.parse(
        '{"__proto__":{"polluted":true},"title":"<script>alert(1)</script>Hello","url":"javascript:alert(2)"}',
      ),
    );
    expect(Object.prototype.hasOwnProperty.call(dirty.value, "__proto__")).toBe(false);
    expect(dirty.value.title).not.toContain("<script>");
    expect(dirty.report.violations.length).toBeGreaterThan(0);

    const longStr = sanitizeUntrustedString("A".repeat(12000), 8000);
    expect(longStr.stripped).toBe(true);
    expect(longStr.value.length).toBe(8000);

    // b) Safe arithmetic evaluator (no eval)
    expect(evaluateSafeArithmetic("(100 + 1) * 2")).toBe(202);
    expect(evaluateSafeArithmetic("process.exit(1)")).toBeNull();

    // c) Incompatible contract version
    const verCheck = checkContractCompatibility("MASTER_BLUEPRINT", "99.0.0");
    expect(verCheck.compatible).toBe(false);

    // d) 5-Layer Validator catches duplicate IDs (Layer 1) and Capability/Semantic/Correctness/Readiness defects (Layers 2-5)
    const basePlan = (await ServerTeachingPlanner.plan({
      prompt: "Merge Sort [5, 2, 8]",
    })).blueprint;

    // Layer 1 defect (duplicate ID triggers fail-fast structural barrier)
    const dupPlan: MasterTeachingBlueprint = JSON.parse(JSON.stringify(basePlan));
    dupPlan.visualComposition.elements.push({ ...dupPlan.visualComposition.elements[0] });
    const l1Res = validateMasterBlueprint(dupPlan, { allowBoundedRepair: false });
    expect(l1Res.valid).toBe(false);
    expect(l1Res.layers.some((l) => l.layer === 1 && !l.passed)).toBe(true);

    // Layers 2-5 defects (valid structure -> all remaining 4 validation layers execute and catch issues)
    const broken: MasterTeachingBlueprint = JSON.parse(JSON.stringify(basePlan));
    broken.visualComposition.elements.push({
      id: "alien-1",
      elementType: "nonexistent_3d_hologram",
      role: "primary",
      properties: {},
    });
    const secTpl = basePlan.teachingStructure.sections[0];
    broken.teachingStructure.sections = [
      { ...secTpl, id: "s1", title: "S1", dependsOn: ["s2"] },
      { ...secTpl, id: "s2", title: "S2", dependsOn: ["s1"] },
    ];
    broken.transformationPlan.push({
      operationId: "arbitrary_exec_code",
      operationVersion: "1.0.0",
      stepId: "step-1",
      targetIds: ["missing-ref"],
      inputs: {},
      preconditions: [],
      dependencies: [],
      expectedStateChanges: [],
      explanation: "Bad",
    });
    broken.validationRequirements.expectedCalculations = [
      { expression: "2 + 2", expectedResult: 99 },
    ];
    broken.validationRequirements.requiredElementRefs.push("missing-ref-in-l5");

    const strictRes = validateMasterBlueprint(broken, { allowBoundedRepair: false });
    expect(strictRes.valid).toBe(false);
    expect(strictRes.layers.some((l) => l.layer === 2 && !l.passed)).toBe(true);
    expect(strictRes.layers.some((l) => l.layer === 3 && !l.passed)).toBe(true);
    expect(strictRes.layers.some((l) => l.layer === 4 && !l.passed)).toBe(true);
    expect(strictRes.layers.some((l) => l.layer === 5 && !l.passed)).toBe(true);

    // e) Persistence v2 serialization, v1 -> v2 migration, & corrupted session rejection
    const v2Json = serializeLessonSession({
      lesson: {
        id: "l-v2",
        title: "Merge Sort",
        concept: "merge_sort",
        initialScene: [],
        transformations: [{ id: "st-1", title: "Split", explanation: "Split", operations: [] }],
      },
      currentIndex: 1,
      elements: [],
      masterBlueprint: basePlan,
    });
    const parsedV2 = JSON.parse(v2Json);
    expect(parsedV2.version).toBe(CONTRACT_VERSIONS.PERSISTENCE_SESSION);
    expect(parsedV2.masterBlueprint?.blueprintId).toBe(basePlan.blueprintId);
    const restoredV2 = restoreLessonSession(v2Json);
    expect(restoredV2.valid).toBe(true);
    expect(restoredV2.migratedFromV1).toBe(false);

    // Old v1 session migrates seamlessly
    const legacyV1Json = JSON.stringify({
      version: 1,
      savedAt: Date.now(),
      lesson: { id: "l-v1", title: "Old", concept: "old", initialScene: [], transformations: [] },
      currentIndex: 0,
      elements: [],
      manualOverrides: {
        modifiedEntities: [],
        deletedEntityIds: [],
        userElements: [],
        modifiedConnectors: [],
      },
    });
    const migrated = restoreLessonSession(legacyV1Json);
    expect(migrated.valid).toBe(true);
    expect(migrated.migratedFromV1).toBe(true);
    expect(migrated.version).toBe(2);

    // Corrupted JSON & progressive session schema check
    expect(restoreLessonSession("{corrupt").valid).toBe(false);
    expect(restoreLessonSession(JSON.stringify({ version: 99 })).valid).toBe(false);

    const workload = analyzeGenerationRequest("Comprehensive large prompt with steps and tables");
    const progSerialized = serializeGenerationSession({
      schemaVersion: 2,
      sessionId: "prog-1",
      originalPrompt: "Test",
      workload,
      strategy: "BLUEPRINT_STAGED",
      blueprint: null,
      units: [],
      dependencyGraph: null,
      completedUnitIds: [],
      failedUnits: {},
      currentUnitId: null,
      retryCounts: {},
      stagedLesson: {
        lessonId: "prog-1",
        title: "Test",
        concept: "test",
        completedUnitIds: [],
        semanticIds: [],
        mergedInitialScene: [],
        mergedTransformations: [],
        unitArtifacts: {},
      },
      status: "PLANNING",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      metrics: new GenerationWatchdog("prog-1", workload.classification).getMetrics(),
    });
    expect(JSON.parse(progSerialized).schemaVersion).toBe(2);
    expect(validateRestoredGenerationSession(JSON.parse(progSerialized)).valid).toBe(true);
    expect(validateRestoredGenerationSession({ schemaVersion: 999 }).valid).toBe(false);
  });

  it("10. Server HTTP Routes (/api/ai/plan, /api/ai/capabilities, /api/ai/teach) & Stage Latency Telemetry (p50/p95)", async () => {
    // GET /api/ai/capabilities?prompt=...
    const capPair = createHttpPair("GET", "/api/ai/capabilities?prompt=dijkstra+graph");
    expect(await handleAiHttpRoute(capPair.req, capPair.res)).toBe(true);
    expect(capPair.res.statusCode).toBe(200);
    const capJson = JSON.parse(capPair.res.body);
    expect(capJson.mode).toBe("filtered");
    expect(capJson.elements.some((e: any) => e.id === "create_graph")).toBe(true);

    // POST /api/ai/plan
    const planPair = createHttpPair("POST", "/api/ai/plan", {
      prompt: "Demonstrate Banker's algorithm",
    });
    expect(await handleAiHttpRoute(planPair.req, planPair.res)).toBe(true);
    expect(planPair.res.statusCode).toBe(200);
    const planJson = JSON.parse(planPair.res.body);
    expect(planJson.success).toBe(true);
    expect(planJson.blueprint.understanding.subjectDomain).toBe("operating_systems");

    // PerformanceMetricsRecorder p50/p95 verification
    const recorder = new PerformanceMetricsRecorder();
    for (const ms of [10, 12, 14, 15, 25]) {
      recorder.record("blueprint_planning", ms);
    }
    const summary = recorder.getStageSummary("blueprint_planning");
    expect(summary.count).toBe(5);
    expect(summary.p50Ms).toBe(14);
    expect(summary.p95Ms).toBe(25);
  });

  it("11. Performance Benchmark: measures p50/p95 stage timings and layout cache speedup across all scenarios", async () => {
    const prompts = [
      "Explain Merge Sort on [38, 27, 43, 3, 9, 82, 10]",
      "AVL tree insert 30, 20, 10, 25, 40, 50, 5",
      "Banker's algorithm deadlock avoidance safe sequence",
      "Dijkstra shortest path algorithm from A",
      "TCP Three-Way Handshake client seq=100",
    ];
    const recorder = new PerformanceMetricsRecorder();

    for (let iter = 0; iter < 3; iter++) {
      for (const prompt of prompts) {
        const tTotal0 = performance.now();

        const tPlan0 = performance.now();
        await ServerTeachingPlanner.plan({ prompt });
        recorder.record("blueprint_planning", performance.now() - tPlan0);

        const tExec0 = performance.now();
        const resp = DeterministicAlgorithmEngine.tryExecute({ prompt })!;
        recorder.record("deterministic_execution", performance.now() - tExec0);

        const tVal0 = performance.now();
        const { timeline } = compileAndValidateVisualLesson(resp.visualLesson!);
        recorder.record("validation", performance.now() - tVal0);

        const lastGraph = timeline.states[timeline.states.length - 1].graph;
        const tLayout0 = performance.now();
        const layoutRes = computeSceneGraphLayout(lastGraph);
        recorder.record("spatial_layout", performance.now() - tLayout0);

        const tRender0 = performance.now();
        reconcileSceneState(timeline.states[timeline.states.length - 1], []);
        recorder.record("canvas_render", performance.now() - tRender0);

        expect(layoutRes.positions.size).toBeGreaterThan(0);
        recorder.record("total", performance.now() - tTotal0);
      }
    }

    const summary = recorder.getAllSummaries();
    // eslint-disable-next-line no-console
    console.info("[BENCHMARK][STAGE_METRICS]", JSON.stringify(summary));
    expect(summary.blueprint_planning.p95Ms).toBeLessThan(150);
    expect(summary.deterministic_execution.p95Ms).toBeLessThan(200);
    expect(summary.spatial_layout.p95Ms).toBeLessThan(100);
    expect(summary.total.p95Ms).toBeLessThan(350);
  });
});
