"use client";

import { useAppData } from "@/components/app/AppData";
import { useShortcuts } from "@/components/app/useShortcuts";
import { useUrlParams } from "@/components/app/useUrlParams";
import { neighbour } from "@/lib/shortcuts";
import type { Article, DepthFlag } from "@/types";

// Keyboard shortcuts and "what opens next" for a list of items. `ids` are the
// rows on screen, in order. `leaves` says whether picking a depth takes an
// item out of this list, as it does in the Inbox.
export function useListTriage(ids: string[], leaves: boolean) {
  const { items, setDepth, purge, undo } = useAppData();
  const { params, open, close, replace } = useUrlParams();
  const openId = params.get("item");

  const show = (id: string) => {
    open("item", id);
    document.getElementById(`row-${id}`)?.scrollIntoView({ block: "nearest" });
  };

  // When the open item leaves the list, move on to the next one. On a phone,
  // go back to the list instead.
  const moveOn = (id: string) => {
    if (id !== openId) return;
    const next = neighbour(ids, id);
    if (next && window.matchMedia("(min-width: 768px)").matches) {
      replace({ item: next });
      document.getElementById(`row-${next}`)?.scrollIntoView({ block: "nearest" });
    } else close("item");
  };

  const onDepth = (item: Article, depth: DepthFlag | null) => {
    if (leaves && depth) moveOn(item.id);
    setDepth(item.id, depth);
  };
  const onPurge = (item: Article) => {
    moveOn(item.id);
    purge(item);
  };

  useShortcuts((action) => {
    if (action === "undo") return undo();
    const at = openId ? ids.indexOf(openId) : -1;
    if (action === "next" || action === "previous") {
      const next = at < 0 ? ids[0] : ids[at + (action === "next" ? 1 : -1)];
      if (next) show(next);
      return;
    }
    const item = items?.find((a) => a.id === openId);
    if (!item) return;
    if (action === "purge") onPurge(item);
    else if (action === "original") {
      if (item.link) window.open(item.link, "_blank", "noopener");
    } else if (item.source !== "note") onDepth(item, action);
  });

  return { openId, open: (id: string) => open("item", id), close: () => close("item"), onDepth, onPurge };
}
