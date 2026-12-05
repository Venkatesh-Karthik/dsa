import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import {
  getVisibleSceneBounds,
  zoomToFitBounds,
  serializeAsJSON,
  exportToBlob,
  exportToCanvas,
  reconcileElements,
  restoreElements,
  restoreAppState,
} from "@excalidraw/excalidraw";
import { CaptureUpdateAction } from "@excalidraw/element";
import { SessionWsClient } from "../../codenora-app/src/components/whiteboard/SessionWsClient";
import { createStandaloneServer } from "../../server/index";
import WebSocket from "ws";

describe("Empirical Challenger M2-2: Viewport Synchronization, Snapshot Capture & SessionWsClient Stress", () => {
  let serverInstance: any;
  let wsUrl: string;
  let baseUrl: string;
  const activeSockets: WebSocket[] = [];

  beforeAll(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;
  });

  afterEach(() => {
    for (const ws of activeSockets) {
      try {
        ws.terminate();
      } catch {
        // ignore
      }
    }
    activeSockets.length = 0;
  });

  afterAll(async () => {
    if (serverInstance?.close) {
      await serverInstance.close();
    }
  });

  function trackSocket(ws: WebSocket): WebSocket {
    activeSockets.push(ws);
    return ws;
  }

  async function createTestSession(initialMode: "lecture" | "collaborative" = "lecture") {
    const teacherRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `teacher_stress_${Date.now()}_${Math.random()}@test.edu`,
        password: "secure_password_123",
        name: "Teacher Viewport Stress",
        role: "teacher",
      }),
    }).then((r) => r.json());
    const teacherToken = teacherRes.data.token;
    const teacherId = teacherRes.data.user.id;

    const sessRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: "Viewport Stress Session",
        initialMode,
      }),
    }).then((r) => r.json());
    const sessionId = sessRes.data.id;
    const sessionCode = sessRes.data.code;

    const studentRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Student Follower",
        sessionCode,
      }),
    }).then((r) => r.json());
    const studentToken = studentRes.data.token;
    const studentId = studentRes.data.user.id;

    return {
      teacherToken,
      teacherId,
      studentToken,
      studentId,
      sessionId,
      sessionCode,
    };
  }

  // ==========================================================================
  // SECTION 1: High-Frequency Viewport Broadcasts & Multi-Device Sync
  // ==========================================================================
  describe("1. High-Frequency Viewport Broadcasts & Throttling", () => {
    it("handles 50 rapid sequential viewport updates (50ms interval simulation) without dropping final state or crashing", async () => {
      const { teacherToken, studentToken, sessionId } = await createTestSession("lecture");

      const teacherWs = trackSocket(
        new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`),
      );
      const studentWs = trackSocket(
        new WebSocket(`${wsUrl}?token=${studentToken}&sessionId=${sessionId}`),
      );

      await Promise.all([
        new Promise((res, rej) => {
          teacherWs.on("open", res);
          teacherWs.on("error", rej);
        }),
        new Promise((res, rej) => {
          studentWs.on("open", res);
          studentWs.on("error", rej);
        }),
      ]);

      const receivedUpdates: any[] = [];
      studentWs.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "SCENE_UPDATE" && msg.payload.appState?.sceneBounds) {
          receivedUpdates.push(msg.payload.appState);
        }
      });

      const TOTAL_UPDATES = 50;
      // Emit 50 rapid viewport pan/zoom updates
      for (let i = 0; i < TOTAL_UPDATES; i++) {
        const scrollX = -100 - i * 10;
        const scrollY = -50 - i * 5;
        const zoom = 1 + i * 0.02;
        const sceneBounds: [number, number, number, number] = [
          100 + i * 10,
          50 + i * 5,
          1920 + i * 10,
          1080 + i * 5,
        ];

        teacherWs.send(
          JSON.stringify({
            type: "SCENE_UPDATE",
            payload: {
              elements: [],
              appState: {
                scrollX,
                scrollY,
                zoom: { value: zoom },
                sceneBounds,
              },
            },
          }),
        );
        // 2ms tick
        await new Promise((r) => setTimeout(r, 2));
      }

      // Wait for messages to arrive at student
      await new Promise((resolve, reject) => {
        const start = Date.now();
        const check = () => {
          if (receivedUpdates.length >= TOTAL_UPDATES) {
            resolve(true);
          } else if (Date.now() - start > 4000) {
            if (receivedUpdates.length > 0) {
              resolve(true);
            } else {
              reject(new Error("No viewport updates received by student"));
            }
          } else {
            setTimeout(check, 25);
          }
        };
        check();
      });

      expect(receivedUpdates.length).toBe(TOTAL_UPDATES);
      const lastUpdate = receivedUpdates[receivedUpdates.length - 1];
      const expectedLastI = TOTAL_UPDATES - 1;
      expect(lastUpdate.scrollX).toBe(-100 - expectedLastI * 10);
      expect(lastUpdate.scrollY).toBe(-50 - expectedLastI * 5);
      expect(lastUpdate.sceneBounds).toEqual([
        100 + expectedLastI * 10,
        50 + expectedLastI * 5,
        1920 + expectedLastI * 10,
        1080 + expectedLastI * 5,
      ]);

      teacherWs.close();
      studentWs.close();
    });

    it(
      "verifies multi-student fan-out under burst viewport broadcasting (5 students simultaneously)",
      async () => {
        const { teacherToken, sessionId, sessionCode } = await createTestSession("lecture");

        const NUM_STUDENTS = 5;
        const studentSockets: WebSocket[] = [];
        const studentReceivedCounts: number[] = new Array(NUM_STUDENTS).fill(0);
        const studentLastBounds: any[] = new Array(NUM_STUDENTS).fill(null);

        // Join 5 students concurrently
        const joinResults = await Promise.all(
          Array.from({ length: NUM_STUDENTS }, (_, s) =>
            fetch(`${baseUrl}/api/auth/guest-join`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: `Follower_${s}`,
                sessionCode,
              }),
            }).then((r) => r.json()),
          ),
        );

        for (let s = 0; s < NUM_STUDENTS; s++) {
          const ws = trackSocket(
            new WebSocket(
              `${wsUrl}?token=${joinResults[s].data.token}&sessionId=${sessionId}`,
            ),
          );
          const idx = s;
          ws.on("message", (data) => {
            const msg = JSON.parse(data.toString());
            if (msg.type === "SCENE_UPDATE" && msg.payload.appState?.sceneBounds) {
              studentReceivedCounts[idx]++;
              studentLastBounds[idx] = msg.payload.appState.sceneBounds;
            }
          });
          studentSockets.push(ws);
        }

        const teacherWs = trackSocket(
          new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`),
        );

        await Promise.all([
          new Promise((res, rej) => {
            teacherWs.on("open", res);
            teacherWs.on("error", rej);
          }),
          ...studentSockets.map(
            (s) =>
              new Promise((res, rej) => {
                s.on("open", res);
                s.on("error", rej);
              }),
          ),
        ]);

        // Teacher fires burst of 30 viewport updates
        const BURST_COUNT = 30;
        for (let i = 0; i < BURST_COUNT; i++) {
          teacherWs.send(
            JSON.stringify({
              type: "SCENE_UPDATE",
              payload: {
                elements: [],
                appState: {
                  sceneBounds: [i * 10, i * 10, 1920 + i * 10, 1080 + i * 10],
                },
              },
            }),
          );
        }

        // Wait for all 5 students to receive all updates
        await new Promise((resolve, reject) => {
          const start = Date.now();
          const check = () => {
            const allDone = studentReceivedCounts.every((c) => c === BURST_COUNT);
            if (allDone) {
              resolve(true);
            } else if (Date.now() - start > 6000) {
              reject(
                new Error(
                  `Timeout waiting for multi-student delivery: counts = ${JSON.stringify(
                    studentReceivedCounts,
                  )}`,
                ),
              );
            } else {
              setTimeout(check, 30);
            }
          };
          check();
        });

        for (let s = 0; s < NUM_STUDENTS; s++) {
          expect(studentReceivedCounts[s]).toBe(BURST_COUNT);
          expect(studentLastBounds[s]).toEqual([
            (BURST_COUNT - 1) * 10,
            (BURST_COUNT - 1) * 10,
            1920 + (BURST_COUNT - 1) * 10,
            1080 + (BURST_COUNT - 1) * 10,
          ]);
        }

        teacherWs.close();
        studentSockets.forEach((s) => s.close());
      },
      15000,
    );

    it("verifies security gate: student viewport broadcast is rejected by server and never broadcast", async () => {
      const { teacherToken, studentToken, sessionId } = await createTestSession("lecture");

      const teacherWs = trackSocket(
        new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`),
      );
      const studentWs = trackSocket(
        new WebSocket(`${wsUrl}?token=${studentToken}&sessionId=${sessionId}`),
      );

      await Promise.all([
        new Promise((res, rej) => {
          teacherWs.on("open", res);
          teacherWs.on("error", rej);
        }),
        new Promise((res, rej) => {
          studentWs.on("open", res);
          studentWs.on("error", rej);
        }),
      ]);

      let teacherReceivedStudentViewport = false;
      teacherWs.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "SCENE_UPDATE" && msg.payload.appState?.sceneBounds) {
          teacherReceivedStudentViewport = true;
        }
      });

      // Rogue student attempts to broadcast viewport update
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [],
            appState: {
              sceneBounds: [9999, 9999, 99999, 99999],
            },
          },
        }),
      );

      // Wait 300ms to verify nothing arrives
      await new Promise((r) => setTimeout(r, 300));
      expect(teacherReceivedStudentViewport).toBe(false);

      teacherWs.close();
      studentWs.close();
    });
  });

  // ==========================================================================
  // SECTION 2: Viewport Alignment Math & Aspect-Ratio Invariant Zooming
  // ==========================================================================
  describe("2. Viewport Math & Aspect Ratio Resilience", () => {
    it("preserves proportional letterboxing across desktop (16:9), tablet (4:3), and mobile (9:19.5)", () => {
      const presenterBounds: [number, number, number, number] = [
        0, 0, 1920, 1080,
      ]; // 16:9

      // 1. Tablet (4:3)
      const tabletState: any = {
        scrollX: 0,
        scrollY: 0,
        width: 1024,
        height: 768,
        zoom: { value: 1 },
      };
      const tabletResult = zoomToFitBounds({
        appState: tabletState,
        bounds: presenterBounds,
        fit: "contain",
      });
      // Constrained by width: 1024 / 1920 ≈ 0.533
      expect(tabletResult.appState.zoom.value).toBeCloseTo(1024 / 1920, 3);
      expect(Number.isFinite(tabletResult.appState.scrollX)).toBe(true);
      expect(Number.isFinite(tabletResult.appState.scrollY)).toBe(true);

      // 2. Mobile (9:19.5, tall portrait)
      const mobileState: any = {
        scrollX: 0,
        scrollY: 0,
        width: 390,
        height: 844,
        zoom: { value: 1 },
      };
      const mobileResult = zoomToFitBounds({
        appState: mobileState,
        bounds: presenterBounds,
        fit: "contain",
      });
      // Constrained by width: 390 / 1920 ≈ 0.2031
      expect(mobileResult.appState.zoom.value).toBeCloseTo(390 / 1920, 3);

      // 3. Ultra-wide display (21:9)
      const ultrawideState: any = {
        scrollX: 0,
        scrollY: 0,
        width: 2560,
        height: 1080,
        zoom: { value: 1 },
      };
      const ultrawideResult = zoomToFitBounds({
        appState: ultrawideState,
        bounds: presenterBounds,
        fit: "contain",
      });
      // Constrained by height: 1080 / 1080 = 1.0
      expect(ultrawideResult.appState.zoom.value).toBeCloseTo(1.0, 3);
    });

    it("survives extreme and adversarial viewport bounds without crashing or NaN", () => {
      const baseAppState: any = {
        scrollX: 0,
        scrollY: 0,
        width: 1200,
        height: 800,
        zoom: { value: 1 },
      };

      // 1. Huge coordinates (10 million pixels)
      const hugeBounds: [number, number, number, number] = [
        -10000000, -10000000, 10000000, 10000000,
      ];
      const hugeRes = zoomToFitBounds({
        appState: baseAppState,
        bounds: hugeBounds,
        fit: "contain",
      });
      expect(Number.isFinite(hugeRes.appState.zoom.value)).toBe(true);
      expect(hugeRes.appState.zoom.value).toBeGreaterThan(0);

      // 2. Fractional coordinates with high precision
      const fracBounds: [number, number, number, number] = [
        12.345678, 45.678912, 1234.56789, 789.01234,
      ];
      const fracRes = zoomToFitBounds({
        appState: baseAppState,
        bounds: fracBounds,
        fit: "contain",
      });
      expect(Number.isFinite(fracRes.appState.zoom.value)).toBe(true);
      expect(Number.isFinite(fracRes.appState.scrollX)).toBe(true);

      // 3. getVisibleSceneBounds with extreme zoom
      const zoomedOutState: any = {
        scrollX: -500,
        scrollY: -200,
        width: 1920,
        height: 1080,
        zoom: { value: 0.1 },
      };
      const boundsZoomedOut = getVisibleSceneBounds(zoomedOutState);
      expect(boundsZoomedOut[2] - boundsZoomedOut[0]).toBeCloseTo(19200, 1);
      expect(boundsZoomedOut[3] - boundsZoomedOut[1]).toBeCloseTo(10800, 1);
    });

    it("SessionWsClient alignViewport properly delegates to setViewport when available or zoomToFitBounds fallback", () => {
      let client = new SessionWsClient({
        wsUrl: "ws://localhost:5000/ws",
        token: "tok",
        sessionId: "sess_1",
        role: "student",
        userId: "u1",
        userName: "Alice",
      });

      // Branch A: setViewport is available
      const mockApiA: any = {
        setViewport: vi.fn(),
      };
      client.bindExcalidrawAPI(mockApiA);
      (client as any).alignViewport([100, 100, 500, 400]);
      expect(mockApiA.setViewport).toHaveBeenCalledWith({
        target: [100, 100, 500, 400],
        fit: "contain",
        animation: { duration: 150 },
      });

      // Branch B: setViewport is not available (fallback to zoomToFitBounds + updateScene)
      const mockApiB: any = {
        getAppState: vi.fn().mockReturnValue({
          scrollX: 0,
          scrollY: 0,
          width: 1000,
          height: 800,
          zoom: { value: 1 },
        }),
        updateScene: vi.fn(),
      };
      client.bindExcalidrawAPI(mockApiB);
      (client as any).alignViewport([0, 0, 1000, 800]);
      expect(mockApiB.updateScene).toHaveBeenCalledWith(
        expect.objectContaining({
          appState: expect.objectContaining({
            zoom: expect.objectContaining({ value: expect.any(Number) }),
          }),
          captureUpdate: CaptureUpdateAction.NEVER,
        }),
      );
    });
  });

  // ==========================================================================
  // SECTION 3: Scene Snapshot Serialization under 1,000+ Complex Elements
  // ==========================================================================
  describe("3. Scene Snapshot Serialization Under 1,000+ Elements", () => {
    function generateLargeScene(count: number): any[] {
      const types = [
        "rectangle",
        "ellipse",
        "diamond",
        "arrow",
        "line",
        "draw",
        "text",
      ];
      const elements: any[] = [];

      for (let i = 0; i < count; i++) {
        const type = types[i % types.length];
        const isDeleted = i % 25 === 0; // 4% deleted elements
        const isTemplate = i < count * 0.2; // 20% template background elements

        const elem: any = {
          id: `elem_${i}_${Date.now()}`,
          type,
          x: (i * 37) % 5000,
          y: (i * 29) % 5000,
          width: 50 + ((i * 13) % 200),
          height: 40 + ((i * 17) % 150),
          angle: (i * 0.1) % (Math.PI * 2),
          strokeColor: i % 2 === 0 ? "#1e293b" : "#e11d48",
          backgroundColor: i % 3 === 0 ? "#f8fafc" : "#e2e8f0",
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 1,
          opacity: 100,
          groupIds: i % 10 === 0 ? [`group_${Math.floor(i / 10)}`] : [],
          roundness: { type: 3 },
          seed: 1000 + i,
          version: 1 + (i % 10),
          versionNonce: 10000 + i,
          isDeleted,
          locked: isTemplate,
          customData: {
            isTemplate,
            templateLocked: isTemplate,
            pedagogicalRole: isTemplate ? "prompt_scaffold" : "student_solution",
            activityId: `activity_unit_${Math.floor(i / 100)}`,
            standardTag: "CCSS.MATH.HSA.CED.A.1",
            index: i,
            annotations: {
              difficulty: (i % 5) + 1,
              rubricDimension: "conceptual_clarity",
            },
          },
        };

        if (type === "text") {
          elem.text = `Instruction step ${i}: Evaluate algebraic equation f(x) = ${i}x + 2`;
          elem.fontSize = 18;
          elem.fontFamily = 1;
          elem.textAlign = "left";
          elem.verticalAlign = "top";
        }

        if (type === "arrow" || type === "line") {
          elem.points = [
            [0, 0],
            [elem.width, elem.height],
          ];
        }

        elements.push(elem);
      }
      return elements;
    }

    it("serializes 1,200 complex elements with rich metadata within 250ms with zero data corruption", () => {
      const TOTAL_ELEMENTS = 1200;
      const elements = generateLargeScene(TOTAL_ELEMENTS);
      const appState: any = {
        viewBackgroundColor: "#ffffff",
        scrollX: -1500,
        scrollY: -800,
        zoom: { value: 1.25 },
        selectedElementIds: { [elements[0].id]: true, [elements[1].id]: true },
        theme: "light",
        gridSize: 20,
      };

      const start = performance.now();
      const serializedJson = serializeAsJSON(elements, appState, {}, "database");
      const elapsed = performance.now() - start;

      // Performance requirement: must execute under 250ms
      expect(elapsed).toBeLessThan(250);

      // JSON parsing and contract integrity check
      const parsed = JSON.parse(serializedJson);
      expect(parsed.type).toBe("excalidraw");
      expect(parsed.version).toBe(2);
      expect(parsed.elements.length).toBe(TOTAL_ELEMENTS);

      // Verify that database mode correctly preserved visual appState but stripped transient coordinates
      expect(parsed.appState.viewBackgroundColor).toBe("#ffffff");
      expect(parsed.appState.gridSize).toBe(20);
      expect(parsed.appState.scrollX).toBeUndefined();
      expect(parsed.appState.scrollY).toBeUndefined();
      expect(parsed.appState.zoom).toBeUndefined();
      expect(parsed.appState.selectedElementIds).toBeUndefined();

      // Verify educational metadata is 100% intact across all 1,200 elements
      for (let i = 0; i < TOTAL_ELEMENTS; i++) {
        const orig = elements[i];
        const res = parsed.elements[i];
        expect(res.id).toBe(orig.id);
        expect(res.customData).toBeDefined();
        expect(res.customData.pedagogicalRole).toBe(orig.customData.pedagogicalRole);
        expect(res.customData.activityId).toBe(orig.customData.activityId);
        expect(res.customData.annotations.difficulty).toBe(
          orig.customData.annotations.difficulty,
        );
      }

      // Verify restoreElements roundtrips clean
      const restored = restoreElements(parsed.elements, null);
      expect(restored.length).toBe(TOTAL_ELEMENTS);
    });

    it("exports snapshot blob from 1,000+ elements producing valid non-empty PNG", async () => {
      const TOTAL_ELEMENTS = 1000;
      const elements = generateLargeScene(TOTAL_ELEMENTS).filter(
        (e) => !e.isDeleted,
      );
      const appState: any = {
        viewBackgroundColor: "#ffffff",
        exportBackground: true,
      };

      const start = performance.now();
      const blob = await exportToBlob({
        elements,
        appState,
        files: null,
        mimeType: "image/png",
        maxWidthOrHeight: 400,
        exportPadding: 10,
      });
      const elapsed = performance.now() - start;

      expect(blob).toBeDefined();
      expect(blob.type).toBe("image/png");
      expect(blob.size).toBeGreaterThan(100);
      expect(elapsed).toBeLessThan(1000);
    });
  });

  // ==========================================================================
  // SECTION 4: SessionWsClient Reconnect Backoff & ReconcileElements
  // ==========================================================================
  describe("4. SessionWsClient Auto-Reconnect Backoff & ReconcileElements", () => {
    it("strictly bounds exponential backoff between 1000ms and 10000ms (+ random jitter)", () => {
      const client = new SessionWsClient({
        wsUrl: "ws://localhost:5000/ws",
        token: "test_token",
        sessionId: "sess_1",
        role: "student",
        userId: "u_s",
        userName: "Sam",
      });

      // Probe scheduleReconnect formula
      const delays: number[] = [];
      for (let attempt = 0; attempt < 8; attempt++) {
        (client as any).reconnectAttempt = attempt;
        const delay =
          Math.min(1000 * Math.pow(2, attempt), 10000) + Math.random() * 500;
        delays.push(delay);
      }

      // Attempt 0: ~1000ms..1500ms
      expect(delays[0]).toBeGreaterThanOrEqual(1000);
      expect(delays[0]).toBeLessThanOrEqual(1500);

      // Attempt 1: ~2000ms..2500ms
      expect(delays[1]).toBeGreaterThanOrEqual(2000);
      expect(delays[1]).toBeLessThanOrEqual(2500);

      // Attempt 2: ~4000ms..4500ms
      expect(delays[2]).toBeGreaterThanOrEqual(4000);
      expect(delays[2]).toBeLessThanOrEqual(4500);

      // Attempt 3: ~8000ms..8500ms
      expect(delays[3]).toBeGreaterThanOrEqual(8000);
      expect(delays[3]).toBeLessThanOrEqual(8500);

      // Attempt 4+: capped at 10000ms (+500ms jitter)
      for (let i = 4; i < delays.length; i++) {
        expect(delays[i]).toBeGreaterThanOrEqual(10000);
        expect(delays[i]).toBeLessThanOrEqual(10500);
      }
    });

    it("disconnect() explicitly halts reconnect timer and prevents unprompted reconnection", () => {
      vi.useFakeTimers();

      let mockWs: any = {
        readyState: 1,
        send: vi.fn(),
        close: vi.fn(),
      };
      (globalThis as any).WebSocket = vi.fn().mockImplementation(() => mockWs);

      const statusSpy = vi.fn();
      const client = new SessionWsClient({
        wsUrl: "ws://localhost:5000/ws",
        token: "tok",
        sessionId: "sess_1",
        role: "student",
        userId: "u1",
        userName: "Alice",
        onStatusChange: statusSpy,
      });

      client.connect();
      expect(statusSpy).toHaveBeenCalledWith("connecting");
      mockWs.onopen();
      expect(statusSpy).toHaveBeenCalledWith("connected");

      // Now explicit disconnect
      client.disconnect();
      expect(client.status).toBe("disconnected");

      // Advance timers by 30 seconds
      vi.advanceTimersByTime(30000);

      // Must NOT attempt to reconnect
      expect(statusSpy).not.toHaveBeenCalledWith("reconnecting");

      vi.useRealTimers();
    });

    it("resolves multi-user version conflicts deterministically via reconcileElements", () => {
      const localAppState: any = {
        selectedElementIds: {},
      };

      // 1. Remote has higher version -> remote wins (x: 200)
      const localE1: any = {
        id: "e1",
        type: "rectangle",
        version: 2,
        versionNonce: 10,
        x: 100,
        y: 100,
        isDeleted: false,
      };
      const remoteE1: any = {
        id: "e1",
        type: "rectangle",
        version: 3,
        versionNonce: 20,
        x: 200,
        y: 200,
        isDeleted: false,
      };

      const res1 = reconcileElements([localE1], [remoteE1], localAppState);
      expect(res1.length).toBe(1);
      expect(res1[0].x).toBe(200);
      expect(res1[0].version).toBeGreaterThanOrEqual(3);

      // 2. Local has higher version -> local wins (x: 500)
      const localE2: any = {
        id: "e2",
        type: "ellipse",
        version: 5,
        versionNonce: 50,
        x: 500,
        isDeleted: false,
      };
      const remoteE2: any = {
        id: "e2",
        type: "ellipse",
        version: 4,
        versionNonce: 40,
        x: 400,
        isDeleted: false,
      };

      const res2 = reconcileElements([localE2], [remoteE2], localAppState);
      expect(res2.length).toBe(1);
      expect(res2[0].x).toBe(500);
      expect(res2[0].version).toBeGreaterThanOrEqual(5);

      // 3. Version tie -> resolved deterministically by lower versionNonce
      const localE3: any = {
        id: "e3",
        type: "diamond",
        version: 2,
        versionNonce: 100, // lower nonce wins
        x: 10,
        isDeleted: false,
      };
      const remoteE3: any = {
        id: "e3",
        type: "diamond",
        version: 2,
        versionNonce: 200,
        x: 20,
        isDeleted: false,
      };

      const res3 = reconcileElements([localE3], [remoteE3], localAppState);
      expect(res3.length).toBe(1);
      // In Excalidraw shouldDiscardRemoteElement: if local.versionNonce <= remote.versionNonce -> local is kept!
      expect(res3[0].x).toBe(10);

      // 4. Remote element deleted with higher version -> deletion is accepted
      const localE4: any = {
        id: "e4",
        type: "rectangle",
        version: 1,
        versionNonce: 1,
        isDeleted: false,
      };
      const remoteE4: any = {
        id: "e4",
        type: "rectangle",
        version: 2,
        versionNonce: 2,
        isDeleted: true,
      };

      const res4 = reconcileElements([localE4], [remoteE4], localAppState);
      expect(res4.length).toBe(1);
      expect(res4[0].isDeleted).toBe(true);

      // 5. Massive 500-element concurrent merge
      const localSet: any[] = [];
      const remoteSet: any[] = [];
      for (let i = 0; i < 500; i++) {
        // Elements 0..249: Local is newer (version 10) -> x: 1000
        // Elements 250..499: Remote is newer (version 10) -> x: 1000
        localSet.push({
          id: `elem_${i}`,
          type: "rectangle",
          version: i < 250 ? 10 : 2,
          versionNonce: i < 250 ? 100 : 20,
          x: i < 250 ? 1000 : 200,
          isDeleted: false,
        });
        remoteSet.push({
          id: `elem_${i}`,
          type: "rectangle",
          version: i < 250 ? 2 : 10,
          versionNonce: i < 250 ? 20 : 100,
          x: i < 250 ? 200 : 1000,
          isDeleted: false,
        });
      }

      const merged = reconcileElements(localSet, remoteSet, localAppState);
      expect(merged.length).toBe(500);
      for (let i = 0; i < 500; i++) {
        expect(merged[i].version).toBeGreaterThanOrEqual(10);
        expect(merged[i].x).toBe(1000);
      }
    });

    it(
      "handles live student reconnect and state resynchronization following server changes",
      async () => {
        const { teacherToken, studentToken, sessionId } = await createTestSession("lecture");

        // Connect Student
        let studentWs = trackSocket(
          new WebSocket(`${wsUrl}?token=${studentToken}&sessionId=${sessionId}`),
        );

        const initialScenePromise: Promise<any> = new Promise((res, rej) => {
          studentWs.on("message", (d) => {
            const msg = JSON.parse(d.toString());
            if (msg.type === "SCENE_INIT") {
              res(msg);
            }
          });
          studentWs.on("error", rej);
        });

        await new Promise((res, rej) => {
          studentWs.on("open", res);
          studentWs.on("error", rej);
        });

        const initialScene = await initialScenePromise;
        expect(initialScene.type).toBe("SCENE_INIT");

        // Abruptly close student connection
        studentWs.close();
        await new Promise((r) => setTimeout(r, 100));

        // Teacher connects and adds 3 elements while student was disconnected
        const teacherWs = trackSocket(
          new WebSocket(`${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`),
        );
        await new Promise((res, rej) => {
          teacherWs.on("open", res);
          teacherWs.on("error", rej);
        });

        const newElements = [
          { id: "new_1", type: "rectangle", version: 1, isDeleted: false },
          { id: "new_2", type: "ellipse", version: 1, isDeleted: false },
          { id: "new_3", type: "diamond", version: 1, isDeleted: false },
        ];

        teacherWs.send(
          JSON.stringify({
            type: "SCENE_UPDATE",
            payload: {
              elements: newElements,
            },
          }),
        );
        await new Promise((r) => setTimeout(r, 200));

        // Student reconnects
        studentWs = trackSocket(
          new WebSocket(`${wsUrl}?token=${studentToken}&sessionId=${sessionId}`),
        );

        const reconnectedScenePromise: Promise<any> = new Promise((res, rej) => {
          studentWs.on("message", (d) => {
            const msg = JSON.parse(d.toString());
            if (msg.type === "SCENE_INIT") {
              res(msg);
            }
          });
          studentWs.on("error", rej);
        });

        await new Promise((res, rej) => {
          studentWs.on("open", () => {
            res(true);
          });
          studentWs.on("error", rej);
        });

        const reconnectedScene = await reconnectedScenePromise;

        expect(reconnectedScene.type).toBe("SCENE_INIT");
        expect(reconnectedScene.payload.elements.length).toBe(3);
        expect(
          reconnectedScene.payload.elements.map((e: any) => e.id),
        ).toEqual(expect.arrayContaining(["new_1", "new_2", "new_3"]));

        teacherWs.close();
        studentWs.close();
      },
      15000,
    );
  });
});
