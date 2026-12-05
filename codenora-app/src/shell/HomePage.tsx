/**
 * SMART ZERO Platform — Homepage & Central Notebook Library
 *
 * Clean, minimal landing experience:
 * - No duplicate SMART ZERO logo (single authoritative logo lives in the navbar)
 * - Dynamic Notebook Library listing all persisted notebooks with:
 *   Create a Notebook, Open/Resume, Rename, Delete, Share, and Download (.excalidraw)
 * - Clean Teacher, Student, and Personal account entry actions
 */

import React, { useState } from "react";
import {
  IconTeacher,
  IconStudent,
  IconPlus,
  IconArrowRight,
  IconBook,
  IconEdit,
  IconTrash,
  IconDownload,
  IconShare,
  IconCheck,
  IconUser,
} from "../components/icons/PlatformIcons";
import type { NotebookRecord } from "../platform/storage/notebookStore";
import { glassSurfaceStyle, SZ_GLASS } from "../platform/constants/liquidGlass";

export interface HomePageProps {
  notebooks: NotebookRecord[];
  onCreateNotebook: () => void;
  onOpenNotebook: (notebookId: string) => void;
  onRenameNotebook: (notebookId: string, newTitle: string) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onShareNotebook: (notebook: NotebookRecord) => Promise<string | null> | string | null;
  onDownloadNotebook: (notebook: NotebookRecord) => void;
  onEnterTeacher: () => void;
  onEnterStudent: () => void;
  onEnterPersonal?: () => void;
  userName?: string | null;
  userRole?: "teacher" | "student" | "personal" | "admin" | null;
}

export const HomePage: React.FC<HomePageProps> = ({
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
  userName,
  userRole,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");
  const [sharedId, setSharedId] = useState<string | null>(null);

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

  return (
    <div
      data-testid="smart-zero-homepage"
      className="sz-glass-scrollbar"
      style={{
        height: "100%",
        width: "100%",
        overflowY: "auto",
        background: SZ_GLASS.stageBg,
        fontFamily: SZ_GLASS.fontSans,
        color: SZ_GLASS.textPrimary,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          maxWidth: "1120px",
          width: "100%",
          margin: "0 auto",
          padding: "clamp(24px, 4vw, 44px) clamp(16px, 4vw, 32px)",
          display: "flex",
          flexDirection: "column",
          gap: "36px",
          boxSizing: "border-box",
        }}
      >
        {/* Hero Section */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
            gap: "32px",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h1
              style={{
                margin: 0,
                fontSize: "clamp(28px, 3.6vw, 40px)",
                fontWeight: 800,
                lineHeight: 1.14,
                letterSpacing: "-0.03em",
                color: "#0f172a",
              }}
            >
              Visual notebooks and interactive classrooms, ready in one click.
            </h1>

            <p
              style={{
                margin: 0,
                fontSize: "15.5px",
                lineHeight: 1.6,
                color: "#475569",
                maxWidth: "500px",
              }}
            >
              Draw, write, organize multi-page notes, and collaborate with AI-assisted visual
              explanations. Start immediately as a guest or sign in to your workspace.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", marginTop: "4px" }}>
              <button
                type="button"
                data-testid="home-create-notebook-btn"
                onClick={onCreateNotebook}
                className="sz-glass-button sz-glass-button--primary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "13px 22px",
                  fontSize: "14.5px",
                  fontWeight: 700,
                  borderRadius: "14px",
                }}
              >
                <IconPlus size={17} color="#ffffff" />
                <span>Create a Notebook</span>
              </button>

              {notebooks[0] && (
                <button
                  type="button"
                  data-testid="home-resume-notebook-btn"
                  onClick={() => onOpenNotebook(notebooks[0].id)}
                  className="sz-glass-button"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "12px 18px",
                    fontSize: "14px",
                    fontWeight: 600,
                    borderRadius: "14px",
                  }}
                >
                  <IconBook size={15} color="#2563eb" />
                  <span>Resume: {notebooks[0].title}</span>
                </button>
              )}
            </div>
          </div>

          {/* Hero Visual */}
          <div
            className="sz-glass-elevated"
            style={{
              ...glassSurfaceStyle("elevated"),
              borderRadius: "22px",
              padding: "12px",
            }}
          >
            <img
              src="/smart-zero-hero.png"
              alt="SMART ZERO Interactive Notebook Workspace"
              style={{
                width: "100%",
                height: "auto",
                display: "block",
                borderRadius: "14px",
                objectFit: "cover",
                aspectRatio: "16 / 10",
                backgroundColor: "#f1f5f9",
              }}
            />
          </div>
        </section>

        {/* Central Dynamic Notebook Library */}
        <section
          data-testid="home-notebook-library"
          aria-label="Notebook Library"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 700, color: "#0f172a" }}>
                Notebook Library
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#64748b" }}>
                {notebooks.length === 0
                  ? "No notebooks created yet. Click Create a Notebook to begin."
                  : `${notebooks.length} notebook${notebooks.length === 1 ? "" : "s"} saved ${userName ? "for your workspace" : "locally in your browser"}`}
              </p>
            </div>
          </div>

          {notebooks.length === 0 ? (
            <div
              data-testid="home-notebook-empty-state"
              className="sz-glass-floating"
              style={{
                ...glassSurfaceStyle("floating"),
                borderStyle: "dashed",
                borderRadius: "18px",
                padding: "32px 20px",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <IconBook size={24} color="#64748b" />
              <div style={{ fontSize: "14.5px", fontWeight: 600, color: SZ_GLASS.textPrimary }}>
                Your notebook library is empty
              </div>
              <div style={{ fontSize: "13px", color: SZ_GLASS.textMuted, maxWidth: "380px" }}>
                Create a notebook to start drawing, writing, and using AI visual tools immediately.
              </div>
            </div>
          ) : (
            <div
              data-testid="home-notebook-grid"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: "14px",
              }}
            >
              {notebooks.map((nb) => {
                const isEditing = editingId === nb.id;
                const isShared = sharedId === nb.id;
                return (
                  <div
                    key={nb.id}
                    data-testid={`home-notebook-card-${nb.id}`}
                    className="sz-glass-interactive"
                    style={{
                      borderRadius: "18px",
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: "14px",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      {isEditing ? (
                        <input
                          type="text"
                          data-testid={`home-notebook-rename-input-${nb.id}`}
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={() => handleCommitRename(nb.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleCommitRename(nb.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          style={{
                            width: "100%",
                            padding: "5px 8px",
                            fontSize: "14px",
                            fontWeight: 700,
                            color: "#0f172a",
                            border: "1px solid #2563eb",
                            borderRadius: "8px",
                            outline: "none",
                            boxSizing: "border-box",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            fontSize: "15px",
                            fontWeight: 700,
                            color: "#0f172a",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {nb.title}
                        </div>
                      )}
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        {nb.pages.length} page{nb.pages.length === 1 ? "" : "s"} ·{" "}
                        {nb.ownerType === "guest" ? "Guest Local" : "Account"}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <button
                        type="button"
                        data-testid={`home-notebook-open-${nb.id}`}
                        onClick={() => onOpenNotebook(nb.id)}
                        className="sz-glass-button sz-glass-button--primary"
                        style={{
                          flex: 1,
                          padding: "7px 12px",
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
        </section>

        {/* Account Portals (Teacher / Student / Personal) */}
        <section
          aria-label="Account portals"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "14px",
          }}
        >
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
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(79, 70, 229, 0.08)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <IconTeacher size={18} color="#4f46e5" />
              </div>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                  Teacher Studio
                </div>
                <div style={{ fontSize: "12px", color: "#64748b" }}>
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
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(14, 165, 233, 0.09)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <IconStudent size={18} color="#0284c7" />
              </div>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                  Student Space
                </div>
                <div style={{ fontSize: "12px", color: "#64748b" }}>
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
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "10px",
                    backgroundColor: "rgba(37, 99, 235, 0.08)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <IconUser size={18} color="#2563eb" />
                </div>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                    Personal Account
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748b" }}>
                    {userRole === "personal"
                      ? `Signed in as ${userName || "Personal User"}`
                      : "Save & sync personal notebooks"}
                  </div>
                </div>
              </div>
              <IconArrowRight size={15} color="#2563eb" />
            </button>
          )}
        </section>
      </div>
    </div>
  );
};
