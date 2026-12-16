"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppData } from "@/components/app/AppData";
import { folderHref } from "@/components/app/FolderTree";
import { ItemDetail } from "@/components/app/ItemDetail";
import { ListStatus, PaneHeader, Panes } from "@/components/app/Panes";
import { useUrlParams } from "@/components/app/useUrlParams";
import { FolderPicker } from "@/components/FolderPicker";
import { FolderIcon, LinkIcon, NoteIcon } from "@/components/Icons";
import { formatSavedDate } from "@/lib/feedDates";
import { childrenOf, compareNames, pathLabel, pathTo, withDescendants } from "@/lib/folderTree";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { noteByTitle } from "@/lib/library";
import type { Article, Folder } from "@/types";

type SortBy = "name" | "recent";

// /notes                top-level folders and General
// /notes?folder=<id>    one folder ("general" = notes in no folder)
// /notes?note=<id>      an open document, beside its folder
// /notes?title=<title>  where [[Title]] links point; becomes ?note=
export function NotesView() {
  const app = useAppData();
  const { items, folders, dropProps, dragProps, dropRing } = app;
  const { params, open, close, replace } = useUrlParams();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ folder: string | null; by: SortBy } | null>(null);

  const noteId = params.get("note");
  const linkTitle = params.get("title");
  const openItem = items?.find((a) => a.id === noteId);
  const folderId = params.get("folder") ?? (openItem ? (openItem.folder_id ?? "general") : null);
  const isGeneral = folderId === "general";
  const folder = folders.find((f) => f.id === folderId) ?? null;
  const missingFolder = !!folderId && !isGeneral && !folder;

  const target = useMemo(() => (linkTitle && items ? noteByTitle(items, linkTitle) : null), [items, linkTitle]);
  useEffect(() => {
    if (target) replace({ title: null, note: target.id });
  }, [target, replace]);

  const query = search.trim().toLowerCase();
  // General is a pile of everything unfiled, so newest first; folders by name.
  const sortBy: SortBy = sort?.folder === folderId ? sort.by : isGeneral ? "recent" : "name";
  const notes = useMemo(() => items?.filter((a) => a.source === "note") ?? [], [items]);
  const listed = useMemo(() => {
    const here = query
      ? notes.filter((n) => `${n.headline}\n${n.personal_notes ?? ""}`.toLowerCase().includes(query))
      : isGeneral
        ? notes.filter((n) => !n.folder_id)
        : folderId
          ? (items ?? []).filter((a) => a.folder_id === folderId)
          : [];
    const edited = (a: Article) => a.note_edited_at ?? a.last_captured_at;
    return [...here].sort((a, b) =>
      sortBy === "name" ? compareNames(a.headline, b.headline) : edited(b).localeCompare(edited(a)),
    );
  }, [items, notes, query, isGeneral, folderId, sortBy]);

  const createFolder = () => {
    const name = window.prompt(folder ? `New folder in "${folder.name}"` : "New folder")?.trim();
    if (name) app.createFolder(name, folder?.id ?? null);
  };
  const renameFolder = (f: Folder) => {
    const name = window.prompt("Rename folder", f.name)?.trim();
    if (name && name !== f.name) app.renameFolder(f.id, name);
  };
  const deleteFolder = async (f: Folder) => {
    const inside = withDescendants(folders, f.id);
    const count = folders.filter((x) => inside.has(x.id)).reduce((n, x) => n + x.item_count, 0);
    const subfolders = inside.size - 1;
    const effects = [
      subfolders > 0 && `Its ${subfolders} subfolder${subfolders > 1 ? "s" : ""} will be deleted too.`,
      count > 0 && `${count} item${count > 1 ? "s" : ""} inside will move to General.`,
    ].filter(Boolean);
    if (!window.confirm([`Delete "${f.name}"?`, ...effects].join(" "))) return;
    if (await app.deleteFolder(f.id)) router.push(folderHref(f.parent_id));
  };

  const crumbs = pathTo(folders, folderId);
  const outlined =
    "min-h-9 rounded-control border border-border px-3 text-sm font-medium text-text-primary hover:border-accent-text pointer-coarse:min-h-touch";
  const quiet =
    "min-h-9 rounded-control px-2 text-sm text-text-secondary hover:text-text-primary pointer-coarse:min-h-touch";

  return (
    <Panes
      backLabel={isGeneral ? "General" : (folder?.name ?? "Notes")}
      hint="Pick a note to read it."
      onBack={() => close("note")}
      detail={
        noteId ? (
          <ItemDetail
            id={noteId}
            onPurge={(item) => {
              router.replace(folderHref(item.folder_id ?? "general"));
              app.purge(item);
            }}
          />
        ) : linkTitle ? (
          <p className="text-sm text-text-secondary">
            {items && !target ? `There's no note called "${linkTitle}" yet.` : "Opening note…"}
          </p>
        ) : null
      }
      list={
        <>
          <PaneHeader title={query ? "Search notes" : isGeneral ? "General" : (folder?.name ?? "Notes")}>
            {folderId && !query && (
              <nav aria-label="Breadcrumb" className="-mt-2 flex flex-wrap items-center gap-x-1.5 text-sm text-text-secondary">
                <Link href="/notes" {...dropProps(null, ["folder"])} className={`flex min-h-9 items-center rounded-control hover:text-text-primary pointer-coarse:min-h-touch ${dropRing(null)}`}>
                  Notes
                </Link>
                {crumbs.slice(0, -1).map((f) => (
                  <span key={f.id} className="flex items-center gap-1.5">
                    <span aria-hidden="true">/</span>
                    <Link href={folderHref(f.id)} className="flex min-h-9 items-center hover:text-text-primary pointer-coarse:min-h-touch">
                      {f.name}
                    </Link>
                  </span>
                ))}
              </nav>
            )}
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes"
              aria-label="Search notes"
              className="min-h-touch w-full rounded-control border border-border bg-surface px-3 text-base text-text-primary outline-none"
            />
            {!query && !missingFolder && (
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => app.newNote(folder?.id ?? null)} className={outlined}>
                  New note
                </button>
                {!isGeneral && (
                  <button onClick={createFolder} className={outlined}>
                    New folder
                  </button>
                )}
                {folder && (
                  <>
                    <FolderPicker
                      folders={folders}
                      currentId={folder.parent_id}
                      label="Move folder"
                      rootLabel="Top level"
                      excludeIds={withDescendants(folders, folder.id)}
                      onPick={(parent) => app.moveFolder(folder.id, parent)}
                    />
                    <button onClick={() => renameFolder(folder)} className={quiet}>Rename</button>
                    <button onClick={() => deleteFolder(folder)} className={`${quiet} hover:text-purge-text`}>Delete</button>
                  </>
                )}
                {folderId && (
                  <button
                    onClick={() => setSort({ folder: folderId, by: sortBy === "name" ? "recent" : "name" })}
                    className={quiet}
                  >
                    Sorted by {sortBy === "name" ? "name" : "newest"}
                  </button>
                )}
              </div>
            )}
          </PaneHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {!items ? (
              <ListStatus />
            ) : (
              <>
                <ul>
                  {!query && !isGeneral && !missingFolder &&
                    childrenOf(folders, folder?.id ?? null).map((f) => (
                      <li
                        key={f.id}
                        {...dragProps({ kind: "folder", id: f.id })}
                        {...dropProps(f.id)}
                        className={`rounded-control hover:bg-surface ${dropRing(f.id)}`}
                      >
                        <FolderLink href={folderHref(f.id)} name={f.name} detail={folderDetail(folders, f)} />
                      </li>
                    ))}
                  {!query && !folderId && (
                    <li {...dropProps(null, ["item"])} className={`rounded-control hover:bg-surface ${dropRing(null)}`}>
                      <FolderLink
                        href={folderHref("general")}
                        name="General"
                        detail={`${plural(notes.filter((n) => !n.folder_id).length, "note")} not in a folder`}
                      />
                    </li>
                  )}
                  {listed.map((item) => (
                    <li key={item.id} {...dragProps({ kind: "item", id: item.id })}>
                      <DocumentLink
                        item={item}
                        href={`/notes?note=${item.id}`}
                        selected={item.id === noteId}
                        detail={[
                          item.source === "note" ? null : (item.domain ?? "Link"),
                          query && pathLabel(folders, item.folder_id),
                          formatSavedDate(item.note_edited_at ?? item.last_captured_at),
                        ].filter(Boolean).join(" · ")}
                        onOpen={() => open("note", item.id)}
                      />
                    </li>
                  ))}
                </ul>
                {missingFolder && <Muted>That folder no longer exists.</Muted>}
                {query && listed.length === 0 && <Muted>No notes match &ldquo;{search.trim()}&rdquo;.</Muted>}
                {!query && isGeneral && listed.length === 0 && <Muted>Every note is in a folder.</Muted>}
                {!query && folder && listed.length === 0 && childrenOf(folders, folder.id).length === 0 && (
                  <Muted>This folder is empty. Start a note here, or move one in.</Muted>
                )}
              </>
            )}
          </div>
        </>
      }
    />
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function folderDetail(folders: Folder[], f: Folder) {
  const nested = childrenOf(folders, f.id).length;
  return [nested > 0 && plural(nested, "folder"), (f.item_count > 0 || nested === 0) && plural(f.item_count, "item")]
    .filter(Boolean)
    .join(" · ");
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="px-2 py-2 text-sm text-text-secondary">{children}</p>;
}

function FolderLink({ href, name, detail }: { href: string; name: string; detail: string }) {
  return (
    <Link href={href} draggable={false} className="flex min-h-13 items-center gap-3 rounded-control px-2 py-2">
      <FolderIcon className="h-5 w-5 shrink-0 text-text-secondary" />
      <span className="min-w-0">
        <span className="block wrap-anywhere text-sm font-medium text-text-primary">{name}</span>
        <span className="block text-xs text-text-secondary">{detail}</span>
      </span>
    </Link>
  );
}

function DocumentLink({ item, href, selected, detail, onOpen }: {
  item: Article;
  href: string;
  selected: boolean;
  detail: string;
  onOpen: () => void;
}) {
  const Icon = item.source === "note" ? NoteIcon : LinkIcon;
  return (
    <a
      href={href}
      draggable={false}
      aria-current={selected || undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onOpen();
      }}
      className={`flex min-h-13 items-center gap-3 rounded-control px-2 py-2 hover:bg-surface ${
        selected ? "bg-surface shadow-[inset_3px_0_0_var(--color-accent-text)]" : ""
      }`}
    >
      <Icon className="h-5 w-5 shrink-0 text-text-secondary" />
      <span className="min-w-0">
        <span className="line-clamp-2 wrap-anywhere text-sm font-medium text-text-primary">{decodeHtmlEntities(item.headline)}</span>
        <span className="block truncate text-xs text-text-secondary">{detail}</span>
      </span>
    </a>
  );
}
