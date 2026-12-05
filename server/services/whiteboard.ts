/**
 * SMART ZERO Platform — Whiteboard Engine Persistence & Asset Service
 *
 * Handles Excalidraw scene snapshot versioning and binary asset storage in SQLite.
 */

import crypto from "node:crypto";

import { type DatabaseService, getDatabase } from "../db/connection";

import type {
  WhiteboardSnapshotRecord,
  WhiteboardAssetRecord,
  SnapshotTargetType,
} from "../db/types";

export interface WhiteboardSnapshotData {
  id: string;
  targetType: SnapshotTargetType;
  targetId: string;
  version: number;
  elements: any[];
  appState: Record<string, any>;
  thumbnailUrl: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardAssetData {
  id: string;
  mimeType: string;
  data: Buffer | Uint8Array;
  sizeBytes: number;
  createdBy: string | null;
  createdAt: string;
}

export class WhiteboardService {
  private _db?: DatabaseService;

  constructor(db?: DatabaseService) {
    this._db = db;
  }

  private get db(): DatabaseService {
    return this._db || getDatabase();
  }

  public getSnapshot(
    targetType: string,
    targetId: string,
  ): WhiteboardSnapshotData | null {
    const row = this.db.get<WhiteboardSnapshotRecord>(
      `SELECT * FROM whiteboard_snapshots
       WHERE target_type = ? AND target_id = ?
       ORDER BY version DESC LIMIT 1`,
      [targetType, targetId],
    );

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      targetType: row.target_type,
      targetId: row.target_id,
      version: row.version,
      elements: JSON.parse(row.elements || "[]"),
      appState: JSON.parse(row.app_state || "{}"),
      thumbnailUrl: row.thumbnail_url,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public saveSnapshot(
    targetType: string,
    targetId: string,
    createdBy: string,
    elements: any[],
    appState: Record<string, any> = {},
    thumbnailUrl?: string | null,
  ): WhiteboardSnapshotData {
    const current = this.db.get<{ maxVersion: number | null }>(
      `SELECT MAX(version) as maxVersion FROM whiteboard_snapshots
       WHERE target_type = ? AND target_id = ?`,
      [targetType, targetId],
    );

    const nextVersion = (current?.maxVersion ?? 0) + 1;
    const id = crypto.randomUUID();
    const elementsStr = JSON.stringify(elements);
    const appStateStr = JSON.stringify(appState);

    this.db.run(
      `INSERT INTO whiteboard_snapshots (
         id, target_type, target_id, version, elements, app_state, thumbnail_url, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        targetType,
        targetId,
        nextVersion,
        elementsStr,
        appStateStr,
        thumbnailUrl || null,
        createdBy,
      ],
    );

    return {
      id,
      targetType: targetType as SnapshotTargetType,
      targetId,
      version: nextVersion,
      elements,
      appState,
      thumbnailUrl: thumbnailUrl || null,
      createdBy,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  public saveAsset(
    fileId: string,
    mimeType: string,
    dataBlob: Buffer | Uint8Array,
    createdBy?: string | null,
  ): { fileId: string; sizeBytes: number } {
    const sizeBytes = dataBlob.length;

    this.db.run(
      `INSERT OR REPLACE INTO whiteboard_assets (
         id, mime_type, data_blob, size_bytes, created_by
       ) VALUES (?, ?, ?, ?, ?)`,
      [fileId, mimeType, dataBlob, sizeBytes, createdBy || null],
    );

    return { fileId, sizeBytes };
  }

  public getAsset(fileId: string): WhiteboardAssetData | null {
    const row = this.db.get<WhiteboardAssetRecord>(
      "SELECT * FROM whiteboard_assets WHERE id = ?",
      [fileId],
    );

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      mimeType: row.mime_type,
      data: Buffer.isBuffer(row.data_blob)
        ? row.data_blob
        : Buffer.from(row.data_blob),
      sizeBytes: row.size_bytes,
      createdBy: row.created_by,
      createdAt: row.created_at,
    };
  }
}

export const whiteboardService = new WhiteboardService();
