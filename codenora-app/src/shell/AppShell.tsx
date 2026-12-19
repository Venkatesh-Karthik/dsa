/**
 * SMART ZERO Platform — Master App Shell & Dual-Experience Router
 * Feature F-20: Unified App Shell & Routing
 * Feature F-29: Dual-Experience Live State Bridge
 */

import React, { useState, useEffect, useRef, useMemo } from "react";
import type { AppExperienceMode, AppUserProfile, AppShellProps } from "./types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { TeacherStudio } from "../teacher/TeacherStudio";
import { StudentSpace } from "../student/StudentSpace";
import { SharedWhiteboardCanvas } from "../components/whiteboard/SharedWhiteboardCanvas";
import { WhiteboardPagesBar } from "../components/whiteboard/WhiteboardPagesBar";
import { NotebookWorkspaceBar } from "../components/whiteboard/NotebookWorkspaceBar";
import { AuthPortal } from "../platform/auth/AuthPortal";
import { SmartZeroProfileDropdown } from "../platform/auth/SmartZeroProfileDropdown";
import { usePlatformAuth } from "../platform/context/PlatformAuthContext";
import { useRouter } from "../platform/router/useRouter";
import { resolveDomOwnership } from "../platform/utils/domOwnership";
import { useGlobalHeadingChoreography } from "../platform/motion/headingChoreography";
import { SZ_LAYERS } from "../platform/constants/layers";
import { SZ_GLASS } from "../platform/constants/liquidGlass";
import {
  type NotebookRecord,
  listNotebooksForOwner,
  listGuestNotebooks,
  getActiveNotebookId,
  getNotebookById,
  setActiveNotebookId,
  createNotebook,
  renameNotebook,
  deleteNotebook,
  syncNotebookPages,
  associateGuestNotebooksWithUser,
  exportNotebookJsonPayload,
} from "../platform/storage/notebookStore";
import { HomePage } from "./HomePage";
import { SmartZeroMark } from "../../components/SmartZeroLogo";
import {
  IconTeacher,
  IconStudent,
  IconWhiteboard,
  IconKey,
} from "../components/icons/PlatformIcons";
import { SmartZeroModal } from "../platform/ui/SmartZeroModal";
import { useDsaMcpBridge } from "../dsa-mcp/useDsaMcpBridge";
import { McpStatusWidget } from "../dsa-mcp/McpStatusWidget";
import {
  DsaComponentPalette,
  DSA_COMPONENT_DRAG_MIME,
  type PaletteDragPayload,
} from "../dsa-mcp/DsaComponentPalette";
import { LearningSessionCard } from "../dsa-mcp/LearningSessionCard";
import { DsaContextualToolbar } from "../dsa-mcp/DsaContextualToolbar";
import { DsaDeveloperInspector } from "../dsa-mcp/DsaDeveloperInspector";
import type { InteractionStyle } from "../../../server/dsa/learningSessionModel";

export const AppShell: React.FC<AppShellProps> = ({
  initialMode,
  initialRoomCode,
  currentUser,
  apiBaseUrl = "",
  wsBaseUrl,
  className = "",
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const profileAnchorRef = useRef<HTMLDivElement>(null);
  const { doc, win } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);
  useGlobalHeadingChoreography(containerRef);

  const auth = usePlatformAuth();
  const router = useRouter();

  // Resolve active user: prop takes precedence if explicitly passed (including null)
  const effectiveUser: AppUserProfile | null = useMemo(() => {
    if (currentUser !== undefined) {
      return currentUser;
    }
    if (auth?.user) {
      return {
        id: auth.user.id,
        name: auth.user.name,
        email: auth.user.email,
        role: auth.user.role,
        token: auth.token || undefined,
        isGuest: auth.user.isGuest,
      };
    }
    return null;
  }, [currentUser, auth?.user, auth?.token]);

  // Direct join code detection from path (/join/:code) or query (?code=... or ?room=...)
  const directJoinCodeFromUrl = useMemo(() => {
    const currentPath = router?.pathname || win?.location?.pathname || "";
    const joinMatch = currentPath.match(/^\/join\/([^/?#]+)/i);
    if (joinMatch) {
      const raw = joinMatch[1].toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
      return raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3, 6)}` : raw;
    }

    const currentSearch = router?.search || win?.location?.search || "";
    if (currentSearch) {
      const params = new URLSearchParams(currentSearch);
      const code = params.get("code") || params.get("room");
      if (code) {
        const raw = code.toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
        return raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3, 6)}` : raw;
      }
    }
    return "";
  }, [router?.pathname, router?.search, win]);

  // Mode state: sync with path, prop, query, or user role
  const [mode, setMode] = useState<AppExperienceMode>(() => {
    if (initialMode) return initialMode;

    const currentPath = router?.pathname || win?.location?.pathname || "";
    if (currentPath.startsWith("/join/")) return "student";
    if (currentPath.startsWith("/teacher")) return "teacher";
    if (currentPath.startsWith("/student")) return "student";
    if (currentPath === "/classroom" || currentPath === "/library") return "home";
    if (currentPath === "/whiteboard") return "whiteboard";

    const currentSearch = router?.search || win?.location?.search || "";
    if (currentSearch) {
      const params = new URLSearchParams(currentSearch);
      const urlMode = params.get("mode") as AppExperienceMode;
      if (urlMode === "home" || urlMode === "teacher" || urlMode === "student" || urlMode === "whiteboard") {
        return urlMode;
      }
      if (params.get("code") || params.get("room")) {
        return "student";
      }
      if (params.get("notebook")) {
        return "whiteboard";
      }
    }

    if (currentUser?.role === "student") return "student";
    if (currentUser?.role === "teacher" || currentUser?.role === "admin") return "teacher";
    return "whiteboard";
  });

  const [roomCodeToJoin, setRoomCodeToJoin] = useState<string>(() => {
    if (initialRoomCode) return initialRoomCode;
    return directJoinCodeFromUrl || "";
  });

  const [isQuickJoinOpen, setIsQuickJoinOpen] = useState<boolean>(false);
  const [quickJoinInput, setQuickJoinInput] = useState<string>("");
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState<boolean>(false);
  const [isMcpModalOpen, setIsMcpModalOpen] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);
  const [isDevInspectorOpen, setIsDevInspectorOpen] = useState<boolean>(false);
  const [authModalRole, setAuthModalRole] = useState<"teacher" | "student" | "personal" | undefined>(undefined);
  const [standaloneApi, setStandaloneApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [guestAssociationBannerDismissed, setGuestAssociationBannerDismissed] = useState<boolean>(false);
  const [notebooksVersion, setNotebooksVersion] = useState<number>(0);

  // Active multi-notebook state (auto-creates Notebook 1 when entering whiteboard directly)
  const [activeNotebook, setActiveNotebook] = useState<NotebookRecord | null>(() => {
    const activeId = getActiveNotebookId(win);
    if (activeId) {
      const existing = getNotebookById(activeId, win);
      if (existing) return existing;
    }
    const list = listNotebooksForOwner(effectiveUser?.id, win);
    if (list[0]) {
      setActiveNotebookId(list[0].id, win);
      return list[0];
    }
    if (mode === "whiteboard") {
      return createNotebook({ ownerId: effectiveUser?.id }, win);
    }
    return null;
  });

  const recentNotebooks = useMemo(
    () => listNotebooksForOwner(effectiveUser?.id, win),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveUser?.id, win, activeNotebook?.id, activeNotebook?.updatedAt, notebooksVersion],
  );

  const pendingGuestNotebooksCount = useMemo(() => {
    if (!effectiveUser?.id || effectiveUser.isGuest) return 0;
    return listGuestNotebooks(win).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveUser?.id, effectiveUser?.isGuest, win, activeNotebook?.updatedAt, notebooksVersion]);

  // Keep roomCodeToJoin updated if URL route changes
  useEffect(() => {
    if (directJoinCodeFromUrl && !roomCodeToJoin) {
      setRoomCodeToJoin(directJoinCodeFromUrl);
      setMode("student");
    }
  }, [directJoinCodeFromUrl, roomCodeToJoin]);

  // Listen to router pathname and search changes
  useEffect(() => {
    const p = router?.pathname || "";
    if (p.startsWith("/join/")) {
      setMode("student");
    } else if (p.startsWith("/teacher")) {
      setMode("teacher");
    } else if (p.startsWith("/student")) {
      setMode("student");
    } else if (p === "/classroom" || p === "/library") {
      setMode("home");
    } else if (p === "/whiteboard") {
      setMode("whiteboard");
    } else if (p === "/" || p === "") {
      const currentSearch = router?.search || win?.location?.search || "";
      if (currentSearch) {
        const params = new URLSearchParams(currentSearch);
        const urlMode = params.get("mode") as AppExperienceMode;
        if (urlMode === "home" || urlMode === "teacher" || urlMode === "student" || urlMode === "whiteboard") {
          setMode(urlMode);
          return;
        }
        if (params.get("code") || params.get("room")) {
          setMode("student");
          return;
        }
        if (params.get("notebook")) {
          const nbId = params.get("notebook");
          if (nbId) {
            const found = getNotebookById(nbId, win);
            if (found) setActiveNotebook(found);
          }
          setMode("whiteboard");
          return;
        }
      }
      if (initialMode) {
        setMode(initialMode);
        return;
      }
      if (currentUser?.role === "student") {
        setMode("student");
        return;
      }
      setMode("whiteboard");
    }
  }, [router?.pathname, router?.search, initialMode, win, currentUser?.role]);

  // Update browser URL query without full reloading for backward compatibility
  useEffect(() => {
    if (win && win.location && win.history?.replaceState) {
      try {
        const url = new URL(win.location.href);
        if (
          !url.pathname.startsWith("/join/") &&
          !url.pathname.startsWith("/teacher") &&
          !url.pathname.startsWith("/student") &&
          url.pathname !== "/classroom" &&
          url.pathname !== "/library" &&
          url.pathname !== "/whiteboard" &&
          mode !== "whiteboard"
        ) {
          url.searchParams.set("mode", mode);
          win.history.replaceState({}, "", url.toString());
        }
      } catch {}
    }
  }, [mode, win]);

  const handleSwitchMode = (newMode: AppExperienceMode) => {
    setMode(newMode);
    if (router?.navigate) {
      if (newMode === "home") router.navigate("/classroom");
      else if (newMode === "teacher") router.navigate("/teacher");
      else if (newMode === "student") router.navigate("/student");
      else if (newMode === "whiteboard") router.navigate("/");
    }
  };

  const handleCreateNotebookAndOpen = () => {
    const created = createNotebook(
      {
        ownerId: effectiveUser?.id,
      },
      win,
    );
    setActiveNotebook(created);
    setNotebooksVersion((v) => v + 1);
    handleSwitchMode("whiteboard");
  };

  const handleResumeNotebook = (notebookId: string) => {
    const found = getNotebookById(notebookId, win);
    if (found) {
      setActiveNotebookId(found.id, win);
      setActiveNotebook(found);
    }
    handleSwitchMode("whiteboard");
  };

  const handleRenameHomeNotebook = (notebookId: string, newTitle: string) => {
    const updated = renameNotebook(notebookId, newTitle, win);
    if (updated && activeNotebook?.id === notebookId) {
      setActiveNotebook(updated);
    }
    setNotebooksVersion((v) => v + 1);
  };

  const handleDeleteHomeNotebook = (notebookId: string) => {
    const remaining = deleteNotebook(notebookId, win);
    if (activeNotebook?.id === notebookId) {
      setActiveNotebook(remaining[0] || null);
    }
    setNotebooksVersion((v) => v + 1);
  };

  const handleDownloadHomeNotebook = (nb: NotebookRecord) => {
    if (!doc) return;
    const json = exportNotebookJsonPayload(nb);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = doc.createElement("a");
    a.href = url;
    a.download = `${nb.title.replace(/[^a-z0-9-_]+/gi, "_") || "notebook"}.excalidraw`;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleShareHomeNotebook = async (nb: NotebookRecord): Promise<string | null> => {
    const shareUrl = win?.location
      ? `${win.location.origin}/whiteboard?notebook=${encodeURIComponent(nb.id)}`
      : `/whiteboard?notebook=${encodeURIComponent(nb.id)}`;
    try {
      if (win?.navigator?.clipboard?.writeText) {
        await win.navigator.clipboard.writeText(shareUrl);
        return shareUrl;
      }
    } catch {}
    handleDownloadHomeNotebook(nb);
    return null;
  };

  const activeNotebookRef = useRef<NotebookRecord | null>(activeNotebook);
  useEffect(() => {
    activeNotebookRef.current = activeNotebook;
  }, [activeNotebook]);

  // Ensure an active notebook exists whenever entering whiteboard directly
  useEffect(() => {
    if (mode === "whiteboard" && !activeNotebookRef.current) {
      const created = createNotebook({ ownerId: effectiveUser?.id }, win);
      activeNotebookRef.current = created;
      setActiveNotebook(created);
      setNotebooksVersion((v) => v + 1);
    }
  }, [mode, effectiveUser?.id, win]);

  const initialNotebookElements = useMemo(() => {
    if (!activeNotebook) return [];
    const page =
      activeNotebook.pages.find((p) => p.id === activeNotebook.activePageId) ||
      activeNotebook.pages[0];
    return page?.elements || [];
    // Only recompute when switching to a different notebook
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNotebook?.id]);

  const activePageId =
    activeNotebook?.activePageId || activeNotebook?.pages?.[0]?.id || "page-1";

  const dsaMcpStatus = useDsaMcpBridge({
    excalidrawAPI: standaloneApi,
    notebookId: activeNotebook?.id || "default",
    notebookTitle: activeNotebook?.title || "DSA Notebook",
    pageId: activePageId,
    ownerWindow: win,
    enabled: mode === "whiteboard",
  });

  // Global DSA Undo / Redo shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y)
  useEffect(() => {
    if (mode !== "whiteboard" || !win) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey && dsaMcpStatus.canUndo) {
        e.preventDefault();
        dsaMcpStatus.undoDsa();
      } else if (
        ((key === "z" && e.shiftKey) || key === "y") &&
        dsaMcpStatus.canRedo
      ) {
        e.preventDefault();
        dsaMcpStatus.redoDsa();
      }
    };
    win.addEventListener("keydown", handleKeyDown);
    return () => win.removeEventListener("keydown", handleKeyDown);
  }, [
    mode,
    win,
    dsaMcpStatus.canUndo,
    dsaMcpStatus.canRedo,
    dsaMcpStatus.undoDsa,
    dsaMcpStatus.redoDsa,
  ]);

  const activePageRecord = useMemo(() => {
    if (!activeNotebook) return undefined;
    return (
      activeNotebook.pages.find((p) => p.id === activePageId) ||
      activeNotebook.pages[0]
    );
  }, [activeNotebook, activePageId]);

  const hasCanvasContent = useMemo(() => {
    const pageHasElements = Boolean(
      activePageRecord?.elements?.some((e: any) => !e?.isDeleted),
    );
    const dsa = dsaMcpStatus.dsaState;
    const dsaHasContent = Boolean(
      dsa &&
        (Object.keys(dsa.structures).length > 0 ||
          Object.keys(dsa.pointers).length > 0 ||
          Object.keys(dsa.variables).length > 0 ||
          dsa.userAnnotations.length > 0),
    );
    return pageHasElements || dsaHasContent;
  }, [activePageRecord, dsaMcpStatus.dsaState]);

  const handleNotebookPagesChange = React.useCallback(
    (pages: any[], activePageId: string) => {
      const current = activeNotebookRef.current;
      if (!current) return;
      activeNotebookRef.current = { ...current, pages, activePageId };
      syncNotebookPages(current.id, pages, activePageId, win);
    },
    [win],
  );

  const handleWhiteboardSceneChange = React.useCallback(
    (elements: readonly any[]) => {
      const current = activeNotebookRef.current;
      if (!current) return;
      const targetPageId = current.activePageId || current.pages[0]?.id;
      const updatedPages = current.pages.map((p) =>
        p.id === targetPageId
          ? { ...p, elements, updatedAt: Date.now() }
          : p,
      );
      activeNotebookRef.current = {
        ...current,
        pages: updatedPages,
        updatedAt: Date.now(),
      };
      syncNotebookPages(current.id, updatedPages, targetPageId, win);
      try {
        win?.localStorage?.setItem(
          `smart_zero_whiteboard_pages_${current.id}`,
          JSON.stringify(updatedPages),
        );
      } catch {}
    },
    [win],
  );

  const handleQuickJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickJoinInput.toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
    if (raw) {
      const normalized = raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3, 6)}` : raw;
      setRoomCodeToJoin(normalized);
      setMode("student");
      setIsQuickJoinOpen(false);
      setQuickJoinInput("");
      if (router?.navigate) {
        router.navigate(`/join/${normalized}`);
      }
    }
  };

  // Check if role guard should prevent rendering teacher studio
  const isTeacherRoute = (router?.pathname || "").startsWith("/teacher") || mode === "teacher";
  const isUnauthorizedTeacher =
    isTeacherRoute && (!effectiveUser || (effectiveUser.role !== "teacher" && effectiveUser.role !== "admin"));

  return (
    <div
      ref={containerRef}
      className={`smart-zero-app-shell ${className}`}
      data-testid="smart-zero-app-shell"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: SZ_GLASS.stageBg,
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      {/* Header: Floating Liquid Glass pills on Homepage (zero strip); full bar inside workspaces */}
      <header
        data-testid="app-shell-navbar"
        className={mode === "home" ? undefined : "sz-glass-primary"}
        style={
          mode === "home"
            ? {
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                minHeight: "64px",
                width: "100%",
                maxWidth: "1280px",
                margin: "0 auto",
                padding: "16px clamp(20px, 4vw, 48px) 8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                boxSizing: "border-box",
                zIndex: SZ_LAYERS.NAVIGATION,
                background: "transparent",
                pointerEvents: "none",
              }
            : {
                minHeight: "44px",
                height: "44px",
                width: "100%",
                maxWidth: "100%",
                margin: 0,
                padding: "0 14px",
                display: "flex",
                flexWrap: "nowrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                boxSizing: "border-box",
                position: "relative",
                zIndex: SZ_LAYERS.NAVIGATION,
                borderRadius: 0,
                borderTop: "none",
                borderLeft: "none",
                borderRight: "none",
                borderBottom: "1px solid #e4e4e7",
                background: "rgba(255, 255, 255, 0.94)",
                boxShadow: "none",
                flexShrink: 0,
              }
        }
      >
        {/* Left: Compact Brand + Document Workspace Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, pointerEvents: "auto" }}>
          <button
            type="button"
            data-testid="app-shell-brand-btn"
            onClick={() => handleSwitchMode("whiteboard")}
            className={mode === "home" ? "sz-home-glass-pill" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: mode === "home" ? undefined : "transparent",
              border: mode === "home" ? undefined : "none",
              padding: mode === "home" ? "6px 14px 6px 8px" : 0,
              borderRadius: mode === "home" ? "9999px" : undefined,
              cursor: "pointer",
              textAlign: "left",
              pointerEvents: "auto",
              flexShrink: 0,
            }}
          >
            <SmartZeroMark size={mode === "home" ? 30 : 22} />
            <span
              style={{
                fontSize: mode === "home" ? "15px" : "13.5px",
                fontWeight: mode === "home" ? 800 : 600,
                color: "#18181b",
                letterSpacing: "-0.02em",
                lineHeight: 1.1,
                whiteSpace: "nowrap",
              }}
            >
              DSA Notebook
            </span>
          </button>

          {mode === "whiteboard" && activeNotebook && (
            <>
              <span aria-hidden="true" style={{ color: "#d4d4d8", fontSize: "14px" }}>
                /
              </span>
              <NotebookWorkspaceBar
                variant="topbar"
                excalidrawAPI={standaloneApi}
                activeNotebook={activeNotebook}
                onSelectNotebook={(nb) => {
                  setActiveNotebookId(nb.id, win);
                  setActiveNotebook(nb);
                  setNotebooksVersion((v) => v + 1);
                }}
                userId={effectiveUser?.id}
                userToken={effectiveUser?.token}
                apiBaseUrl={apiBaseUrl}
                saveStatus={dsaMcpStatus.saveStatus}
                isDevInspectorOpen={isDevInspectorOpen}
                onToggleDevInspector={() => setIsDevInspectorOpen((v) => !v)}
                ownerDocument={doc}
                ownerWindow={win}
              />
            </>
          )}
        </div>

        {/* Center Navigation / Interaction Style */}
        {mode !== "home" && (
          <nav
            data-testid="experience-mode-nav"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              pointerEvents: "auto",
            }}
          >
            {mode === "whiteboard" ? (
              <div
                data-testid="interaction-mode-switcher"
                role="group"
                aria-label="Workspace interaction style"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "2px",
                  borderRadius: "8px",
                  background: "#f4f4f5",
                  border: "1px solid #e4e4e7",
                  gap: "2px",
                  flexShrink: 0,
                }}
              >
                {(
                  [
                    { id: "teach", label: "Teach" },
                    { id: "practice", label: "Practice" },
                    { id: "collaborate", label: "Collaborate" },
                  ] as Array<{ id: InteractionStyle; label: string }>
                ).map((item) => {
                  const active = dsaMcpStatus.interactionMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`interaction-mode-${item.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        dsaMcpStatus.setInteractionMode(item.id);
                        if (item.id === "practice") {
                          setIsPaletteOpen(true);
                        }
                      }}
                      style={{
                        padding: "3px 10px",
                        fontSize: "11.5px",
                        fontWeight: active ? 600 : 500,
                        borderRadius: "6px",
                        border: "none",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        backgroundColor: active ? "#ffffff" : "transparent",
                        color: active ? "#18181b" : "#71717a",
                        boxShadow: active
                          ? "0 1px 2px rgba(9, 9, 11, 0.06)"
                          : "none",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <button
              type="button"
              data-testid="switch-mode-home-btn"
              onClick={() => handleSwitchMode("home")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 8px",
                fontSize: "12px",
                fontWeight: 500,
                borderRadius: "6px",
                border: "none",
                cursor: "pointer",
                backgroundColor: "transparent",
                color: "#71717a",
                whiteSpace: "nowrap",
              }}
            >
              <span>Notebooks</span>
            </button>

            {(mode !== "whiteboard" ||
              effectiveUser?.role === "teacher" ||
              effectiveUser?.role === "admin" ||
              effectiveUser?.role === "student") && (
              <button
                type="button"
                data-testid="switch-mode-whiteboard-btn"
                onClick={() => handleSwitchMode("whiteboard")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  fontSize: "12px",
                  fontWeight: mode === "whiteboard" ? 600 : 500,
                  borderRadius: "6px",
                  border: "none",
                  cursor: "pointer",
                  backgroundColor: mode === "whiteboard" ? "#f4f4f5" : "transparent",
                  color: mode === "whiteboard" ? "#18181b" : "#71717a",
                }}
              >
                <IconWhiteboard size={14} color={mode === "whiteboard" ? "#2563eb" : "#71717a"} />
                <span>Whiteboard</span>
              </button>
            )}

            {(effectiveUser?.role === "teacher" || effectiveUser?.role === "admin") && (
              <button
                type="button"
                data-testid="switch-mode-teacher-btn"
                onClick={() => handleSwitchMode("teacher")}
                className={mode === "teacher" ? "sz-glass-control" : undefined}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "9999px",
                  border: "none",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  backgroundColor: mode === "teacher" ? "rgba(255, 255, 255, 0.86)" : "transparent",
                  color: mode === "teacher" ? "#2563eb" : "#64748b",
                  boxShadow: mode === "teacher" ? "0 2px 6px rgba(15, 23, 42, 0.08)" : "none",
                }}
              >
                <IconTeacher size={14} color={mode === "teacher" ? "#2563eb" : "#64748b"} />
                <span>Teacher Studio</span>
              </button>
            )}

            {effectiveUser?.role === "student" && (
              <button
                type="button"
                data-testid="switch-mode-student-btn"
                onClick={() => handleSwitchMode("student")}
                className={mode === "student" ? "sz-glass-control" : undefined}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "9999px",
                  border: "none",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  backgroundColor: mode === "student" ? "rgba(255, 255, 255, 0.86)" : "transparent",
                  color: mode === "student" ? "#2563eb" : "#64748b",
                  boxShadow: mode === "student" ? "0 2px 6px rgba(15, 23, 42, 0.08)" : "none",
                }}
              >
                <IconStudent size={14} color={mode === "student" ? "#2563eb" : "#64748b"} />
                <span>Student Space</span>
              </button>
            )}
          </nav>
        )}

        {/* Right: Compact AI Status & Account */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", pointerEvents: "auto", flexShrink: 0 }}>
          {mode === "whiteboard" && (
            <McpStatusWidget
              status={dsaMcpStatus}
              notebookTitle={activeNotebook?.title}
              isOpen={isMcpModalOpen}
              onOpenChange={setIsMcpModalOpen}
              onOpenDevInspector={() => setIsDevInspectorOpen(true)}
              ownerDocument={doc}
              ownerWindow={win}
            />
          )}

          {(mode === "teacher" || mode === "student") && (
            <button
              type="button"
              data-testid="quick-join-class-btn"
              onClick={() => setIsQuickJoinOpen(true)}
              className="sz-glass-control"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                fontSize: "12px",
                fontWeight: 600,
                color: SZ_GLASS.accent,
                background: "var(--sz-glass-bg-interactive-active)",
                borderColor: "var(--sz-accent-border)",
                borderRadius: "20px",
                cursor: "pointer",
              }}
            >
              <IconKey size={13} color="#2563eb" />
              <span>Join Class</span>
            </button>
          )}

          <div ref={profileAnchorRef} style={{ position: "relative" }}>
            {effectiveUser ? (
              <button
                type="button"
                data-testid="app-shell-user-badge"
                aria-haspopup="menu"
                aria-expanded={isProfileOpen}
                aria-label={`Account menu (${effectiveUser.name})`}
                onClick={() => setIsProfileOpen((prev) => !prev)}
                className="sz-glass-control"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: mode === "home" ? "6px" : "8px",
                  padding: mode === "home" ? "4px 8px 4px 4px" : "4px 10px",
                  borderRadius: "9999px",
                  cursor: "pointer",
                  userSelect: "none",
                }}
                title={`${effectiveUser.name} (${effectiveUser.role}) — Account Menu`}
              >
                <div
                  style={{
                    width: mode === "home" ? "28px" : "22px",
                    height: mode === "home" ? "28px" : "22px",
                    borderRadius: "50%",
                    background: "linear-gradient(145deg, #3b82f6, #1d4ed8)",
                    color: "#ffffff",
                    fontSize: mode === "home" ? "12px" : "11px",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "inset 0 1px 1px rgba(255, 255, 255, 0.45)",
                  }}
                >
                  {(effectiveUser.name || "U").charAt(0).toUpperCase()}
                </div>
                {mode !== "home" && (
                  <>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: SZ_GLASS.textPrimary }}>
                      {effectiveUser.name}
                    </span>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        color: SZ_GLASS.textMuted,
                        backgroundColor: "rgba(148, 163, 184, 0.16)",
                        padding: "2px 6px",
                        borderRadius: "6px",
                      }}
                    >
                      {effectiveUser.role}
                    </span>
                  </>
                )}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: SZ_GLASS.textMuted }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                data-testid="app-shell-signin-btn"
                aria-haspopup="menu"
                aria-expanded={isProfileOpen}
                aria-label="Account menu"
                onClick={() => setIsProfileOpen((prev) => !prev)}
                className="sz-glass-control"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 8px 4px 4px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: SZ_GLASS.textPrimary,
                  borderRadius: "9999px",
                  cursor: "pointer",
                }}
                title="Account & Sign In"
              >
                <div
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    background: "rgba(148, 163, 184, 0.18)",
                    color: "#475569",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                {mode !== "home" && <span>Account</span>}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: SZ_GLASS.textMuted }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            )}

            <SmartZeroProfileDropdown
              user={effectiveUser}
              isOpen={isProfileOpen}
              anchorEl={profileAnchorRef.current}
              onClose={() => setIsProfileOpen(false)}
              onLogout={async () => {
                await auth?.logout();
                setIsProfileOpen(false);
                handleSwitchMode("home");
              }}
              onSignIn={() => {
                setAuthModalRole(undefined);
                setIsAuthModalOpen(true);
              }}
              onAbout={() => {
                setIsAboutModalOpen(true);
              }}
              onSwitchRole={(targetRole) => {
                auth?.setActiveRole(targetRole);
                handleSwitchMode(targetRole);
              }}
              onSwitchAccount={() => {
                setIsAuthModalOpen(true);
              }}
              ownerDocument={doc}
              ownerWindow={win}
            />
          </div>
        </div>
      </header>

      {/* Main Experience Stage */}
      <main
        data-testid="app-shell-main-stage"
        style={{ flex: 1, position: "relative", overflow: "hidden", display: "flex", flexDirection: "column" }}
      >
        {pendingGuestNotebooksCount > 0 && !guestAssociationBannerDismissed && effectiveUser && !effectiveUser.isGuest && (
          <div
            data-testid="guest-notebook-association-banner"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginTop: mode === "home" ? "64px" : 0,
              padding: "8px 20px",
              backgroundColor: "#eff6ff",
              borderBottom: "1px solid #bfdbfe",
              fontSize: "12.5px",
              color: "#1e3a8a",
              flexShrink: 0,
            }}
          >
            <span>
              You have {pendingGuestNotebooksCount} local guest notebook
              {pendingGuestNotebooksCount > 1 ? "s" : ""} on this device. Associate them with your account?
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                type="button"
                data-testid="associate-guest-banner-btn"
                onClick={() => {
                  associateGuestNotebooksWithUser(
                    effectiveUser.id,
                    effectiveUser.token,
                    apiBaseUrl,
                    win,
                  );
                  setGuestAssociationBannerDismissed(true);
                  setActiveNotebook((prev) =>
                    prev
                      ? {
                          ...prev,
                          ownerType: "user",
                          ownerId: effectiveUser.id,
                        }
                      : null,
                  );
                  setNotebooksVersion((v) => v + 1);
                }}
                style={{
                  padding: "4px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#ffffff",
                  backgroundColor: "#2563eb",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Save to Account
              </button>
              <button
                type="button"
                onClick={() => setGuestAssociationBannerDismissed(true)}
                style={{
                  padding: "4px 8px",
                  fontSize: "12px",
                  fontWeight: 500,
                  color: "#64748b",
                  backgroundColor: "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          {mode === "home" ? (
            <HomePage
              notebooks={recentNotebooks}
              onCreateNotebook={handleCreateNotebookAndOpen}
              onOpenNotebook={handleResumeNotebook}
              onRenameNotebook={handleRenameHomeNotebook}
              onDeleteNotebook={handleDeleteHomeNotebook}
              onShareNotebook={handleShareHomeNotebook}
              onDownloadNotebook={handleDownloadHomeNotebook}
              onEnterTeacher={() => {
                if (effectiveUser?.role === "teacher" || effectiveUser?.role === "admin") {
                  handleSwitchMode("teacher");
                } else {
                  setAuthModalRole("teacher");
                  setIsAuthModalOpen(true);
                }
              }}
              onEnterStudent={() => {
                if (effectiveUser?.role === "student") {
                  handleSwitchMode("student");
                } else {
                  setAuthModalRole("student");
                  setIsAuthModalOpen(true);
                }
              }}
              onEnterPersonal={() => {
                if (effectiveUser?.role === "personal") {
                  handleSwitchMode("home");
                } else {
                  setAuthModalRole("personal");
                  setIsAuthModalOpen(true);
                }
              }}
              onExploreClassroom={() => {
                if (effectiveUser?.role === "teacher" || effectiveUser?.role === "admin") {
                  handleSwitchMode("teacher");
                } else {
                  handleSwitchMode("student");
                }
              }}
              onOpenSignIn={() => {
                setAuthModalRole(undefined);
                setIsAuthModalOpen(true);
              }}
              onAbout={() => setIsAboutModalOpen(true)}
              userName={effectiveUser?.name}
              userRole={effectiveUser?.role || null}
              userToken={effectiveUser?.token || null}
            />
          ) : isUnauthorizedTeacher ? (
            effectiveUser?.role === "student" || effectiveUser?.role === "personal" ? (
              <div
                data-testid="teacher-role-restricted"
                style={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "12px",
                  padding: "24px",
                  textAlign: "center",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0f172a" }}>
                  Teacher Studio Access Restricted
                </h2>
                <p style={{ margin: 0, fontSize: "13.5px", color: "#64748b", maxWidth: "420px" }}>
                  {effectiveUser.role === "student"
                    ? "You are currently signed in with a student account. Switch to Student Space or sign in with a teacher account."
                    : "You are currently signed in with a personal account. Return to your Notebook Library or sign in with a teacher account."}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleSwitchMode(effectiveUser.role === "student" ? "student" : "home")
                  }
                  style={{
                    padding: "10px 18px",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#ffffff",
                    backgroundColor: "#2563eb",
                    border: "none",
                    borderRadius: "10px",
                    cursor: "pointer",
                  }}
                >
                  {effectiveUser.role === "student" ? "Go to Student Space" : "Go to Notebook Library"}
                </button>
              </div>
            ) : (
              <AuthPortal
                initialTab="login"
                portalRole="teacher"
                onSuccess={() => setMode("teacher")}
                ownerDocument={doc}
                ownerWindow={win}
              />
            )
          ) : (
            <>
              {mode === "teacher" && (
                <TeacherStudio
                  token={effectiveUser?.token}
                  teacherId={effectiveUser?.id}
                  teacherName={effectiveUser?.name}
                  apiBaseUrl={apiBaseUrl}
                  wsBaseUrl={wsBaseUrl}
                />
              )}

              {mode === "student" && (
                !effectiveUser && !roomCodeToJoin ? (
                  <AuthPortal
                    initialTab="login"
                    portalRole="student"
                    onSuccess={() => setMode("student")}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />
                ) : (
                  <StudentSpace
                    initialRoomCode={roomCodeToJoin}
                    initialView={roomCodeToJoin ? "join" : "dashboard"}
                    initialStudentName={effectiveUser?.name}
                    studentToken={effectiveUser?.token}
                    apiBaseUrl={apiBaseUrl}
                    wsBaseUrl={wsBaseUrl}
                    onExit={() => handleSwitchMode("whiteboard")}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />
                )
              )}

              {mode === "whiteboard" && activeNotebook && (
                <div
                  data-testid="dsa-canvas-dropzone"
                  style={{ width: "100%", height: "100%", position: "relative" }}
                  onDragOver={(e) => {
                    if (
                      e.dataTransfer?.types &&
                      Array.from(e.dataTransfer.types).includes(
                        DSA_COMPONENT_DRAG_MIME,
                      )
                    ) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                    }
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer?.getData(DSA_COMPONENT_DRAG_MIME);
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      const payload = JSON.parse(raw) as PaletteDragPayload;
                      dsaMcpStatus.executeDsaAction(
                        payload.toolName,
                        payload.args,
                        { clientX: e.clientX, clientY: e.clientY },
                      );
                    } catch {
                      // Ignore invalid drag payload
                    }
                  }}
                >
                  <SharedWhiteboardCanvas
                    key={activeNotebook.id}
                    role="teacher"
                    mode="lecture"
                    initialElements={initialNotebookElements}
                    onSceneChange={handleWhiteboardSceneChange}
                    onExcalidrawAPI={(api) => setStandaloneApi(api)}
                  />

                  <DsaComponentPalette
                    isOpen={isPaletteOpen}
                    onToggleOpen={setIsPaletteOpen}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                  />

                  <DsaContextualToolbar
                    dsaState={dsaMcpStatus.dsaState}
                    canUndo={dsaMcpStatus.canUndo}
                    canRedo={dsaMcpStatus.canRedo}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    onUndo={dsaMcpStatus.undoDsa}
                    onRedo={dsaMcpStatus.redoDsa}
                    ownerDocument={doc}
                  />

                  <DsaDeveloperInspector
                    isOpen={isDevInspectorOpen}
                    onClose={() => setIsDevInspectorOpen(false)}
                    status={dsaMcpStatus}
                  />

                  {/* Whiteboard Pages Manager (Bottom-Left Drawer, clear of Excalidraw Zoom Bar) */}
                  <WhiteboardPagesBar
                    excalidrawAPI={standaloneApi}
                    lessonId={activeNotebook.id}
                    role={effectiveUser?.role === "student" ? "student" : "teacher"}
                    canEditPages={true}
                    onPagesChange={handleNotebookPagesChange}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  {dsaMcpStatus.interactionMode !== "practice" && (
                    <LearningSessionCard
                      session={dsaMcpStatus.learningSession}
                      replayFlashVersion={dsaMcpStatus.replayFlashVersion}
                      ownerWindow={win}
                      onNavigate={dsaMcpStatus.navigateLearning}
                    />
                  )}

                  {/* Minimalist Non-blocking Empty-State Prompt */}
                  {!hasCanvasContent &&
                    !(dsaMcpStatus.interactionMode !== "practice" && dsaMcpStatus.learningSession) && (
                    <div
                      data-testid="dsa-empty-state"
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                        zIndex: SZ_LAYERS.FLOATING_CONTROLS - 1,
                        padding: "24px",
                      }}
                    >
                      <div
                        style={{
                          maxWidth: "380px",
                          padding: "18px 22px",
                          borderRadius: "12px",
                          border: "1px solid #e4e4e7",
                          background: "rgba(255, 255, 255, 0.94)",
                          textAlign: "center",
                          pointerEvents: "auto",
                          boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04), 0 8px 24px rgba(9, 9, 11, 0.06)",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "14px",
                            fontWeight: 600,
                            color: "#18181b",
                            marginBottom: "6px",
                          }}
                        >
                          Start with a data structure or connect AI
                        </div>
                        <p
                          style={{
                            margin: "0 0 14px",
                            fontSize: "12.5px",
                            lineHeight: 1.48,
                            color: "#71717a",
                          }}
                        >
                          Add arrays, pointers, and variables to sketch, or connect an AI tutor to walk through steps live.
                        </p>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            justifyContent: "center",
                            gap: "8px",
                          }}
                        >
                          <button
                            type="button"
                            data-testid="empty-state-open-palette-btn"
                            onClick={() => setIsPaletteOpen(true)}
                            style={{
                              padding: "7px 14px",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "#ffffff",
                              backgroundColor: "#2563eb",
                              border: "none",
                              borderRadius: "8px",
                              cursor: "pointer",
                            }}
                          >
                            Add component
                          </button>
                          <button
                            type="button"
                            data-testid="empty-state-connect-mcp-btn"
                            onClick={() => setIsMcpModalOpen(true)}
                            style={{
                              padding: "7px 14px",
                              fontSize: "12px",
                              fontWeight: 500,
                              color: "#18181b",
                              backgroundColor: "#ffffff",
                              border: "1px solid #e4e4e7",
                              borderRadius: "8px",
                              cursor: "pointer",
                            }}
                          >
                            Connect AI
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Quick Join Modal (Shared Portal Modal) */}
      <SmartZeroModal
        isOpen={isQuickJoinOpen}
        onClose={() => setIsQuickJoinOpen(false)}
        title="Join Classroom"
        subtitle="Enter the 6-character room code from your teacher:"
        maxWidth={400}
        testId="quick-join-modal-overlay"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <>
            <button
              type="button"
              data-testid="quick-join-cancel-btn"
              onClick={() => setIsQuickJoinOpen(false)}
              style={{
                padding: "8px 14px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#64748b",
                backgroundColor: "transparent",
                border: "none",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="quick-join-submit-btn"
              disabled={!quickJoinInput.trim()}
              onClick={handleQuickJoinSubmit as any}
              style={{
                padding: "8px 18px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "8px",
                cursor: !quickJoinInput.trim() ? "not-allowed" : "pointer",
                opacity: !quickJoinInput.trim() ? 0.6 : 1,
                boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
              }}
            >
              Join
            </button>
          </>
        }
      >
        <form onSubmit={handleQuickJoinSubmit}>
          <input
            data-testid="quick-join-input"
            type="text"
            value={quickJoinInput}
            onChange={(e) => setQuickJoinInput(e.target.value.toUpperCase())}
            placeholder="XXX-XXX"
            maxLength={7}
            autoFocus
            className="sz-glass-input"
            style={{
              width: "100%",
              padding: "12px",
              fontSize: "18px",
              fontWeight: 700,
              textAlign: "center",
              letterSpacing: "0.1em",
              fontFamily: "monospace",
              borderRadius: "10px",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </form>
      </SmartZeroModal>

      {/* Sign In / Registration Modal */}
      <SmartZeroModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalRole(undefined);
        }}
        title={
          authModalRole === "teacher"
            ? "Teacher Sign In"
            : authModalRole === "student"
              ? "Student Sign In"
              : authModalRole === "personal"
                ? "Personal Account"
                : "Sign In to DSA Notebook"
        }
        subtitle="Access your personalized workspace, classes & notebook library"
        maxWidth={460}
        testId="auth-portal-modal"
        ownerDocument={doc}
        ownerWindow={win}
      >
        <AuthPortal
          portalRole={authModalRole}
          onSuccess={(u) => {
            setIsAuthModalOpen(false);
            setAuthModalRole(undefined);
            if (u.role === "teacher" || u.role === "admin") {
              handleSwitchMode("teacher");
            } else if (u.role === "student") {
              handleSwitchMode("student");
            } else {
              handleSwitchMode("home");
            }
          }}
          ownerDocument={doc}
          ownerWindow={win}
        />
      </SmartZeroModal>

      {/* About DSA Notebook Modal */}
      <SmartZeroModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        title="About DSA Notebook"
        subtitle="MCP-FIRST VISUAL DSA WHITEBOARD"
        maxWidth={440}
        testId="about-smart-zero-modal"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <button
            type="button"
            className="sz-glass-button sz-glass-button--primary"
            onClick={() => setIsAboutModalOpen(false)}
            style={{
              padding: "8px 18px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Close
          </button>
        }
      >
        <div style={{ fontSize: "13.5px", lineHeight: 1.6, color: "#334155" }}>
          <p style={{ marginTop: 0 }}>
            <strong>DSA Notebook</strong> is an interactive Excalidraw-style whiteboard that exposes live, stateful Data Structures and Algorithms components over the Model Context Protocol (MCP).
          </p>
          <p style={{ marginBottom: 0, color: "#64748b", fontSize: "12.5px" }}>
            Connect Claude, Gemini, or any MCP client without entering API keys—or draw, annotate, and explore notebooks directly on the canvas.
          </p>
        </div>
      </SmartZeroModal>
    </div>
  );
};
