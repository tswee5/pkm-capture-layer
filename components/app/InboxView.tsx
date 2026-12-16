"use client";

import { useMemo } from "react";
import { useAppData } from "@/components/app/AppData";
import { ItemDetail } from "@/components/app/ItemDetail";
import { ItemRow } from "@/components/app/ItemRow";
import { ListStatus, PaneHeader, Panes, useChunks } from "@/components/app/Panes";
import { useUrlParams } from "@/components/app/useUrlParams";
import { SOURCE_LABELS } from "@/lib/itemSource";
import { groupInbox, inInbox } from "@/lib/library";

export function InboxView() {
  const { items, setDepth } = useAppData();
  const { params, open, close, replace } = useUrlParams();
  const openId = params.get("item");
  const inbox = useMemo(() => items?.filter(inInbox) ?? [], [items]);
  const days = useMemo(() => groupInbox(inbox), [inbox]);
  const { shown, more } = useChunks(inbox.length);

  let room = shown; // how many rows are left to draw
  return (
    <Panes
      backLabel="Inbox"
      hint="Pick an item to see its details."
      onBack={() => close("item")}
      detail={openId && <ItemDetail id={openId} onDeleted={() => replace({ item: null })} />}
      list={
        <>
          <PaneHeader title="Inbox" count={items ? inbox.length : undefined} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!items ? (
              <ListStatus />
            ) : inbox.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary">
                All sorted. New links and X bookmarks land here until you pick Deep Dive or Surface.
              </p>
            ) : (
              days.map((day) => {
                if (room <= 0) return null;
                return (
                  <section key={day.key} aria-label={day.label}>
                    <h2 className="sticky top-0 z-10 flex items-baseline gap-2 border-b border-border bg-bg px-4 py-2 text-sm font-semibold">
                      {day.label}
                      <span className="text-xs font-normal tabular-nums text-text-secondary">{day.items.length}</span>
                    </h2>
                    {day.sources.map((group) => {
                      if (room <= 0) return null;
                      const rows = group.items.slice(0, room);
                      room -= rows.length;
                      return (
                        <div key={group.source}>
                          {day.sources.length > 1 && (
                            <h3 className="px-4 pb-1 pt-3 text-xs font-medium text-text-secondary">
                              {SOURCE_LABELS[group.source]} · {group.items.length}
                            </h3>
                          )}
                          <ul>
                            {rows.map((item) => (
                              <ItemRow
                                key={item.id}
                                item={item}
                                href={`/inbox?item=${item.id}`}
                                selected={item.id === openId}
                                onOpen={() => open("item", item.id)}
                                onSort={(depth) => setDepth(item.id, depth)}
                              />
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </section>
                );
              })
            )}
            {items && more}
          </div>
        </>
      }
    />
  );
}
