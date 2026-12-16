"use client";

import { useState } from "react";
import type { Folder } from "@/types";
import { FolderIcon } from "@/components/Icons";
import { flattenTree, pathTo } from "@/lib/folderTree";

interface FolderPickerProps {
  folders: Folder[];
  currentId: string | null;
  onPick: (folderId: string | null) => void;
  label?: string; // defaults to the current folder's name
  rootLabel?: string; // what "no folder" is called
  excludeIds?: Set<string>;
  align?: "left" | "right";
}

export function FolderPicker({
  folders,
  currentId,
  onPick,
  label,
  rootLabel = "General",
  excludeIds,
  align = "left",
}: FolderPickerProps) {
  const [open, setOpen] = useState(false);
  const path = pathTo(folders, currentId);
  const name = path.at(-1)?.name ?? rootLabel;

  const option = (id: string | null, text: string, depth: number) => (
    <button
      key={id ?? "root"}
      type="button"
      aria-current={id === currentId || undefined}
      onClick={() => {
        setOpen(false);
        if (id !== currentId) onPick(id);
      }}
      style={{ paddingLeft: `${0.5 + depth}rem` }}
      className={`flex min-h-[36px] w-full items-center gap-2 rounded-control py-1 pr-2 text-left text-sm hover:bg-bg ${
        id === currentId ? "font-semibold text-accent-text" : "text-text-primary"
      }`}
    >
      {text}
    </button>
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={label ? undefined : `Folder: ${path.map((f) => f.name).join(" / ") || rootLabel}`}
        className="flex min-h-[32px] pointer-coarse:min-h-touch max-w-48 items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-text-primary"
      >
        <FolderIcon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label ?? name}</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className={`absolute top-full z-30 mt-1 w-64 rounded-control border border-border bg-surface p-2 shadow-lg ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-text-secondary">Move to</p>
            <div className="flex max-h-72 flex-col overflow-y-auto">
              {option(null, rootLabel, 0)}
              {flattenTree(folders)
                .filter(({ node }) => !excludeIds?.has(node.id))
                .map(({ node, depth }) => option(node.id, node.name, depth))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
