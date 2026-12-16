"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/components/app/AppData";
import { NoteIcon } from "@/components/Icons";
import { childrenOf, compareNames, pathTo } from "@/lib/folderTree";
import type { Article, Folder } from "@/types";

export const folderHref = (id: string | null) => (id ? `/notes?folder=${id}` : "/notes");

// Folders, with the notes in each one. activeId: the folder on screen
// ("general" = notes in no folder). noteId: the open note, if any.
export function FolderTree({ activeId, noteId }: { activeId: string | null; noteId: string | null }) {
  const { items, folders, dropProps, dropRing } = useAppData();
  const [generalToggled, setGeneralToggled] = useState<boolean | null>(null);
  const notes = useMemo(() => {
    const byFolder = new Map<string | null, Article[]>();
    for (const item of items ?? []) {
      if (item.source === "note") byFolder.set(item.folder_id, [...(byFolder.get(item.folder_id) ?? []), item]);
    }
    for (const list of byFolder.values()) list.sort((a, b) => compareNames(a.headline, b.headline));
    return byFolder;
  }, [items]);
  const unfiled = notes.get(null) ?? [];
  const generalOpen = generalToggled ?? activeId === "general";
  const generalActive = activeId === "general" && !noteId;
  const openIds = new Set(pathTo(folders, activeId).map((f) => f.id));
  return (
    <nav aria-label="Folders">
      <Level parentId={null} depth={0} activeId={activeId} noteId={noteId} notes={notes} openIds={openIds} />
      <div
        {...dropProps(null, ["item"])}
        className={`flex min-h-9 items-center rounded-control pointer-coarse:min-h-touch ${generalActive ? "bg-surface" : ""} ${dropRing(null)}`}
      >
        <Toggle name="General" open={generalOpen} show={unfiled.length > 0} onToggle={() => setGeneralToggled(!generalOpen)} />
        <Link
          href={folderHref("general")}
          aria-current={generalActive ? "page" : undefined}
          className={`min-w-0 flex-1 truncate py-1 pr-2 text-sm ${
            generalActive ? "font-medium text-text-primary" : "text-text-secondary hover:text-text-primary"
          }`}
        >
          General
        </Link>
      </div>
      {generalOpen && <Notes list={unfiled} depth={1} noteId={noteId} />}
    </nav>
  );
}

interface LevelProps {
  parentId: string | null;
  depth: number;
  activeId: string | null;
  noteId: string | null;
  notes: Map<string | null, Article[]>;
  openIds: Set<string>; // ancestors of what's on screen start expanded
}

function Toggle({ name, open, show, onToggle }: { name: string; open: boolean; show: boolean; onToggle: () => void }) {
  if (!show) return <span className="w-7 shrink-0" />;
  return (
    <button
      onClick={onToggle}
      aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
      aria-expanded={open}
      className="h-7 w-7 shrink-0 text-xs text-text-secondary hover:text-text-primary"
    >
      {open ? "▾" : "▸"}
    </button>
  );
}

function Notes({ list, depth, noteId }: { list: Article[]; depth: number; noteId: string | null }) {
  return (
    <ul>
      {list.map((note) => (
        <li key={note.id}>
          <Link
            href={`/notes?note=${note.id}`}
            aria-current={note.id === noteId ? "page" : undefined}
            style={{ paddingLeft: `${depth * 0.875 + 0.625}rem` }}
            className={`flex min-h-8 items-center gap-2 rounded-control pr-2 text-sm pointer-coarse:min-h-touch ${
              note.id === noteId ? "bg-surface font-medium text-text-primary" : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <NoteIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{note.headline}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Level({ parentId, depth, ...rest }: LevelProps) {
  const { folders } = useAppData();
  return (
    <ul>
      {childrenOf(folders, parentId).map((f) => (
        <Row key={f.id} folder={f} depth={depth} {...rest} />
      ))}
    </ul>
  );
}

function Row({ folder, depth, ...rest }: Omit<LevelProps, "parentId"> & { folder: Folder }) {
  const { folders, dropProps, dropRing } = useAppData();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const { activeId, noteId, notes, openIds } = rest;
  const inside = notes.get(folder.id) ?? [];
  const hasFolders = folders.some((f) => f.parent_id === folder.id);
  const open = toggled ?? openIds.has(folder.id);
  const active = activeId === folder.id && !noteId;
  return (
    <li>
      <div
        {...dropProps(folder.id)}
        style={{ paddingLeft: `${depth * 0.875}rem` }}
        className={`flex min-h-9 items-center rounded-control pointer-coarse:min-h-touch ${active ? "bg-surface" : ""} ${dropRing(folder.id)}`}
      >
        <Toggle name={folder.name} open={open} show={hasFolders || inside.length > 0} onToggle={() => setToggled(!open)} />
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
      {open && hasFolders && <Level parentId={folder.id} depth={depth + 1} {...rest} />}
      {open && <Notes list={inside} depth={depth + 2} noteId={noteId} />}
    </li>
  );
}
