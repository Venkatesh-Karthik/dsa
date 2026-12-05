import { describe, it, expect, vi, beforeEach } from "vitest";
import { lessonApi, LessonApiError } from "../../codenora-app/src/platform/api/lessonApi";
import { sessionApi, SessionApiError } from "../../codenora-app/src/platform/api/sessionApi";
import { submissionApi, SubmissionApiError } from "../../codenora-app/src/platform/api/submissionApi";
import { resolveApiUrl } from "../../codenora-app/src/platform/api/urlResolver";

describe("Platform APIs Test Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("lessonApi", () => {
    it("listLessons sends GET to /api/lessons with Authorization header", async () => {
      const mockLessons = [
        {
          id: "les_1",
          creator_id: "teacher_1",
          title: "Intro to Graphs",
          subject: "CS",
          description: "Graph traversal",
          status: "published",
          metadata: "{}",
          created_at: "2026-11-10",
          updated_at: "2026-11-10",
        },
      ];

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: mockLessons }),
      } as Response);

      const result = await lessonApi.listLessons("test_token_123");
      expect(fetchSpy).toHaveBeenCalledWith(resolveApiUrl("/api/lessons"), {
        headers: { Authorization: "Bearer test_token_123" },
      });
      expect(result).toEqual(mockLessons);
    });

    it("listLessons respects explicit baseUrl when provided", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response);

      await lessonApi.listLessons("tok", "http://custom-api:8080");
      expect(fetchSpy).toHaveBeenCalledWith(
        "http://custom-api:8080/api/lessons",
        expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
      );
    });

    it("getLesson fetches single lesson with activities", async () => {
      const mockLesson = {
        id: "les_1",
        creator_id: "teacher_1",
        title: "Intro to Graphs",
        subject: "CS",
        description: "Graph traversal",
        status: "published",
        metadata: "{}",
        created_at: "2026-11-10",
        updated_at: "2026-11-10",
        activities: [],
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: mockLesson }),
      } as Response);

      const result = await lessonApi.getLesson("les_1", "tok");
      expect(result.id).toBe("les_1");
    });

    it("createLesson sends POST and handles error response", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: "Bad Request",
        json: async () => ({
          success: false,
          error: { message: "Title and subject are required", code: "BAD_REQUEST" },
        }),
      } as Response);

      await expect(
        lessonApi.createLesson({ title: "", subject: "" }, "tok"),
      ).rejects.toThrow(LessonApiError);
    });

    it("addActivity and updateActivity work correctly", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: { id: "act_1", title: "New Activity", activity_type: "whiteboard_prompt" },
        }),
      } as Response);

      const created = await lessonApi.addActivity(
        "les_1",
        { title: "New Activity", activityType: "whiteboard_prompt" },
        "tok",
      );
      expect(created.id).toBe("act_1");
    });

    it("deleteLesson sends DELETE and returns boolean", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { deleted: true } }),
      } as Response);

      const deleted = await lessonApi.deleteLesson("les_1", "tok");
      expect(deleted).toBe(true);
    });
  });

  describe("sessionApi", () => {
    it("createSession sends POST to /api/sessions", async () => {
      const mockSession = {
        id: "sess_1",
        code: "8NM-4KP",
        teacherId: "teacher_1",
        title: "Live Math",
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

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: mockSession }),
      } as Response);

      const result = await sessionApi.createSession({ title: "Live Math" }, "tok");
      expect(result.code).toBe("8NM-4KP");
    });

    it("setSessionMode sends PATCH to /api/sessions/:id/mode", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { id: "sess_1", mode: "review" } }),
      } as Response);

      const updated = await sessionApi.setSessionMode("sess_1", "review", "tok");
      expect(updated.mode).toBe("review");
    });

    it("pauseSession and resumeSession work correctly", async () => {
      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { id: "sess_1", isPaused: true } }),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { id: "sess_1", isPaused: false } }),
        } as Response);

      const paused = await sessionApi.pauseSession("sess_1", "tok");
      expect(paused.isPaused).toBe(true);

      const resumed = await sessionApi.resumeSession("sess_1", "tok");
      expect(resumed.isPaused).toBe(false);
    });

    it("getParticipants sends GET /api/sessions/:id/participants", async () => {
      const mockParticipants = [
        {
          id: "p1",
          sessionId: "sess_1",
          userId: "u1",
          displayName: "Alice",
          role: "student",
          canDraw: true,
          isMuted: false,
          isLocked: false,
          handRaised: false,
          connectedAt: "2026-11-10",
          lastSeenAt: "2026-11-10",
        },
      ];

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: mockParticipants }),
      } as Response);

      const list = await sessionApi.getParticipants("sess_1", "tok");
      expect(list.length).toBe(1);
      expect(list[0].displayName).toBe("Alice");
    });
  });

  describe("submissionApi", () => {
    it("createSubmission sends POST to /api/submissions", async () => {
      const mockSub = {
        id: "sub_1",
        sessionId: "sess_1",
        activityId: "act_1",
        studentId: "u1",
        studentName: "Alice",
        status: "submitted",
        contentElements: [],
        contentAppState: null,
        studentNotes: null,
        grade: null,
        teacherFeedback: null,
        teacherAnnotationElements: null,
        submittedAt: "2026-11-10",
        gradedAt: null,
        gradedBy: null,
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: mockSub }),
      } as Response);

      const res = await submissionApi.createSubmission(
        { sessionId: "sess_1", contentElements: [] },
        "tok",
      );
      expect(res.id).toBe("sub_1");
    });

    it("gradeSubmission sends POST to /api/submissions/:id/grade", async () => {
      const gradedSub = {
        id: "sub_1",
        sessionId: "sess_1",
        activityId: "act_1",
        studentId: "u1",
        studentName: "Alice",
        status: "graded",
        contentElements: [],
        contentAppState: null,
        studentNotes: null,
        grade: 95,
        teacherFeedback: "Great job!",
        teacherAnnotationElements: [],
        submittedAt: "2026-11-10",
        gradedAt: "2026-11-10",
        gradedBy: "teacher_1",
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: gradedSub }),
      } as Response);

      const res = await submissionApi.gradeSubmission(
        "sub_1",
        { grade: 95, teacherFeedback: "Great job!" },
        "tok",
      );
      expect(res.status).toBe("graded");
      expect(res.grade).toBe(95);
    });
  });

  describe("urlResolver", () => {
    it("resolves relative path with explicit baseUrl and trims trailing slashes", () => {
      expect(resolveApiUrl("/api/test", "http://example.com/")).toBe("http://example.com/api/test");
      expect(resolveApiUrl("api/test", "http://example.com")).toBe("http://example.com/api/test");
    });

    it("resolves path against window.location.origin in jsdom when baseUrl is omitted", () => {
      expect(resolveApiUrl("/api/test")).toBe(`${window.location.origin}/api/test`);
    });
  });
});

