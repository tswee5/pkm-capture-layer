"use client";

import { useState } from "react";
import { flattenTree } from "@/lib/folderTree";
import type { Topic } from "@/types";

interface TagPickerProps {
  allTags: Topic[];
  selectedTagIds: Set<string>;
  onToggleTag: (tagId: string) => void;
  onCreateTag: (name: string) => Promise<Topic | void>;
  align?: "left" | "right";
}

export function TagPicker({ allTags, selectedTagIds, onToggleTag, onCreateTag, align = "left" }: TagPickerProps) {
  const [open, setOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");

  const handleCreate = async () => {
    const name = newTagName.trim();
    if (!name) return;
    const tag = await onCreateTag(name);
    if (tag && "id" in tag) onToggleTag(tag.id);
    setNewTagName("");
  };

  return (
    <div
      className="relative"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          // Close only this menu, not the dialog or editor around it.
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-[32px] pointer-coarse:min-h-touch rounded-full border border-border px-3 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-text-primary"
      >
        {selectedTagIds.size > 0 ? `${selectedTagIds.size} tag${selectedTagIds.size > 1 ? "s" : ""}` : "+ Tag"}
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            className={`absolute top-full z-20 mt-1 w-64 rounded-control border border-border bg-surface p-2 shadow-lg ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
              {allTags.length === 0 && (
                <p className="px-1.5 py-1 text-xs text-text-secondary">No tags yet</p>
              )}
              {flattenTree(allTags).map(({ node: tag, depth }) => {
                const checked = selectedTagIds.has(tag.id);
                return (
                  <label
                    key={tag.id}
                    style={{ paddingLeft: `${0.375 + depth}rem` }}
                    className="flex min-h-9 shrink-0 cursor-pointer wrap-anywhere pointer-coarse:min-h-touch items-center gap-2 rounded-control py-1 pr-1.5 text-sm text-text-primary hover:bg-bg"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleTag(tag.id)}
                      className="h-4 w-4 shrink-0 accent-accent"
                    />
                    <span className="min-w-0">{tag.name}</span>
                  </label>
                );
              })}
            </div>
            <div className="mt-2 flex gap-1 border-t border-border pt-2">
              <input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreate();
                  }
                }}
                placeholder="New tag"
                aria-label="New tag name"
                className="min-h-9 min-w-0 flex-1 pointer-coarse:min-h-touch rounded-control border border-border bg-bg px-2 text-base text-text-primary outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={handleCreate}
                className="min-h-9 shrink-0 pointer-coarse:min-h-touch rounded-control bg-accent px-3 text-xs font-medium text-white hover:bg-accent-hover"
              >
                Add
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
