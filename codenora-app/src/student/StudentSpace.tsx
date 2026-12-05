/**
 * SMART ZERO Platform — Student Space Master Coordinator
 * Connects Feature F-25 (Join), Feature F-26 (Activity Workspace),
 * Feature F-27 (Submission), and Feature F-28 (Graded Feedback).
 */

import React, { useState, useEffect, useRef } from "react";
import type {
  StudentProfile,
  StudentSessionState,
  StudentView,
  StudentSpaceProps,
} from "./types";
import type { LessonActivityRecord } from "../platform/api/lessonApi";
import type { SubmissionData } from "../platform/api/submissionApi";
import { StudentJoin } from "./StudentJoin";
import { StudentActivityWorkspace } from "./StudentActivityWorkspace";
import { StudentGradedFeedbackViewer } from "./StudentGradedFeedbackViewer";
import { lessonApi } from "../platform/api/lessonApi";
import { SessionWsClient } from "../components/whiteboard/SessionWsClient";
import type { ClassroomMode } from "../components/whiteboard/types";
import { StudentDashboard } from "./StudentDashboard";

export const StudentSpace: React.FC<StudentSpaceProps> = ({
  initialRoomCode = "",
  initialStudentName = "",
  studentToken,
  apiBaseUrl = "",
  wsBaseUrl,
  ownerDocument,
  ownerWindow,
  onExit,
  className = "",
  initialView,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const resolvedOwnerDoc =
    ownerDocument ||
    containerRef.current?.ownerDocument ||
    (typeof document !== "undefined" ? document : undefined);
  const resolvedOwnerWin =
    ownerWindow ||
    resolvedOwnerDoc?.defaultView ||
    (typeof window !== "undefined" ? window : undefined);

  // Compute code from search params or prop
  const codeFromSearchOrProp = React.useMemo(() => {
    if (initialRoomCode) return initialRoomCode;
    const search = resolvedOwnerWin?.location?.search;
    if (search) {
      const params = new URLSearchParams(search);
      return params.get("code") || params.get("room") || "";
    }
    return "";
  }, [initialRoomCode, resolvedOwnerWin]);

  const [view, setView] = useState<StudentView>(() => {
    if (initialView) return initialView;
    if (codeFromSearchOrProp) return "join";
    return "join";
  });
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [sessionState, setSessionState] = useState<StudentSessionState | null>(
    null,
  );
  const [activeActivity, setActiveActivity] =
    useState<LessonActivityRecord | null>(null);
  const [activeFeedbackSubmission, setActiveFeedbackSubmission] =
    useState<SubmissionData | null>(null);

  const wsClientRef = useRef<SessionWsClient | null>(null);
  const [activeWsClient, setActiveWsClient] = useState<SessionWsClient | null>(null);

  const STORAGE_KEY = "smart_zero_student_session";

  const saveSessionToStorage = (
    savedProfile: StudentProfile,
    savedSessionState: StudentSessionState,
    activity?: LessonActivityRecord | null,
  ) => {
    try {
      if (resolvedOwnerWin?.sessionStorage) {
        resolvedOwnerWin.sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            profile: savedProfile,
            sessionState: savedSessionState,
            activeActivity: activity || null,
          }),
        );
      }
    } catch {
      // ignore storage access errors
    }
  };

  const clearSessionStorage = () => {
    try {
      if (resolvedOwnerWin?.sessionStorage) {
        resolvedOwnerWin.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  };

  // Restore session from sessionStorage or studentToken prop on mount
  useEffect(() => {
    try {
      if (resolvedOwnerWin?.sessionStorage) {
        const raw = resolvedOwnerWin.sessionStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.profile && parsed.sessionState) {
            // If studentToken is specified, ensure it matches
            if (!studentToken || parsed.profile.token === studentToken) {
              setProfile(parsed.profile);
              setSessionState(parsed.sessionState);
              if (parsed.activeActivity) setActiveActivity(parsed.activeActivity);
              setView("workspace");
              return;
            }
          }
        }
      }
      if (studentToken && !profile && initialView !== "dashboard") {
        // Direct token provided without storage when entering workspace
        const tokenProfile: StudentProfile = {
          id: "student_restored",
          name: initialStudentName || "Student",
          isGuest: false,
          token: studentToken,
        };
        const tokenSessionState: StudentSessionState = {
          sessionId: "session_restored",
          roomCode: initialRoomCode || "ROOM",
          title: "Live Classroom",
          classroomMode: "independent",
          isFrozen: false,
        };
        setProfile(tokenProfile);
        setSessionState(tokenSessionState);
        setView("workspace");
      }
    } catch {
      // ignore
    }
  }, [studentToken, resolvedOwnerWin]);

  // Resolved code from prop or search query
  const resolvedInitialCode = codeFromSearchOrProp;

  const getEffectiveWsUrl = () => {
    if (wsBaseUrl) return wsBaseUrl;
    const loc = resolvedOwnerWin?.location;
    if (loc && loc.host) {
      const protocol = loc.protocol === "https:" ? "wss:" : "ws:";
      return `${protocol}//${loc.host}/ws`;
    }
    return "ws://localhost:3000/ws";
  };

  // Reactive SessionWsClient lifecycle: automatically connects on join AND on sessionStorage rehydration!
  useEffect(() => {
    if (!sessionState?.sessionId || !profile?.token) {
      if (wsClientRef.current) {
        wsClientRef.current.disconnect();
        wsClientRef.current = null;
        setActiveWsClient(null);
      }
      return;
    }

    const effectiveWsUrl = getEffectiveWsUrl();
    let client: SessionWsClient | null = null;
    try {
      client = new SessionWsClient({
        wsUrl: effectiveWsUrl,
        token: profile.token,
        sessionId: sessionState.sessionId,
        role: "student",
        userId: profile.id,
        userName: profile.name,
        onModeChange: (mode: ClassroomMode) => {
          setSessionState((prev) => {
            if (!prev) return null;
            const updated = { ...prev, classroomMode: mode };
            saveSessionToStorage(profile, updated, activeActivity);
            return updated;
          });
        },
        onPauseChange: (isPaused: boolean) => {
          setSessionState((prev) => {
            if (!prev) return null;
            const updated = { ...prev, isFrozen: isPaused, isPaused };
            saveSessionToStorage(profile, updated, activeActivity);
            return updated;
          });
        },
        onPermissionsChange: (perms) => {
          setSessionState((prev) => {
            if (!prev) return null;
            const updated = {
              ...prev,
              isFrozen: perms.isLocked || prev.isFrozen,
            };
            saveSessionToStorage(profile, updated, activeActivity);
            return updated;
          });
        },
      });

      client.connect();
      wsClientRef.current = client;
      setActiveWsClient(client);
    } catch {
      // ignore WS connection errors in test / offline environments
    }

    return () => {
      if (client) {
        client.disconnect();
        if (wsClientRef.current === client) {
          wsClientRef.current = null;
        }
        setActiveWsClient(null);
      }
    };
  }, [
    sessionState?.sessionId,
    profile?.token,
    profile?.id,
    profile?.name,
    wsBaseUrl,
    resolvedOwnerWin,
  ]);

  // Handle successful join
  const handleJoined = (
    newSessionState: StudentSessionState,
    newProfile: StudentProfile,
  ) => {
    setProfile(newProfile);
    setSessionState(newSessionState);
    setView("workspace");
    saveSessionToStorage(newProfile, newSessionState);

    // Fetch active activity if specified
    if (newSessionState.activeActivityId) {
      lessonApi
        .getActivity(newSessionState.activeActivityId, apiBaseUrl, newProfile.token)
        .then((act) => {
          setActiveActivity(act);
          saveSessionToStorage(newProfile, newSessionState, act);
        })
        .catch(() => {});
    }
  };

  const handleLeaveClass = () => {
    if (wsClientRef.current) {
      wsClientRef.current.disconnect();
      wsClientRef.current = null;
      setActiveWsClient(null);
    }
    clearSessionStorage();
    setProfile(null);
    setSessionState(null);
    setActiveActivity(null);
    setView("join");
    if (onExit) onExit();
  };

  const handleViewGradedFeedback = (sub: SubmissionData) => {
    setActiveFeedbackSubmission(sub);
    setView("feedback");
  };

  const handleBackToWorkspace = () => {
    setActiveFeedbackSubmission(null);
    setView("workspace");
  };

  // Render Student Dashboard when not in an active live session
  if ((view === "dashboard" || !view) && (!sessionState || !profile)) {
    return (
      <div ref={containerRef} className={className} style={{ height: "100%" }}>
        <StudentDashboard
          onJoinClick={() => setView("join")}
          onOpenWhiteboard={() => onExit?.()}
          onSelectLesson={(lesson) => {
            if (lesson.id) {
              // Open whiteboard with this lesson or join workspace
              onExit?.();
            }
          }}
          apiBaseUrl={apiBaseUrl}
          studentToken={studentToken}
          studentName={initialStudentName || "Student"}
        />
      </div>
    );
  }

  if (view === "join" || !sessionState || !profile) {
    return (
      <div ref={containerRef} className={className} style={{ height: "100%" }}>
        <StudentJoin
          initialCode={resolvedInitialCode}
          initialName={initialStudentName}
          apiBaseUrl={apiBaseUrl}
          onJoined={handleJoined}
          onCancel={() => setView("dashboard")}
          ownerDocument={resolvedOwnerDoc}
          ownerWindow={resolvedOwnerWin}
          className={className}
        />
      </div>
    );
  }

  if (view === "feedback" && activeFeedbackSubmission) {
    return (
      <div ref={containerRef} className={className} style={{ height: "100%" }}>
        <StudentGradedFeedbackViewer
          submission={activeFeedbackSubmission}
          activity={activeActivity}
          onBackToClass={handleBackToWorkspace}
          ownerDocument={resolvedOwnerDoc}
          className={className}
        />
      </div>
    );
  }

  return (
    <div ref={containerRef} className={className} style={{ height: "100%" }}>
      <StudentActivityWorkspace
        sessionState={sessionState}
        profile={profile}
        activity={activeActivity}
        apiBaseUrl={apiBaseUrl}
        wsBaseUrl={wsBaseUrl}
        wsClient={activeWsClient || wsClientRef.current}
        onViewGradedFeedback={handleViewGradedFeedback}
        onLeaveClass={handleLeaveClass}
        ownerDocument={resolvedOwnerDoc}
        ownerWindow={resolvedOwnerWin}
        className={className}
      />
    </div>
  );
};

