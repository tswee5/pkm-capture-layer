"use client";

import { useMemo, useState } from "react";
import { useAppData } from "@/components/app/AppData";
import { ItemDetail } from "@/components/app/ItemDetail";
import { ItemRow } from "@/components/app/ItemRow";
import { DayHeading, ListStatus, PaneHeader, Panes, ShortcutHint, useChunks } from "@/components/app/Panes";
import { useListTriage } from "@/components/app/useListTriage";
import { SOURCE_LABELS } from "@/lib/itemSource";
import { COLLAPSE_AT, groupInbox, inInbox } from "@/lib/library";

export function InboxView() {
  const { items } = useAppData();
  const inbox = useMemo(() => items?.filter(inInbox) ?? [], [items]);
  const [opened, setOpened] = useState<Set<string>>(new Set()); // big groups, opened by hand

  const days = useMemo(
    () =>
      groupInbox(inbox).map((day) => ({
        ...day,
        sources: day.sources.map((group) => {
          const key = `${day.key}:${group.source}`;
          const big = group.items.length >= COLLAPSE_AT || opened.has(key);
          return { ...group, key, big, rows: big && !opened.has(key) ? [] : group.items };
        }),
      })),
    [inbox, opened],
  );
  const rowCount = days.reduce((n, d) => n + d.sources.reduce((m, s) => m + s.rows.length, 0), 0);
  const { shown, more } = useChunks(rowCount);

  // Cut the rows off at `shown`; collapsed groups are always listed.
  let room = shown;
  const drawn = [];
  for (const day of days) {
    if (room <= 0) break;
    const sources = day.sources.map((group) => {
      const rows = group.rows.slice(0, Math.max(0, room));
      room -= rows.length;
      return { ...group, rows };
    });
    drawn.push({ ...day, sources });
  }

  const list = useListTriage(drawn.flatMap((d) => d.sources.flatMap((s) => s.rows.map((i) => i.id))), true);

  return (
    <Panes
      backLabel="Inbox"
      hint={<ShortcutHint triage />}
      onBack={list.close}
      detail={list.openId && <ItemDetail id={list.openId} onDepth={list.onDepth} onPurge={list.onPurge} />}
      list={
        <>
          <PaneHeader title="Inbox" count={items ? inbox.length : undefined} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!items ? (
              <ListStatus />
            ) : inbox.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary">
                All sorted. New links and X bookmarks land here until you pick Deep Dive, Surface or Purge.
              </p>
            ) : (
              drawn.map((day) => (
                <section key={day.key} aria-label={day.label}>
                  <DayHeading label={day.label} count={day.items.length} />
                  {day.sources.map((group) => (
                    <div key={group.key}>
                      {group.big ? (
                        <button
                          aria-expanded={opened.has(group.key)}
                          onClick={() =>
                            setOpened((prev) => {
                              const next = new Set(prev);
                              if (!next.delete(group.key)) next.add(group.key);
                              return next;
                            })
                          }
                          className="flex min-h-13 w-full items-center gap-2 border-b border-border px-4 text-left text-sm -outline-offset-2! hover:bg-surface"
                        >
                          <span className="font-semibold">{SOURCE_LABELS[group.source]}</span>
                          <span className="text-text-secondary">· {group.items.length} new</span>
                          <span className="ml-auto text-accent-text">{opened.has(group.key) ? "Hide" : "Show"}</span>
                        </button>
                      ) : (
                        day.sources.length > 1 && (
                          <h3 className="px-4 pb-1 pt-3 text-xs font-medium text-text-secondary">
                            {SOURCE_LABELS[group.source]} · {group.items.length}
                          </h3>
                        )
                      )}
                      <ul>
                        {group.rows.map((item) => (
                          <ItemRow
                            key={item.id}
                            item={item}
                            href={`/inbox?item=${item.id}`}
                            selected={item.id === list.openId}
                            onOpen={() => list.open(item.id)}
                            onDepth={(depth) => list.onDepth(item, depth)}
                            onPurge={() => list.onPurge(item)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              ))
            )}
            {items && more}
          </div>
        </>
      }
    />
  );
}
