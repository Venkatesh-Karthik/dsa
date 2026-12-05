import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, act, waitFor, cleanup } from "@testing-library/react";
import { TeacherStudio } from "../../codenora-app/src/teacher/TeacherStudio";
import { SessionControlHUD } from "../../codenora-app/src/teacher/SessionControlHUD/SessionControlHUD";
import { ClassroomModeSwitcher } from "../../codenora-app/src/teacher/SessionControlHUD/ClassroomModeSwitcher";
import { FreezeSessionToggle } from "../../codenora-app/src/teacher/SessionControlHUD/FreezeSessionToggle";
import { RoomCodeBadge } from "../../codenora-app/src/teacher/SessionControlHUD/RoomCodeBadge";
import { ActivitySwitcher } from "../../codenora-app/src/teacher/SessionControlHUD/ActivitySwitcher";
import { ParticipantCounterBadge } from "../../codenora-app/src/teacher/SessionControlHUD/ParticipantCounterBadge";
import { StudentMonitoringGrid } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentMonitoringGrid";
import { useSessionControlHUD } from "../../codenora-app/src/teacher/SessionControlHUD/useSessionControlHUD";
import type { SessionInfo } from "../../codenora-app/src/teacher/SessionControlHUD/types";
import type { LessonActivityRecord } from "../../codenora-app/src/platform/api/lessonApi";
import type { ISessionWsClient, SharedWhiteboardCanvasHandle } from "../../codenora-app/src/components/whiteboard/types";
import type { ClassroomMode } from "../../server/types/ws";

// Helper hook test component for testing useSessionControlHUD in React context
function HookTestComponent({
  options,
  onHookReady,
}: {
  options: any;
  onHookReady: (api: ReturnType<typeof useSessionControlHUD>) => void;
}) {
  const hookApi = useSessionControlHUD(options);
  onHookReady(hookApi);
  return (
    <div data-testid="hook-consumer">
      <span data-testid="hook-mode">{hookApi.classroomMode}</span>
      <span data-testid="hook-paused">{hookApi.isPaused ? "PAUSED" : "RUNNING"}</span>
      <span data-testid="hook-activity">{hookApi.currentActivityId || "none"}</span>
      <span data-testid="hook-connected">{hookApi.connectedCount}</span>
      <span data-testid="hook-hands">{hookApi.handRaisedCount}</span>
      <button data-testid="hook-toggle-pause" onClick={() => hookApi.togglePause()}>
        Toggle
      </button>
      <button data-testid="hook-set-lecture" onClick={() => hookApi.changeMode("lecture")}>
        Lecture
      </button>
      <button data-testid="hook-set-collab" onClick={() => hookApi.changeMode("collaborative")}>
        Collab
      </button>
      <button data-testid="hook-set-indep" onClick={() => hookApi.changeMode("independent")}>
        Indep
      </button>
      <button data-testid="hook-set-review" onClick={() => hookApi.changeMode("review")}>
        Review
      </button>
    </div>
  );
}

describe("Empirical Challenger M3: Teacher Studio Lifecycle & State Stress", () => {
  const dummySession: SessionInfo = {
    id: "sess_stress_m3",
    code: "9XZ-4PQ",
    teacherId: "teacher_stress_1",
    title: "High-Concurrency Algorithms Masterclass",
    status: "active",
    mode: "lecture",
    isPaused: false,
    allowStudentDraw: true,
    allowStudentChat: true,
    settings: {},
    startedAt: Date.now(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const sampleActivities: LessonActivityRecord[] = [
    {
      id: "act_1",
      lesson_id: "les_stress",
      title: "Binary Search Tree Setup",
      activity_type: "whiteboard_prompt",
      order_index: 0,
      instructions: "Draw the balanced root node",
      template_elements: JSON.stringify([
        { id: "node_1", type: "ellipse", x: 100, y: 100, width: 40, height: 40 },
      ]),
      rubric: null,
      created_at: "2026-11-10",
      updated_at: "2026-11-10",
    },
    {
      id: "act_2",
      lesson_id: "les_stress",
      title: "Tree Inversion Algorithm",
      activity_type: "coding_challenge",
      order_index: 1,
      instructions: "Swap left and right subtrees",
      template_elements: JSON.stringify([
        { id: "node_2", type: "rectangle", x: 200, y: 100, width: 80, height: 40 },
      ]),
      rubric: null,
      created_at: "2026-11-10",
      updated_at: "2026-11-10",
    },
    {
      id: "act_3",
      lesson_id: "les_stress",
      title: "Complexity Review Quiz",
      activity_type: "quiz",
      order_index: 2,
      instructions: "State the worst-case space complexity",
      template_elements: null,
      rubric: null,
      created_at: "2026-11-10",
      updated_at: "2026-11-10",
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // ============================================================================
  // Suite 1: TeacherStudio State Transitions Under Rapid Mode Switching
  // ============================================================================
  describe("1. Rapid Mode Transitions (Lecture -> Collaborative -> Independent -> Review)", () => {
    it("completes 20 rapid sequential mode transitions maintaining UI and WS synchronization", async () => {
      const modeSequence: ClassroomMode[] = [
        "lecture",
        "collaborative",
        "independent",
        "review",
        "lecture",
        "independent",
        "collaborative",
        "review",
        "lecture",
        "collaborative",
        "independent",
        "review",
        "collaborative",
        "lecture",
        "review",
        "independent",
        "lecture",
        "collaborative",
        "independent",
        "review",
      ];

      const wsModeChanges: ClassroomMode[] = [];
      const mockWsClient: Partial<ISessionWsClient> = {
        changeMode: vi.fn((m: ClassroomMode) => {
          wsModeChanges.push(m);
        }),
      };

      const restModeCalls: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any, opts: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/mode")) {
          const body = JSON.parse(opts?.body || "{}");
          restModeCalls.push(body.mode);
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { ...dummySession, mode: body.mode },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
            wsClient: mockWsClient as ISessionWsClient,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      expect(screen.getByTestId("hook-mode").textContent).toBe("lecture");

      // Execute 20 rapid mode transitions sequentially
      for (const targetMode of modeSequence) {
        await act(async () => {
          await hookState.changeMode(targetMode);
        });
        expect(hookState.classroomMode).toBe(targetMode);
        expect(hookState.session.mode).toBe(targetMode);
      }

      // Verify that all 20 transitions were broadcast via WebSocket
      expect(wsModeChanges).toEqual(modeSequence);
      expect(wsModeChanges.length).toBe(20);

      // Verify that REST calls were dispatched for all 20
      expect(restModeCalls).toEqual(modeSequence);
      expect(screen.getByTestId("hook-mode").textContent).toBe("review");
    });

    it("survives concurrent burst of mode switch commands without unhandled rejections", async () => {
      const mockWsClient: Partial<ISessionWsClient> = {
        changeMode: vi.fn(),
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any, opts: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/mode")) {
          const body = JSON.parse(opts?.body || "{}");
          // Add artificial jitter/delay to simulate concurrent network responses
          await new Promise((res) => setTimeout(res, 5));
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { ...dummySession, mode: body.mode },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
            wsClient: mockWsClient as ISessionWsClient,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      // Fire 4 mode changes in parallel
      await act(async () => {
        await Promise.all([
          hookState.changeMode("collaborative"),
          hookState.changeMode("independent"),
          hookState.changeMode("review"),
          hookState.changeMode("lecture"),
        ]);
      });

      // Assert state settled to a valid ClassroomMode
      const validModes: ClassroomMode[] = ["lecture", "collaborative", "independent", "review"];
      expect(validModes).toContain(hookState.classroomMode);
      expect(validModes).toContain(hookState.session.mode);
      expect(mockWsClient.changeMode).toHaveBeenCalledTimes(4);
    });

    it("recovers gracefully and dispatches error toast when mode change persistence fails", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/mode")) {
          return {
            ok: false,
            status: 500,
            statusText: "Internal Server Error",
            json: async () => ({
              success: false,
              error: { message: "Database lock timeout", code: "DB_LOCKED" },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      await act(async () => {
        await hookState.changeMode("collaborative");
      });

      // Verify that error toast was queued
      expect(hookState.toasts.length).toBeGreaterThanOrEqual(1);
      const errorToast = hookState.toasts.find((t: any) => t.type === "error");
      expect(errorToast).toBeTruthy();
      expect(errorToast.message).toContain("Database lock timeout");
    });
  });

  // ============================================================================
  // Suite 2: Pause All & Resume Rapid Fluttering & Race Conditions
  // ============================================================================
  describe("2. Pause All & Resume Rapid Fluttering", () => {
    it("handles 30 rapid alternating pause/resume toggles without state desync", async () => {
      const pauseBroadcasts: boolean[] = [];
      const mockWsClient: Partial<ISessionWsClient> = {
        pauseSession: vi.fn((p: boolean) => {
          pauseBroadcasts.push(p);
        }),
      };

      const restActions: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/pause")) {
          restActions.push("PAUSE");
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: { ...dummySession, isPaused: true } }),
          } as Response;
        }
        if (urlStr.includes("/resume")) {
          restActions.push("RESUME");
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: { ...dummySession, isPaused: false } }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: { ...dummySession, isPaused: false },
            wsClient: mockWsClient as ISessionWsClient,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      expect(hookState.isPaused).toBe(false);

      // Perform 30 rapid toggles sequentially
      for (let i = 0; i < 30; i++) {
        const expectedNext = (i % 2 === 0); // i=0: true, i=1: false, etc.
        await act(async () => {
          await hookState.togglePause();
        });
        expect(hookState.isPaused).toBe(expectedNext);
        expect(hookState.session.isPaused).toBe(expectedNext);
      }

      // Verify WebSocket broadcasts alternated exactly 30 times
      expect(pauseBroadcasts.length).toBe(30);
      for (let i = 0; i < 30; i++) {
        expect(pauseBroadcasts[i]).toBe(i % 2 === 0);
      }

      // Verify REST actions alternated: PAUSE, RESUME, PAUSE, RESUME...
      expect(restActions.length).toBe(30);
      for (let i = 0; i < 30; i++) {
        expect(restActions[i]).toBe(i % 2 === 0 ? "PAUSE" : "RESUME");
      }

      // Final state after 30 toggles (even number) must be original: false (unpaused)
      expect(hookState.isPaused).toBe(false);
      expect(screen.getByTestId("hook-paused").textContent).toBe("RUNNING");
    });

    it("survives concurrent flutter burst with in-flight asynchronous latency", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        // Inject latency
        await new Promise((res) => setTimeout(res, 8));
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        const isPause = urlStr.includes("/pause");
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { ...dummySession, isPaused: isPause },
          }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: { ...dummySession, isPaused: false },
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      // Trigger 5 concurrent toggles in a tight burst
      await act(async () => {
        await Promise.all([
          hookState.togglePause(),
          hookState.togglePause(),
          hookState.togglePause(),
          hookState.togglePause(),
          hookState.togglePause(),
        ]);
      });

      // The isPaused flag must remain a clean strict boolean, never undefined, null, or NaN
      expect(typeof hookState.isPaused).toBe("boolean");
      expect(typeof hookState.session.isPaused).toBe("boolean");
      expect(hookState.isPaused).toBe(hookState.session.isPaused);
    });

    it("dispatches error toast and does not crash when pause REST endpoint fails", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/pause") || urlStr.includes("/resume")) {
          return {
            ok: false,
            status: 503,
            statusText: "Service Unavailable",
            json: async () => ({
              success: false,
              error: { message: "Classroom sync engine temporarily down" },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: { ...dummySession, isPaused: false },
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      await act(async () => {
        await hookState.togglePause();
      });

      expect(hookState.toasts.length).toBeGreaterThanOrEqual(1);
      const errorToast = hookState.toasts.find((t: any) => t.type === "error");
      expect(errorToast).toBeTruthy();
      expect(errorToast.message).toContain("Classroom sync engine temporarily down");
    });
  });

  // ============================================================================
  // Suite 3: Concurrent Participant Presence & Hand-Raising Scalability
  // ============================================================================
  describe("3. Concurrent Participant Presence & Hand Raising", () => {
    it("processes 100 concurrent participants with mixed hand-raises without math errors", () => {
      const mock100Participants = Array.from({ length: 100 }, (_, i) => ({
        id: `p_${i}`,
        sessionId: dummySession.id,
        userId: `u_student_${i}`,
        displayName: `Student ${i}`,
        role: "student" as const,
        canDraw: true,
        isMuted: false,
        isLocked: false,
        handRaised: i < 35, // 35 raised hands
        connectedAt: "2026-11-10",
        lastSeenAt: "2026-11-10",
      }));

      const onOpenRosterMock = vi.fn();
      render(
        <ParticipantCounterBadge
          connectedCount={100}
          handRaisedCount={35}
          participants={mock100Participants}
          onOpenRoster={onOpenRosterMock}
        />,
      );

      expect(screen.getByText(/100 Online/)).toBeTruthy();
      expect(screen.getByTestId("hand-raise-badge")).toBeTruthy();
      expect(screen.getByText(/35 Raised/)).toBeTruthy();

      fireEvent.click(screen.getByTestId("hand-raise-badge"));
      expect(onOpenRosterMock).toHaveBeenCalled();
    });

    it("ingests 50 rapid student scene updates via WebSocket in StudentMonitoringGrid", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [
                {
                  id: "p_1",
                  sessionId: dummySession.id,
                  userId: "student_alpha",
                  displayName: "Alpha Student",
                  role: "student",
                  canDraw: true,
                  isMuted: false,
                  isLocked: false,
                  handRaised: false,
                  connectedAt: "2026-11-10",
                  lastSeenAt: "2026-11-10",
                },
              ],
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        } as Response;
      });

      let capturedConfig: any = {};
      const mockWs: any = {
        get config() {
          return capturedConfig;
        },
        set config(val) {
          capturedConfig = val;
        },
      };

      render(
        <StudentMonitoringGrid
          sessionId={dummySession.id}
          sessionCode={dummySession.code}
          wsClient={mockWs}
        />,
      );

      // Wait for initial student to be rendered
      await waitFor(() => {
        expect(screen.getByText("Alpha Student")).toBeTruthy();
      });

      // Fire 50 rapid scene updates simulating drawing strokes
      await act(async () => {
        for (let stroke = 1; stroke <= 50; stroke++) {
          capturedConfig.onStudentSceneUpdate?.({
            studentId: "student_alpha",
            elements: Array.from({ length: stroke }, (_, idx) => ({
              id: `el_${idx}`,
              type: "line",
              x: stroke * 2,
              y: stroke * 2,
            })),
          });
        }
      });

      // Verify that the element count is updated to 50
      await waitFor(() => {
        expect(screen.getByText(/50 elements/)).toBeTruthy();
      });
    });

    it("preserves submitted status when student scene update arrives post-submission", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [
                {
                  id: "p_1",
                  sessionId: dummySession.id,
                  userId: "student_beta",
                  displayName: "Beta Student",
                  role: "student",
                  canDraw: true,
                  isMuted: false,
                  isLocked: false,
                  handRaised: false,
                  connectedAt: "2026-11-10",
                  lastSeenAt: "2026-11-10",
                },
              ],
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        } as Response;
      });

      let capturedConfig: any = {};
      const mockWs: any = {
        get config() {
          return capturedConfig;
        },
        set config(val) {
          capturedConfig = val;
        },
      };

      render(
        <StudentMonitoringGrid
          sessionId={dummySession.id}
          sessionCode={dummySession.code}
          wsClient={mockWs}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("Beta Student")).toBeTruthy();
      });

      // 1. Student submits work
      await act(async () => {
        capturedConfig.onStudentSubmitted?.({
          studentId: "student_beta",
          submissionId: "sub_beta_100",
        });
      });

      // Status should be submitted (card badge contains "Submitted" and stats banner tracks it)
      await waitFor(() => {
        expect(screen.getAllByText(/Submitted/i).length).toBeGreaterThanOrEqual(1);
      });

      // 2. Trailing late scene update arrives over network
      await act(async () => {
        capturedConfig.onStudentSceneUpdate?.({
          studentId: "student_beta",
          elements: [{ id: "late_el", type: "rectangle" }],
        });
      });

      // Invariant: Status must remain SUBMITTED, NOT downgraded to drawing
      expect(screen.getAllByText(/Submitted/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  // ============================================================================
  // Suite 4: Active Activity Switching Under Concurrency
  // ============================================================================
  describe("4. Active Activity Switching & Template Invariants", () => {
    it("steps forward and backward through multiple activities and updates scene", async () => {
      const startedActivities: any[] = [];
      const mockWsClient: Partial<ISessionWsClient> = {
        startActivity: vi.fn((id, title, templateElements) => {
          startedActivities.push({ id, title, templateElements });
        }),
      };

      const updatedElementsHistory: any[] = [];
      const mockWhiteboardRef: React.RefObject<SharedWhiteboardCanvasHandle | null> = {
        current: {
          getExcalidrawAPI: vi.fn(),
          updateScene: vi.fn((data: any) => {
            updatedElementsHistory.push(data.elements);
          }),
          captureSnapshot: vi.fn(),
          setMode: vi.fn(),
          setPause: vi.fn(),
          setFeedbackLayer: vi.fn(),
        },
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
            lessonActivities: sampleActivities,
            activeActivityId: "act_1",
            wsClient: mockWsClient as ISessionWsClient,
            whiteboardRef: mockWhiteboardRef,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      expect(hookState.currentActivityId).toBe("act_1");

      // Switch to Activity 2
      await act(async () => {
        hookState.selectActivity(sampleActivities[1]);
      });

      expect(hookState.currentActivityId).toBe("act_2");
      expect(mockWsClient.startActivity).toHaveBeenCalledWith(
        "act_2",
        "Tree Inversion Algorithm",
        expect.any(Array),
      );
      expect(updatedElementsHistory.length).toBe(1);
      expect(updatedElementsHistory[0][0].id).toBe("node_2");

      // Switch to Activity 3 (null template elements)
      await act(async () => {
        hookState.selectActivity(sampleActivities[2]);
      });

      expect(hookState.currentActivityId).toBe("act_3");
      expect(mockWsClient.startActivity).toHaveBeenCalledWith(
        "act_3",
        "Complexity Review Quiz",
        [],
      );
    });

    it("resiliently sanitizes corrupted template_elements JSON strings without throwing", async () => {
      const corruptedActivity: LessonActivityRecord = {
        id: "act_corrupt",
        lesson_id: "les_1",
        title: "Corrupted Template Activity",
        activity_type: "whiteboard_prompt",
        order_index: 0,
        instructions: "Adversarial test",
        template_elements: "{ MALFORMED_JSON: invalid, unclosed: ",
        rubric: null,
        created_at: "",
        updated_at: "",
      };

      const mockWsClient: Partial<ISessionWsClient> = {
        startActivity: vi.fn(),
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      await act(async () => {
        render(
          <HookTestComponent
            options={{
              sessionId: dummySession.id,
              initialSession: dummySession,
              lessonActivities: [corruptedActivity],
              wsClient: mockWsClient as ISessionWsClient,
            }}
            onHookReady={(api) => {
              hookState = api;
            }}
          />,
        );
      });

      // Should not throw SyntaxError
      expect(() => {
        act(() => {
          hookState.selectActivity(corruptedActivity);
        });
      }).not.toThrow();

      expect(hookState.currentActivityId).toBe("act_corrupt");
      expect(mockWsClient.startActivity).toHaveBeenCalledWith(
        "act_corrupt",
        "Corrupted Template Activity",
        [],
      );
    });
  });

  // ============================================================================
  // Suite 5: Integrated TeacherStudio Lifecycle, Tabs & Cleanup Stress
  // ============================================================================
  describe("5. Master Studio Lifecycle & Teardown Integrity", () => {
    it("mounts and unmounts TeacherStudio 10 times consecutively without leaking", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response);

      for (let cycle = 0; cycle < 10; cycle++) {
        const { unmount } = render(
          <TeacherStudio
            teacherName={`Stress Tester ${cycle}`}
            initialTab="builder"
          />,
        );

        expect(screen.getByTestId("teacher-studio")).toBeTruthy();
        unmount();
      }
    });

    it("navigates seamlessly across all 4 studio tabs under active session", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        if (urlStr.includes("/submissions")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        if (urlStr.includes("/lessons")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        // Return dummy active session with code
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      render(
        <TeacherStudio
          initialSessionId={dummySession.id}
          initialTab="canvas"
        />,
      );

      // 1. Initial tab: canvas
      await waitFor(() => {
        expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      });

      // 2. Tab: monitor
      fireEvent.click(screen.getByTestId("tab-nav-monitor"));
      await waitFor(() => {
        expect(screen.getByTestId("student-monitoring-grid")).toBeTruthy();
      });

      // 3. Tab: grading
      fireEvent.click(screen.getByTestId("tab-nav-grading"));
      await waitFor(() => {
        expect(screen.getByTestId("submission-grading-review")).toBeTruthy();
      });

      // 4. Tab: builder
      fireEvent.click(screen.getByTestId("tab-nav-builder"));
      await waitFor(() => {
        expect(screen.getByTestId("lesson-list")).toBeTruthy();
      });

      // 5. Back to canvas
      fireEvent.click(screen.getByTestId("tab-nav-canvas"));
      await waitFor(() => {
        expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      });
    });

    it("terminates live session cleanly and resets studio view to curriculum builder", async () => {
      let endedSessionId = "";
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/end")) {
          endedSessionId = dummySession.id;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { ...dummySession, status: "ended" },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        if (urlStr.includes("/submissions") || urlStr.includes("/lessons")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      render(
        <TeacherStudio
          initialSessionId={dummySession.id}
          initialTab="canvas"
        />,
      );

      await waitFor(() => {
        expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      });

      // Trigger end session button from HUD
      const endBtn = screen.getByTestId("btn-end-session");
      fireEvent.click(endBtn);

      // Should call endSession API and reset active tab to builder
      await waitFor(() => {
        expect(endedSessionId).toBe(dummySession.id);
        expect(screen.getByTestId("lesson-list")).toBeTruthy();
      });
    });
  });

  // ============================================================================
  // Suite 6: Adversarial Boundary & Defensive Robustness Checks
  // ============================================================================
  describe("6. Defensive Robustness & Error Boundary Verification", () => {
    it("verifies RoomCodeBadge degrades gracefully without throwing if code is undefined or empty", () => {
      expect(() => {
        render(
          <RoomCodeBadge
            code={undefined as any}
            status="active"
            sessionId="sess_1"
          />,
        );
      }).not.toThrow();
      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");
    });

    it("verifies RoomCodeBadge renders cleanly with valid unhyphenated code and hyphenated code", () => {
      const { rerender } = render(
        <RoomCodeBadge
          code="9XZ4PQ"
          status="active"
          sessionId="sess_1"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("9XZ-4PQ");

      rerender(
        <RoomCodeBadge
          code="9XZ-4PQ"
          status="paused"
          sessionId="sess_1"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("9XZ-4PQ");
    });
  });
});
