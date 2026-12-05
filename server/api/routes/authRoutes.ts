/**
 * server/api/routes/authRoutes.ts
 */
import { authService } from "../../services/auth";
import { HttpError } from "../router";

import type { ApiRouter } from "../router";

export function registerAuthRoutes(router: ApiRouter): void {
  // 1. Register User
  router.post("/api/auth/register", async (ctx) => {
    const { email, password, name, role, avatarUrl } = ctx.body;
    if (!email || !password || !name || !role) {
      throw new HttpError(
        "Missing required fields: email, password, name, role",
        400,
        "BAD_REQUEST",
      );
    }
    if (!["teacher", "student", "personal"].includes(role)) {
      throw new HttpError(
        "Role must be 'teacher', 'student', or 'personal'",
        400,
        "INVALID_ROLE",
      );
    }
    return authService.register({ email, password, name, role, avatarUrl });
  });

  // 2. Login User
  router.post("/api/auth/login", async (ctx) => {
    const { email, password } = ctx.body;
    if (!email || !password) {
      throw new HttpError("Missing email or password", 400, "BAD_REQUEST");
    }
    return authService.login({ email, password });
  });

  // 3. Guest Student Instant Join
  router.post("/api/auth/guest-join", async (ctx) => {
    const { name, sessionCode } = ctx.body;
    if (!name || !sessionCode) {
      throw new HttpError("Missing name or sessionCode", 400, "BAD_REQUEST");
    }
    return authService.guestStudentJoin({ name, sessionCode });
  });

  // 4. Get Current Profile
  router.get(
    "/api/auth/me",
    async (ctx) => {
      return ctx.user;
    },
    { requireAuth: true },
  );

  // 5. Logout
  router.post(
    "/api/auth/logout",
    async (ctx) => {
      const authHeader = ctx.req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        authService.logout(token);
      }
      return { loggedOut: true };
    },
    { requireAuth: true },
  );
}
