"use client";

import { useState } from "react";
import type { Article, DepthFlag, Folder, Topic } from "@/types";
import { FolderPicker } from "@/components/FolderPicker";
import { TagPicker } from "@/components/TagPicker";
import { TweetContent } from "@/components/TweetContent";
import { decodeHtmlEntities } from "@/lib/htmlEntities";

export const READING_MODE_LABELS: Record<DepthFlag, string> = {
  surface: "Surface",
  deep: "Deep Dive",
};

// The one display order, everywhere depth is shown.
export const READING_MODE_ORDER: DepthFlag[] = ["deep", "surface"];

export const READING_MODE_HINTS: Record<DepthFlag, string> = {
  surface: "Surface — skim or discuss in chat",
  deep: "Deep Dive — read fully / dig in",
};

export function formatSavedDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface ItemCardProps {
  article: Article;
  allTags: Topic[];
  folders: Folder[];
  onMove: (folderId: string | null) => void;
  onSaveNotes: (value: string) => void;
  onSaveTitle: (value: string) => void;
  onSetReadingMode: (mode: DepthFlag | null) => void;
  onToggleRead: (read: boolean) => void;
  onToggleTag: (tagId: string, linked: boolean) => void;
  onCreateTag: (name: string) => Promise<Topic | void>;
  onDelete: () => void;
  onDeleteHighlight: (highlightId: string) => void;
}

export function ItemCard({
  article,
  allTags,
  folders,
  onMove,
  onSaveNotes,
  onSaveTitle,
  onSetReadingMode,
  onToggleRead,
  onToggleTag,
  onCreateTag,
  onDelete,
  onDeleteHighlight,
}: ItemCardProps) {
  const [notes, setNotes] = useState(article.personal_notes ?? "");
  const [editingNotes, setEditingNotes] = useState(false);
  const [title, setTitle] = useState(article.headline);
  const [editingTitle, setEditingTitle] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const linkedTagIds = new Set((article.topics ?? []).map((t) => t.id));
  const isTweet = article.source === "twitter";
  const isRead = !!article.read_at;
  // Bookmarks: last_captured_at is the (estimated) bookmark time — see
  // estimateBookmarkTimes in lib/twitter.ts. Manual items: when first saved.
  const shownDate = isTweet ? article.last_captured_at : article.created_at;

  const startEditingTitle = () => {
    setMenuOpen(false);
    setTitle(article.headline);
    setEditingTitle(true);
  };

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(article.headline);
      return;
    }
    if (trimmed !== article.headline) onSaveTitle(trimmed);
  };

  const handleToggleTag = (tagId: string) => {
    onToggleTag(tagId, !linkedTagIds.has(tagId));
  };

  return (
    <div
      className="group flex gap-4 rounded-card border border-border bg-surface p-4 transition-colors hover:border-text-secondary/30 sm:p-5"
    >
      {!isTweet && article.og_image_url && (
        <a
          href={article.link ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden shrink-0 sm:block"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary external og:image URLs */}
          <img
            src={article.og_image_url}
            alt=""
            className="h-20 w-20 rounded-control object-cover"
          />
        </a>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
            {isTweet ? (
              <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">
                X bookmark{article.tweet_author_handle ? ` · @${article.tweet_author_handle}` : ""}
              </span>
            ) : (
              article.domain && (
                <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">
                  {article.domain}
                </span>
              )
            )}
            {editingTitle ? (
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") {
                    setTitle(article.headline);
                    setEditingTitle(false);
                  }
                }}
                className="rounded-control border border-accent bg-bg px-2 py-0.5 text-base font-semibold leading-snug text-text-primary outline-none"
              />
            ) : (
              <div className="flex items-start gap-1.5">
                {article.link ? (
                  <a
                    href={article.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-base font-semibold leading-snug text-text-primary hover:text-accent-text"
                  >
                    {decodeHtmlEntities(article.headline)}
                  </a>
                ) : (
                  <span className="text-base font-semibold leading-snug text-text-primary">
                    {decodeHtmlEntities(article.headline)}
                  </span>
                )}
                <button
                  onClick={startEditingTitle}
                  className="mt-0.5 shrink-0 rounded p-0.5 text-text-secondary opacity-100 transition-opacity hover:text-text-primary [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                  aria-label="Edit title"
                  title="Edit title"
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                    <path d="M13.586 3.586a2 2 0 1 1 2.828 2.828l-.793.793-2.828-2.828.793-.793ZM11.379 5.793 3 14.172V17h2.828l8.38-8.379-2.83-2.828Z" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          <div className="relative shrink-0">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-secondary opacity-100 transition-opacity hover:bg-bg hover:text-text-primary [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
              aria-label="More options"
            >
              ⋯
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                <div className="absolute right-0 top-full z-20 mt-1 w-36 rounded-control border border-border bg-surface p-1 shadow-lg">
                  <button
                    onClick={startEditingTitle}
                    className="w-full rounded-control px-2 py-1.5 text-left text-sm text-text-primary hover:bg-bg"
                  >
                    Edit title
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleRead(!isRead);
                    }}
                    className="w-full rounded-control px-2 py-1.5 text-left text-sm text-text-primary hover:bg-bg"
                  >
                    {isRead ? "Mark unread" : "Mark read"}
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className="w-full rounded-control px-2 py-1.5 text-left text-sm text-purge-text hover:bg-bg"
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {isTweet && <TweetContent article={article} />}

        {!isTweet && article.og_description && !article.personal_notes && (
          <p className="line-clamp-2 wrap-anywhere text-sm leading-relaxed text-text-secondary">
            {decodeHtmlEntities(article.og_description)}
          </p>
        )}

        {(article.highlights ?? []).length > 0 && (
          <div className="flex flex-col gap-1.5">
            {(article.highlights ?? []).map((highlight) => (
              <div key={highlight.id} className="group/quote flex items-start gap-2">
                <blockquote className="min-w-0 flex-1 wrap-anywhere border-l-2 border-accent/40 pl-2.5 text-sm italic leading-relaxed text-text-primary">
                  {decodeHtmlEntities(highlight.text)}
                </blockquote>
                <button
                  onClick={() => onDeleteHighlight(highlight.id)}
                  className="mt-0.5 shrink-0 text-text-secondary transition-opacity hover:text-purge-text [@media(hover:hover)]:opacity-0 group-hover/quote:opacity-100 focus-visible:opacity-100"
                  aria-label="Delete quote"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-1">
          {(editingNotes || notes) && (
            <span className="text-xs font-medium text-text-secondary">Notes</span>
          )}
          {editingNotes ? (
            <textarea
              autoFocus
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                const el = e.currentTarget;
                el.style.height = "auto";
                el.style.height = `${el.scrollHeight}px`;
              }}
              ref={(el) => {
                if (el) {
                  el.style.height = "auto";
                  el.style.height = `${el.scrollHeight}px`;
                }
              }}
              onBlur={() => {
                setEditingNotes(false);
                onSaveNotes(notes);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else if (e.key === "Escape") {
                  setNotes(article.personal_notes ?? "");
                  setEditingNotes(false);
                }
              }}
              rows={3}
              placeholder="Summary and your thoughts…"
              className="max-h-[60vh] w-full resize-none overflow-y-auto rounded-control border border-border bg-bg p-2 text-base text-text-primary outline-none focus:border-accent"
            />
          ) : notes ? (
            <button
              onClick={() => setEditingNotes(true)}
              className="whitespace-pre-wrap wrap-anywhere rounded-control bg-bg px-3 py-2 text-left text-sm leading-relaxed text-text-primary hover:bg-bg/70"
            >
              {notes}
            </button>
          ) : (
            <button
              onClick={() => setEditingNotes(true)}
              className="w-fit text-left text-sm text-text-secondary hover:text-text-primary"
            >
              + Add a note
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <TagPicker
              allTags={allTags}
              selectedTagIds={linkedTagIds}
              onToggleTag={handleToggleTag}
              onCreateTag={onCreateTag}
            />
            <FolderPicker folders={folders} currentId={article.folder_id} onPick={onMove} />
            {(article.topics ?? []).map((tag) => (
              <span
                key={tag.id}
                className="rounded-full bg-bg px-2.5 py-1 text-xs text-text-secondary"
              >
                {tag.name}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(article.highlights ?? []).length > 0 && (
              <span className="text-xs text-text-secondary">
                {article.highlights!.length} quote{article.highlights!.length > 1 ? "s" : ""}
              </span>
            )}
            <span className="text-xs text-text-secondary">{formatSavedDate(shownDate)}</span>
            <button
              onClick={() => onToggleRead(!isRead)}
              aria-pressed={isRead}
              title={isRead ? "Mark as unread" : "Mark as read"}
              className={`flex min-h-[28px] items-center gap-1 rounded-control border px-2 py-1 text-xs font-medium transition-colors ${
                isRead
                  ? "border-keep bg-keep text-white"
                  : "border-border text-text-secondary hover:text-text-primary"
              }`}
            >
              <span aria-hidden="true">{isRead ? "✓" : "○"}</span>
              {isRead ? "Read" : "Unread"}
            </button>
            <div className="flex rounded-control border border-border">
              {READING_MODE_ORDER.map((mode) => (
                <button
                  key={mode}
                  title={READING_MODE_HINTS[mode]}
                  onClick={() => onSetReadingMode(article.depth_flag === mode ? null : mode)}
                  aria-pressed={article.depth_flag === mode}
                  className={`first:rounded-l-control last:rounded-r-control focus-visible:z-10 relative min-h-[28px] px-2 py-1 text-xs font-medium transition-colors ${
                    article.depth_flag === mode
                      ? mode === "deep"
                        ? "bg-deep text-white"
                        : "bg-accent text-white"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {READING_MODE_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
