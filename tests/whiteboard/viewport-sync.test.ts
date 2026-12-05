import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getVisibleSceneBounds,
  zoomToFitBounds,
  serializeAsJSON,
  exportToBlob,
  exportToCanvas,
} from "@excalidraw/excalidraw";
import { CaptureUpdateAction } from "@excalidraw/element";
import { SessionWsClient } from "../../codenora-app/src/components/whiteboard/SessionWsClient";
import { createStandaloneServer } from "../../server/index";
import WebSocket from "ws";

describe("Viewport Synchronization & Math", () => {
  it("computes accurate visible scene bounds for standard 1080p display", () => {
    const mockAppState: any = {
      scrollX: -100,
      scrollY: -200,
      width: 1920,
      height: 1080,
      zoom: { value: 1 },
    };

    const bounds = getVisibleSceneBounds(mockAppState);
    expect(bounds).toEqual([100, 200, 2020, 1280]);
  });

  it("adjusts bounds properly when zoom is 2.0 (zoomed in)", () => {
    const mockAppState: any = {
      scrollX: -50,
      scrollY: -50,
      width: 1000,
      height: 800,
      zoom: { value: 2 },
    };

    const bounds = getVisibleSceneBounds(mockAppState);
    expect(bounds).toEqual([50, 50, 550, 450]);
  });

  it("scales and letterboxes presenter bounds onto a student iPad (4:3) with fit: contain", () => {
    const presenterBounds: [number, number, number, number] = [
      0, 0, 1920, 1080,
    ]; // 16:9 aspect
    const studentAppState: any = {
      scrollX: 0,
      scrollY: 0,
      width: 1024,
      height: 768, // 4:3 aspect
      zoom: { value: 1 },
    };

    const result = zoomToFitBounds({
      appState: studentAppState,
      bounds: presenterBounds,
      fit: "contain",
    });

    // Zoom must be constrained by width: 1024 / 1920 ≈ 0.5333
    expect(result.appState.zoom.value).toBeCloseTo(1024 / 1920, 2);
    expect(result.appState.scrollX).toBeDefined();
    expect(result.appState.scrollY).toBeDefined();
  });
});

describe("Snapshot Serialization & Thumbnail Generation", () => {
  const sampleElements: any[] = [
    {
      id: "rect-1",
      type: "rectangle",
      x: 100,
      y: 100,
      width: 200,
      height: 150,
      version: 1,
      versionNonce: 1,
      isDeleted: false,
    },
    {
      id: "rect-deleted",
      type: "rectangle",
      x: 500,
      y: 500,
      width: 50,
      height: 50,
      version: 1,
      versionNonce: 2,
      isDeleted: true,
    },
  ];

  it("serializes scene to clean database JSON stripping ephemeral appState", () => {
    const appState: any = {
      viewBackgroundColor: "#f0f0f0",
      scrollX: -500,
      scrollY: -300,
      zoom: { value: 1.5 },
      selectedElementIds: { "rect-1": true },
    };

    const jsonStr = serializeAsJSON(sampleElements, appState, {}, "database");
    const parsed = JSON.parse(jsonStr);

    expect(parsed.type).toBe("excalidraw");
    expect(parsed.version).toBe(2);
    expect(parsed.elements.length).toBe(2);
    // Preserves database visual settings
    expect(parsed.appState.viewBackgroundColor).toBe("#f0f0f0");
    // Strips transient viewport coordinates
    expect(parsed.appState.scrollX).toBeUndefined();
    expect(parsed.appState.zoom).toBeUndefined();
    expect(parsed.appState.selectedElementIds).toBeUndefined();
  });

  it("exports thumbnail to canvas constrained to maxWidthOrHeight", async () => {
    const canvas = await exportToCanvas({
      elements: sampleElements.filter((e) => !e.isDeleted),
      appState: { viewBackgroundColor: "#ffffff" },
      files: null,
      maxWidthOrHeight: 320,
      exportPadding: 10,
    });

    expect(canvas).toBeDefined();
    expect(Math.max(canvas.width, canvas.height)).toBeLessThanOrEqual(320);
  });

  it("generates lightweight blob with specified mimeType", async () => {
    const blob = await exportToBlob({
      elements: sampleElements.filter((e) => !e.isDeleted),
      appState: { viewBackgroundColor: "#ffffff" },
      files: null,
      mimeType: "image/png",
      maxWidthOrHeight: 240,
    });

    expect(blob).toBeDefined();
    expect(blob.type).toBe("image/png");
    expect(blob.size).toBeGreaterThan(0);
  });
});

describe("SessionWsClient Adapter Unit Tests", () => {
  let mockWs: any;
  let client: SessionWsClient;

  beforeEach(() => {
    mockWs = {
      readyState: 1, // OPEN
      send: vi.fn(),
      close: vi.fn(),
    };
    (globalThis as any).WebSocket = vi.fn().mockImplementation(() => mockWs);

    client = new SessionWsClient({
      wsUrl: "ws://localhost:5000/ws",
      token: "test_token",
      sessionId: "sess_123",
      role: "student",
      userId: "u_student_1",
      userName: "Alice",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("connects and emits connecting -> connected status", () => {
    const statusSpy = vi.fn();
    client = new SessionWsClient({
      wsUrl: "ws://localhost:5000/ws",
      token: "test_token",
      sessionId: "sess_123",
      role: "student",
      userId: "u_student_1",
      userName: "Alice",
      onStatusChange: statusSpy,
    });

    client.connect();
    expect(statusSpy).toHaveBeenCalledWith("connecting");

    mockWs.onopen();
    expect(statusSpy).toHaveBeenCalledWith("connected");
  });

  it("replies with PONG when PING is received", () => {
    client.connect();
    mockWs.onopen();

    mockWs.onmessage({ data: JSON.stringify({ type: "PING" }) });

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "PONG", payload: {} }),
    );
  });

  it("broadcasts pointer coordinates with POINTER_UPDATE", () => {
    client.connect();
    mockWs.onopen();

    client.sendPointerUpdate(150, 250, true);

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "POINTER_UPDATE",
        payload: { x: 150, y: 250, laserPointer: true },
      }),
    );
  });

  it("broadcasts viewport with SCENE_UPDATE payload containing sceneBounds", () => {
    client.connect();
    mockWs.onopen();

    client.broadcastViewport({
      scrollX: -100,
      scrollY: -200,
      zoom: 1.5,
      sceneBounds: [100, 200, 1000, 800],
      timestamp: 123456789,
    });

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "SCENE_UPDATE",
        payload: {
          elements: [],
          appState: {
            scrollX: -100,
            scrollY: -200,
            zoom: { value: 1.5 },
            sceneBounds: [100, 200, 1000, 800],
          },
        },
      }),
    );
  });

  it("handles SCENE_INIT by invoking updateScene with CaptureUpdateAction.NEVER", () => {
    const mockApi: any = {
      updateScene: vi.fn(),
    };
    client.bindExcalidrawAPI(mockApi);
    client.connect();
    mockWs.onopen();

    mockWs.onmessage({
      data: JSON.stringify({
        type: "SCENE_INIT",
        payload: {
          sessionId: "sess_123",
          elements: [{ id: "elem-1", type: "rectangle" }],
          mode: "lecture",
          isPaused: false,
          permissions: { canDraw: false, isLocked: false, isMuted: false },
        },
      }),
    });

    expect(mockApi.updateScene).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: [{ id: "elem-1", type: "rectangle" }],
        captureUpdate: CaptureUpdateAction.NEVER,
      }),
    );
  });

  it("aligns student viewport when receiving presenter sceneBounds in lecture mode", () => {
    const mockApi: any = {
      setViewport: vi.fn(),
      getAppState: vi.fn().mockReturnValue({
        scrollX: 0,
        scrollY: 0,
        width: 1024,
        height: 768,
        zoom: { value: 1 },
      }),
      getSceneElementsIncludingDeleted: vi.fn().mockReturnValue([]),
      updateScene: vi.fn(),
    };

    client.bindExcalidrawAPI(mockApi);
    client.connect();
    mockWs.onopen();

    // Init lecture mode
    mockWs.onmessage({
      data: JSON.stringify({
        type: "SCENE_INIT",
        payload: { mode: "lecture" },
      }),
    });

    // Receive presenter bounds
    mockWs.onmessage({
      data: JSON.stringify({
        type: "SCENE_UPDATE",
        payload: {
          elements: [],
          appState: {
            sceneBounds: [0, 0, 1920, 1080],
          },
        },
      }),
    });

    expect(mockApi.setViewport).toHaveBeenCalledWith({
      target: [0, 0, 1920, 1080],
      fit: "contain",
      animation: { duration: 150 },
    });
  });

  it("handles control signals: MODE_CHANGED, PAUSE_SESSION, RESUME_SESSION, PERM_CHANGED", () => {
    const modeSpy = vi.fn();
    const pauseSpy = vi.fn();
    const permSpy = vi.fn();

    client = new SessionWsClient({
      wsUrl: "ws://localhost:5000/ws",
      token: "test_token",
      sessionId: "sess_123",
      role: "student",
      userId: "u_student_1",
      userName: "Alice",
      onModeChange: modeSpy,
      onPauseChange: pauseSpy,
      onPermissionsChange: permSpy,
    });

    client.connect();
    mockWs.onopen();

    mockWs.onmessage({
      data: JSON.stringify({
        type: "MODE_CHANGED",
        payload: { mode: "collaborative", teacherName: "Mr. Smith" },
      }),
    });
    expect(modeSpy).toHaveBeenCalledWith("collaborative");

    mockWs.onmessage({
      data: JSON.stringify({
        type: "PAUSE_SESSION",
        payload: {},
      }),
    });
    expect(pauseSpy).toHaveBeenCalledWith(true);

    mockWs.onmessage({
      data: JSON.stringify({
        type: "RESUME_SESSION",
        payload: {},
      }),
    });
    expect(pauseSpy).toHaveBeenCalledWith(false);

    mockWs.onmessage({
      data: JSON.stringify({
        type: "PERM_CHANGED",
        payload: { canDraw: true, isLocked: false, isMuted: false },
      }),
    });
    expect(permSpy).toHaveBeenCalledWith({
      canDraw: true,
      isLocked: false,
      isMuted: false,
    });
  });
});

describe("Integration: SessionHub Pure Viewport Forwarding Patch", () => {
  let serverInstance: any;
  let wsUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let sessionId: string;
  let baseUrl: string;

  beforeEach(async () => {
    const standalone = createStandaloneServer({ dbPath: ":memory:" });
    serverInstance = await standalone.listen(0);
    baseUrl = `http://localhost:${serverInstance.port}`;
    wsUrl = `ws://localhost:${serverInstance.port}/ws`;

    // 1. Create Teacher
    const teacher = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `teacher_${Date.now()}@test.edu`,
        password: "secure_password_123",
        name: "Teacher",
        role: "teacher",
      }),
    }).then((r) => r.json());
    teacherToken = teacher.data.token;

    // 2. Launch Session
    const sess = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ title: "Viewport Sync Session", initialMode: "lecture" }),
    }).then((r) => r.json());
    sessionId = sess.data.id;

    // 3. Guest Student Join
    const student = await fetch(`${baseUrl}/api/auth/guest-join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Student", sessionCode: sess.data.code }),
    }).then((r) => r.json());
    studentToken = student.data.token;
  });

  afterEach(async () => {
    if (serverInstance?.close) {
      await serverInstance.close();
    }
  });

  it("successfully forwards pure teacher viewport updates (elements: []) to connected students", async () => {
    const teacherWs = new WebSocket(
      `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
    );
    const studentWs = new WebSocket(
      `${wsUrl}?token=${studentToken}&sessionId=${sessionId}`,
    );

    await Promise.all([
      new Promise((res) => teacherWs.on("open", res)),
      new Promise((res) => studentWs.on("open", res)),
    ]);

    const viewportUpdatePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timeout waiting for pure viewport SCENE_UPDATE")),
        4000,
      );
      studentWs.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "SCENE_UPDATE" && msg.payload.appState?.sceneBounds) {
          clearTimeout(timeout);
          resolve(msg);
        }
      });
      studentWs.on("error", reject);
    });

    // Teacher sends pure viewport broadcast (empty elements array!)
    teacherWs.send(
      JSON.stringify({
        type: "SCENE_UPDATE",
        payload: {
          elements: [],
          appState: {
            scrollX: -250,
            scrollY: -150,
            zoom: { value: 1.25 },
            sceneBounds: [250, 150, 1786, 1014],
          },
        },
      }),
    );

    const received: any = await viewportUpdatePromise;
    expect(received.type).toBe("SCENE_UPDATE");
    expect(received.payload.appState.sceneBounds).toEqual([250, 150, 1786, 1014]);
    expect(received.payload.appState.scrollX).toBe(-250);

    teacherWs.close();
    studentWs.close();
  });
});
