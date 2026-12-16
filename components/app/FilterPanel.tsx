"use client";

import { useMemo, useRef } from "react";
import { Dialog } from "@/components/app/Dialog";
import { FilterIcon } from "@/components/Icons";
import { READING_MODE_LABELS, READING_MODE_ORDER } from "@/lib/depth";
import { flattenTree } from "@/lib/folderTree";
import { SOURCE_LABELS, sourceOf, type SourceKey } from "@/lib/itemSource";
import { monthLabel, monthOf, NO_FILTERS, type FilterKey, type LibraryFilters } from "@/lib/library";
import { tagLabel } from "@/lib/tags";
import type { Article, Topic } from "@/types";

interface FilterPanelProps {
  items: Article[];
  tags: Topic[];
  filters: LibraryFilters;
  activeCount: number;
  resultCount: number;
  onChange: (patch: Partial<Record<FilterKey, string | null>>) => void;
}

export function FilterPanel({ items, tags, filters, activeCount, resultCount, onChange }: FilterPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sources = useMemo(() => new Set(items.map(sourceOf)), [items]);
  const months = useMemo(() => [...new Set(items.map(monthOf))].sort().reverse(), [items]);

  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        className="flex min-h-touch shrink-0 items-center gap-2 rounded-control border border-border px-3 text-sm font-medium text-text-primary hover:border-accent-text"
      >
        <FilterIcon />
        Filter{activeCount > 0 && ` (${activeCount})`}
      </button>
      <Dialog
        ref={dialog}
        title="Filter"
        className="mt-auto max-h-[90dvh] w-full overflow-y-auto rounded-t-card md:m-auto md:w-md md:rounded-card md:border md:border-border"
      >
        <div className="flex flex-col gap-4">
          <Choice
            label="Type"
            value={filters.kind}
            options={[["article", "Links"], ["note", "Notes"]]}
            onChange={(kind) => onChange({ kind })}
          />
          <Choice
            label="Status"
            value={filters.read}
            options={[["unread", "Unread"], ["read", "Read"]]}
            onChange={(read) => onChange({ read })}
          />
          <Choice
            label="Depth"
            value={filters.depth}
            options={[...READING_MODE_ORDER.map((m) => [m, READING_MODE_LABELS[m]] as const), ["none", "Not sorted"]]}
            onChange={(depth) => onChange({ depth })}
          />
          <Pick label="Source" value={filters.source} onChange={(source) => onChange({ source })}>
            {(Object.keys(SOURCE_LABELS) as SourceKey[])
              .filter((key) => key !== "note" && sources.has(key))
              .map((key) => (
                <option key={key} value={key}>{SOURCE_LABELS[key]}</option>
              ))}
          </Pick>
          <Pick label="Tag" value={filters.tag} onChange={(tag) => onChange({ tag })}>
            {flattenTree(tags).map(({ node, depth }) => (
              <option key={node.id} value={node.id}>{`${"  ".repeat(depth)}${tagLabel(node, tags)}`}</option>
            ))}
          </Pick>
          <Pick label="Month" value={filters.month} onChange={(month) => onChange({ month })}>
            {months.map((key) => (
              <option key={key} value={key}>{monthLabel(key)}</option>
            ))}
          </Pick>
          <div className="flex gap-2">
            <button
              onClick={() => onChange(NO_FILTERS)}
              disabled={activeCount === 0}
              className="min-h-touch flex-1 rounded-control border border-border px-4 text-sm font-medium text-text-primary hover:border-accent-text disabled:opacity-50"
            >
              Clear all
            </button>
            <button
              onClick={() => dialog.current?.close()}
              className="min-h-touch flex-1 rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover"
            >
              Show {resultCount} item{resultCount === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function Choice({ label, value, options, onChange }: {
  label: string;
  value: string | null;
  options: (readonly [string, string])[];
  onChange: (value: string | null) => void;
}) {
  return (
    <fieldset>
      <legend className="pb-1.5 text-sm text-text-secondary">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {([[null, "All"], ...options] as const).map(([key, text]) => (
          <button
            key={text}
            aria-pressed={value === key}
            onClick={() => onChange(key)}
            className={`min-h-touch rounded-control border px-3 text-sm font-medium ${
              value === key ? "border-accent bg-accent text-white" : "border-border text-text-primary hover:border-accent-text"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Pick({ label, value, onChange, children }: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-text-secondary">
      {label}
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="min-h-touch w-full rounded-control border border-border bg-bg px-3 text-base text-text-primary"
      >
        <option value="">All</option>
        {children}
      </select>
    </label>
  );
}
