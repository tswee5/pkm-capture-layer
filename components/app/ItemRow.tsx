"use client";

import { READING_MODE_HINTS, READING_MODE_LABELS, READING_MODE_ORDER, formatSavedDate } from "@/components/ItemCard";
import { OpenIcon } from "@/components/Icons";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { sourceLine } from "@/lib/itemSource";
import { excerptOf } from "@/lib/library";
import type { Article, DepthFlag } from "@/types";

interface ItemRowProps {
  item: Article;
  href: string;
  selected: boolean;
  onOpen: () => void;
  onSort?: (depth: DepthFlag) => void; // Inbox only
  dragProps?: React.HTMLAttributes<HTMLElement>;
}

// One item in a list: where it's from, its title, then my note or an excerpt.
export function ItemRow({ item, href, selected, onOpen, onSort, dragProps }: ItemRowProps) {
  const title = decodeHtmlEntities(item.headline);
  const excerpt = excerptOf(item);
  const meta = [
    sourceLine(item),
    formatSavedDate(item.last_captured_at),
    !onSort && item.depth_flag && READING_MODE_LABELS[item.depth_flag],
    item.read_at && "Read",
  ].filter(Boolean);
  return (
    <li
      {...dragProps}
      className={`border-b border-border ${selected ? "bg-surface shadow-[inset_3px_0_0_var(--color-accent-text)]" : ""}`}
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
          <span className="line-clamp-3 wrap-anywhere text-base font-semibold leading-snug text-text-primary">{title}</span>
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
        {item.link && (
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            aria-label={`Open the original: ${title}`}
            title="Open the original"
            className="m-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
          >
            <OpenIcon className="h-4 w-4" />
          </a>
        )}
      </div>
      {onSort && (
        <div className="flex gap-2 px-4 pb-3">
          {READING_MODE_ORDER.map((mode) => (
            <button
              key={mode}
              onClick={() => onSort(mode)}
              title={READING_MODE_HINTS[mode]}
              className="min-h-9 rounded-control border border-border px-3 text-sm font-medium text-text-primary hover:border-accent-text pointer-coarse:min-h-touch"
            >
              {READING_MODE_LABELS[mode]}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
