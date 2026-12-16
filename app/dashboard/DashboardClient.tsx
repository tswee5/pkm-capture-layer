"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { AppNav } from "@/components/AppNav";
import { ItemCard } from "@/components/ItemCard";
import { QuickCapture } from "@/components/QuickCapture";
import { NoteCard } from "@/components/NoteCard";
import { NoteEditor, type NoteDraft } from "@/components/NoteEditor";
import { FilterBar, type DepthFilter, type KindFilter, type ReadFilter } from "@/components/FilterBar";
import { groupByDay } from "@/lib/feedDates";
import { pathLabel, withDescendants } from "@/lib/folderTree";
import type { Article, DepthFlag, Folder, Topic } from "@/types";

interface DashboardClientProps {
  userEmail?: string;
}

export function DashboardClient({ userEmail }: DashboardClientProps) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [tags, setTags] = useState<Topic[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  // null = editor closed, "new" = new note, otherwise the note being edited.
  const [editingNote, setEditingNote] = useState<Article | "new" | null>(null);
  const [depthFilter, setDepthFilter] = useState<DepthFilter>("all");
  const [search, setSearch] = useState("");
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "error" | "disconnected">("idle");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    if (type === "error") return;
    setTimeout(() => setToast(null), 4000);
  };

  const loadArticles = useCallback(async () => {
    const params = new URLSearchParams({ feed: "1" });
    if (kindFilter !== "all") params.set("kind", kindFilter);
    if (kindFilter !== "note") {
      if (depthFilter !== "all") params.set("depth_flag", depthFilter);
      if (readFilter !== "all") params.set("read", readFilter);
    }
    if (search.trim()) params.set("q", search.trim());
    const res = await fetch(`/api/articles?${params.toString()}`);
    if (res.ok) setArticles(await res.json());
  }, [kindFilter, depthFilter, search, readFilter]);

  const loadTags = useCallback(async () => {
    const res = await fetch("/api/topics");
    if (res.ok) setTags(await res.json());
  }, []);

  useEffect(() => {
    fetch("/api/folders")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setFolders(data.folders))
      .catch(() => {}); // cards still work; the folder list is just empty
  }, []);

  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag for an in-flight fetch triggered by filter changes, not a render-time computation
    setLoading(true);
    Promise.all([loadArticles(), loadTags()]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadArticles, loadTags]);

  // Pull new X bookmarks into the feed. Throttled server-side to once a
  // minute unless forced (the Sync button). Captures also sync first, server
  // side, so bookmark-vs-link order holds even without this — see
  // estimateBookmarkTimes in lib/twitter.ts.
  const syncBookmarks = useCallback(
    async (force: boolean) => {
      setSyncState("syncing");
      try {
        const res = await fetch(`/api/sync/twitter${force ? "?force=1" : ""}`, { method: "POST" });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setSyncState("error");
          if (force) showToast(`Couldn't sync X bookmarks: ${body.error ?? res.statusText}`, "error");
          return;
        }
        if (body.connected === false) {
          setSyncState("disconnected");
          return;
        }
        setSyncState("idle");
        if (body.inserted > 0) {
          await loadArticles();
          if (force) showToast(`Added ${body.inserted} new bookmark${body.inserted > 1 ? "s" : ""}`, "success");
        } else if (force) {
          showToast("No new bookmarks", "success");
        }
      } catch {
        setSyncState("error");
      }
    },
    [loadArticles],
  );

  useEffect(() => {
    // Once per page load; filter changes shouldn't re-sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kicks off an async fetch; state updates happen after it resolves
    syncBookmarks(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateArticleLocally = (id: string, patch: Partial<Article>) => {
    setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleCapture = async (input: {
    url: string;
    notes?: string;
    quote?: string;
    depth_flag?: DepthFlag | null;
    tag_ids: string[];
  }): Promise<boolean> => {
    try {
      const res = await fetch("/api/articles/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(`Couldn't save that link: ${body.error ?? res.statusText}`, "error");
        return false;
      }
      const article = await res.json();
      if (article.merged) {
        setArticles((prev) => [article, ...prev.filter((a) => a.id !== article.id)]);
        showToast(
          article.quoteAdded && !article.noteAppended
            ? "Quote added to existing item"
            : "Added to existing item",
          "success",
        );
      } else {
        setArticles((prev) => [article, ...prev]);
      }
      loadTags();
      return true;
    } catch {
      showToast("Couldn't save that link — check your connection.", "error");
      return false;
    }
  };

  const handleSaveNote = async (draft: NoteDraft): Promise<boolean> => {
    const existing = editingNote === "new" ? null : editingNote;
    try {
      const res = await fetch(existing ? `/api/notes/${existing.id}` : "/api/notes", {
        method: existing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(existing ? { title: draft.title, body: draft.body } : draft),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(`Couldn't save that note: ${body.error ?? res.statusText}`, "error");
        return false;
      }
      const note: Article = await res.json();
      setArticles((prev) =>
        existing ? prev.map((a) => (a.id === note.id ? note : a)) : [note, ...prev],
      );
      showToast("Note saved", "success");
      loadTags();
      return true;
    } catch {
      showToast("Couldn't save that note — check your connection.", "error");
      return false;
    }
  };

  const handleDeleteHighlight = async (articleId: string, highlightId: string) => {
    setArticles((prev) =>
      prev.map((a) =>
        a.id === articleId
          ? { ...a, highlights: (a.highlights ?? []).filter((h) => h.id !== highlightId) }
          : a,
      ),
    );
    await fetch(`/api/highlights/${highlightId}`, { method: "DELETE" });
  };

  const handleSaveNotes = async (id: string, personal_notes: string) => {
    updateArticleLocally(id, { personal_notes });
    await fetch("/api/articles/triage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ article_id: id, personal_notes }),
    });
  };

  const handleSaveTitle = async (id: string, headline: string) => {
    updateArticleLocally(id, { headline });
    const res = await fetch("/api/articles/triage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ article_id: id, headline }),
    });
    if (!res.ok) showToast("Couldn't save the title change.", "error");
  };

  const handleToggleRead = async (id: string, read: boolean) => {
    const read_at = read ? new Date().toISOString() : null;
    updateArticleLocally(id, { read_at });
    const res = await fetch("/api/articles/triage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ article_id: id, read }),
    });
    if (!res.ok) {
      updateArticleLocally(id, { read_at: read ? null : read_at });
      showToast("Couldn't update read status.", "error");
    }
  };

  const handleSetReadingMode = async (id: string, depth_flag: DepthFlag | null) => {
    updateArticleLocally(id, { depth_flag });
    await fetch("/api/articles/triage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ article_id: id, depth_flag }),
    });
  };

  const handleToggleTag = async (articleId: string, tagId: string, linked: boolean) => {
    const article = articles.find((a) => a.id === articleId);
    if (!article) return;
    const tag = tags.find((t) => t.id === tagId);
    const nextTags = linked
      ? [...(article.topics ?? []), tag!]
      : (article.topics ?? []).filter((t) => t.id !== tagId);
    updateArticleLocally(articleId, { topics: nextTags });

    if (linked) {
      await fetch("/api/articles/link-topic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ article_id: articleId, topic_id: tagId }),
      });
    } else {
      await fetch(`/api/articles/link-topic?article_id=${articleId}&topic_id=${tagId}`, {
        method: "DELETE",
      });
    }
    loadTags();
  };

  const handleMove = async (id: string, folder_id: string | null) => {
    const previous = articles.find((a) => a.id === id)?.folder_id ?? null;
    updateArticleLocally(id, { folder_id });
    const res = await fetch("/api/articles/folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ article_id: id, folder_id }),
    }).catch(() => null);
    if (res?.ok) {
      showToast(`Moved to ${pathLabel(folders, folder_id)}`, "success");
    } else {
      updateArticleLocally(id, { folder_id: previous });
      showToast("Couldn't move that item.", "error");
    }
  };

  const handleCreateTag = async (name: string): Promise<Topic | void> => {
    const res = await fetch("/api/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const tag = await res.json();
      setTags((prev) => [...prev, tag]);
      return tag;
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this saved item? This can't be undone.")) return;
    setArticles((prev) => prev.filter((a) => a.id !== id));
    await fetch(`/api/articles/${id}`, { method: "DELETE" });
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  // Filters are applied server-side on load; re-apply them here so toggling an
  // item's read state / depth from its card drops it out of a filtered view
  // immediately instead of on the next reload.
  const selectedTags = selectedTagId ? withDescendants(tags, selectedTagId) : null;
  const visibleArticles = articles.filter((a) => {
    if (selectedTags && !(a.topics ?? []).some((t) => selectedTags.has(t.id))) return false;
    if (a.source === "note") {
      return kindFilter === "note" || (kindFilter === "all" && readFilter === "all" && depthFilter === "all");
    }
    if (kindFilter === "note") return false;
    if (readFilter === "unread" && a.read_at) return false;
    if (readFilter === "read" && !a.read_at) return false;
    if (depthFilter === "none" && a.depth_flag) return false;
    if ((depthFilter === "deep" || depthFilter === "surface") && a.depth_flag !== depthFilter) return false;
    return true;
  });

  // Date markers follow the feed's sort key (last_captured_at), so a
  // re-shared link shows under the day it was last captured.
  const { days, months } = useMemo(
    () => groupByDay(visibleArticles, (a) => a.last_captured_at ?? a.created_at),
    [visibleArticles],
  );

  const jumpToMonth = (monthKey: string) => {
    document.getElementById(`month-${monthKey}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="text-lg font-semibold tracking-tight text-text-primary">Capture</span>
          <AppNav current="feed" />
        </div>
        <div className="flex items-center gap-3">
          {syncState === "disconnected" || syncState === "error" ? (
            <a
              href="/api/auth/twitter"
              className="text-xs text-text-secondary hover:text-text-primary"
              title={syncState === "error" ? "Bookmark sync failed — reconnecting X usually fixes an expired login" : undefined}
            >
              {syncState === "error" ? "Reconnect X" : "Connect X"}
            </a>
          ) : (
            <button
              onClick={() => syncBookmarks(true)}
              disabled={syncState === "syncing"}
              className="text-xs text-text-secondary hover:text-text-primary disabled:opacity-60"
            >
              {syncState === "syncing" ? "Syncing X…" : "Sync X"}
            </button>
          )}
          {userEmail && <span className="hidden text-xs text-text-secondary sm:inline">{userEmail}</span>}
          <button onClick={handleSignOut} className="text-xs text-text-secondary hover:text-text-primary">
            Sign out
          </button>
        </div>
      </header>

      <QuickCapture allTags={tags} onCreateTag={handleCreateTag} onCapture={handleCapture} />

      <button
        onClick={() => setEditingNote("new")}
        className="-mt-2 min-h-touch rounded-card border border-border bg-surface px-4 text-sm font-medium text-text-primary hover:border-accent"
      >
        + New note
      </button>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        tags={tags}
        selectedTagId={selectedTagId}
        onSelectTag={setSelectedTagId}
        kindFilter={kindFilter}
        onKindFilterChange={setKindFilter}
        depthFilter={depthFilter}
        onDepthFilterChange={setDepthFilter}
        readFilter={readFilter}
        onReadFilterChange={setReadFilter}
      />

      {months.length > 1 && (
        <nav aria-label="Jump to month" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <span className="shrink-0 self-center text-xs font-medium uppercase tracking-wide text-text-secondary">
            Jump to
          </span>
          {months.map((m) => (
            <button
              key={m.key}
              onClick={() => jumpToMonth(m.key)}
              className="min-h-[28px] shrink-0 rounded-full border border-border px-2.5 py-0.5 text-xs text-text-secondary hover:text-text-primary"
            >
              {m.label}
              <span className="ml-1 tabular-nums">{m.count}</span>
            </button>
          ))}
        </nav>
      )}

      <main className="flex flex-col gap-3">
        {loading ? (
          <p className="text-sm text-text-secondary">Loading...</p>
        ) : visibleArticles.length === 0 ? (
          <p className="text-sm text-text-secondary">
            {articles.length === 0 && kindFilter === "all" && readFilter === "all" && depthFilter === "all" && !search.trim()
              ? "Nothing saved yet — paste a link or write a note above to get started."
              : "Nothing matches these filters."}
          </p>
        ) : (
          days.map((day) => (
            <section key={day.key} className="flex flex-col gap-3">
              {day.startsMonth && (
                <h2
                  id={`month-${day.monthKey}`}
                  className="scroll-mt-4 pt-3 text-base font-semibold tracking-tight text-text-primary first:pt-0"
                >
                  {day.monthLabel}
                </h2>
              )}
              <div className="sticky top-0 z-10 -mx-1 flex items-center gap-2 bg-bg/90 px-1 py-1.5 backdrop-blur">
                <span className="text-xs font-semibold text-text-primary">{day.label}</span>
                <span className="text-xs text-text-secondary">· {day.items.length}</span>
                <span className="h-px flex-1 bg-border" />
              </div>
              {day.items.map((article) => article.source === "note" ? (
            <NoteCard
              key={article.id}
              note={article}
              allTags={tags}
              folders={folders}
              onMove={(folderId) => handleMove(article.id, folderId)}
              onEdit={() => setEditingNote(article)}
              onToggleTag={(tagId, linked) => handleToggleTag(article.id, tagId, linked)}
              onCreateTag={handleCreateTag}
              onDelete={() => handleDelete(article.id)}
            />
              ) : (
            <ItemCard
              key={article.id}
              article={article}
              allTags={tags}
              folders={folders}
              onMove={(folderId) => handleMove(article.id, folderId)}
              onSaveNotes={(notes) => handleSaveNotes(article.id, notes)}
              onSaveTitle={(headline) => handleSaveTitle(article.id, headline)}
              onSetReadingMode={(mode) => handleSetReadingMode(article.id, mode)}
              onToggleRead={(read) => handleToggleRead(article.id, read)}
              onToggleTag={(tagId, linked) => handleToggleTag(article.id, tagId, linked)}
              onCreateTag={handleCreateTag}
              onDelete={() => handleDelete(article.id)}
              onDeleteHighlight={(highlightId) => handleDeleteHighlight(article.id, highlightId)}
            />
              ))}
            </section>
          ))
        )}
      </main>

      {editingNote && (
        <NoteEditor
          note={editingNote === "new" ? null : editingNote}
          allTags={tags}
          onCreateTag={handleCreateTag}
          onSave={handleSaveNote}
          onClose={(draftKept) => {
            setEditingNote(null);
            if (draftKept) showToast("Not saved yet — your draft is kept on this device.", "success");
          }}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 max-w-md rounded-control px-4 py-3 text-sm font-medium text-white shadow-lg transition-all ${
            toast.type === "success" ? "bg-keep" : "bg-purge"
          }`}
        >
          <div className="flex items-start gap-3">
            <span className="whitespace-pre-wrap break-words">{toast.message}</span>
            {toast.type === "error" && (
              <button
                onClick={() => setToast(null)}
                className="shrink-0 opacity-80 hover:opacity-100"
                aria-label="Dismiss"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
