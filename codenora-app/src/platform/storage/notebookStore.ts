/**
 * SMART ZERO Platform — Multi-Notebook Local Persistence & Account Association
 *
 * Manages guest and personal notebooks in localStorage with automatic persistence,
 * multi-page support, JSON/PNG export helpers, and seamless association of guest
 * notebooks when a user signs in or registers.
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

export interface NotebookPageRecord {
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

export interface NotebookRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  ownerType: "guest" | "user";
  ownerId?: string;
  activePageId: string;
  pages: NotebookPageRecord[];
}

export const NOTEBOOKS_STORAGE_KEY = "smart_zero_notebooks_v1";
export const ACTIVE_NOTEBOOK_STORAGE_KEY = "smart_zero_active_notebook_id";

function getStorage(win?: Window | null): Storage | null {
  try {
    if (win?.localStorage) return win.localStorage;
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    // ignore storage access errors
  }
  return null;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultPage(notebookId: string, name = "Page 1", orderIndex = 0): NotebookPageRecord {
  const now = Date.now();
  return {
    id: generateId("page"),
    lessonId: notebookId,
    name,
    orderIndex,
    elements: [],
    createdAt: now,
    updatedAt: now,
    isPublished: true,
  };
}

export function loadAllNotebooks(win?: Window | null): NotebookRecord[] {
  const storage = getStorage(win);
  if (!storage) return [];
  try {
    const raw = storage.getItem(NOTEBOOKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function saveAllNotebooks(notebooks: NotebookRecord[], win?: Window | null): void {
  const storage = getStorage(win);
  if (!storage) return;
  try {
    storage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(notebooks));
  } catch {
    // ignore quota errors
  }
}

export function listNotebooksForOwner(
  ownerId?: string | null,
  win?: Window | null,
): NotebookRecord[] {
  const all = loadAllNotebooks(win);
  if (!ownerId) {
    return all.filter((n) => n.ownerType === "guest");
  }
  return all.filter(
    (n) => (n.ownerType === "user" && n.ownerId === ownerId) || n.ownerType === "guest",
  );
}

export function listGuestNotebooks(win?: Window | null): NotebookRecord[] {
  return loadAllNotebooks(win).filter((n) => n.ownerType === "guest");
}

export function getActiveNotebookId(win?: Window | null): string | null {
  const storage = getStorage(win);
  if (!storage) return null;
  try {
    return storage.getItem(ACTIVE_NOTEBOOK_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setActiveNotebookId(notebookId: string, win?: Window | null): void {
  const storage = getStorage(win);
  if (!storage) return;
  try {
    storage.setItem(ACTIVE_NOTEBOOK_STORAGE_KEY, notebookId);
  } catch {
    // ignore
  }
}

export function getNotebookById(id: string, win?: Window | null): NotebookRecord | null {
  return loadAllNotebooks(win).find((n) => n.id === id) || null;
}

export function getNextNotebookTitle(win?: Window | null): string {
  const all = loadAllNotebooks(win);
  const used = new Set(all.map((n) => n.title.trim().toLowerCase()));
  let index = 1;
  while (used.has(`notebook ${index}`)) {
    index += 1;
  }
  return `Notebook ${index}`;
}

export function createNotebook(
  options?: {
    title?: string;
    ownerId?: string | null;
    initialElements?: readonly ExcalidrawElement[];
  },
  win?: Window | null,
): NotebookRecord {
  const all = loadAllNotebooks(win);
  const now = Date.now();
  const id = generateId("nb");
  const firstPage = createDefaultPage(id, "Page 1", 0);
  if (options?.initialElements?.length) {
    firstPage.elements = options.initialElements;
  }

  const defaultTitle =
    options?.title?.trim() || getNextNotebookTitle(win);

  const notebook: NotebookRecord = {
    id,
    title: defaultTitle,
    createdAt: now,
    updatedAt: now,
    ownerType: options?.ownerId ? "user" : "guest",
    ownerId: options?.ownerId || undefined,
    activePageId: firstPage.id,
    pages: [firstPage],
  };

  saveAllNotebooks([notebook, ...all], win);
  setActiveNotebookId(notebook.id, win);

  // Also seed WhiteboardPagesBar storage key so both stay in sync
  const storage = getStorage(win);
  if (storage) {
    try {
      storage.setItem(`smart_zero_whiteboard_pages_${id}`, JSON.stringify(notebook.pages));
    } catch {}
  }

  return notebook;
}

export function renameNotebook(
  id: string,
  newTitle: string,
  win?: Window | null,
): NotebookRecord | null {
  const trimmed = newTitle.trim();
  if (!trimmed) return null;
  const all = loadAllNotebooks(win);
  let updated: NotebookRecord | null = null;
  const next = all.map((nb) => {
    if (nb.id !== id) return nb;
    updated = { ...nb, title: trimmed, updatedAt: Date.now() };
    return updated;
  });
  if (updated) {
    saveAllNotebooks(next, win);
  }
  return updated;
}

export function deleteNotebook(id: string, win?: Window | null): NotebookRecord[] {
  const all = loadAllNotebooks(win);
  const remaining = all.filter((nb) => nb.id !== id);
  saveAllNotebooks(remaining, win);

  const storage = getStorage(win);
  if (storage) {
    try {
      storage.removeItem(`smart_zero_whiteboard_pages_${id}`);
      if (getActiveNotebookId(win) === id) {
        if (remaining[0]) {
          setActiveNotebookId(remaining[0].id, win);
        } else {
          storage.removeItem(ACTIVE_NOTEBOOK_STORAGE_KEY);
        }
      }
    } catch {}
  }
  return remaining;
}

export function syncNotebookPages(
  id: string,
  pages: NotebookPageRecord[],
  activePageId?: string,
  win?: Window | null,
): void {
  const all = loadAllNotebooks(win);
  const exists = all.some((nb) => nb.id === id);
  if (!exists) return;

  const next = all.map((nb) => {
    if (nb.id !== id) return nb;
    return {
      ...nb,
      pages,
      activePageId: activePageId || nb.activePageId,
      updatedAt: Date.now(),
    };
  });
  saveAllNotebooks(next, win);
}

/**
 * Associates all local guest notebooks with an authenticated user account.
 * Returns the count of newly associated notebooks.
 */
export function associateGuestNotebooksWithUser(
  userId: string,
  token?: string | null,
  apiBaseUrl = "",
  win?: Window | null,
): number {
  if (!userId) return 0;
  const all = loadAllNotebooks(win);
  let count = 0;
  const updated = all.map((nb) => {
    if (nb.ownerType !== "guest") return nb;
    count += 1;
    return {
      ...nb,
      ownerType: "user" as const,
      ownerId: userId,
      updatedAt: Date.now(),
    };
  });

  if (count > 0) {
    saveAllNotebooks(updated, win);

    // Best-effort background sync to backend snapshot API for authenticated persistence
    if (token && typeof fetch === "function") {
      for (const nb of updated) {
        if (nb.ownerId === userId) {
          const activePage =
            nb.pages.find((p) => p.id === nb.activePageId) || nb.pages[0];
          fetch(`${apiBaseUrl}/api/whiteboard/snapshot/lesson/${encodeURIComponent(nb.id)}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              elements: activePage?.elements || [],
              appState: {
                notebookTitle: nb.title,
                pagesCount: nb.pages.length,
              },
            }),
          }).catch(() => {
            // Local persistence already succeeded; ignore offline sync errors
          });
        }
      }
    }
  }

  return count;
}

export function exportNotebookJsonPayload(notebook: NotebookRecord): string {
  const activePage =
    notebook.pages.find((p) => p.id === notebook.activePageId) || notebook.pages[0];
  return JSON.stringify(
    {
      type: "excalidraw",
      version: 2,
      source: "SMART ZERO",
      smartZeroNotebook: {
        id: notebook.id,
        title: notebook.title,
        activePageId: notebook.activePageId,
        pages: notebook.pages,
      },
      elements: activePage?.elements || [],
      appState: activePage?.appState || {},
      files: {},
    },
    null,
    2,
  );
}
