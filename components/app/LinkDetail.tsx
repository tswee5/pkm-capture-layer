"use client";

import { useState } from "react";
import { useAppData } from "@/components/app/AppData";
import { ItemMenu } from "@/components/app/ItemMenu";
import { TriageButtons } from "@/components/app/TriageButtons";
import { OpenIcon } from "@/components/Icons";
import { TagChips, TagPicker } from "@/components/TagPicker";
import { TweetContent } from "@/components/TweetContent";
import { formatSavedDate } from "@/lib/feedDates";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { sourceLine } from "@/lib/itemSource";
import { isSourceTag } from "@/lib/tags";
import type { Article, DepthFlag } from "@/types";

// A saved link or X bookmark, opened: title, my note, quotes, then tags.
export function LinkDetail({ item, onDepth, onPurge }: {
  item: Article;
  onDepth: (depth: DepthFlag | null) => void;
  onPurge: () => void;
}) {
  const app = useAppData();
  const [editingTitle, setEditingTitle] = useState(false);
  const isTweet = item.source === "twitter";
  const title = decodeHtmlEntities(item.headline);
  const topics = (item.topics ?? []).filter((t) => !isSourceTag(t));
  const quotes = item.highlights ?? [];
  const meta = [sourceLine(item), formatSavedDate(item.last_captured_at), item.read_at && "Read"].filter(Boolean);

  return (
    <article className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs text-text-secondary">{meta.join(" · ")}</p>
          <div className="-mr-3">
            <ItemMenu item={item} onEditTitle={() => setEditingTitle(true)} />
          </div>
        </div>
        {editingTitle ? (
          <TitleField
            initial={item.headline}
            onDone={(next) => {
              setEditingTitle(false);
              if (next && next !== item.headline) app.saveTitle(item.id, next);
            }}
          />
        ) : (
          !isTweet && (
            <div className="flex items-start gap-4">
              <h1 className="min-w-0 flex-1 text-xl font-semibold leading-snug wrap-anywhere">
                <a href={item.link ?? undefined} target="_blank" rel="noopener noreferrer" className="hover:text-accent-text">
                  {title}
                </a>
              </h1>
              {item.og_image_url && (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary external og:image URLs
                <img src={item.og_image_url} alt="" className="hidden h-20 w-20 shrink-0 rounded-control object-cover sm:block" />
              )}
            </div>
          )
        )}
        {isTweet && (
          <>
            <h1 className="sr-only">{title}</h1>
            <TweetContent article={item} />
          </>
        )}
        {!isTweet && item.og_description && (
          <p className="text-sm leading-relaxed text-text-secondary wrap-anywhere">{decodeHtmlEntities(item.og_description)}</p>
        )}
        {item.link && (
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-9 w-fit items-center gap-2 text-sm font-medium text-accent-text hover:underline pointer-coarse:min-h-touch"
          >
            {isTweet ? "Open on X" : "Open original"}
            <OpenIcon className="h-4 w-4" />
          </a>
        )}
      </div>

      <TriageButtons depth={item.depth_flag} onDepth={onDepth} onPurge={onPurge} />

      <MyNote value={item.personal_notes ?? ""} onSave={(text) => app.saveNotes(item.id, text)} />

      {quotes.length > 0 && (
        <section aria-label="Quotes" className="flex flex-col gap-2">
          <h2 className="text-xs text-text-secondary">Quotes</h2>
          {quotes.map((quote) => (
            <div key={quote.id} className="flex items-start gap-1">
              <blockquote className="min-w-0 flex-1 border-l-2 border-accent-text/50 py-1 pl-3 text-sm italic leading-relaxed wrap-anywhere">
                {decodeHtmlEntities(quote.text)}
              </blockquote>
              <button
                onClick={() => {
                  if (window.confirm("Delete this quote? This can't be undone.")) app.deleteHighlight(item.id, quote.id);
                }}
                aria-label="Delete quote"
                className="flex h-11 w-11 shrink-0 items-center justify-center text-lg text-text-secondary hover:text-purge-text"
              >
                ×
              </button>
            </div>
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <TagChips topics={topics} />
        <TagPicker
          selectedTagIds={new Set(topics.map((t) => t.id))}
          onToggleTag={(tag, selected) => app.toggleTag(item.id, tag, selected)}
        />
      </div>
    </article>
  );
}

function TitleField({ initial, onDone }: { initial: string; onDone: (title: string | null) => void }) {
  return (
    <input
      autoFocus
      defaultValue={initial}
      aria-label="Title"
      onBlur={(e) => onDone(e.currentTarget.value.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = initial;
          e.currentTarget.blur();
        }
      }}
      className="min-h-touch w-full rounded-control border border-border bg-bg px-3 text-lg font-semibold text-text-primary outline-none"
    />
  );
}

function MyNote({ value, onSave }: { value: string; onSave: (text: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null); // null = not editing
  if (draft === null) {
    return value ? (
      <section aria-label="My note" className="flex flex-col gap-1">
        <h2 className="text-xs text-text-secondary">My note</h2>
        <button
          onClick={() => setDraft(value)}
          title="Edit note"
          className="rounded-control bg-surface px-3 py-3 text-left text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere hover:bg-border/60"
        >
          {value}
        </button>
      </section>
    ) : (
      <button
        onClick={() => setDraft("")}
        className="min-h-touch w-full rounded-control border border-dashed border-border px-3 text-left text-sm text-text-secondary hover:border-accent-text hover:text-text-primary"
      >
        Add a note
      </button>
    );
  }
  const save = async () => {
    if (draft.trim() === value.trim() || (await onSave(draft.trim()))) setDraft(null);
  };
  return (
    <section aria-label="My note" className="flex flex-col gap-2">
      <textarea
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          if (e.key === "Escape") setDraft(null);
        }}
        aria-label="My note"
        placeholder="Summary and your thoughts…"
        className="field-sizing-content max-h-[60dvh] min-h-24 w-full rounded-control border border-border bg-bg p-3 text-base leading-relaxed text-text-primary outline-none"
      />
      <div className="flex gap-2">
        <button onClick={save} className="min-h-9 rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover pointer-coarse:min-h-touch">
          Save note
        </button>
        <button onClick={() => setDraft(null)} className="min-h-9 rounded-control px-3 text-sm text-text-secondary hover:text-text-primary pointer-coarse:min-h-touch">
          Cancel
        </button>
      </div>
    </section>
  );
}
