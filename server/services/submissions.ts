/**
 * SMART ZERO Platform — Student Submissions & Teacher Grading Service
 *
 * Manages student activity submissions, whiteboard snapshots, and teacher grading/feedback.
 */

import crypto from "node:crypto";

import { type DatabaseService, getDatabase } from "../db/connection";

import type { SubmissionStatus } from "../db/types";

export class SubmissionError extends Error {
  public statusCode: number;
  public code: string;

  constructor(message: string, statusCode = 400, code = "SUBMISSION_ERROR") {
    super(message);
    this.name = "SubmissionError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface CreateSubmissionInput {
  sessionId: string;
  activityId?: string | null;
  studentId: string;
  studentName?: string;
  contentElements: any[];
  contentAppState?: Record<string, any>;
  studentNotes?: string;
}

export interface GradeSubmissionInput {
  grade?: number;
  teacherFeedback?: string;
  teacherAnnotationElements?: any[];
}

export interface SubmissionData {
  id: string;
  sessionId: string;
  activityId: string | null;
  studentId: string;
  studentName?: string;
  status: SubmissionStatus;
  contentElements: any[];
  contentAppState: Record<string, any> | null;
  studentNotes: string | null;
  grade: number | null;
  teacherFeedback: string | null;
  teacherAnnotationElements: any[] | null;
  submittedAt: string;
  gradedAt: string | null;
  gradedBy: string | null;
}

export class SubmissionService {
  private _db?: DatabaseService;

  constructor(db?: DatabaseService) {
    this._db = db;
  }

  private get db(): DatabaseService {
    return this._db || getDatabase();
  }

  private mapSubmissionRow(row: any): SubmissionData {
    return {
      id: row.id,
      sessionId: row.session_id,
      activityId: row.activity_id,
      studentId: row.student_id,
      studentName: row.student_name || row.username,
      status: row.status,
      contentElements:
        typeof row.content_elements === "string"
          ? JSON.parse(row.content_elements)
          : row.content_elements,
      contentAppState: row.content_app_state
        ? typeof row.content_app_state === "string"
          ? JSON.parse(row.content_app_state)
          : row.content_app_state
        : null,
      studentNotes: row.student_notes,
      grade: row.grade,
      teacherFeedback: row.teacher_feedback,
      teacherAnnotationElements: row.teacher_annotation_elements
        ? typeof row.teacher_annotation_elements === "string"
          ? JSON.parse(row.teacher_annotation_elements)
          : row.teacher_annotation_elements
        : null,
      submittedAt: row.submitted_at,
      gradedAt: row.graded_at,
      gradedBy: row.graded_by,
    };
  }

  public createSubmission(input: CreateSubmissionInput): SubmissionData {
    const id = crypto.randomUUID();
    const elementsStr = JSON.stringify(input.contentElements);
    const appStateStr = input.contentAppState
      ? JSON.stringify(input.contentAppState)
      : null;

    this.db.run(
      `INSERT INTO submissions (
         id, session_id, activity_id, student_id, status, content_elements, content_app_state, student_notes
       ) VALUES (?, ?, ?, ?, 'submitted', ?, ?, ?)`,
      [
        id,
        input.sessionId,
        input.activityId || null,
        input.studentId,
        elementsStr,
        appStateStr,
        input.studentNotes || null,
      ],
    );

    return this.getSubmission(id)!;
  }

  public getSubmissionsBySession(
    sessionId: string,
    _requestingUserId?: string,
  ): SubmissionData[] {
    const rows = this.db.query(
      `SELECT s.*, u.username as student_name
       FROM submissions s
       JOIN users u ON s.student_id = u.id
       WHERE s.session_id = ?
       ORDER BY s.submitted_at DESC`,
      [sessionId],
    );
    return rows.map((r) => this.mapSubmissionRow(r));
  }

  public getSubmissionsByStudent(studentId: string): SubmissionData[] {
    const rows = this.db.query(
      `SELECT s.*, u.username as student_name
       FROM submissions s
       JOIN users u ON s.student_id = u.id
       WHERE s.student_id = ?
       ORDER BY s.submitted_at DESC`,
      [studentId],
    );
    return rows.map((r) => this.mapSubmissionRow(r));
  }

  public listAllSubmissions(_requestingUserId?: string): SubmissionData[] {
    const rows = this.db.query(
      `SELECT s.*, u.username as student_name
       FROM submissions s
       JOIN users u ON s.student_id = u.id
       ORDER BY s.submitted_at DESC`,
    );
    return rows.map((r) => this.mapSubmissionRow(r));
  }

  public getSubmission(
    id: string,
    _requestingUserId?: string,
  ): SubmissionData | null {
    const row = this.db.get(
      `SELECT s.*, u.username as student_name
       FROM submissions s
       JOIN users u ON s.student_id = u.id
       WHERE s.id = ?`,
      [id],
    );
    return row ? this.mapSubmissionRow(row) : null;
  }

  public gradeSubmission(
    id: string,
    teacherId: string,
    updates: GradeSubmissionInput,
  ): SubmissionData {
    const existing = this.getSubmission(id);
    if (!existing) {
      throw new SubmissionError(
        `Submission with ID "${id}" not found`,
        404,
        "NOT_FOUND",
      );
    }

    const grade = updates.grade !== undefined ? updates.grade : existing.grade;
    const teacherFeedback =
      updates.teacherFeedback !== undefined
        ? updates.teacherFeedback
        : existing.teacherFeedback;
    const annotationStr = updates.teacherAnnotationElements
      ? JSON.stringify(updates.teacherAnnotationElements)
      : existing.teacherAnnotationElements
      ? JSON.stringify(existing.teacherAnnotationElements)
      : null;

    this.db.run(
      `UPDATE submissions
       SET status = 'graded', grade = ?, teacher_feedback = ?,
           teacher_annotation_elements = ?, graded_at = datetime('now'), graded_by = ?
       WHERE id = ?`,
      [grade, teacherFeedback, annotationStr, teacherId, id],
    );

    return this.getSubmission(id)!;
  }
}

export const submissionService = new SubmissionService();
