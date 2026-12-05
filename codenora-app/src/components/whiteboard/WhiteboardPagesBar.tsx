/**
 * SMART ZERO Educational Platform — Whiteboard Pages Manager
 * Feature: Named Whiteboard Pages & Expandable Bottom Section Drawer
 * 
 * Provides multi-page lesson organization with independent element persistence,
 * rename, duplicate, reorder, delete with confirmation, and smooth scene switching.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import type { ExcalidrawImperativeAPI, AppState } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { CaptureUpdateAction } from "@excalidraw/element";
import { resolveDomOwnership } from "../../platform/utils/domOwnership";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";

export interface WhiteboardPage {
  id: string;
  lessonId: string;
  name: string;
  orderIndex: number;
  elements: readonly ExcalidrawElement[];
  appState?: Partial<AppState>;
  createdAt: number;
  updatedAt: number;
  authorId?: string;
  isPublished?: boolean;
}

export interface WhiteboardPagesBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  lessonId?: string;
  role?: "teacher" | "student" | "admin";
  canEditPages?: boolean;
  onActivePageChange?: (page: WhiteboardPage) => void;
  onPagesChange?: (pages: WhiteboardPage[], activePageId: string) => void;
  className?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

const DEFAULT_INITIAL_PAGES: Omit<WhiteboardPage, "createdAt" | "updatedAt">[] = [
  {
    id: "page_intro_1",
    lessonId: "default_workspace",
    name: "1. Introduction",
    orderIndex: 0,
    elements: [],
    isPublished: true,
  },
  {
    id: "page_concept_2",
    lessonId: "default_workspace",
    name: "2. Concept Explanation",
    orderIndex: 1,
    elements: [],
    isPublished: true,
  },
  {
    id: "page_practice_3",
    lessonId: "default_workspace",
    name: "3. Practice & Exercises",
    orderIndex: 2,
    elements: [],
    isPublished: true,
  },
];

function loadPagesForKey(storageKey: string, lessonId: string): WhiteboardPage[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.sort((a, b) => a.orderIndex - b.orderIndex);
      }
    }
  } catch {}
  const now = Date.now();
  return DEFAULT_INITIAL_PAGES.map((p) => ({
    ...p,
    lessonId,
    createdAt: now,
    updatedAt: now,
  }));
}

export const WhiteboardPagesBar: React.FC<WhiteboardPagesBarProps> = ({
  excalidrawAPI,
  lessonId = "default_workspace",
  role = "teacher",
  canEditPages,
  onActivePageChange,
  onPagesChange,
  className = "",
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);

  const storageKey = `smart_zero_whiteboard_pages_${lessonId}`;

  // State: Pages list and active page ID
  const [pages, setPages] = useState<WhiteboardPage[]>(() =>
    loadPagesForKey(storageKey, lessonId),
  );

  const [activePageId, setActivePageId] = useState<string>(() => {
    return pages[0]?.id || "page_intro_1";
  });

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState<string>("");
  const [deletingPageId, setDeletingPageId] = useState<string | null>(null);

  const isTeacher = canEditPages !== undefined ? canEditPages : role === "teacher" || role === "admin";
  const activePage = pages.find((p) => p.id === activePageId) || pages[0];
  const activeIndex = pages.findIndex((p) => p.id === activePageId);

  // Reload pages when switching notebooks (lessonId changes)
  const prevLessonIdRef = useRef(lessonId);
  useEffect(() => {
    if (prevLessonIdRef.current !== lessonId) {
      prevLessonIdRef.current = lessonId;
      const loaded = loadPagesForKey(storageKey, lessonId);
      setPages(loaded);
      setActivePageId(loaded[0]?.id || "page_1");
      if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
        try {
          excalidrawAPI.updateScene({
            elements: loaded[0]?.elements || [],
            captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            commitToHistory: false,
          } as any);
        } catch {}
      }
    }
  }, [lessonId, storageKey, excalidrawAPI]);

  // Sync to localStorage & parent notebookStore whenever pages change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(pages));
    } catch {}
    onPagesChange?.(pages, activePageId);
  }, [pages, activePageId, storageKey, onPagesChange]);

  // Notify parent of active page change
  useEffect(() => {
    if (activePage && onActivePageChange) {
      onActivePageChange(activePage);
    }
  }, [activePage, onActivePageChange]);

  // Capture current canvas elements and update active page before switching
  const saveCurrentCanvasToPage = useCallback(
    (pageId: string) => {
      if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
      try {
        const currentElements = excalidrawAPI.getSceneElements();
        setPages((prev) =>
          prev.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  elements: currentElements,
                  updatedAt: Date.now(),
                }
              : p,
          ),
        );
      } catch {}
    },
    [excalidrawAPI],
  );

  // Switch to a new page
  const handleSwitchPage = (targetPageId: string) => {
    if (targetPageId === activePageId) return;

    // 1. Save current page
    saveCurrentCanvasToPage(activePageId);

    // 2. Find target page
    const target = pages.find((p) => p.id === targetPageId);
    if (!target) return;

    // 3. Update active ID
    setActivePageId(targetPageId);

    // 4. Update Excalidraw scene with target page's elements
    if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
      try {
        excalidrawAPI.updateScene({
          elements: target.elements || [],
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
          commitToHistory: true,
        } as any);
      } catch {}
    }
  };

  // Create new page
  const handleAddPage = () => {
    saveCurrentCanvasToPage(activePageId);
    const newIndex = pages.length;
    const now = Date.now();
    const newPage: WhiteboardPage = {
      id: `page_${now}_${Math.random().toString(36).slice(2, 7)}`,
      lessonId,
      name: `Page ${newIndex + 1}`,
      orderIndex: newIndex,
      elements: [],
      createdAt: now,
      updatedAt: now,
      isPublished: true,
    };

    setPages((prev) => [...prev, newPage]);
    setActivePageId(newPage.id);

    if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
      try {
        excalidrawAPI.updateScene({
          elements: [],
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
          commitToHistory: true,
        } as any);
      } catch {}
    }
  };

  // Duplicate page
  const handleDuplicatePage = (pageToDup: WhiteboardPage, e: React.MouseEvent) => {
    e.stopPropagation();
    saveCurrentCanvasToPage(activePageId);

    const now = Date.now();
    const newPage: WhiteboardPage = {
      ...pageToDup,
      id: `page_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${pageToDup.name} (Copy)`,
      orderIndex: pages.length,
      createdAt: now,
      updatedAt: now,
    };

    setPages((prev) => [...prev, newPage]);
  };

  // Reorder page (direction: -1 for left/up, 1 for right/down)
  const handleMovePage = (pageId: string, direction: -1 | 1, e: React.MouseEvent) => {
    e.stopPropagation();
    const index = pages.findIndex((p) => p.id === pageId);
    if (index < 0) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= pages.length) return;

    const newPages = [...pages];
    const [moved] = newPages.splice(index, 1);
    newPages.splice(targetIndex, 0, moved);

    const reordered = newPages.map((p, idx) => ({ ...p, orderIndex: idx }));
    setPages(reordered);
  };

  // Delete page with confirmation
  const handleConfirmDelete = (pageId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (pages.length <= 1) {
      alert("A whiteboard must contain at least one page.");
      setDeletingPageId(null);
      return;
    }

    const remaining = pages
      .filter((p) => p.id !== pageId)
      .map((p, idx) => ({ ...p, orderIndex: idx }));

    setPages(remaining);
    setDeletingPageId(null);

    // If deleting the active page, switch to the first remaining page
    if (activePageId === pageId) {
      const nextActive = remaining[0];
      setActivePageId(nextActive.id);
      if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
        try {
          excalidrawAPI.updateScene({
            elements: nextActive.elements || [],
            captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            commitToHistory: true,
          } as any);
        } catch {}
      }
    }
  };

  // Start inline rename
  const handleStartRename = (page: WhiteboardPage, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingPageId(page.id);
    setRenameText(page.name);
  };

  // Save inline rename
  const handleSaveRename = (pageId: string) => {
    if (!renameText.trim()) {
      setEditingPageId(null);
      return;
    }
    setPages((prev) =>
      prev.map((p) =>
        p.id === pageId ? { ...p, name: renameText.trim(), updatedAt: Date.now() } : p,
      ),
    );
    setEditingPageId(null);
  };

  return (
    <div
      ref={containerRef}
      className={`whiteboard-pages-bar-container ${className}`}
      data-testid="whiteboard-pages-bar"
      style={{
        position: "absolute",
        bottom: "68px",
        left: "16px",
        zIndex: isOpen ? SZ_LAYERS.PANELS : SZ_LAYERS.FLOATING_CONTROLS,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        pointerEvents: "auto",
        maxWidth: "calc(100vw - 32px)",
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      {/* 1. Expandable Drawer (Emerges Upward) */}
      {isOpen && (
        <div
          data-testid="whiteboard-pages-drawer"
          className="sz-glass-elevated"
          style={{
            ...glassSurfaceStyle("elevated"),
            marginBottom: "8px",
            width: "min(680px, calc(100vw - 32px))",
            maxHeight: "440px",
            borderRadius: "22px 22px 14px 14px",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            animation: "szGlassPopIn 200ms var(--sz-ease-liquid)",
          }}
        >
          {/* Drawer Header */}
          <div
            style={{
              padding: "12px 18px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid var(--sz-glass-border-ambient)",
              background: "var(--sz-glass-bg-primary)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <line x1="3" y1="9" x2="21" y2="9" />
                <line x1="9" y1="21" x2="9" y2="9" />
              </svg>
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                Whiteboard Pages ({pages.length})
              </span>
              <span style={{ fontSize: "11px", color: "#64748b" }}>
                Organize sections & student notes
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {isTeacher && (
                <button
                  type="button"
                  data-testid="add-whiteboard-page-btn"
                  onClick={handleAddPage}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "5px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#ffffff",
                    backgroundColor: "#2563eb",
                    border: "none",
                    borderRadius: "8px",
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(37, 99, 235, 0.25)",
                  }}
                  title="Create new page"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span>Add Page</span>
                </button>
              )}

              <button
                type="button"
                data-testid="collapse-whiteboard-pages-btn"
                onClick={() => setIsOpen(false)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "28px",
                  height: "28px",
                  borderRadius: "6px",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  backgroundColor: "#ffffff",
                  color: "#64748b",
                  cursor: "pointer",
                }}
                title="Collapse Pages (Esc)"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            </div>
          </div>

          {/* Drawer Pages List */}
          <div
            style={{
              padding: "14px 18px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
              gap: "10px",
              overflowY: "auto",
              maxHeight: "340px",
            }}
          >
            {pages.map((p, idx) => {
              const isActive = p.id === activePageId;
              const isEditing = editingPageId === p.id;
              const isDeleting = deletingPageId === p.id;

              return (
                <div
                  key={p.id}
                  data-testid={`whiteboard-page-card-${p.id}`}
                  onClick={() => handleSwitchPage(p.id)}
                  className={isActive ? "sz-glass-interactive is-active" : "sz-glass-interactive"}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: "10px 12px",
                    borderRadius: "14px",
                    cursor: "pointer",
                    position: "relative",
                  }}
                >
                  {/* Card Header: Number & Elements count */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        padding: "2px 6px",
                        borderRadius: "4px",
                        backgroundColor: isActive ? "#2563eb" : "#e2e8f0",
                        color: isActive ? "#ffffff" : "#475569",
                      }}
                    >
                      Page {idx + 1}
                    </span>
                    <span style={{ fontSize: "10px", color: "#94a3b8" }}>
                      {p.elements?.length || 0} items
                    </span>
                  </div>

                  {/* Card Body: Title (or Inline Rename Input) */}
                  {isEditing ? (
                    <div
                      style={{ display: "flex", alignItems: "center", gap: "4px" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveRename(p.id);
                          if (e.key === "Escape") setEditingPageId(null);
                        }}
                        autoFocus
                        style={{
                          width: "100%",
                          padding: "4px 6px",
                          fontSize: "12px",
                          fontWeight: 600,
                          borderRadius: "4px",
                          border: "1px solid #2563eb",
                          outline: "none",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(p.id)}
                        style={{
                          padding: "3px 6px",
                          fontSize: "10px",
                          fontWeight: 700,
                          backgroundColor: "#2563eb",
                          color: "#ffffff",
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                        }}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: 600,
                        color: isActive ? "#1e40af" : "#1e293b",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        marginBottom: "8px",
                      }}
                      title={p.name}
                    >
                      {p.name}
                    </div>
                  )}

                  {/* Delete Confirmation Warning */}
                  {isDeleting ? (
                    <div
                      style={{
                        marginTop: "4px",
                        padding: "6px",
                        backgroundColor: "#fef2f2",
                        border: "1px solid #fecaca",
                        borderRadius: "6px",
                        fontSize: "11px",
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div style={{ color: "#b91c1c", fontWeight: 600, marginBottom: "4px" }}>
                        Delete this page?
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          type="button"
                          onClick={(e) => handleConfirmDelete(p.id, e)}
                          style={{
                            padding: "2px 8px",
                            backgroundColor: "#dc2626",
                            color: "#ffffff",
                            fontSize: "10px",
                            fontWeight: 700,
                            borderRadius: "4px",
                            border: "none",
                            cursor: "pointer",
                          }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingPageId(null);
                          }}
                          style={{
                            padding: "2px 8px",
                            backgroundColor: "#ffffff",
                            color: "#64748b",
                            fontSize: "10px",
                            fontWeight: 600,
                            borderRadius: "4px",
                            border: "1px solid #cbd5e1",
                            cursor: "pointer",
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Page Actions (Teacher only) */
                    isTeacher && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginTop: "auto",
                          paddingTop: "6px",
                          borderTop: "1px solid rgba(226, 232, 240, 0.6)",
                        }}
                      >
                        <div style={{ display: "flex", gap: "2px" }}>
                          <button
                            type="button"
                            onClick={(e) => handleMovePage(p.id, -1, e)}
                            disabled={idx === 0}
                            style={{
                              padding: "2px 4px",
                              backgroundColor: "transparent",
                              border: "none",
                              color: idx === 0 ? "#cbd5e1" : "#64748b",
                              cursor: idx === 0 ? "not-allowed" : "pointer",
                            }}
                            title="Move Left"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="15 18 9 12 15 6" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleMovePage(p.id, 1, e)}
                            disabled={idx === pages.length - 1}
                            style={{
                              padding: "2px 4px",
                              backgroundColor: "transparent",
                              border: "none",
                              color: idx === pages.length - 1 ? "#cbd5e1" : "#64748b",
                              cursor: idx === pages.length - 1 ? "not-allowed" : "pointer",
                            }}
                            title="Move Right"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </button>
                        </div>

                        <div style={{ display: "flex", gap: "4px" }}>
                          <button
                            type="button"
                            onClick={(e) => handleStartRename(p, e)}
                            style={{
                              padding: "2px 4px",
                              backgroundColor: "transparent",
                              border: "none",
                              color: "#64748b",
                              cursor: "pointer",
                            }}
                            title="Rename Page"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleDuplicatePage(p, e)}
                            style={{
                              padding: "2px 4px",
                              backgroundColor: "transparent",
                              border: "none",
                              color: "#64748b",
                              cursor: "pointer",
                            }}
                            title="Duplicate Page"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingPageId(p.id);
                            }}
                            style={{
                              padding: "2px 4px",
                              backgroundColor: "transparent",
                              border: "none",
                              color: "#ef4444",
                              cursor: "pointer",
                            }}
                            title="Delete Page"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Compact Bottom Arrow Trigger Pill */}
      <button
        type="button"
        data-testid="whiteboard-pages-trigger-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        className={isOpen ? "sz-glass-button sz-glass-button--primary" : "sz-glass-floating sz-glass-button"}
        style={{
          ...(isOpen ? {} : glassSurfaceStyle("floating")),
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          padding: "6px 14px",
          borderRadius: SZ_GLASS.radiusPill,
          cursor: "pointer",
          fontSize: "12px",
          fontWeight: 600,
        }}
        title="Toggle Whiteboard Pages Drawer"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
        >
          <polyline points="18 15 12 9 6 15" />
        </svg>

        <span>
          Pages ({activeIndex + 1}/{pages.length}):{" "}
          <strong style={{ fontWeight: 700 }}>{activePage?.name || "Page 1"}</strong>
        </span>
      </button>
    </div>
  );
};
