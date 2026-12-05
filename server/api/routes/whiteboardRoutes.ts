/**
 * server/api/routes/whiteboardRoutes.ts
 */
import { whiteboardService } from "../../services/whiteboard";
import { HttpError } from "../router";

import type { ApiRouter } from "../router";

export function registerWhiteboardRoutes(router: ApiRouter): void {
  // Load Whiteboard Scene Snapshot
  router.get(
    "/api/whiteboard/snapshot/:targetType/:targetId",
    async (ctx) => {
      const { targetType, targetId } = ctx.pathParams;
      const snapshot = whiteboardService.getSnapshot(targetType, targetId);
      if (!snapshot) {
        return { elements: [], appState: {}, version: 0 };
      }
      return snapshot;
    },
    { requireAuth: true },
  );

  // Save Whiteboard Scene Snapshot
  router.post(
    "/api/whiteboard/snapshot/:targetType/:targetId",
    async (ctx) => {
      const { targetType, targetId } = ctx.pathParams;
      const { elements, appState, thumbnailUrl } = ctx.body;
      if (!elements || !Array.isArray(elements)) {
        throw new HttpError("elements array is required", 400, "BAD_REQUEST");
      }
      return whiteboardService.saveSnapshot(
        targetType,
        targetId,
        ctx.user!.id,
        elements,
        appState || {},
        thumbnailUrl,
      );
    },
    { requireAuth: true },
  );

  // Upload Whiteboard Asset Blob (Image / File)
  router.post(
    "/api/whiteboard/assets",
    async (ctx) => {
      const { fileId, mimeType, dataBase64 } = ctx.body;
      if (!fileId || !mimeType || !dataBase64) {
        throw new HttpError(
          "Missing fileId, mimeType, or dataBase64",
          400,
          "BAD_REQUEST",
        );
      }
      const buffer = Buffer.from(dataBase64, "base64");
      return whiteboardService.saveAsset(
        fileId,
        mimeType,
        buffer,
        ctx.user!.id,
      );
    },
    { requireAuth: true },
  );

  // Stream Whiteboard Asset Blob
  router.get("/api/whiteboard/assets/:id", async (ctx) => {
    const asset = whiteboardService.getAsset(ctx.pathParams.id);
    if (!asset) {
      throw new HttpError("Asset not found", 404, "NOT_FOUND");
    }
    ctx.res.statusCode = 200;
    ctx.res.setHeader("Content-Type", asset.mimeType);
    ctx.res.setHeader("Content-Length", asset.data.length);
    ctx.res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    ctx.res.end(asset.data);
  });
}
