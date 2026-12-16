"use client";

import { ItemMenu } from "@/components/app/ItemMenu";
import { TriageButtons } from "@/components/app/TriageButtons";
import { READING_MODE_LABELS } from "@/lib/depth";
import { formatSavedDate } from "@/lib/feedDates";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { sourceLine } from "@/lib/itemSource";
import { excerptOf } from "@/lib/library";
import type { Article, DepthFlag } from "@/types";

interface ItemRowProps {
  item: Article;
  href: string;
  selected: boolean;
  onOpen: () => void;
  onDepth?: (depth: DepthFlag | null) => void; // Inbox only: shows the three decisions
  onPurge: () => void;
  dragProps?: React.HTMLAttributes<HTMLElement>;
}

// One item in a list: where it's from, its title, then my note or an excerpt.
export function ItemRow({ item, href, selected, onOpen, onDepth, onPurge, dragProps }: ItemRowProps) {
  const excerpt = excerptOf(item);
  const meta = [
    sourceLine(item),
    formatSavedDate(item.last_captured_at),
    !onDepth && item.depth_flag && READING_MODE_LABELS[item.depth_flag],
    item.read_at && "Read",
  ].filter(Boolean);
  return (
    <li
      {...dragProps}
      id={`row-${item.id}`}
      className={`scroll-mt-10 border-b border-border ${selected ? "bg-surface shadow-[inset_3px_0_0_var(--color-accent-text)]" : ""}`}
    >
      <div className="flex items-start">
        <a
          href={href}
          draggable={false}
          aria-current={selected || undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // open in a new tab as usual
            e.preventDefault();
            onOpen();
          }}
          className="flex min-w-0 flex-1 flex-col gap-1 py-3 pl-4 pr-1 -outline-offset-2! hover:bg-surface"
        >
          <span className="truncate text-xs text-text-secondary">{meta.join(" · ")}</span>
          <span className="line-clamp-3 wrap-anywhere text-base font-semibold leading-snug text-text-primary">
            {decodeHtmlEntities(item.headline)}
          </span>
          {excerpt && (
            <span
              className={`line-clamp-2 wrap-anywhere text-sm leading-relaxed ${
                excerpt.mine ? "text-text-primary" : "text-text-secondary"
              }`}
            >
              {excerpt.text}
            </span>
          )}
        </a>
        {item.source !== "note" && (
          <div className="m-1">
            <ItemMenu item={item} onPurge={onDepth ? undefined : onPurge} />
          </div>
        )}
      </div>
      {onDepth && (
        <div className="px-4 pb-3">
          <TriageButtons depth={item.depth_flag} onDepth={onDepth} onPurge={onPurge} />
        </div>
      )}
    </li>
  );
}
