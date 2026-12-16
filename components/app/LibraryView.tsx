"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppData } from "@/components/app/AppData";
import { FilterPanel } from "@/components/app/FilterPanel";
import { ItemDetail } from "@/components/app/ItemDetail";
import { ItemRow } from "@/components/app/ItemRow";
import { ListStatus, PaneHeader, Panes, useChunks } from "@/components/app/Panes";
import { send } from "@/components/app/send";
import { useUrlParams } from "@/components/app/useUrlParams";
import { groupByDay } from "@/lib/feedDates";
import { filterChips, filterItems, NO_FILTERS, parseFilters } from "@/lib/library";
import type { Article } from "@/types";

export function LibraryView() {
  const { items, tags } = useAppData();
  const { params, open, close, replace } = useUrlParams();
  const openId = params.get("item");
  const query = params.get("q") ?? "";
  const [text, setText] = useState(query);
  // Which items match, tagged with the search they answer.
  const [found, setFound] = useState<{ query: string; ids: Set<string> | null; error: string | null } | null>(null);

  // Put the search in the URL once typing pauses.
  useEffect(() => {
    if (text.trim() === query) return;
    const timer = setTimeout(() => replace({ q: text.trim() || null }), 250);
    return () => clearTimeout(timer);
  }, [text, query, replace]);

  useEffect(() => {
    if (!query) return;
    let active = true;
    send<Article[]>(`/api/articles?feed=1&q=${encodeURIComponent(query)}`).then(({ data, error }) => {
      if (active) setFound({ query, ids: data && new Set(data.map((a) => a.id)), error });
    });
    return () => {
      active = false;
    };
  }, [query]);

  const search = query ? (found?.query === query ? found : null) : { ids: null, error: null };
  const filters = useMemo(() => parseFilters(params), [params]);
  const chips = filterChips(filters, tags);
  const results = useMemo(() => {
    const ids = query && found?.query === query ? found.ids : null;
    return filterItems(items ?? [], filters, tags).filter((a) => !query || ids?.has(a.id));
  }, [items, filters, tags, query, found]);

  return (
    <Panes
      backLabel="Library"
      hint="Pick an item to see its details."
      onBack={() => close("item")}
      detail={openId && <ItemDetail id={openId} onDeleted={() => replace({ item: null })} />}
      list={
        <>
          <PaneHeader title="Library" count={items && search ? results.length : undefined}>
            <div className="flex gap-2">
              <input
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Search"
                aria-label="Search everything you've saved"
                className="min-h-touch w-full min-w-0 flex-1 rounded-control border border-border bg-surface px-3 text-base text-text-primary outline-none"
              />
              <FilterPanel
                items={items ?? []}
                tags={tags}
                filters={filters}
                activeCount={chips.length}
                resultCount={results.length}
                onChange={replace}
              />
            </div>
            {chips.length > 0 && (
              <ul aria-label="Active filters" className="flex flex-wrap gap-2">
                {chips.map(({ key, label }) => (
                  <li key={key} className="min-w-0 max-w-full">
                    <button
                      onClick={() => replace({ [key]: null })}
                      aria-label={`Remove filter: ${label}`}
                      className="flex min-h-9 max-w-full items-center gap-2 rounded-full border border-accent-text px-3 text-sm text-text-primary hover:bg-surface pointer-coarse:min-h-touch"
                    >
                      <span className="truncate">{label}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PaneHeader>
          {!items ? (
            <ListStatus />
          ) : !search ? (
            <p className="p-4 text-sm text-text-secondary">Searching…</p>
          ) : search.error ? (
            <p role="alert" className="p-4 text-sm text-purge-text">Couldn&apos;t search: {search.error}.</p>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-start gap-2 p-4 text-sm text-text-secondary">
              <p>{items.length === 0 ? "Nothing saved yet. Use the + button to save your first link." : "Nothing matches."}</p>
              {(chips.length > 0 || query) && (
                <button
                  onClick={() => {
                    setText("");
                    replace({ ...NO_FILTERS, q: null });
                  }}
                  className="min-h-touch rounded-control border border-border px-4 font-medium text-text-primary hover:border-accent-text"
                >
                  Clear search and filters
                </button>
              )}
            </div>
          ) : (
            <Results
              key={`${query}|${JSON.stringify(filters)}`} // a new search starts at the top
              items={results}
              openId={openId}
              hrefFor={(id) => `/library?${new URLSearchParams({ ...Object.fromEntries(params), item: id })}`}
              onOpen={(id) => open("item", id)}
            />
          )}
        </>
      }
    />
  );
}

function Results({ items, openId, hrefFor, onOpen }: {
  items: Article[];
  openId: string | null;
  hrefFor: (id: string) => string;
  onOpen: (id: string) => void;
}) {
  const { dragProps } = useAppData();
  const { shown, more } = useChunks(items.length);
  const total = useMemo(() => new Map(groupByDay(items, (a) => a.last_captured_at).days.map((d) => [d.key, d.items.length])), [items]);
  const { days } = groupByDay(items.slice(0, shown), (a) => a.last_captured_at);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {days.map((day) => (
        <section key={day.key} aria-label={day.label}>
          <h2 className="sticky top-0 z-10 flex items-baseline gap-2 border-b border-border bg-bg px-4 py-2 text-sm font-semibold">
            {day.label}
            <span className="text-xs font-normal tabular-nums text-text-secondary">{total.get(day.key)}</span>
          </h2>
          <ul>
            {day.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                href={hrefFor(item.id)}
                selected={item.id === openId}
                onOpen={() => onOpen(item.id)}
                dragProps={dragProps({ kind: "item", id: item.id })}
              />
            ))}
          </ul>
        </section>
      ))}
      {more}
    </div>
  );
}
