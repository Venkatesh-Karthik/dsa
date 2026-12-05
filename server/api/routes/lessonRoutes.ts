/**
 * server/api/routes/lessonRoutes.ts
 */
import { lessonService } from "../../services/lessons";
import { HttpError } from "../router";

import type { ApiRouter } from "../router";

export function registerLessonRoutes(router: ApiRouter): void {
  // List Lessons
  router.get(
    "/api/lessons",
    async (ctx) => {
      return lessonService.listLessons(ctx.user!.id, ctx.user!.role);
    },
    { requireAuth: true },
  );

  // Create Lesson
  router.post(
    "/api/lessons",
    async (ctx) => {
      const { title, subject, description, status, metadata } = ctx.body;
      if (!title || !subject) {
        throw new HttpError(
          "Title and subject are required",
          400,
          "BAD_REQUEST",
        );
      }
      return lessonService.createLesson(ctx.user!.id, {
        title,
        subject,
        description,
        status,
        metadata,
      });
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Get Lesson
  router.get(
    "/api/lessons/:id",
    async (ctx) => {
      const lesson = lessonService.getLesson(ctx.pathParams.id);
      if (!lesson) {
        throw new HttpError("Lesson not found", 404, "NOT_FOUND");
      }
      return lesson;
    },
    { requireAuth: true },
  );

  // Update Lesson
  router.put(
    "/api/lessons/:id",
    async (ctx) => {
      return lessonService.updateLesson(
        ctx.pathParams.id,
        ctx.user!.id,
        ctx.body,
      );
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Delete Lesson
  router.delete(
    "/api/lessons/:id",
    async (ctx) => {
      const deleted = lessonService.deleteLesson(
        ctx.pathParams.id,
        ctx.user!.id,
      );
      return { deleted };
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Add Activity Slide
  router.post(
    "/api/lessons/:id/activities",
    async (ctx) => {
      const {
        title,
        activityType,
        instructions,
        templateElements,
        rubric,
        orderIndex,
      } = ctx.body;
      if (!title || !activityType) {
        throw new HttpError(
          "Title and activityType are required",
          400,
          "BAD_REQUEST",
        );
      }
      return lessonService.addActivity(ctx.pathParams.id, ctx.user!.id, {
        title,
        activityType,
        instructions,
        templateElements,
        rubric,
        orderIndex,
      });
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Update Activity Slide
  router.put(
    "/api/lessons/:id/activities/:activityId",
    async (ctx) => {
      return lessonService.updateActivity(
        ctx.pathParams.activityId,
        ctx.user!.id,
        ctx.body,
      );
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Delete Activity Slide
  router.delete(
    "/api/lessons/:id/activities/:activityId",
    async (ctx) => {
      const deleted = lessonService.deleteActivity(
        ctx.pathParams.activityId,
        ctx.user!.id,
      );
      return { deleted };
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Get Single Activity Details
  router.get("/api/activities/:activityId", async (ctx) => {
    const activity = lessonService.getActivity(ctx.pathParams.activityId);
    if (!activity) {
      throw new HttpError("Activity not found", 404, "NOT_FOUND");
    }
    return activity;
  });
}
