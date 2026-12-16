"use client";

import type { DepthFlag, Topic } from "@/types";
import { childrenOf, pathTo } from "@/lib/folderTree";
import { READING_MODE_LABELS, READING_MODE_ORDER } from "@/components/ItemCard";

// "article" = links and X bookmarks; "note" = notes the user wrote.
export type KindFilter = "all" | "article" | "note";
export type ReadFilter = "all" | "unread" | "read";
// "none" = no reading mode chosen yet.
export type DepthFilter = "all" | DepthFlag | "none";

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  tags: Topic[];
  selectedTagId: string | null;
  onSelectTag: (tagId: string | null) => void;
  kindFilter: KindFilter;
  onKindFilterChange: (value: KindFilter) => void;
  depthFilter: DepthFilter;
  onDepthFilterChange: (value: DepthFilter) => void;
  readFilter: ReadFilter;
  onReadFilterChange: (value: ReadFilter) => void;
}

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  activeClass?: string;
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-xs font-medium uppercase tracking-wide text-text-secondary">
        {label}
      </span>
      <div role="radiogroup" aria-label={label} className="flex rounded-control border border-border">
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={`first:rounded-l-control last:rounded-r-control focus-visible:z-10 relative min-h-[32px] px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? (opt.activeClass ?? "bg-text-primary text-bg")
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FilterBar({
  search,
  onSearchChange,
  tags,
  selectedTagId,
  onSelectTag,
  kindFilter,
  onKindFilterChange,
  depthFilter,
  onDepthFilterChange,
  readFilter,
  onReadFilterChange,
}: FilterBarProps) {
  // Nested tags show as a second row once their parent (or a sibling) is picked.
  const selectedPath = pathTo(tags, selectedTagId);
  const tagRows = [childrenOf(tags, null), ...selectedPath.map((t) => childrenOf(tags, t.id))].filter(
    (row) => row.length > 0,
  );

  return (
    <div className="flex flex-col gap-2.5">
      <input
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search your saved items..."
        aria-label="Search your saved items"
        className="min-h-[40px] w-full rounded-control border border-border bg-surface px-3 text-base text-text-primary outline-none focus:border-accent"
      />

      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Segmented<KindFilter>
          label="Show"
          value={kindFilter}
          onChange={onKindFilterChange}
          options={[
            { value: "all", label: "All" },
            { value: "article", label: "Articles" },
            { value: "note", label: "Notes" },
          ]}
        />
        {/* Notes have no read state or depth. */}
        {kindFilter !== "note" && (
          <>
        <Segmented<ReadFilter>
          label="Status"
          value={readFilter}
          onChange={onReadFilterChange}
          options={[
            { value: "all", label: "All" },
            { value: "unread", label: "Unread" },
            { value: "read", label: "Read", activeClass: "bg-keep text-white" },
          ]}
        />
        <Segmented<DepthFilter>
          label="Depth"
          value={depthFilter}
          onChange={onDepthFilterChange}
          options={[
            { value: "all", label: "All" },
            ...READING_MODE_ORDER.map((mode) => ({
              value: mode,
              label: READING_MODE_LABELS[mode],
              activeClass: mode === "deep" ? "bg-deep text-white" : "bg-accent text-white",
            })),
            { value: "none", label: "Unsorted" },
          ]}
        />
          </>
        )}
      </div>

      {tagRows.map((row) => (
        <div key={row[0].id} className="flex flex-wrap items-center gap-1.5">
          {row.map((tag) => (
            <button
              key={tag.id}
              onClick={() => onSelectTag(selectedTagId === tag.id ? tag.parent_id : tag.id)}
              className={`min-h-[32px] rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                selectedPath.includes(tag)
                  ? "bg-text-primary text-bg"
                  : "border border-border text-text-secondary hover:text-text-primary"
              }`}
            >
              {tag.name}
              <span className="ml-1 tabular-nums">{tag.article_count ?? 0}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
