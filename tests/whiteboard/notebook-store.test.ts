import { describe, it, expect, beforeEach } from "vitest";
import {
  createNotebook,
  listNotebooksForOwner,
  listGuestNotebooks,
  renameNotebook,
  deleteNotebook,
  syncNotebookPages,
  associateGuestNotebooksWithUser,
  exportNotebookJsonPayload,
} from "../../codenora-app/src/platform/storage/notebookStore";

describe("notebookStore — Guest Multi-Notebook Persistence & Account Association", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("creates, renames, updates pages, exports, and deletes guest notebooks", () => {
    const nb1 = createNotebook({}, window);
    const nb2 = createNotebook({}, window);
    expect(nb1.title).toBe("Notebook 1");
    expect(nb2.title).toBe("Notebook 2");

    expect(listNotebooksForOwner(null, window)).toHaveLength(2);
    expect(nb1.ownerType).toBe("guest");

    const renamed = renameNotebook(nb1.id, "Physics Chapter 1", window);
    expect(renamed?.title).toBe("Physics Chapter 1");

    const nb3 = createNotebook({}, window);
    expect(nb3.title).toBe("Notebook 1");
    deleteNotebook(nb3.id, window);

    syncNotebookPages(
      nb1.id,
      [
        {
          ...nb1.pages[0],
          elements: [{ id: "el_1", type: "rectangle" } as any],
        },
      ],
      nb1.pages[0].id,
      window,
    );

    const exported = JSON.parse(
      exportNotebookJsonPayload(listNotebooksForOwner(null, window).find((n) => n.id === nb1.id)!),
    );
    expect(exported.source).toBe("SMART ZERO");
    expect(exported.elements).toHaveLength(1);

    const remaining = deleteNotebook(nb2.id, window);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(nb1.id);
  });

  it("associates guest notebooks with an authenticated user account", () => {
    createNotebook({ title: "Guest Sketch" }, window);
    expect(listGuestNotebooks(window)).toHaveLength(1);

    const count = associateGuestNotebooksWithUser("user_123", undefined, "", window);
    expect(count).toBe(1);
    expect(listGuestNotebooks(window)).toHaveLength(0);

    const userNotebooks = listNotebooksForOwner("user_123", window);
    expect(userNotebooks).toHaveLength(1);
    expect(userNotebooks[0].ownerType).toBe("user");
    expect(userNotebooks[0].ownerId).toBe("user_123");
  });
});
