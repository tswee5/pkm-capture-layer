"use client";

import { useEffect, useState } from "react";
import { useAppData } from "@/components/app/AppData";
import { PaneHeader, useChunks } from "@/components/app/Panes";
import { send } from "@/components/app/send";
import { formatSavedDate } from "@/lib/feedDates";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { sourceLine } from "@/lib/itemSource";
import type { Article } from "@/types";

const loadPurged = () => send<Article[]>("/api/articles?feed=1&all=1&purged=1");

export function PurgedView() {
  const { restore, say } = useAppData();
  const [items, setItems] = useState<Article[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { shown, more } = useChunks(items?.length ?? 0);

  const show = ({ data, error: failed }: Awaited<ReturnType<typeof loadPurged>>) => {
    setError(failed);
    if (data) setItems(data.sort((a, b) => (b.deleted_at ?? "").localeCompare(a.deleted_at ?? "")));
  };
  useEffect(() => {
    loadPurged().then(show);
  }, []);

  const drop = (id: string) => setItems((prev) => prev && prev.filter((a) => a.id !== id));
  const deleteForever = async (item: Article) => {
    if (!window.confirm(`Delete "${decodeHtmlEntities(item.headline)}" forever? This can't be undone.`)) return;
    const { error: failed } = await send(`/api/articles/${item.id}?forever=1`, "DELETE");
    if (failed) say(`Couldn't delete it: ${failed}`, { error: true });
    else drop(item.id);
  };

  const outlined = "min-h-9 rounded-control border border-border px-3 text-sm font-medium hover:border-accent-text pointer-coarse:min-h-touch";
  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <PaneHeader title="Purged items" count={items?.length}>
        <p className="pb-1 text-sm text-text-secondary">Kept here until you restore or delete them. Nothing is removed automatically.</p>
      </PaneHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <div role="alert" className="flex flex-col items-start gap-2 p-4 text-sm text-text-secondary">
            <p>Couldn&apos;t load purged items: {error}.</p>
            <button onClick={() => loadPurged().then(show)} className={`${outlined} text-text-primary`}>Try again</button>
          </div>
        ) : !items ? (
          <p className="p-4 text-sm text-text-secondary">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-4 text-sm text-text-secondary">Nothing here.</p>
        ) : (
          <ul className="max-w-3xl">
            {items.slice(0, shown).map((item) => (
              <li key={item.id} className="flex flex-col gap-2 border-b border-border px-4 py-3">
                <p className="truncate text-xs text-text-secondary">
                  {sourceLine(item)} · Purged {formatSavedDate(item.deleted_at ?? item.updated_at)}
                </p>
                <p className="line-clamp-3 text-base font-semibold leading-snug wrap-anywhere">{decodeHtmlEntities(item.headline)}</p>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      if (await restore(item)) drop(item.id);
                    }}
                    className={`${outlined} text-text-primary`}
                  >
                    Restore
                  </button>
                  <button onClick={() => deleteForever(item)} className="min-h-9 px-3 text-sm text-text-secondary hover:text-purge-text pointer-coarse:min-h-touch">
                    Delete forever
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {more}
      </div>
    </main>
  );
}
