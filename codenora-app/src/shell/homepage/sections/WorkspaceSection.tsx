/**
 * SMART ZERO — Section 05: Personalized Workspace
 *
 * Strictly data-driven workspace section:
 * - For authenticated users: renders real persisted notebooks from notebookStore,
 *   inline rename/share/download/delete, Continue Working, View All toggle,
 *   and real authenticated classroom activity when available.
 * - For guests: preserves real local guest notebooks (or clean empty state),
 *   offers deterministic sample exploration items (never fake user records),
 *   plus Create Notebook & Sign In actions.
 * - Preserves all workspace entry portals (Teacher Studio, Student Space,
 *   Personal Account) and required testids.
 */

import React, { useEffect, useRef, useState } from "react";

import {
  IconArrowRight,
  IconBook,
  IconCheck,
  IconDownload,
  IconEdit,
  IconPlus,
  IconShare,
  IconStudent,
  IconTeacher,
  IconTrash,
  IconUser,
} from "../../../components/icons/PlatformIcons";
import { lessonApi, type LessonRecord } from "../../../platform/api/lessonApi";

import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  GUEST_SAMPLE_EXPLORATIONS,
  type GuestSampleItem,
} from "../data/homepageContent";
import { useSectionChoreography } from "../motion/scrollMotionEngine";

import type { NotebookRecord } from "../../../platform/storage/notebookStore";

export interface WorkspaceSectionProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  notebooks: NotebookRecord[];
  onCreateNotebook: () => void;
  onOpenNotebook: (notebookId: string) => void;
  onRenameNotebook: (notebookId: string, newTitle: string) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onShareNotebook: (
    notebook: NotebookRecord,
  ) => Promise<string | null> | string | null;
  onDownloadNotebook: (notebook: NotebookRecord) => void;
  onEnterTeacher: () => void;
  onEnterStudent: () => void;
  onEnterPersonal?: () => void;
  onOpenSignIn?: () => void;
  onOpenSampleDemo: (sample: GuestSampleItem) => void;
  userName?: string | null;
  userRole?: "teacher" | "student" | "personal" | "admin" | null;
  userToken?: string | null;
}

function formatUpdatedAt(timestamp: number): string {
  if (!timestamp) {
    return "Saved locally";
  }
  const diffMs = Math.max(0, Date.now() - timestamp);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) {
    return "Just now";
  }
  if (mins < 60) {
    return `${mins}m ago`;
  }
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) {
    return `${hrs}h ago`;
  }
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const WorkspaceSection: React.FC<WorkspaceSectionProps> = ({
  scrollRootRef,
  notebooks,
  onCreateNotebook,
  onOpenNotebook,
  onRenameNotebook,
  onDeleteNotebook,
  onShareNotebook,
  onDownloadNotebook,
  onEnterTeacher,
  onEnterStudent,
  onEnterPersonal,
  onOpenSignIn,
  onOpenSampleDemo,
  userName,
  userRole,
  userToken,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const { hasEntered, phase, direction } = useSectionChoreography(
    sectionRef,
    scrollRootRef,
    {
      threshold: 0.12,
    },
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [showAllNotebooks, setShowAllNotebooks] = useState<boolean>(false);
  const [recentLessons, setRecentLessons] = useState<LessonRecord[]>([]);

  // Fetch authenticated classroom activity ONLY when a real auth token is present
  useEffect(() => {
    if (
      !userToken ||
      (userRole !== "teacher" && userRole !== "student" && userRole !== "admin")
    ) {
      setRecentLessons([]);
      return;
    }
    let mounted = true;
    lessonApi
      .listLessons(userToken)
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          setRecentLessons(list.slice(0, 3));
        }
      })
      .catch(() => {
        if (mounted) {
          setRecentLessons([]);
        }
      });
    return () => {
      mounted = false;
    };
  }, [userToken, userRole]);

  const handleStartRename = (nb: NotebookRecord) => {
    setEditingId(nb.id);
    setRenameValue(nb.title);
  };

  const handleCommitRename = (nbId: string) => {
    if (renameValue.trim()) {
      onRenameNotebook(nbId, renameValue.trim());
    }
    setEditingId(null);
  };

  const handleShareClick = async (nb: NotebookRecord) => {
    await onShareNotebook(nb);
    setSharedId(nb.id);
    setTimeout(() => {
      setSharedId((curr) => (curr === nb.id ? null : curr));
    }, 2000);
  };

  const isAuthenticated = Boolean(userName);

  return (
    <section
      id="sz-workspace"
      ref={sectionRef}
      aria-label="Notebook Library and Workspace"
      data-testid="home-notebook-library"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className="sz-workspace-section"
    >
      <div className="sz-home-inner" style={{ position: "relative" }}>
        {/* Header Bar */}
        <div
          className={`sz-reveal ${hasEntered ? "is-visible" : ""}`}
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "16px",
            marginBottom: "24px",
          }}
        >
          <div>
            <AnimatedHeading
              as="h2"
              variant="fade-rise"
              text={
                isAuthenticated
                  ? `Continue in ${userName}'s workspace`
                  : "Your workspace, ready locally"
              }
              active={hasEntered}
              interactiveHover={true}
              style={{
                margin: 0,
                fontSize: "clamp(26px, 3vw, 38px)",
                fontWeight: 800,
                letterSpacing: "-0.03em",
                color: "#101828",
              }}
            />
            <p
              style={{
                margin: "6px 0 0",
                fontSize: "14.5px",
                color: "#64748B",
                maxWidth: "56ch",
              }}
            >
              {notebooks.length === 0
                ? "No notebooks saved yet. Create a notebook to start drawing, or explore a sample lesson below."
                : `${notebooks.length} notebook${
                    notebooks.length === 1 ? "" : "s"
                  } ${
                    isAuthenticated
                      ? "available in your workspace"
                      : "saved locally in your browser"
                  }.`}
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            {notebooks[0] && (
              <button
                type="button"
                data-testid="home-resume-notebook-btn"
                onClick={() => onOpenNotebook(notebooks[0].id)}
                className="sz-glass-button sz-glass-button--primary"
                style={{
                  padding: "10px 18px",
                  borderRadius: "13px",
                  fontSize: "13.5px",
                }}
              >
                <span>Continue: {notebooks[0].title}</span>
                <IconArrowRight size={14} color="#ffffff" />
              </button>
            )}

            {notebooks.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllNotebooks((prev) => !prev)}
                className="sz-glass-button"
                style={{
                  padding: "10px 16px",
                  borderRadius: "13px",
                  fontSize: "13px",
                }}
              >
                {showAllNotebooks
                  ? "Compact Strip"
                  : `View All (${notebooks.length})`}
              </button>
            )}

            {!isAuthenticated && onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="sz-glass-button"
                style={{
                  padding: "10px 16px",
                  borderRadius: "13px",
                  fontSize: "13px",
                }}
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Notebooks Strip or Empty State */}
        {notebooks.length === 0 ? (
          <div
            data-testid="home-notebook-empty-state"
            className={`sz-home-glass-shell sz-reveal ${
              hasEntered ? "is-visible" : ""
            }`}
            style={{
              padding: "28px clamp(20px, 3vw, 32px)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "18px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <div
                style={{
                  width: "44px",
                  height: "44px",
                  borderRadius: "14px",
                  background: "rgba(37, 99, 235, 0.1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <IconBook size={21} color="#2563EB" />
              </div>
              <div>
                <div
                  style={{
                    fontSize: "15.5px",
                    fontWeight: 700,
                    color: "#101828",
                  }}
                >
                  Start a fresh visual notebook
                </div>
                <div style={{ fontSize: "13px", color: "#64748B" }}>
                  Pages persist automatically in your browser and associate with
                  your account if you sign in later.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onCreateNotebook}
              className="sz-glass-button sz-glass-button--primary"
              style={{
                padding: "10px 18px",
                borderRadius: "13px",
                fontSize: "13.5px",
              }}
            >
              <IconPlus size={15} color="#ffffff" />
              <span>Create Notebook</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="home-notebook-grid"
            className={
              showAllNotebooks
                ? undefined
                : "sz-workspace-strip sz-glass-scrollbar"
            }
            style={
              showAllNotebooks
                ? {
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(min(270px, 100%), 1fr))",
                    gap: "14px",
                  }
                : undefined
            }
          >
            {notebooks.map((nb) => {
              const isEditing = editingId === nb.id;
              const isShared = sharedId === nb.id;
              const firstPageElements = nb.pages[0]?.elements?.length ?? 0;

              return (
                <div
                  key={nb.id}
                  data-testid={`home-notebook-card-${nb.id}`}
                  className={`sz-glass-interactive sz-workspace-item ${
                    showAllNotebooks ? "sz-workspace-item--expanded" : ""
                  }`}
                >
                  {/* Miniature Page Schematic Thumbnail */}
                  <div
                    onClick={() => !isEditing && onOpenNotebook(nb.id)}
                    style={{
                      height: "88px",
                      borderRadius: "14px",
                      backgroundColor: "#FAFBFD",
                      backgroundImage:
                        "radial-gradient(#CBD5E1 1px, transparent 1px)",
                      backgroundSize: "14px 14px",
                      border: "1px solid rgba(203, 213, 225, 0.55)",
                      padding: "10px 12px",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontSize: "11px",
                        color: "#64748B",
                      }}
                    >
                      <span>{nb.pages[0]?.name || "Page 1"}</span>
                      <span>{formatUpdatedAt(nb.updatedAt)}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "#2563EB",
                      }}
                    >
                      <span>
                        {firstPageElements > 0
                          ? `${firstPageElements} element${
                              firstPageElements === 1 ? "" : "s"
                            }`
                          : "Ready canvas"}
                      </span>
                      <span style={{ color: "#94A3B8" }}>·</span>
                      <span style={{ color: "#475569" }}>
                        {nb.pages.length} page{nb.pages.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>

                  {/* Title & Metadata */}
                  <div>
                    {isEditing ? (
                      <input
                        type="text"
                        data-testid={`home-notebook-rename-input-${nb.id}`}
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => handleCommitRename(nb.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            handleCommitRename(nb.id);
                          }
                          if (e.key === "Escape") {
                            setEditingId(null);
                          }
                        }}
                        autoFocus
                        className="sz-glass-input"
                        style={{
                          padding: "6px 9px",
                          fontSize: "14px",
                          fontWeight: 700,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          fontSize: "15.5px",
                          fontWeight: 700,
                          color: "#101828",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {nb.title}
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: "12px",
                        color: "#64748B",
                        marginTop: "2px",
                      }}
                    >
                      {nb.ownerType === "guest"
                        ? "Guest Local"
                        : "Account Synced"}
                    </div>
                  </div>

                  {/* Actions */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <button
                      type="button"
                      data-testid={`home-notebook-open-${nb.id}`}
                      onClick={() => onOpenNotebook(nb.id)}
                      className="sz-glass-button sz-glass-button--primary"
                      style={{
                        flex: 1,
                        padding: "8px 12px",
                        fontSize: "12.5px",
                        borderRadius: "10px",
                      }}
                    >
                      Open
                    </button>

                    <button
                      type="button"
                      data-testid={`home-notebook-rename-btn-${nb.id}`}
                      onClick={() => handleStartRename(nb)}
                      title="Rename notebook"
                      aria-label={`Rename ${nb.title}`}
                      className="sz-glass-control"
                      style={{
                        padding: "7px",
                        borderRadius: "10px",
                        cursor: "pointer",
                        display: "inline-flex",
                      }}
                    >
                      <IconEdit size={13} color="#475569" />
                    </button>

                    <button
                      type="button"
                      data-testid={`home-notebook-share-btn-${nb.id}`}
                      onClick={() => handleShareClick(nb)}
                      title="Share notebook"
                      aria-label={`Share ${nb.title}`}
                      className="sz-glass-control"
                      style={{
                        padding: "7px",
                        borderRadius: "10px",
                        ...(isShared
                          ? {
                              background: "rgba(236, 253, 245, 0.85)",
                              borderColor: "rgba(16, 185, 129, 0.35)",
                            }
                          : {}),
                        cursor: "pointer",
                        display: "inline-flex",
                      }}
                    >
                      {isShared ? (
                        <IconCheck size={13} color="#059669" />
                      ) : (
                        <IconShare size={13} color="#475569" />
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid={`home-notebook-download-btn-${nb.id}`}
                      onClick={() => onDownloadNotebook(nb)}
                      title="Download .excalidraw"
                      aria-label={`Download ${nb.title}`}
                      className="sz-glass-control"
                      style={{
                        padding: "7px",
                        borderRadius: "10px",
                        cursor: "pointer",
                        display: "inline-flex",
                      }}
                    >
                      <IconDownload size={13} color="#475569" />
                    </button>

                    <button
                      type="button"
                      data-testid={`home-notebook-delete-btn-${nb.id}`}
                      onClick={() => onDeleteNotebook(nb.id)}
                      title="Delete notebook"
                      aria-label={`Delete ${nb.title}`}
                      className="sz-glass-control"
                      style={{
                        padding: "7px",
                        borderRadius: "10px",
                        borderColor: "rgba(254, 202, 202, 0.85)",
                        background: "rgba(254, 242, 242, 0.72)",
                        cursor: "pointer",
                        display: "inline-flex",
                      }}
                    >
                      <IconTrash size={13} color="#dc2626" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Authenticated Recent Classroom Lessons (Only shown when real server lessons load) */}
        {isAuthenticated && recentLessons.length > 0 && (
          <div style={{ marginTop: "24px" }}>
            <div
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "#475569",
                marginBottom: "10px",
              }}
            >
              Recent Classroom Lessons
            </div>
            <div className="sz-workspace-strip sz-glass-scrollbar">
              {recentLessons.map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={
                    userRole === "student" ? onEnterStudent : onEnterTeacher
                  }
                  className="sz-glass-interactive sz-workspace-item"
                  style={{
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#2563EB",
                      }}
                    >
                      {lesson.subject}
                    </span>
                    <div
                      style={{
                        fontSize: "15px",
                        fontWeight: 700,
                        color: "#101828",
                        marginTop: "4px",
                      }}
                    >
                      {lesson.title}
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      color: "#2563EB",
                    }}
                  >
                    <span>Open Classroom</span>
                    <IconArrowRight size={13} color="#2563EB" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Guest Sample Demonstrations (Clearly labeled samples, never fake user data) */}
        {!isAuthenticated && (
          <div style={{ marginTop: "26px" }}>
            <div
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "#475569",
                marginBottom: "10px",
              }}
            >
              Explore Sample Demonstrations
            </div>
            <div className="sz-workspace-strip sz-glass-scrollbar">
              {GUEST_SAMPLE_EXPLORATIONS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onOpenSampleDemo(sample)}
                  className="sz-glass-interactive sz-workspace-item"
                  style={{ textAlign: "left", cursor: "pointer" }}
                >
                  <div>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#7C3AED",
                        background: "rgba(124, 58, 237, 0.1)",
                        padding: "3px 8px",
                        borderRadius: "9999px",
                      }}
                    >
                      {sample.badge}
                    </span>
                    <div
                      style={{
                        fontSize: "15px",
                        fontWeight: 700,
                        color: "#101828",
                        marginTop: "10px",
                      }}
                    >
                      {sample.title}
                    </div>
                    <p
                      style={{
                        margin: "4px 0 0",
                        fontSize: "12.5px",
                        lineHeight: 1.5,
                        color: "#64748B",
                      }}
                    >
                      {sample.subtitle}
                    </p>
                  </div>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      color: "#2563EB",
                    }}
                  >
                    <span>Explore Demo</span>
                    <IconArrowRight size={13} color="#2563EB" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Account & Classroom Entry Portals (Preserves all existing Teacher / Student / Personal entry flows) */}
        <div aria-label="Account portals" className="sz-workspace-portals-band">
          <button
            type="button"
            data-testid="home-teacher-entry-btn"
            onClick={onEnterTeacher}
            className="sz-glass-interactive"
            style={{
              textAlign: "left",
              borderRadius: "18px",
              padding: "16px 18px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              cursor: "pointer",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(79, 70, 229, 0.1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <IconTeacher size={18} color="#4f46e5" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#101828",
                  }}
                >
                  Teacher Studio
                </div>
                <div style={{ fontSize: "12px", color: "#64748B" }}>
                  {userRole === "teacher" || userRole === "admin"
                    ? `Open workspace (${userName || "Teacher"})`
                    : "Teacher Sign In / Register"}
                </div>
              </div>
            </div>
            <IconArrowRight size={15} color="#4f46e5" />
          </button>

          <button
            type="button"
            data-testid="home-student-entry-btn"
            onClick={onEnterStudent}
            className="sz-glass-interactive"
            style={{
              textAlign: "left",
              borderRadius: "18px",
              padding: "16px 18px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              cursor: "pointer",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(14, 165, 233, 0.1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <IconStudent size={18} color="#0284c7" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#101828",
                  }}
                >
                  Student Space
                </div>
                <div style={{ fontSize: "12px", color: "#64748B" }}>
                  {userRole === "student"
                    ? `Open workspace (${userName || "Student"})`
                    : "Student Sign In / Join Class"}
                </div>
              </div>
            </div>
            <IconArrowRight size={15} color="#0284c7" />
          </button>

          {onEnterPersonal && (
            <button
              type="button"
              data-testid="home-personal-entry-btn"
              onClick={onEnterPersonal}
              className="sz-glass-interactive"
              style={{
                textAlign: "left",
                borderRadius: "18px",
                padding: "16px 18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "10px",
                    backgroundColor: "rgba(37, 99, 235, 0.1)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <IconUser size={18} color="#2563eb" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "#101828",
                    }}
                  >
                    Personal Account
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748B" }}>
                    {userRole === "personal"
                      ? `Signed in as ${userName || "Personal User"}`
                      : "Save & sync personal notebooks"}
                  </div>
                </div>
              </div>
              <IconArrowRight size={15} color="#2563eb" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
