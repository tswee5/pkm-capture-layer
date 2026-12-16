"use client";

// The one copy of items, tags and folders that every screen reads, and every
// change the UI can make to them. It lives in the shared layout, so moving
// between screens never reloads, and sorting an item updates all of them.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/components/app/send";
import { allDrafts, draftStore, localNote, NOT_SAVED } from "@/lib/editor/drafts";
import { compareNames, pathLabel, withDescendants } from "@/lib/folderTree";
import { READING_MODE_LABELS } from "@/lib/depth";
import { isSourceTag } from "@/lib/tags";
import type { Article, CaptureInput, DepthFlag, Folder, Topic } from "@/types";

export type SyncState = "idle" | "syncing" | "error" | "disconnected";
// Tags picked lately on this device, newest first.
const USED_TAGS_KEY = "capture-used-tags";
function usedTagIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(USED_TAGS_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
function markTagUsed(id: string) {
  try {
    localStorage.setItem(USED_TAGS_KEY, JSON.stringify([id, ...usedTagIds().filter((t) => t !== id)].slice(0, 5)));
  } catch {
    // Storage is full or blocked; only the suggested order is affected.
  }
}

// The server's items, plus notes it doesn't have yet: ones being written
// offline, and text saved after this list was requested.
function withNotesOnDevice(fresh: Article[], prev: Article[] | null): Article[] {
  const have = new Set(fresh.map((a) => a.id));
  const drafts = allDrafts().filter((d) => d.draft.base === null && !have.has(d.id)).map((d) => localNote(d.id, d.draft));
  const drafted = new Set(drafts.map((a) => a.id));
  const unsaved = (prev ?? []).filter((a) => a.note_revision === NOT_SAVED && !have.has(a.id) && !drafted.has(a.id));
  const known = new Map((prev ?? []).map((a) => [a.id, a]));
  return [
    ...drafts,
    ...unsaved,
    ...fresh.map((a) => {
      const mine = known.get(a.id);
      return mine && mine.note_revision > a.note_revision
        ? { ...a, headline: mine.headline, personal_notes: mine.personal_notes, note_revision: mine.note_revision, note_edited_at: mine.note_edited_at }
        : a;
    }),
  ];
}

type Drag = { kind: "item" | "folder"; id: string };
interface Toast {
  text: string;
  error?: boolean;
  action?: { label: string; run: () => void };
}

function useAppDataValue(userEmail: string | undefined) {
  const router = useRouter();
  const [items, setItems] = useState<Article[] | null>(null);
  const [tags, setTags] = useState<Topic[]>([]);
  const [folderRows, setFolderRows] = useState<Folder[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [toast, setToast] = useState<Toast | null>(null);
  // A new note joins the items once something is typed in it.
  const [blankNote, setBlankNote] = useState<Article | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const captureDialog = useRef<HTMLDialogElement>(null);

  const say = useCallback((text: string, extra: Omit<Toast, "text"> = {}) => setToast({ text, ...extra }), []);

  useEffect(() => {
    if (!toast || toast.error) return; // errors stay until dismissed
    const timer = setTimeout(() => setToast(null), toast.action ? 10000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadItems = useCallback(async () => {
    const { data, error } = await send<Article[]>("/api/articles?feed=1&all=1");
    if (error !== null) return error;
    setItems((prev) => withNotesOnDevice(data, prev));
    return null;
  }, []);
  const loadTags = useCallback(async () => {
    const { data } = await send<Topic[]>("/api/topics");
    if (data) setTags(data);
  }, []);
  const loadFolders = useCallback(async () => {
    const { data, error } = await send<{ folders: Folder[] }>("/api/folders");
    if (data) setFolderRows(data.folders);
    return error;
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    const [itemsError] = await Promise.all([loadItems(), loadTags(), loadFolders()]);
    if (itemsError) setLoadError(itemsError);
  }, [loadItems, loadTags, loadFolders]);

  // Pulls in new X bookmarks. Throttled server-side to once a minute unless
  // forced. Captures also sync first, server-side, so bookmark-vs-link order
  // holds without this (see estimateBookmarkTimes in lib/twitter.ts).
  const syncX = useCallback(
    async (force: boolean) => {
      setSyncState("syncing");
      const { data, error } = await send<{ connected: boolean; inserted: number }>(
        `/api/sync/twitter${force ? "?force=1" : ""}`,
        "POST",
      );
      if (error !== null) {
        setSyncState("error");
        if (force) say(`Couldn't sync X bookmarks: ${error}`, { error: true });
        return;
      }
      setSyncState(data.connected ? "idle" : "disconnected");
      if (data.inserted > 0) await loadItems();
      if (force && data.connected) {
        say(data.inserted > 0 ? `Added ${data.inserted} new bookmark${data.inserted > 1 ? "s" : ""}` : "No new bookmarks");
      }
    },
    [loadItems, say],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starts the first load; state changes when it resolves
    load();
    syncX(false);
  }, [load, syncX]);

  // Text that never reached the server, from an earlier visit. Opening the note
  // saves it (or asks, if the note has changed since).
  const loaded = items !== null;
  useEffect(() => {
    const left = loaded ? allDrafts()[0] : undefined;
    if (!left || new URLSearchParams(window.location.search).get("note") === left.id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, when the first load finishes
    say("A note has text that wasn't saved", {
      action: { label: "Open", run: () => { setToast(null); router.push(`/notes?note=${left.id}`); } },
    });
  }, [loaded, say, router]);

  // "Substack" is shown as a source, so it isn't offered as a topic.
  const topicTags = useMemo(() => tags.filter((t) => !isSourceTag(t)), [tags]);

  // Counted from the items on hand, so moving one updates them at once.
  const folders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items ?? []) {
      if (item.folder_id) counts.set(item.folder_id, (counts.get(item.folder_id) ?? 0) + 1);
    }
    return folderRows.map((f) => ({ ...f, item_count: counts.get(f.id) ?? 0 }));
  }, [items, folderRows]);

  const patchLocal = (id: string, patch: Partial<Article>) =>
    setItems((prev) => prev && prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const upsertLocal = (item: Article) =>
    setItems((prev) => [item, ...(prev ?? []).filter((a) => a.id !== item.id)]);

  // Shows a change straight away and puts the old value back if saving fails.
  const change = async (
    id: string,
    patch: Partial<Article>,
    request: () => ReturnType<typeof send>,
    failed: string,
  ): Promise<boolean> => {
    const before = items?.find((a) => a.id === id);
    if (!before) return false;
    patchLocal(id, patch);
    const { error } = await request();
    if (error === null) return true;
    patchLocal(id, Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof Article]])));
    say(`${failed}: ${error}`, { error: true });
    return false;
  };
  const triage = (id: string, body: object) => () => send("/api/articles/triage", "POST", { article_id: id, ...body });

  const saveNotes = (id: string, personal_notes: string) =>
    change(id, { personal_notes }, triage(id, { personal_notes }), "Couldn't save your note");
  const saveTitle = (id: string, headline: string) =>
    change(id, { headline }, triage(id, { headline }), "Couldn't save the title");
  const setRead = (id: string, read: boolean) =>
    change(id, { read_at: read ? new Date().toISOString() : null }, triage(id, { read }), "Couldn't update read status");

  const setDepth = async (id: string, depth_flag: DepthFlag | null) => {
    const before = items?.find((a) => a.id === id)?.depth_flag ?? null;
    const ok = await change(id, { depth_flag }, triage(id, { depth_flag }), "Couldn't change the depth");
    if (!ok) return;
    const label = depth_flag && READING_MODE_LABELS[depth_flag];
    say(!label ? "Back in your Inbox" : before ? `Changed to ${label}` : `Moved to Library as ${label}`, {
      action: {
        label: "Undo",
        run: async () => {
          setToast(null);
          patchLocal(id, { depth_flag: before });
          const { error } = await triage(id, { depth_flag: before })();
          if (error === null) return;
          patchLocal(id, { depth_flag });
          say(`Couldn't undo that: ${error}`, { error: true });
        },
      },
    });
  };

  const toggleTag = async (id: string, tag: Topic, linked: boolean) => {
    const topics = items?.find((a) => a.id === id)?.topics ?? [];
    await change(
      id,
      { topics: linked ? [...topics, tag] : topics.filter((t) => t.id !== tag.id) },
      () =>
        linked
          ? send("/api/articles/link-topic", "POST", { article_id: id, topic_id: tag.id })
          : send(`/api/articles/link-topic?article_id=${id}&topic_id=${tag.id}`, "DELETE"),
      "Couldn't change the tag",
    );
    loadTags();
  };

  const createTag = async (name: string): Promise<Topic | void> => {
    const existing = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing; // includes "Substack", which the picker leaves out
    const { data, error } = await send<Topic>("/api/topics", "POST", { name });
    if (error !== null) return say(`Couldn't create the tag: ${error}`, { error: true });
    setTags((prev) => [...prev, data].sort((a, b) => compareNames(a.name, b.name)));
    return data;
  };

  const deleteHighlight = (id: string, highlightId: string) => {
    const highlights = items?.find((a) => a.id === id)?.highlights ?? [];
    return change(
      id,
      { highlights: highlights.filter((h) => h.id !== highlightId) },
      () => send(`/api/highlights/${highlightId}`, "DELETE"),
      "Couldn't delete the quote",
    );
  };

  const moveItem = async (id: string, folder_id: string | null) => {
    const ok = await change(
      id,
      { folder_id },
      () => send("/api/articles/folder", "POST", { article_id: id, folder_id }),
      "Couldn't move it",
    );
    if (ok) say(`Moved to ${pathLabel(folders, folder_id)}`);
  };

  // Back in its old place: the list is kept in saved order.
  const putBack = (item: Article) =>
    setItems((prev) =>
      prev &&
      [...prev.filter((a) => a.id !== item.id), { ...item, deleted_at: null }].sort((a, b) =>
        b.last_captured_at.localeCompare(a.last_captured_at),
      ),
    );

  const restore = async (item: Article): Promise<boolean> => {
    setToast(null);
    const { error } = await send(`/api/articles/${item.id}/restore`, "POST");
    if (error !== null) {
      say(`Couldn't restore it: ${error}`, { error: true });
      return false;
    }
    putBack(item);
    say("Restored");
    return true;
  };

  const purge = async (item: Article) => {
    setItems((prev) => prev && prev.filter((a) => a.id !== item.id));
    const { error } = await send(`/api/articles/${item.id}`, "DELETE");
    if (error !== null) {
      putBack(item);
      say(`Couldn't purge it: ${error}`, { error: true });
      return;
    }
    say("Moved to Purged items", { action: { label: "Undo", run: () => restore(item) } });
  };

  // Returns what went wrong, or null. The form shows it, next to the text.
  const capture = async (input: CaptureInput): Promise<string | null> => {
    const { data, error } = await send<Article & { merged: boolean; restored: boolean }>("/api/articles/upload", "POST", input);
    if (error !== null) return error;
    upsertLocal(data);
    loadTags();
    say(
      data.restored
        ? "Restored from Purged items"
        : data.merged
        ? "Already saved, so this was added to it"
        : data.depth_flag
          ? `Saved to Library as ${READING_MODE_LABELS[data.depth_flag]}`
          : "Saved to Inbox",
    );
    return null;
  };

  const findItem = (id: string | null) =>
    items?.find((a) => a.id === id) ?? (id && blankNote?.id === id ? blankNote : undefined);

  const newNote = (folder_id: string | null = null) => {
    // The id is chosen here, so a retried save can't make a second note.
    const note = localNote(crypto.randomUUID(), { title: "", body: "", folder_id });
    setBlankNote(note);
    router.push(`/notes?note=${note.id}`);
  };
  // What the open note's editor saved. Never brings back a purged note.
  const noteChanged = useCallback(
    (id: string, patch: Partial<Article>) =>
      setItems((prev) => prev && prev.map((a) => (a.id === id ? { ...a, ...patch } : a))),
    [],
  );
  // Lists a note the server doesn't have yet.
  const noteStarted = useCallback(
    (note: Article) => setItems((prev) => (prev?.some((a) => a.id === note.id) ? prev : [note, ...(prev ?? [])])),
    [],
  );
  const forgetLocalNote = (id: string) => {
    draftStore(id).write(null);
    setItems((prev) => prev && prev.filter((a) => a.id !== id));
  };

  const folderRequest = async (failed: string, url: string, method: string, body?: object) => {
    const { error } = await send(url, method, body);
    if (error !== null) {
      say(`${failed}: ${error}`, { error: true });
      return false;
    }
    await loadFolders();
    return true;
  };
  const createFolder = (name: string, parent_id: string | null) =>
    folderRequest("Couldn't create the folder", "/api/folders", "POST", { name, parent_id });
  const renameFolder = (id: string, name: string) =>
    folderRequest("Couldn't rename the folder", `/api/folders/${id}`, "PATCH", { name });
  const moveFolder = async (id: string, parent_id: string | null) => {
    if (folders.find((f) => f.id === id)?.parent_id === parent_id) return;
    const ok = await folderRequest("Couldn't move the folder", `/api/folders/${id}`, "PATCH", { parent_id });
    if (ok) say(`Moved to ${parent_id ? pathLabel(folders, parent_id) : "the top level"}`);
  };
  const deleteFolder = async (id: string) => {
    const gone = withDescendants(folders, id);
    const ok = await folderRequest("Couldn't delete the folder", `/api/folders/${id}`, "DELETE");
    // The database moves everything inside to General; match it here.
    if (ok) {
      setItems((prev) =>
        prev && prev.map((a) => (a.folder_id && gone.has(a.folder_id) ? { ...a, folder_id: null } : a)),
      );
    }
    return ok;
  };

  // Drop onto a folder (null = General for items, the top level for folders).
  const dropProps = (targetId: string | null, accepts: Drag["kind"][] = ["item", "folder"]) => {
    const key = targetId ?? "root";
    const ok =
      !!drag &&
      accepts.includes(drag.kind) &&
      !(drag.kind === "folder" && targetId && withDescendants(folders, drag.id).has(targetId));
    return {
      onDragOver: (e: React.DragEvent) => {
        if (!ok) return;
        e.preventDefault();
        setDropTarget(key);
      },
      onDragLeave: () => setDropTarget((t) => (t === key ? null : t)),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setDropTarget(null);
        setDrag(null);
        if (!ok || !drag) return;
        if (drag.kind === "item") moveItem(drag.id, targetId);
        else moveFolder(drag.id, targetId);
      },
    };
  };
  const dragProps = (next: Drag) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", next.id);
      setDrag(next);
    },
    onDragEnd: () => {
      setDrag(null);
      setDropTarget(null);
    },
  });
  const dropRing = (id: string | null) =>
    drag && dropTarget === (id ?? "root") ? "ring-2 ring-inset ring-accent-text" : "";

  return {
    userEmail, items, tags: topicTags, folders, loadError, load,
    syncState, syncX,
    toast, say, dismissToast: () => setToast(null), undo: () => toast?.action?.run(),
    captureDialog, capture,
    findItem, newNote, noteStarted, noteChanged, forgetLocalNote,
    saveNotes, saveTitle, setRead, setDepth, toggleTag, createTag, deleteHighlight, moveItem, purge, restore,
    usedTagIds, markTagUsed,
    createFolder, renameFolder, moveFolder, deleteFolder,
    dropProps, dragProps, dropRing,
  };
}

const AppDataContext = createContext<ReturnType<typeof useAppDataValue> | null>(null);

export function useAppData() {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData needs AppDataProvider above it");
  return value;
}

export function AppDataProvider({ userEmail, children }: { userEmail?: string; children: React.ReactNode }) {
  const app = useAppDataValue(userEmail);
  const { toast } = app;
  return (
    <AppDataContext.Provider value={app}>
      {children}

      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center md:pointer-fine:bottom-6">
        {toast && (
          <div
            className={`pointer-events-auto flex min-h-touch max-w-md items-center gap-2 rounded-control border py-1 pl-4 pr-1 text-sm font-medium shadow-lg ${
              toast.error ? "border-purge bg-purge text-white" : "border-border bg-surface text-text-primary"
            }`}
          >
            <span className="min-w-0 wrap-anywhere py-1">{toast.text}</span>
            {toast.action && (
              <button onClick={toast.action.run} className="min-h-touch shrink-0 px-3 text-accent-text hover:underline">
                {toast.action.label}
              </button>
            )}
            <button onClick={app.dismissToast} aria-label="Dismiss" className="h-11 w-11 shrink-0 text-lg">
              ×
            </button>
          </div>
        )}
      </div>
    </AppDataContext.Provider>
  );
}
