"use client";

import { useEffect, useRef, useState } from "react";
import { useAppData } from "@/components/app/AppData";
import { Popover } from "@/components/app/Popover";
import { flattenTree } from "@/lib/folderTree";
import { recentTags, searchTags, tagLabel, tagParentName } from "@/lib/tags";
import type { Topic } from "@/types";

interface TagPickerProps {
  selectedTagIds: Set<string>;
  onToggleTag: (tag: Topic, selected: boolean) => void;
}

// A bottom sheet on phones, a small menu on wider screens.
export function TagPicker({ selectedTagIds, onToggleTag }: TagPickerProps) {
  return (
    <Popover
      sheet
      label="Tags"
      button="+ Tag"
      buttonClass="min-h-8 rounded-full border border-border px-3 py-1 text-xs font-medium text-text-secondary hover:border-accent-text hover:text-text-primary pointer-coarse:min-h-touch"
    >
      {(close) => <TagList selectedTagIds={selectedTagIds} onToggleTag={onToggleTag} onDone={close} />}
    </Popover>
  );
}

function TagList({ selectedTagIds, onToggleTag, onDone }: TagPickerProps & { onDone: () => void }) {
  const { items, tags, createTag, usedTagIds, markTagUsed } = useAppData();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Fixed while open, so rows don't jump as tags are picked.
  const [recent] = useState(() => recentTags(tags, usedTagIds(), items ?? []));

  useEffect(() => {
    // On a phone the keyboard would cover the list, so wait for a tap.
    if (window.matchMedia("(hover: hover)").matches) input.current?.focus();
  }, []);

  const name = query.trim();
  const { matches, exact } = searchTags(tags, query);

  const toggle = (tag: Topic) => {
    const selected = !selectedTagIds.has(tag.id);
    if (selected) markTagUsed(tag.id);
    onToggleTag(tag, selected);
  };
  const create = async () => {
    if (!name || creating) return;
    setCreating(true);
    const tag = await createTag(name);
    setCreating(false);
    if (!tag) return;
    setQuery("");
    toggle(tag);
  };

  const row = (tag: Topic, depth = 0, showParent = false) => (
    <label
      key={tag.id}
      style={{ paddingLeft: `${0.5 + depth}rem` }}
      className="flex min-h-9 cursor-pointer items-center gap-3 rounded-control py-1 pr-2 text-sm hover:bg-bg pointer-coarse:min-h-touch"
    >
      <input
        type="checkbox"
        checked={selectedTagIds.has(tag.id)}
        onChange={() => toggle(tag)}
        className="h-4 w-4 shrink-0 accent-accent"
      />
      <span className="min-w-0 wrap-anywhere">
        {tagLabel(tag, tags)}
        {showParent && tagParentName(tag, tags) && (
          <span className="text-text-secondary"> in {tagParentName(tag, tags)}</span>
        )}
      </span>
    </label>
  );
  const heading = (text: string) => <p className="px-2 pb-1 pt-3 text-xs text-text-secondary">{text}</p>;

  return (
    <>
      <div className="sticky top-0 z-10 flex gap-2 bg-surface pb-1">
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            const pick = exact ?? matches[0];
            if (name && pick) {
              toggle(pick);
              setQuery("");
            } else create();
          }}
          placeholder="Search or create a tag"
          aria-label="Search or create a tag"
          autoCapitalize="none"
          enterKeyHint="done"
          className="min-h-touch min-w-0 flex-1 rounded-control border border-border bg-bg px-3 text-base text-text-primary outline-none"
        />
        <button type="button" onClick={onDone} className="min-h-touch shrink-0 px-2 text-sm font-medium text-accent-text md:hidden">
          Done
        </button>
      </div>
      {name ? (
        <>
          {matches.map((tag) => row(tag, 0, true))}
          {!exact && (
            <button
              type="button"
              onClick={create}
              disabled={creating}
              className="flex min-h-9 w-full items-center rounded-control px-2 py-1 text-left text-sm font-medium text-accent-text wrap-anywhere hover:bg-bg disabled:opacity-60 pointer-coarse:min-h-touch"
            >
              {creating ? "Creating…" : `Create "${name}"`}
            </button>
          )}
        </>
      ) : tags.length === 0 ? (
        <p className="px-2 py-2 text-sm text-text-secondary">No tags yet. Type a name to create one.</p>
      ) : (
        <>
          {recent.length > 0 && heading("Recent")}
          {recent.map((tag) => row(tag, 0, true))}
          {heading("All tags")}
          {flattenTree(tags).map(({ node, depth }) => row(node, depth))}
        </>
      )}
    </>
  );
}

// The tags on an item, shown as plain labels.
export function TagChips({ topics }: { topics: Topic[] }) {
  const { tags } = useAppData();
  return topics.map((tag) => (
    <span key={tag.id} className="max-w-full rounded-full bg-border/60 px-2.5 py-1 text-xs text-text-primary wrap-anywhere">
      {tagLabel(tag, tags)}
    </span>
  ));
}
