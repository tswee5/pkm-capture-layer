"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/components/app/AppData";
import { childrenOf, pathTo } from "@/lib/folderTree";
import type { Folder } from "@/types";

export const folderHref = (id: string | null) => (id ? `/notes?folder=${id}` : "/notes");

// activeId: the folder on screen ("general" = notes in no folder).
export function FolderTree({ activeId }: { activeId: string | null }) {
  const { folders, dropProps, dropRing } = useAppData();
  const openIds = new Set(pathTo(folders, activeId).map((f) => f.id));
  return (
    <nav aria-label="Folders">
      <Level parentId={null} depth={0} activeId={activeId} openIds={openIds} />
      <div {...dropProps(null, ["item"])} className={`rounded-control ${dropRing(null)}`}>
        <Link
          href={folderHref("general")}
          aria-current={activeId === "general" ? "page" : undefined}
          className={`flex min-h-9 items-center rounded-control pl-7 pr-2 text-sm pointer-coarse:min-h-touch ${
            activeId === "general" ? "bg-surface font-medium text-text-primary" : "text-text-secondary hover:text-text-primary"
          }`}
        >
          General
        </Link>
      </div>
    </nav>
  );
}

interface LevelProps {
  parentId: string | null;
  depth: number;
  activeId: string | null;
  openIds: Set<string>; // ancestors of what's on screen start expanded
}

function Level({ parentId, depth, activeId, openIds }: LevelProps) {
  const { folders } = useAppData();
  return (
    <ul>
      {childrenOf(folders, parentId).map((f) => (
        <Row key={f.id} folder={f} depth={depth} activeId={activeId} openIds={openIds} />
      ))}
    </ul>
  );
}

function Row({ folder, depth, activeId, openIds }: Omit<LevelProps, "parentId"> & { folder: Folder }) {
  const { folders, dropProps, dropRing } = useAppData();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const hasChildren = folders.some((f) => f.parent_id === folder.id);
  const open = toggled ?? openIds.has(folder.id);
  const active = activeId === folder.id;
  return (
    <li>
      <div
        {...dropProps(folder.id)}
        style={{ paddingLeft: `${depth * 0.875}rem` }}
        className={`flex min-h-9 items-center rounded-control pointer-coarse:min-h-touch ${active ? "bg-surface" : ""} ${dropRing(folder.id)}`}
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
      {open && hasChildren && <Level parentId={folder.id} depth={depth + 1} activeId={activeId} openIds={openIds} />}
    </li>
  );
}
