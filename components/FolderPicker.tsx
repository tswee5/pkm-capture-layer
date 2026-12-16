"use client";

import { Popover } from "@/components/app/Popover";
import { FolderIcon } from "@/components/Icons";
import { flattenTree, pathTo } from "@/lib/folderTree";
import type { Folder } from "@/types";

interface FolderListProps {
  folders: Folder[];
  currentId: string | null;
  onPick: (folderId: string | null) => void;
  rootLabel?: string; // what "no folder" is called
  excludeIds?: Set<string>;
}

export function FolderList({ folders, currentId, onPick, rootLabel = "General", excludeIds }: FolderListProps) {
  const option = (id: string | null, text: string, depth: number) => (
    <button
      key={id ?? "root"}
      type="button"
      aria-current={id === currentId || undefined}
      onClick={() => onPick(id)}
      style={{ paddingLeft: `${0.75 + depth}rem` }}
      className={`flex min-h-9 w-full items-center rounded-control py-1 pr-2 text-left text-sm wrap-anywhere hover:bg-bg pointer-coarse:min-h-touch ${
        id === currentId ? "font-semibold text-accent-text" : "text-text-primary"
      }`}
    >
      {text}
    </button>
  );
  return (
    <>
      <p className="px-3 py-1 text-xs text-text-secondary">Move to</p>
      {option(null, rootLabel, 0)}
      {flattenTree(folders)
        .filter(({ node }) => !excludeIds?.has(node.id))
        .map(({ node, depth }) => option(node.id, node.name, depth))}
    </>
  );
}

export function FolderPicker({ label, onPick, ...list }: FolderListProps & { label?: string }) {
  const path = pathTo(list.folders, list.currentId);
  const name = label ?? path.at(-1)?.name ?? list.rootLabel ?? "General";
  return (
    <Popover
      label={label ?? `Folder: ${path.map((f) => f.name).join(" / ") || name}`}
      button={
        <>
          <FolderIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{name}</span>
        </>
      }
      buttonClass="flex min-h-8 max-w-48 items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium text-text-secondary hover:border-accent-text hover:text-text-primary pointer-coarse:min-h-touch"
    >
      {(close) => (
        <FolderList
          {...list}
          onPick={(id) => {
            close();
            if (id !== list.currentId) onPick(id);
          }}
        />
      )}
    </Popover>
  );
}
