/**
 * server/api/routes/sessionRoutes.ts
 */
import { sessionService } from "../../services/sessions";
import { HttpError } from "../router";

import type { ApiRouter } from "../router";

export function registerSessionRoutes(router: ApiRouter): void {
  // Launch Live Session
  router.post(
    "/api/sessions",
    async (ctx) => {
      const {
        lessonId,
        title,
        settings,
        initialMode,
        allowStudentDraw,
        allowStudentChat,
      } = ctx.body;
      if (!title) {
        throw new HttpError("Session title is required", 400, "BAD_REQUEST");
      }
      return sessionService.createSession(ctx.user!.id, {
        lessonId,
        title,
        settings,
        initialMode,
        allowStudentDraw,
        allowStudentChat,
      });
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Lookup Session by Join Code (Public for Student Join Onboarding)
  router.get("/api/sessions/code/:joinCode", async (ctx) => {
    const session = sessionService.getSessionByCode(ctx.pathParams.joinCode);
    if (!session) {
      throw new HttpError("Invalid or inactive session code", 404, "NOT_FOUND");
    }
    return session;
  });

  // Get Session Details
  router.get(
    "/api/sessions/:id",
    async (ctx) => {
      const session = sessionService.getSession(ctx.pathParams.id);
      if (!session) {
        throw new HttpError("Session not found", 404, "NOT_FOUND");
      }
      return session;
    },
    { requireAuth: true },
  );

  // Switch Classroom Mode
  router.patch(
    "/api/sessions/:id/mode",
    async (ctx) => {
      const { mode } = ctx.body;
      if (
        !["lecture", "collaborative", "independent", "review"].includes(mode)
      ) {
        throw new HttpError("Invalid classroom mode", 400, "INVALID_MODE");
      }
      return sessionService.setSessionMode(
        ctx.pathParams.id,
        ctx.user!.id,
        mode,
      );
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Pause Session
  router.post(
    "/api/sessions/:id/pause",
    async (ctx) => {
      return sessionService.pauseSession(ctx.pathParams.id, ctx.user!.id);
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Resume Session
  router.post(
    "/api/sessions/:id/resume",
    async (ctx) => {
      return sessionService.resumeSession(ctx.pathParams.id, ctx.user!.id);
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Moderate Student Drawing & Interaction Permissions
  router.patch(
    "/api/sessions/:id/permissions",
    async (ctx) => {
      const { studentId, canDraw, isLocked, isMuted, handRaised } = ctx.body;
      if (!studentId) {
        throw new HttpError("studentId is required", 400, "BAD_REQUEST");
      }
      return sessionService.setStudentPermissions(
        ctx.pathParams.id,
        ctx.user!.id,
        studentId,
        {
          canDraw,
          isLocked,
          isMuted,
          handRaised,
        },
      );
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // End Session
  router.post(
    "/api/sessions/:id/end",
    async (ctx) => {
      return sessionService.endSession(ctx.pathParams.id, ctx.user!.id);
    },
    { requireAuth: true, allowedRoles: ["teacher", "admin"] },
  );

  // Get Connected Participants Roster
  router.get(
    "/api/sessions/:id/participants",
    async (ctx) => {
      return sessionService.getParticipants(ctx.pathParams.id);
    },
    { requireAuth: true },
  );

  // Join Participant (Registered User)
  router.post(
    "/api/sessions/:id/join",
    async (ctx) => {
      const { displayName } = ctx.body;
      return sessionService.joinParticipant(
        ctx.pathParams.id,
        ctx.user!,
        displayName,
      );
    },
    { requireAuth: true },
  );
}
