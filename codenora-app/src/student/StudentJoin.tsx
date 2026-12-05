/**
 * SMART ZERO Platform — Student Session Join UI
 * Feature F-25: Frictionless code entry, display name validation, and connection handshake.
 */

import React, { useState, useEffect, useRef } from "react";
import { sessionApi } from "../platform/api/sessionApi";
import type { StudentProfile, StudentSessionState } from "./types";
import type { ClassroomMode } from "../components/whiteboard/types";
import { IconStudent } from "../components/icons/PlatformIcons";
import { glassSurfaceStyle, SZ_GLASS } from "../platform/constants/liquidGlass";

export interface StudentJoinProps {
  initialCode?: string;
  initialName?: string;
  apiBaseUrl?: string;
  onJoined: (sessionState: StudentSessionState, profile: StudentProfile) => void;
  onCancel?: () => void;
  className?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const StudentJoin: React.FC<StudentJoinProps> = ({
  initialCode = "",
  initialName = "",
  apiBaseUrl = "",
  onJoined,
  onCancel,
  className = "",
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomCode, setRoomCode] = useState<string>(initialCode);
  const [studentName, setStudentName] = useState<string>(initialName);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Format code as XXX-XXX using unambiguous 30-character server charset
  // omitting ambiguous characters 0, O, 1, I, L
  const formatRoomCode = (raw: string): string => {
    const clean = raw
      .toUpperCase()
      .replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "")
      .slice(0, 6);
    if (clean.length > 3) {
      return `${clean.slice(0, 3)}-${clean.slice(3)}`;
    }
    return clean;
  };

  useEffect(() => {
    if (initialCode) {
      setRoomCode(formatRoomCode(initialCode));
    }
  }, [initialCode]);

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatRoomCode(e.target.value);
    setRoomCode(formatted);
    if (errorMessage) setErrorMessage(null);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStudentName(e.target.value);
    if (errorMessage) setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = roomCode.replace(/-/g, "").trim();

    if (cleanCode.length !== 6) {
      setErrorMessage("Please enter a valid 6-character room code.");
      return;
    }

    if (!studentName.trim()) {
      setErrorMessage("Please enter your name to join.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await sessionApi.joinSession(
        roomCode,
        studentName.trim(),
        apiBaseUrl,
      );

      const profile: StudentProfile = {
        id: response.studentId,
        name: studentName.trim(),
        isGuest: true,
        token: response.token,
      };

      const session = response.session as any;
      const isPaused = Boolean(session?.isPaused ?? session?.isFrozen ?? false);

      const sessionState: StudentSessionState = {
        sessionId: response.sessionId,
        roomCode: roomCode,
        title: session?.title || "Live Classroom",
        classroomMode: (session?.mode as ClassroomMode) || "lecture",
        isFrozen: isPaused,
        isPaused: isPaused,
        activeActivityId: session?.activeActivityId,
        teacherId: session?.teacherId || session?.hostTeacherId,
        teacherName: session?.teacherName || "Instructor",
      };

      onJoined(sessionState, profile);
    } catch (err: any) {
      const msg =
        err?.message ||
        "Could not connect to classroom. Please verify your room code.";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`smart-zero-student-join ${className}`}
      data-testid="student-join-container"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        background: SZ_GLASS.stageBg,
        padding: "24px",
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      <div
        className="smart-zero-student-join__card sz-glass-modal"
        style={{
          ...glassSurfaceStyle("modal"),
          width: "100%",
          maxWidth: "420px",
          borderRadius: SZ_GLASS.radiusLg,
          padding: "36px 32px",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              margin: "0 auto 16px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              boxShadow: "0 8px 16px -4px rgba(59, 130, 246, 0.4)",
            }}
          >
            <IconStudent size={28} color="#ffffff" />
          </div>
          <h2
            style={{
              margin: "0 0 8px",
              fontSize: "22px",
              fontWeight: 700,
              color: "#0f172a",
              letterSpacing: "-0.02em",
            }}
          >
            Join SMART ZERO Class
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: "14px",
              color: "#64748b",
              lineHeight: 1.5,
            }}
          >
            Enter your 6-digit room code to connect to your live teacher whiteboard.
          </p>
        </div>

        {errorMessage && (
          <div
            data-testid="student-join-error"
            style={{
              padding: "12px 16px",
              borderRadius: "12px",
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#b91c1c",
              fontSize: "13px",
              marginBottom: "20px",
              lineHeight: 1.4,
            }}
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: "20px" }}>
            <label
              htmlFor="room-code-input"
              style={{
                display: "block",
                fontSize: "12px",
                fontWeight: 600,
                color: "#475569",
                marginBottom: "8px",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Room Code
            </label>
            <input
              id="room-code-input"
              data-testid="student-room-code-input"
              type="text"
              value={roomCode}
              onChange={handleCodeChange}
              placeholder="e.g. 784-902"
              maxLength={7}
              disabled={isLoading}
              style={{
                width: "100%",
                padding: "14px 16px",
                fontSize: "22px",
                fontWeight: 700,
                textAlign: "center",
                letterSpacing: "0.15em",
                fontFamily: "monospace",
                color: "#1e293b",
                backgroundColor: "#f8fafc",
                border: "2px solid #e2e8f0",
                borderRadius: "14px",
                outline: "none",
                transition: "border-color 0.2s, box-shadow 0.2s",
                boxSizing: "border-box",
              }}
            />
          </div>

          <div style={{ marginBottom: "28px" }}>
            <label
              htmlFor="student-name-input"
              style={{
                display: "block",
                fontSize: "12px",
                fontWeight: 600,
                color: "#475569",
                marginBottom: "8px",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Your Name
            </label>
            <input
              id="student-name-input"
              data-testid="student-name-input"
              type="text"
              value={studentName}
              onChange={handleNameChange}
              placeholder="Enter your first & last name"
              maxLength={60}
              disabled={isLoading}

              style={{
                width: "100%",
                padding: "12px 16px",
                fontSize: "14px",
                color: "#1e293b",
                backgroundColor: "#f8fafc",
                border: "1.5px solid #e2e8f0",
                borderRadius: "14px",
                outline: "none",
                boxSizing: "border-box",
              }}
            />
          </div>

          <button
            type="submit"
            data-testid="student-join-submit-btn"
            disabled={isLoading || !studentName.trim() || roomCode.replace(/-/g, "").length !== 6}
            style={{
              width: "100%",
              padding: "14px",
              fontSize: "15px",
              fontWeight: 600,
              color: "#ffffff",
              backgroundColor: "#2563eb",
              border: "none",
              borderRadius: "14px",
              cursor: isLoading ? "not-allowed" : "pointer",
              boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
              transition: "transform 0.1s, background-color 0.2s",
              opacity: isLoading || !studentName.trim() || roomCode.replace(/-/g, "").length !== 6 ? 0.6 : 1,
            }}
          >
            {isLoading ? "Connecting to Classroom..." : "Join Classroom"}
          </button>
        </form>

        {onCancel && (
          <div style={{ textAlign: "center", marginTop: "16px" }}>
            <button
              type="button"
              data-testid="student-join-cancel-btn"
              onClick={onCancel}
              style={{
                background: "none",
                border: "none",
                color: "#64748b",
                fontSize: "13px",
                cursor: "pointer",
                padding: "6px 12px",
              }}
            >
              ← Back to Main App
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
