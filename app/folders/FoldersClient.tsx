"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { FolderPicker } from "@/components/FolderPicker";
import { FolderIcon, LinkIcon, NoteIcon } from "@/components/Icons";
import { formatSavedDate } from "@/components/ItemCard";
import { NoteBody } from "@/components/NoteBody";
import { NoteEditor, type NoteDraft } from "@/components/NoteEditor";
import { TagPicker } from "@/components/TagPicker";
import { childrenOf, compareNames, pathLabel, pathTo, withDescendants } from "@/lib/folderTree";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { explicitNoteTitle } from "@/lib/noteTitle";
import type { Article, Folder, Topic } from "@/types";

interface FoldersClientProps {
  folderId: string | null; // "general" = items in no folder
  noteId: string | null;
  linkTitle: string | null;
}

type Drag = { kind: "item" | "folder"; id: string };
type SortBy = "name" | "recent";

const folderHref = (id: string | null) => (id ? `/folders?folder=${id}` : "/folders");
const noteHref = (id: string) => `/folders?note=${id}`;

async function send(url: string, method: string, body?: unknown) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { data, error: null } : { data: null, error: (data.error as string) ?? res.statusText };
  } catch {
    return { data: null, error: "check your connection" };
  }
}

export function FoldersClient({ folderId, noteId, linkTitle }: FoldersClientProps) {
  const router = useRouter();
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [generalCount, setGeneralCount] = useState(0);
  const [tags, setTags] = useState<Topic[]>([]);
  // Tagged with what they were loaded for, so a view never shows the last one's data.
  const [list, setList] = useState<{ key: string; items: Article[] } | null>(null);
  const [note, setNote] = useState<{ id: string; article: Article | null } | null>(null);
  const [missingTitle, setMissingTitle] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ folder: string | null; by: SortBy } | null>(null);
  const [editing, setEditing] = useState<Article | "new" | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const query = search.trim();
  const isGeneral = folderId === "general";
  const all = folders ?? [];
  const folder = isGeneral ? null : (all.find((f) => f.id === folderId) ?? null);
  const realFolderId = folder?.id ?? null;
  const listKey = query ? `q:${query}` : folderId ? `folder:${folderId}` : null;
  const items = list && list.key === listKey ? list.items : null;
  const openNote = note && note.id === noteId ? note : null;
  // General is a pile of everything unfiled, so newest first; folders by name.
  const sortBy: SortBy = sort && sort.folder === folderId ? sort.by : isGeneral ? "recent" : "name";

  const say = (text: string, error = false) => {
    setMessage({ text, error });
    if (!error) setTimeout(() => setMessage((m) => (m?.text === text ? null : m)), 4000);
  };

  const loadFolders = useCallback(async () => {
    const { data, error } = await send("/api/folders", "GET");
    if (error) return setMessage({ text: `Couldn't load folders: ${error}`, error: true });
    setFolders(data.folders);
    setGeneralCount(data.general_count);
  }, []);

  const loadTags = useCallback(async () => {
    const { data } = await send("/api/topics", "GET");
    if (data) setTags(data);
  }, []);

  const loadItems = useCallback(async () => {
    if (!listKey) return;
    const params = new URLSearchParams({ feed: "1" });
    if (query) params.set("q", query);
    else if (folderId) params.set("folder", folderId);
    const { data, error } = await send(`/api/articles?${params}`, "GET");
    if (error) setMessage({ text: `Couldn't load this folder: ${error}`, error: true });
    return { key: listKey, items: (data ?? []) as Article[] };
  }, [listKey, query, folderId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state updates happen after it resolves
    loadFolders();
    loadTags();
  }, [loadFolders, loadTags]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () => loadItems().then((next) => active && next && setList(next)),
      query ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadItems, query]);

  useEffect(() => {
    if (!noteId) return;
    let active = true;
    send(`/api/notes/${noteId}`, "GET").then(({ data }) => active && setNote({ id: noteId, article: data }));
    return () => {
      active = false;
    };
  }, [noteId]);

  useEffect(() => {
    if (!linkTitle) return;
    let active = true;
    send(`/api/notes?title=${encodeURIComponent(linkTitle)}`, "GET").then(({ data }) => {
      if (!active) return;
      if (data?.id) router.replace(noteHref(data.id));
      else setMissingTitle(linkTitle);
    });
    return () => {
      active = false;
    };
  }, [linkTitle, router]);

  const refresh = async () => {
    const [, next] = await Promise.all([loadFolders(), loadItems()]);
    if (next) setList(next);
  };

  const createFolder = async () => {
    const name = window.prompt(folder ? `New folder in "${folder.name}"` : "New folder")?.trim();
    if (!name) return;
    const { error } = await send("/api/folders", "POST", { name, parent_id: realFolderId });
    if (error) return say(`Couldn't create the folder: ${error}`, true);
    await loadFolders();
  };

  const renameFolder = async (target: Folder) => {
    const name = window.prompt("Rename folder", target.name)?.trim();
    if (!name || name === target.name) return;
    const { error } = await send(`/api/folders/${target.id}`, "PATCH", { name });
    if (error) return say(`Couldn't rename the folder: ${error}`, true);
    await loadFolders();
  };

  const moveFolder = async (id: string, parentId: string | null) => {
    if (all.find((f) => f.id === id)?.parent_id === parentId) return;
    const { error } = await send(`/api/folders/${id}`, "PATCH", { parent_id: parentId });
    if (error) return say(`Couldn't move the folder: ${error}`, true);
    await loadFolders();
    say(`Moved to ${parentId ? pathLabel(all, parentId) : "the top level"}`);
  };

  const deleteFolder = async (target: Folder) => {
    const inside = withDescendants(all, target.id);
    const itemCount = all.filter((f) => inside.has(f.id)).reduce((n, f) => n + f.item_count, 0);
    const subfolders = inside.size - 1;
    const parts = [
      subfolders > 0 && `its ${subfolders} subfolder${subfolders > 1 ? "s" : ""} will be deleted too`,
      itemCount > 0 && `${itemCount} item${itemCount > 1 ? "s" : ""} inside will move to General`,
    ].filter(Boolean);
    const effect = parts.join(", and ");
    if (!window.confirm(`Delete "${target.name}"?${effect && ` ${effect[0].toUpperCase()}${effect.slice(1)}.`}`)) return;
    const { error } = await send(`/api/folders/${target.id}`, "DELETE");
    if (error) return say(`Couldn't delete the folder: ${error}`, true);
    if (target.id === folderId) router.push(folderHref(target.parent_id));
    await refresh();
  };

  const moveItem = async (id: string, target: string | null) => {
    const { error } = await send("/api/articles/folder", "POST", { article_id: id, folder_id: target });
    if (error) return say(`Couldn't move it: ${error}`, true);
    setNote((n) => (n?.article?.id === id ? { ...n, article: { ...n.article, folder_id: target } } : n));
    await refresh();
    say(`Moved to ${pathLabel(all, target)}`);
  };

  const deleteItem = async (item: Article) => {
    if (!window.confirm(`Delete "${decodeHtmlEntities(item.headline)}"? This can't be undone.`)) return;
    const { error } = await send(`/api/articles/${item.id}`, "DELETE");
    if (error) return say(`Couldn't delete it: ${error}`, true);
    if (noteId === item.id) router.push(folderHref(item.folder_id ?? "general"));
    await refresh();
  };

  const saveNote = async (draft: NoteDraft): Promise<boolean> => {
    const existing = editing === "new" ? null : editing;
    const { data, error } = existing
      ? await send(`/api/notes/${existing.id}`, "PATCH", { title: draft.title, body: draft.body })
      : await send("/api/notes", "POST", { ...draft, folder_id: realFolderId });
    if (error) {
      say(`Couldn't save that note: ${error}`, true);
      return false;
    }
    if (existing) setNote({ id: data.id, article: data });
    else router.push(noteHref(data.id));
    loadTags();
    await refresh();
    say("Note saved");
    return true;
  };

  const toggleTag = async (item: Article, tagId: string) => {
    const linked = (item.topics ?? []).some((t) => t.id === tagId);
    const { error } = linked
      ? await send(`/api/articles/link-topic?article_id=${item.id}&topic_id=${tagId}`, "DELETE")
      : await send("/api/articles/link-topic", "POST", { article_id: item.id, topic_id: tagId });
    if (error) return say(`Couldn't change the tag: ${error}`, true);
    const { data } = await send(`/api/notes/${item.id}`, "GET");
    if (data) setNote({ id: item.id, article: data });
    loadTags();
  };

  const createTag = async (name: string): Promise<Topic | void> => {
    const { data, error } = await send("/api/topics", "POST", { name });
    if (error) return say(`Couldn't create the tag: ${error}`, true);
    setTags((prev) => [...prev, data].sort((a, b) => compareNames(a.name, b.name)));
    return data;
  };

  // Drop onto a folder (null = General for items, top level for folders).
  const dropProps = (targetId: string | null, accepts: Drag["kind"][] = ["item", "folder"]) => {
    const key = targetId ?? "root";
    const ok =
      !!drag &&
      accepts.includes(drag.kind) &&
      !(drag.kind === "folder" && targetId && withDescendants(all, drag.id).has(targetId));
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
        if (!ok || !drag) return;
        if (drag.kind === "item") moveItem(drag.id, targetId);
        else moveFolder(drag.id, targetId);
        setDrag(null);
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
    dropTarget === (id ?? "root") ? "ring-2 ring-inset ring-accent" : "";

  const article = openNote?.article ?? null;
  const activeId = noteId ? (article ? (article.folder_id ?? "general") : null) : folderId;
  const crumbs = pathTo(all, activeId);
  const subfolders = childrenOf(all, realFolderId);
  const sorted = items
    ? [...items].sort((a, b) =>
        sortBy === "name" && !query
          ? compareNames(a.headline, b.headline)
          : b.last_captured_at.localeCompare(a.last_captured_at),
      )
    : null;

  const folderRow = (f: Folder) => {
    const nested = childrenOf(all, f.id).length;
    const detail = [
      nested > 0 && `${nested} folder${nested > 1 ? "s" : ""}`,
      (f.item_count > 0 || nested === 0) && `${f.item_count} item${f.item_count === 1 ? "" : "s"}`,
    ].filter(Boolean);
    return (
      <li
        key={f.id}
        {...dragProps({ kind: "folder", id: f.id })}
        {...dropProps(f.id)}
        className={`flex items-center gap-2 rounded-control pr-1 hover:bg-surface ${dropRing(f.id)}`}
      >
        <Link href={folderHref(f.id)} draggable={false} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 px-3 py-2">
          <FolderIcon className="h-5 w-5 shrink-0 text-accent-text" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-text-primary">{f.name}</span>
            <span className="block text-xs text-text-secondary">{detail.join(" · ")}</span>
          </span>
        </Link>
        <RowMenu label={f.name}>
          <MenuButton onClick={() => renameFolder(f)}>Rename</MenuButton>
          <MenuButton onClick={() => deleteFolder(f)} danger>
            Delete
          </MenuButton>
        </RowMenu>
        <FolderPicker
          folders={all}
          currentId={f.parent_id}
          label="Move"
          rootLabel="Top level"
          excludeIds={withDescendants(all, f.id)}
          onPick={(target) => moveFolder(f.id, target)}
          align="right"
        />
      </li>
    );
  };

  const itemRow = (item: Article) => {
    const isNote = item.source === "note";
    const kind = isNote ? "Note" : item.source === "twitter" ? "X bookmark" : (item.domain ?? "Link");
    const content = (
      <>
        {isNote ? (
          <NoteIcon className="h-5 w-5 shrink-0 text-text-secondary" />
        ) : (
          <LinkIcon className="h-5 w-5 shrink-0 text-text-secondary" />
        )}
        <span className="min-w-0">
          <span className="line-clamp-2 wrap-anywhere text-sm font-medium text-text-primary">
            {decodeHtmlEntities(item.headline)}
          </span>
          <span className="block truncate text-xs text-text-secondary">
            {[
              kind,
              query && pathLabel(all, item.folder_id),
              formatSavedDate(item.note_edited_at ?? item.last_captured_at),
              ...(item.topics ?? []).map((t) => t.name),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </>
    );
    const rowClass = "flex min-h-[52px] min-w-0 flex-1 items-center gap-3 px-3 py-2";
    return (
      <li
        key={item.id}
        {...dragProps({ kind: "item", id: item.id })}
        className="flex items-center gap-2 rounded-control pr-1 hover:bg-surface"
      >
        {isNote ? (
          <Link href={noteHref(item.id)} onClick={() => setSearch("")} draggable={false} className={rowClass}>
            {content}
          </Link>
        ) : (
          <a href={item.link ?? undefined} target="_blank" rel="noopener noreferrer" draggable={false} className={rowClass}>
            {content}
          </a>
        )}
        <RowMenu label={item.headline}>
          <MenuButton onClick={() => deleteItem(item)} danger>
            Delete
          </MenuButton>
        </RowMenu>
        <FolderPicker
          folders={all}
          currentId={item.folder_id}
          label="Move"
          onPick={(target) => moveItem(item.id, target)}
          align="right"
        />
      </li>
    );
  };

  const generalRow = (
    <li {...dropProps(null, ["item"])} className={`rounded-control hover:bg-surface ${dropRing(null)}`}>
      <Link href={folderHref("general")} className="flex min-h-[52px] items-center gap-3 px-3 py-2">
        <FolderIcon className="h-5 w-5 shrink-0 text-text-secondary" />
        <span>
          <span className="block text-sm font-medium text-text-primary">General</span>
          <span className="block text-xs text-text-secondary">{generalCount} items not in a folder</span>
        </span>
      </Link>
    </li>
  );

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex items-center gap-2 sm:gap-4">
        <span className="text-lg font-semibold tracking-tight text-text-primary">Capture</span>
        <AppNav current="folders" />
      </header>

      <div className="flex gap-8">
        <aside className="hidden w-60 shrink-0 md:block">
          <nav aria-label="Folders" className="sticky top-6 flex max-h-[calc(100dvh-3rem)] flex-col overflow-y-auto">
            <FolderTree
              folders={all}
              parentId={null}
              activeId={activeId}
              openIds={new Set(crumbs.map((f) => f.id))}
              rowProps={(id) => ({ ...dropProps(id), ring: dropRing(id) })}
            />
            <Link
              href={folderHref("general")}
              aria-current={activeId === "general" ? "page" : undefined}
              className={`mt-1 flex min-h-[34px] items-center gap-2 rounded-control pl-7 pr-2 text-sm ${
                activeId === "general" ? "bg-surface font-medium text-text-primary" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              General
            </Link>
          </nav>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col gap-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all folders..."
            aria-label="Search all folders"
            className="min-h-[40px] w-full rounded-control border border-border bg-surface px-3 text-base text-text-primary outline-none focus:border-accent"
          />

          {!query && (
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-text-secondary">
              <Link href="/folders" className="min-h-[28px] content-center hover:text-text-primary" {...dropProps(null, ["folder"])}>
                Folders
              </Link>
              {(activeId === "general" ? [{ id: "general", name: "General" }] : crumbs).map((f, i, arr) => {
                const last = i === arr.length - 1 && !noteId;
                return (
                  <span key={f.id} className="flex items-center gap-1.5">
                    <span aria-hidden="true">/</span>
                    {last ? (
                      <span aria-current="page" className="font-semibold text-text-primary">{f.name}</span>
                    ) : (
                      <Link href={folderHref(f.id)} className="min-h-[28px] content-center hover:text-text-primary">
                        {f.name}
                      </Link>
                    )}
                  </span>
                );
              })}
            </nav>
          )}

          {query ? (
            sorted === null ? (
              <Muted>Searching...</Muted>
            ) : sorted.length === 0 ? (
              <Muted>Nothing matches &ldquo;{query}&rdquo;.</Muted>
            ) : (
              <ul className="flex flex-col">{sorted.map(itemRow)}</ul>
            )
          ) : linkTitle ? (
            <Muted>
              {missingTitle === linkTitle ? `There's no note called "${linkTitle}" yet.` : "Opening note..."}
            </Muted>
          ) : noteId ? (
            !openNote ? (
              <Muted>Loading...</Muted>
            ) : !article ? (
              <Muted>That note no longer exists.</Muted>
            ) : (
              <article className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setEditing(article)}
                    className="min-h-[36px] rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover"
                  >
                    Edit
                  </button>
                  <FolderPicker folders={all} currentId={article.folder_id} onPick={(target) => moveItem(article.id, target)} />
                  <TagPicker
                    allTags={tags}
                    selectedTagIds={new Set((article.topics ?? []).map((t) => t.id))}
                    onToggleTag={(tagId) => toggleTag(article, tagId)}
                    onCreateTag={createTag}
                  />
                  <button
                    onClick={() => deleteItem(article)}
                    className="ml-auto min-h-[32px] rounded-control px-2 text-xs font-medium text-text-secondary hover:text-purge-text"
                  >
                    Delete
                  </button>
                </div>
                {(article.topics ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(article.topics ?? []).map((t) => (
                      <span key={t.id} className="rounded-full bg-surface px-2.5 py-1 text-xs text-text-secondary">
                        {t.name}
                      </span>
                    ))}
                  </div>
                )}
                {explicitNoteTitle(article) && (
                  <h1 className="wrap-anywhere text-xl font-semibold leading-snug text-text-primary">{article.headline}</h1>
                )}
                <NoteBody markdown={article.personal_notes ?? ""} />
                <p className="text-xs text-text-secondary">
                  {article.note_edited_at
                    ? `Edited ${formatSavedDate(article.note_edited_at)}`
                    : `Added ${formatSavedDate(article.created_at)}`}
                </p>
              </article>
            )
          ) : folders === null ? (
            <Muted>Loading...</Muted>
          ) : folderId && !isGeneral && !folder ? (
            <Muted>That folder no longer exists.</Muted>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setEditing("new")}
                  className="min-h-[36px] rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover"
                >
                  New note
                </button>
                {!isGeneral && (
                  <button
                    onClick={createFolder}
                    className="min-h-[36px] rounded-control border border-border px-4 text-sm font-medium text-text-primary hover:border-accent"
                  >
                    New folder
                  </button>
                )}
                {folderId && (
                  <button
                    onClick={() => setSort({ folder: folderId, by: sortBy === "name" ? "recent" : "name" })}
                    className="ml-auto min-h-[36px] px-2 text-xs font-medium text-text-secondary hover:text-text-primary"
                  >
                    Sorted by {sortBy === "name" ? "name" : "newest"}
                  </button>
                )}
              </div>
              <ul className="flex flex-col">
                {!isGeneral && subfolders.map(folderRow)}
                {!folderId && generalRow}
                {sorted?.map(itemRow)}
              </ul>
              {folderId && sorted === null && <Muted>Loading...</Muted>}
              {folder && subfolders.length === 0 && sorted?.length === 0 && (
                <Muted>This folder is empty. Add a note, or move something here from the feed.</Muted>
              )}
            </>
          )}
        </main>
      </div>

      {editing && (
        <NoteEditor
          note={editing === "new" ? null : editing}
          allTags={tags}
          onCreateTag={createTag}
          onSave={saveNote}
          onClose={(draftKept) => {
            setEditing(null);
            if (draftKept) say("Not saved yet — your draft is kept on this device.");
          }}
        />
      )}

      {message && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 flex max-w-[calc(100vw-3rem)] items-start gap-3 rounded-control px-4 py-3 text-sm font-medium text-white shadow-lg ${
            message.error ? "bg-purge" : "bg-keep"
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} aria-label="Dismiss" className="opacity-80 hover:opacity-100">
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-2 text-sm text-text-secondary">{children}</p>;
}

function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`More options for ${label}`}
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-control text-text-secondary hover:bg-bg hover:text-text-primary"
      >
        ⋯
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            onClick={() => setOpen(false)}
            className="absolute right-0 top-full z-30 mt-1 w-36 rounded-control border border-border bg-surface p-1 shadow-lg"
          >
            {children}
          </div>
        </>
      )}
    </div>
  );
}

function MenuButton({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`min-h-[36px] w-full rounded-control px-2 text-left text-sm hover:bg-bg ${danger ? "text-purge-text" : "text-text-primary"}`}
    >
      {children}
    </button>
  );
}

interface FolderTreeProps {
  folders: Folder[];
  parentId: string | null;
  activeId: string | null;
  openIds: Set<string>; // ancestors of what's on screen start expanded
  rowProps: (id: string) => React.HTMLAttributes<HTMLDivElement> & { ring: string };
  depth?: number;
}

function FolderTree({ depth = 0, ...props }: FolderTreeProps) {
  return (
    <ul>
      {childrenOf(props.folders, props.parentId).map((f) => (
        <FolderTreeRow key={f.id} folder={f} depth={depth} {...props} />
      ))}
    </ul>
  );
}

function FolderTreeRow({ folder, depth, ...props }: Omit<FolderTreeProps, "parentId"> & { folder: Folder; depth: number }) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const hasChildren = props.folders.some((f) => f.parent_id === folder.id);
  const open = toggled ?? props.openIds.has(folder.id);
  const active = props.activeId === folder.id;
  const { ring, ...handlers } = props.rowProps(folder.id);
  return (
    <li>
      <div
        {...handlers}
        style={{ paddingLeft: `${depth * 0.875}rem` }}
        className={`flex min-h-[34px] items-center rounded-control ${active ? "bg-surface" : ""} ${ring}`}
      >
        {hasChildren ? (
          <button
            onClick={() => setToggled(!open)}
            aria-label={`${open ? "Collapse" : "Expand"} ${folder.name}`}
            aria-expanded={open}
            className="h-7 w-7 shrink-0 text-xs text-text-secondary hover:text-text-primary"
          >
            {open ? "▾" : "▸"}
          </button>
        ) : (
          <span className="w-7 shrink-0" />
        )}
        <Link
          href={folderHref(folder.id)}
          aria-current={active ? "page" : undefined}
          className={`min-w-0 flex-1 truncate py-1 pr-2 text-sm ${
            active ? "font-medium text-text-primary" : "text-text-secondary hover:text-text-primary"
          }`}
        >
          {folder.name}
        </Link>
      </div>
      {open && hasChildren && <FolderTree {...props} parentId={folder.id} depth={depth + 1} />}
    </li>
  );
}
