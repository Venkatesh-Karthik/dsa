/**
 * server/api/routes/submissionRoutes.ts
 */
import { submissionService } from "../../services/submissions";
import { HttpError } from "../router";

import type { ApiRouter } from "../router";

export function registerSubmissionRoutes(router: ApiRouter): void {
  // Submit Work (Student)
  router.post(
    "/api/submissions",
    async (ctx) => {
      const {
        sessionId,
        activityId,
        contentElements,
        contentAppState,
        studentNotes,
      } = ctx.body;
      if (!sessionId || !contentElements) {
        throw new HttpError(
          "sessionId and contentElements are required",
          400,
          "BAD_REQUEST",
        );
      }
      return submissionService.createSubmission({
        sessionId,
        activityId,
        studentId: ctx.user!.id,
        studentName: ctx.user!.name,
        contentElements,
        contentAppState,
        studentNotes,
      });
    },
    { requireAuth: true, allowedRoles: ["student", "teacher", "admin"] },
  );

  // List Submissions for Current User (Student or Teacher)
  router.get(
    "/api/submissions",
    async (ctx) => {
      if (ctx.user!.role === "student") {
        return submissionService.getSubmissionsByStudent(ctx.user!.id);
      }
      return submissionService.listAllSubmissions(ctx.user!.id);
    },
    { requireAuth: true },
  );

  // List Submissions for Session (Teacher HUD)
  router.get(
    "/api/submissions/session/:sessionId",
    async (ctx) => {
      return submissionService.getSubmissionsBySession(
        ctx.pathParams.sessionId,
        ctx.user!.id,
      );
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // List Student's Personal Submissions
  router.get(
    "/api/submissions/student/:studentId",
    async (ctx) => {
      // Only student themselves or teacher can inspect
      if (
        ctx.user!.role === "student" &&
        ctx.user!.id !== ctx.pathParams.studentId
      ) {
        throw new HttpError(
          "Forbidden: Cannot view other students' submissions",
          403,
          "FORBIDDEN",
        );
      }
      return submissionService.getSubmissionsByStudent(
        ctx.pathParams.studentId,
      );
    },
    { requireAuth: true },
  );

  // Get Single Submission Details
  router.get(
    "/api/submissions/:id",
    async (ctx) => {
      const submission = submissionService.getSubmission(
        ctx.pathParams.id,
        ctx.user!.id,
      );
      if (!submission) {
        throw new HttpError("Submission not found", 404, "NOT_FOUND");
      }
      return submission;
    },
    { requireAuth: true },
  );

  // Grade & Provide Visual Feedback (Teacher)
  router.post(
    "/api/submissions/:id/grade",
    async (ctx) => {
      const { grade, teacherFeedback, teacherAnnotationElements } = ctx.body;
      return submissionService.gradeSubmission(
        ctx.pathParams.id,
        ctx.user!.id,
        {
          grade,
          teacherFeedback,
          teacherAnnotationElements,
        },
      );
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );
}
