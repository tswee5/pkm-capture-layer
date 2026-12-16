"use client";

import { lazy, Suspense } from "react";
import { useAppData } from "@/components/app/AppData";
import { LinkDetail } from "@/components/app/LinkDetail";
import type { Article, DepthFlag } from "@/types";

// The open item: a note, or a link with all of its details.
export function ItemDetail({ id, onDepth, onPurge }: {
  id: string;
  onDepth?: (item: Article, depth: DepthFlag | null) => void;
  onPurge: (item: Article) => void;
}) {
  const app = useAppData();
  const item = app.findItem(id);
  if (!item) {
    return (
      <p className="text-sm text-text-secondary">
        {app.items ? "This item isn't here any more. If you purged it, you can restore it from Settings, Purged items." : "Loading…"}
      </p>
    );
  }
  if (item.source === "note") {
    return (
      <Suspense fallback={<p className="text-sm text-text-secondary">Opening…</p>}>
        <NotePage key={item.id} note={item} onPurge={() => onPurge(item)} />
      </Suspense>
    );
  }
  return (
    <LinkDetail
      key={item.id}
      item={item}
      onDepth={(depth) => (onDepth ? onDepth(item, depth) : app.setDepth(item.id, depth))}
      onPurge={() => onPurge(item)}
    />
  );
}

// Loaded on first use: the editor is the largest part of the app.
const NotePage = lazy(() =>
  import("@/components/app/NotePage").then(
    (m) => ({ default: m.NotePage }),
    () => ({ default: EditorMissing as typeof import("@/components/app/NotePage").NotePage }),
  ),
);

function EditorMissing() {
  return (
    <p role="alert" className="text-sm text-text-secondary">
      Couldn&apos;t load the editor. Check your connection, then reload the page.
    </p>
  );
}
