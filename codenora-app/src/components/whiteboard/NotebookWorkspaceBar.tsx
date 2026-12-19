/**
 * SMART ZERO Platform — Multi-Notebook Workspace Bar & Manager
 *
 * Floating Liquid Glass control bar for Interactive Whiteboard:
 * - Displays active notebook title with inline rename
 * - Opens Notebook Manager modal (create, reopen, rename, delete)
 * - Quick Download (.excalidraw JSON / PNG) & Share actions
 * - Guest-to-Account notebook association banner when signed in with guest notebooks
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { exportToBlob } from "@excalidraw/excalidraw";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroModal } from "../../platform/ui/SmartZeroModal";
import {
  IconBook,
  IconPlus,
  IconEdit,
  IconTrash,
  IconDownload,
  IconShare,
  IconCheck,
} from "../icons/PlatformIcons";
import {
  type NotebookRecord,
  listNotebooksForOwner,
  listGuestNotebooks,
  createNotebook,
  renameNotebook,
  deleteNotebook,
  setActiveNotebookId,
  exportNotebookJsonPayload,
  associateGuestNotebooksWithUser,
} from "../../platform/storage/notebookStore";

export interface NotebookWorkspaceBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  activeNotebook: NotebookRecord;
  onSelectNotebook: (notebook: NotebookRecord) => void;
  userId?: string | null;
  userToken?: string | null;
  apiBaseUrl?: string;
  variant?: "floating" | "topbar";
  saveStatus?: "saved" | "syncing";
  isDevInspectorOpen?: boolean;
  onToggleDevInspector?: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const NotebookWorkspaceBar: React.FC<NotebookWorkspaceBarProps> = ({
  excalidrawAPI,
  activeNotebook,
  onSelectNotebook,
  userId,
  userToken,
  apiBaseUrl = "",
  variant = "floating",
  saveStatus = "saved",
  isDevInspectorOpen = false,
  onToggleDevInspector,
  ownerDocument,
  ownerWindow,
}) => {
  const win = ownerWindow || (typeof window !== "undefined" ? window : undefined);
  const doc = ownerDocument || (typeof document !== "undefined" ? document : undefined);

  const [notebooks, setNotebooks] = useState<NotebookRecord[]>(() =>
    listNotebooksForOwner(userId, win),
  );
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(activeNotebook.title);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [guestPendingCount, setGuestPendingCount] = useState<number>(0);

  useEffect(() => {
    if (!isMenuOpen || !doc) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
      }
    };
    doc.addEventListener("pointerdown", handlePointerDown);
    doc.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown);
      doc.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen, doc]);

  const refreshList = useCallback(() => {
    setNotebooks(listNotebooksForOwner(userId, win));
    if (userId) {
      setGuestPendingCount(listGuestNotebooks(win).length);
    } else {
      setGuestPendingCount(0);
    }
  }, [userId, win]);

  useEffect(() => {
    setTitleInput(activeNotebook.title);
    refreshList();
  }, [activeNotebook.id, activeNotebook.title, refreshList]);

  const handleSaveActiveTitle = () => {
    const updated = renameNotebook(activeNotebook.id, titleInput, win);
    setIsRenamingTitle(false);
    if (updated) {
      onSelectNotebook(updated);
      refreshList();
    } else {
      setTitleInput(activeNotebook.title);
    }
  };

  const handleCreateNewNotebook = () => {
    const created = createNotebook(
      {
        title: `Notebook ${notebooks.length + 1}`,
        ownerId: userId,
      },
      win,
    );
    refreshList();
    onSelectNotebook(created);
    setIsManagerOpen(false);
  };

  const handleOpenNotebook = (nb: NotebookRecord) => {
    setActiveNotebookId(nb.id, win);
    onSelectNotebook(nb);
    setIsManagerOpen(false);
  };

  const handleDeleteNotebook = (id: string) => {
    const remaining = deleteNotebook(id, win);
    refreshList();
    if (id === activeNotebook.id) {
      if (remaining[0]) {
        onSelectNotebook(remaining[0]);
      } else {
        const fresh = createNotebook({ title: "Notebook 1", ownerId: userId }, win);
        refreshList();
        onSelectNotebook(fresh);
      }
    }
  };

  const handleDownloadJson = (nb: NotebookRecord) => {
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

  const handleDownloadPng = async () => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed || !doc) return;
    try {
      const elements = excalidrawAPI.getSceneElements();
      const appState = excalidrawAPI.getAppState();
      const files = excalidrawAPI.getFiles();
      const blob = await exportToBlob({
        elements,
        appState: {
          ...appState,
          exportBackground: true,
        },
        files,
        mimeType: "image/png",
        quality: 0.92,
        exportPadding: 20,
      });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement("a");
      a.href = url;
      a.download = `${activeNotebook.title.replace(/[^a-z0-9-_]+/gi, "_") || "notebook"}.png`;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Fallback to JSON export if canvas has no elements
      handleDownloadJson(activeNotebook);
    }
  };

  const handleShareNotebook = async () => {
    const shareUrl = win?.location
      ? `${win.location.origin}/whiteboard?notebook=${encodeURIComponent(activeNotebook.id)}`
      : `/whiteboard?notebook=${encodeURIComponent(activeNotebook.id)}`;

    try {
      if (win?.navigator?.clipboard?.writeText) {
        await win.navigator.clipboard.writeText(shareUrl);
        setShareFeedback("Link copied");
      } else {
        handleDownloadJson(activeNotebook);
        setShareFeedback("Exported JSON");
      }
    } catch {
      handleDownloadJson(activeNotebook);
      setShareFeedback("Exported JSON");
    }
    setTimeout(() => setShareFeedback(null), 2200);
  };

  const handleAssociateGuestNotebooks = () => {
    if (!userId) return;
    const count = associateGuestNotebooksWithUser(userId, userToken, apiBaseUrl, win);
    if (count > 0) {
      refreshList();
      setShareFeedback(`Saved ${count} guest notebook${count > 1 ? "s" : ""}`);
      setTimeout(() => setShareFeedback(null), 2600);
    }
  };

  return (
    <>
      {variant === "topbar" ? (
        <div
          ref={menuContainerRef}
          data-testid="notebook-workspace-bar"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            position: "relative",
            pointerEvents: "auto",
          }}
        >
          {isRenamingTitle ? (
            <input
              type="text"
              data-testid="active-notebook-title-input"
              aria-label="Notebook title"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onBlur={handleSaveActiveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveActiveTitle();
                if (e.key === "Escape") {
                  setTitleInput(activeNotebook.title);
                  setIsRenamingTitle(false);
                }
              }}
              autoFocus
              style={{
                fontSize: "12.5px",
                fontWeight: 500,
                color: "#18181b",
                border: "1px solid #2563eb",
                borderRadius: "6px",
                padding: "2px 7px",
                outline: "none",
                width: "136px",
                background: "#ffffff",
              }}
            />
          ) : (
            <button
              type="button"
              data-testid="active-notebook-title-btn"
              onClick={() => setIsRenamingTitle(true)}
              title="Rename notebook"
              style={{
                border: "1px solid transparent",
                background: "transparent",
                padding: "3px 6px",
                borderRadius: "6px",
                fontSize: "12.5px",
                fontWeight: 500,
                color: "#18181b",
                cursor: "pointer",
                maxWidth: "150px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {activeNotebook.title}
            </button>
          )}

          <span
            data-testid="workspace-save-status"
            style={{
              fontSize: "11px",
              color: "#71717a",
              fontWeight: 400,
              whiteSpace: "nowrap",
            }}
          >
            {shareFeedback
              ? shareFeedback
              : saveStatus === "syncing"
                ? "Saving..."
                : "Saved"}
          </span>

          <button
            type="button"
            data-testid="workspace-actions-menu-btn"
            aria-label="Workspace actions"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((prev) => !prev)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: "26px",
              minHeight: "26px",
              padding: "0 6px",
              borderRadius: "6px",
              border: "1px solid transparent",
              background: isMenuOpen ? "#f4f4f5" : "transparent",
              color: "#52525b",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ⋯
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              data-testid="workspace-actions-menu"
              aria-label="Workspace actions"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: 0,
                minWidth: "210px",
                padding: "5px",
                borderRadius: "10px",
                border: "1px solid #e4e4e7",
                background: "#ffffff",
                boxShadow: "0 8px 24px rgba(9, 9, 11, 0.1)",
                zIndex: SZ_LAYERS.PANELS,
                display: "flex",
                flexDirection: "column",
                gap: "2px",
              }}
            >
              <button
                type="button"
                role="menuitem"
                data-testid="quick-new-notebook-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  handleCreateNewNotebook();
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                New notebook
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="open-notebooks-manager-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  refreshList();
                  setIsManagerOpen(true);
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Manage notebooks...
              </button>
              <hr
                aria-hidden="true"
                style={{
                  border: "none",
                  borderTop: "1px solid #f4f4f5",
                  margin: "3px 0",
                }}
              />
              <button
                type="button"
                role="menuitem"
                data-testid="download-notebook-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  void handleDownloadPng();
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Export PNG
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="export-notebook-json-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  handleDownloadJson(activeNotebook);
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Export JSON
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="share-notebook-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  void handleShareNotebook();
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Copy share link
              </button>
              {onToggleDevInspector && (
                <>
                  <hr
                    aria-hidden="true"
                    style={{
                      border: "none",
                      borderTop: "1px solid #f4f4f5",
                      margin: "3px 0",
                    }}
                  />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={isDevInspectorOpen}
                    data-testid="toggle-dev-inspector-btn"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onToggleDevInspector();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      textAlign: "left",
                      padding: "7px 10px",
                      borderRadius: "6px",
                      border: "none",
                      background: "transparent",
                      color: "#52525b",
                      fontSize: "12.5px",
                      cursor: "pointer",
                    }}
                  >
                    <span>Developer inspector</span>
                    {isDevInspectorOpen && (
                      <span style={{ color: "#2563eb", fontWeight: 700 }}>✓</span>
                    )}
                  </button>
                </>
              )}
              {guestPendingCount > 0 && userId && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="associate-guest-notebooks-btn"
                  onClick={() => {
                    setIsMenuOpen(false);
                    void handleAssociateGuestNotebooks();
                  }}
                  style={{
                    textAlign: "left",
                    padding: "7px 10px",
                    borderRadius: "6px",
                    border: "none",
                    background: "#eff6ff",
                    color: "#2563eb",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Save {guestPendingCount} guest note{guestPendingCount > 1 ? "s" : ""}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div
          data-testid="notebook-workspace-bar"
          className="sz-glass-floating"
          style={{
            ...glassSurfaceStyle("floating"),
            position: "absolute",
            bottom: "106px",
            left: "16px",
            zIndex: SZ_LAYERS.FLOATING_CONTROLS,
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "5px 8px",
            borderRadius: SZ_GLASS.radiusPill,
            maxWidth: "calc(100vw - 32px)",
          }}
        >
          <button
            type="button"
            data-testid="open-notebooks-manager-btn"
            onClick={() => {
              refreshList();
              setIsManagerOpen(true);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 10px",
              borderRadius: "9999px",
              border: "none",
              backgroundColor: "rgba(37, 99, 235, 0.08)",
              color: "#2563eb",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
            title="Manage Notebooks"
          >
            <IconBook size={14} color="#2563eb" />
            <span>Notebooks</span>
          </button>

          {isRenamingTitle ? (
            <input
              type="text"
              data-testid="active-notebook-title-input"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onBlur={handleSaveActiveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveActiveTitle();
                if (e.key === "Escape") {
                  setTitleInput(activeNotebook.title);
                  setIsRenamingTitle(false);
                }
              }}
              autoFocus
              style={{
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#0f172a",
                border: "1px solid #2563eb",
                borderRadius: "8px",
                padding: "3px 8px",
                outline: "none",
                width: "140px",
              }}
            />
          ) : (
            <button
              type="button"
              data-testid="active-notebook-title-btn"
              onClick={() => setIsRenamingTitle(true)}
              title="Click to rename notebook"
              style={{
                border: "none",
                background: "transparent",
                padding: "4px 8px",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#0f172a",
                cursor: "pointer",
                maxWidth: "160px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {activeNotebook.title}
            </button>
          )}

          <button
            type="button"
            data-testid="quick-new-notebook-btn"
            onClick={handleCreateNewNotebook}
            title="New Notebook"
            className="sz-glass-control"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "26px",
              height: "26px",
              borderRadius: "50%",
              color: SZ_GLASS.textSecondary,
              cursor: "pointer",
            }}
          >
            <IconPlus size={13} color="currentColor" />
          </button>

          <button
            type="button"
            data-testid="download-notebook-btn"
            onClick={handleDownloadPng}
            title="Download PNG (or JSON)"
            className="sz-glass-control"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "26px",
              height: "26px",
              borderRadius: "50%",
              color: SZ_GLASS.textSecondary,
              cursor: "pointer",
            }}
          >
            <IconDownload size={13} color="currentColor" />
          </button>

          <button
            type="button"
            data-testid="share-notebook-btn"
            onClick={handleShareNotebook}
            title="Share Notebook"
            className="sz-glass-control"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px",
              height: "26px",
              padding: shareFeedback ? "0 10px" : "0",
              width: shareFeedback ? "auto" : "26px",
              borderRadius: "9999px",
              ...(shareFeedback
                ? {
                    background: "rgba(236, 253, 245, 0.85)",
                    borderColor: "rgba(16, 185, 129, 0.35)",
                    color: "#059669",
                  }
                : { color: SZ_GLASS.textSecondary }),
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {shareFeedback ? (
              <>
                <IconCheck size={12} color="#059669" />
                <span>{shareFeedback}</span>
              </>
            ) : (
              <IconShare size={13} color="#334155" />
            )}
          </button>

          {guestPendingCount > 0 && userId && (
            <button
              type="button"
              data-testid="associate-guest-notebooks-btn"
              onClick={handleAssociateGuestNotebooks}
              style={{
                padding: "4px 10px",
                fontSize: "11px",
                fontWeight: 600,
                color: "#1d4ed8",
                backgroundColor: "#eff6ff",
                border: "1px solid #bfdbfe",
                borderRadius: "9999px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Save {guestPendingCount} Guest Note{guestPendingCount > 1 ? "s" : ""} to Account
            </button>
          )}
        </div>
      )}

      {/* Notebook Manager Modal */}
      <SmartZeroModal
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
        title="Notebooks"
        subtitle="Create, reopen, rename, download, or delete your local notebooks"
        maxWidth={560}
        testId="notebooks-manager-modal"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
            <button
              type="button"
              data-testid="modal-create-notebook-btn"
              onClick={handleCreateNewNotebook}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 16px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "10px",
                cursor: "pointer",
              }}
            >
              <IconPlus size={14} color="#ffffff" />
              <span>New Notebook</span>
            </button>

            <button
              type="button"
              onClick={() => setIsManagerOpen(false)}
              style={{
                padding: "8px 16px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#64748b",
                backgroundColor: "transparent",
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {notebooks.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px", color: "#64748b", fontSize: "13px" }}>
              No notebooks yet. Create one to start drawing.
            </div>
          ) : (
            notebooks.map((nb) => {
              const isCurrent = nb.id === activeNotebook.id;
              const isEditing = editingId === nb.id;
              return (
                <div
                  key={nb.id}
                  data-testid={`notebook-list-item-${nb.id}`}
                  className={isCurrent ? "sz-glass-interactive is-active" : "sz-glass-interactive"}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    padding: "12px 14px",
                    borderRadius: "14px",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => {
                          const updated = renameNotebook(nb.id, editingName, win);
                          setEditingId(null);
                          if (updated && isCurrent) onSelectNotebook(updated);
                          refreshList();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const updated = renameNotebook(nb.id, editingName, win);
                            setEditingId(null);
                            if (updated && isCurrent) onSelectNotebook(updated);
                            refreshList();
                          }
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        autoFocus
                        style={{
                          width: "100%",
                          padding: "4px 8px",
                          fontSize: "13px",
                          fontWeight: 600,
                          border: "1px solid #2563eb",
                          borderRadius: "6px",
                          outline: "none",
                        }}
                      />
                    ) : (
                      <div
                        onClick={() => handleOpenNotebook(nb)}
                        style={{ cursor: "pointer" }}
                      >
                        <div
                          style={{
                            fontSize: "14px",
                            fontWeight: 700,
                            color: "#0f172a",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {nb.title}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
                          {nb.pages.length} page{nb.pages.length === 1 ? "" : "s"} ·{" "}
                          {nb.ownerType === "guest" ? "Local Guest" : "Account"}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleOpenNotebook(nb)}
                        style={{
                          padding: "5px 10px",
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "#2563eb",
                          backgroundColor: "#eff6ff",
                          border: "1px solid #bfdbfe",
                          borderRadius: "8px",
                          cursor: "pointer",
                        }}
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(nb.id);
                        setEditingName(nb.title);
                      }}
                      title="Rename"
                      style={{
                        padding: "6px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <IconEdit size={13} color="#475569" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadJson(nb)}
                      title="Download .excalidraw"
                      style={{
                        padding: "6px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <IconDownload size={13} color="#475569" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNotebook(nb.id)}
                      title="Delete Notebook"
                      style={{
                        padding: "6px",
                        borderRadius: "8px",
                        border: "1px solid #fecaca",
                        backgroundColor: "#fef2f2",
                        cursor: "pointer",
                      }}
                    >
                      <IconTrash size={13} color="#dc2626" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SmartZeroModal>
    </>
  );
};
