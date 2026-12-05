/**
 * SMART ZERO Platform — Curriculum Lesson & Interactive Activity Service
 *
 * Implements CRUD operations for Lessons and Lesson Activities.
 */

import crypto from "node:crypto";

import { type DatabaseService, getDatabase } from "../db/connection";

import type {
  LessonRecord,
  LessonActivityRecord,
  LessonStatus,
  ActivityType,
  UserRole,
} from "../db/types";

export interface CreateLessonInput {
  title: string;
  subject: string;
  description?: string;
  status?: LessonStatus;
  metadata?: Record<string, any>;
}

export interface UpdateLessonInput {
  title?: string;
  subject?: string;
  description?: string;
  status?: LessonStatus;
  metadata?: Record<string, any>;
}

export interface AddActivityInput {
  title: string;
  activityType: ActivityType;
  instructions?: string;
  templateElements?: any[];
  rubric?: Record<string, any>;
  orderIndex?: number;
}

export interface UpdateActivityInput {
  title?: string;
  activityType?: ActivityType;
  instructions?: string;
  templateElements?: any[];
  rubric?: Record<string, any>;
  orderIndex?: number;
}

export interface LessonWithActivities extends LessonRecord {
  activities: LessonActivityRecord[];
}

export class LessonError extends Error {
  public statusCode: number;
  public code: string;

  constructor(message: string, statusCode = 400, code = "LESSON_ERROR") {
    super(message);
    this.name = "LessonError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class LessonService {
  private _db?: DatabaseService;

  constructor(db?: DatabaseService) {
    this._db = db;
  }

  private get db(): DatabaseService {
    return this._db || getDatabase();
  }

  public listLessons(userId: string, role: UserRole): LessonRecord[] {
    if (role === "admin" || role === "teacher") {
      return this.db.query<LessonRecord>(
        "SELECT * FROM lessons ORDER BY created_at DESC",
      );
    }
    // Students only see published lessons
    return this.db.query<LessonRecord>(
      "SELECT * FROM lessons WHERE status = 'published' ORDER BY created_at DESC",
    );
  }

  public createLesson(
    creatorId: string,
    input: CreateLessonInput,
  ): LessonRecord {
    const id = crypto.randomUUID();
    const status: LessonStatus = input.status || "draft";
    const metadataStr = JSON.stringify(input.metadata || {});

    this.db.run(
      `INSERT INTO lessons (id, creator_id, title, subject, description, status, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        creatorId,
        input.title.trim(),
        input.subject.trim(),
        input.description || null,
        status,
        metadataStr,
      ],
    );

    return this.getLessonRaw(id)!;
  }

  public getLesson(id: string): LessonWithActivities | null {
    const lesson = this.getLessonRaw(id);
    if (!lesson) {
      return null;
    }

    const activities = this.db.query<LessonActivityRecord>(
      "SELECT * FROM lesson_activities WHERE lesson_id = ? ORDER BY order_index ASC",
      [id],
    );

    return {
      ...lesson,
      activities,
    };
  }

  private getLessonRaw(id: string): LessonRecord | null {
    return this.db.get<LessonRecord>("SELECT * FROM lessons WHERE id = ?", [
      id,
    ]);
  }

  public updateLesson(
    id: string,
    userId: string,
    updates: UpdateLessonInput,
  ): LessonRecord {
    const existing = this.getLessonRaw(id);
    if (!existing) {
      throw new LessonError(
        `Lesson with ID "${id}" not found`,
        404,
        "NOT_FOUND",
      );
    }
    this.verifyOwnerOrAdmin(existing.creator_id, userId);

    const title =
      updates.title !== undefined ? updates.title.trim() : existing.title;
    const subject =
      updates.subject !== undefined ? updates.subject.trim() : existing.subject;
    const description =
      updates.description !== undefined
        ? updates.description
        : existing.description;
    const status =
      updates.status !== undefined ? updates.status : existing.status;
    const metadataStr =
      updates.metadata !== undefined
        ? JSON.stringify(updates.metadata)
        : existing.metadata;

    this.db.run(
      `UPDATE lessons
       SET title = ?, subject = ?, description = ?, status = ?, metadata = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [title, subject, description, status, metadataStr, id],
    );

    return this.getLessonRaw(id)!;
  }

  public deleteLesson(id: string, userId: string): boolean {
    const existing = this.getLessonRaw(id);
    if (!existing) {
      throw new LessonError(
        `Lesson with ID "${id}" not found`,
        404,
        "NOT_FOUND",
      );
    }
    this.verifyOwnerOrAdmin(existing.creator_id, userId);

    const res = this.db.run("DELETE FROM lessons WHERE id = ?", [id]);
    return res.changes > 0;
  }

  // --------------------------------------------------------------------------
  // Lesson Activities
  // --------------------------------------------------------------------------

  public addActivity(
    lessonId: string,
    userId: string,
    input: AddActivityInput,
  ): LessonActivityRecord {
    const lesson = this.getLessonRaw(lessonId);
    if (!lesson) {
      throw new LessonError(
        `Lesson with ID "${lessonId}" not found`,
        404,
        "NOT_FOUND",
      );
    }
    this.verifyOwnerOrAdmin(lesson.creator_id, userId);

    const id = crypto.randomUUID();
    const orderIndex =
      input.orderIndex !== undefined
        ? input.orderIndex
        : (this.db.get<{ maxIndex: number | null }>(
            "SELECT MAX(order_index) as maxIndex FROM lesson_activities WHERE lesson_id = ?",
            [lessonId],
          )?.maxIndex ?? -1) + 1;

    const templateElementsStr = input.templateElements
      ? JSON.stringify(input.templateElements)
      : null;
    const rubricStr = input.rubric ? JSON.stringify(input.rubric) : null;

    this.db.run(
      `INSERT INTO lesson_activities (
         id, lesson_id, title, activity_type, order_index, instructions, template_elements, rubric
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        lessonId,
        input.title.trim(),
        input.activityType,
        orderIndex,
        input.instructions || null,
        templateElementsStr,
        rubricStr,
      ],
    );

    return this.db.get<LessonActivityRecord>(
      "SELECT * FROM lesson_activities WHERE id = ?",
      [id],
    )!;
  }

  public getActivity(activityId: string): LessonActivityRecord | null {
    return this.db.get<LessonActivityRecord>(
      "SELECT * FROM lesson_activities WHERE id = ?",
      [activityId],
    );
  }

  public updateActivity(
    activityId: string,
    userId: string,
    updates: UpdateActivityInput,
  ): LessonActivityRecord {
    const existing = this.db.get<LessonActivityRecord>(
      "SELECT * FROM lesson_activities WHERE id = ?",
      [activityId],
    );
    if (!existing) {
      throw new LessonError(
        `Activity with ID "${activityId}" not found`,
        404,
        "NOT_FOUND",
      );
    }

    const lesson = this.getLessonRaw(existing.lesson_id);
    if (lesson) {
      this.verifyOwnerOrAdmin(lesson.creator_id, userId);
    }

    const title =
      updates.title !== undefined ? updates.title.trim() : existing.title;
    const activityType =
      updates.activityType !== undefined
        ? updates.activityType
        : existing.activity_type;
    const instructions =
      updates.instructions !== undefined
        ? updates.instructions
        : existing.instructions;
    const orderIndex =
      updates.orderIndex !== undefined
        ? updates.orderIndex
        : existing.order_index;
    const templateElements =
      updates.templateElements !== undefined
        ? JSON.stringify(updates.templateElements)
        : existing.template_elements;
    const rubric =
      updates.rubric !== undefined
        ? JSON.stringify(updates.rubric)
        : existing.rubric;

    this.db.run(
      `UPDATE lesson_activities
       SET title = ?, activity_type = ?, instructions = ?, order_index = ?,
           template_elements = ?, rubric = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        title,
        activityType,
        instructions,
        orderIndex,
        templateElements,
        rubric,
        activityId,
      ],
    );

    return this.db.get<LessonActivityRecord>(
      "SELECT * FROM lesson_activities WHERE id = ?",
      [activityId],
    )!;
  }

  public deleteActivity(activityId: string, userId: string): boolean {
    const existing = this.db.get<LessonActivityRecord>(
      "SELECT * FROM lesson_activities WHERE id = ?",
      [activityId],
    );
    if (!existing) {
      throw new LessonError(
        `Activity with ID "${activityId}" not found`,
        404,
        "NOT_FOUND",
      );
    }

    const lesson = this.getLessonRaw(existing.lesson_id);
    if (lesson) {
      this.verifyOwnerOrAdmin(lesson.creator_id, userId);
    }

    const res = this.db.run("DELETE FROM lesson_activities WHERE id = ?", [
      activityId,
    ]);
    return res.changes > 0;
  }

  private verifyOwnerOrAdmin(
    creatorId: string,
    requestingUserId: string,
  ): void {
    if (creatorId !== requestingUserId) {
      const user = this.db.get<{ role: UserRole }>(
        "SELECT role FROM users WHERE id = ?",
        [requestingUserId],
      );
      if (user?.role !== "admin") {
        throw new LessonError(
          "Unauthorized: You do not own this lesson",
          403,
          "FORBIDDEN",
        );
      }
    }
  }
}

export const lessonService = new LessonService();
