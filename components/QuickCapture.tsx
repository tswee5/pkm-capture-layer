"use client";

import { useState } from "react";
import type { DepthFlag, Topic } from "@/types";
import { NoteIcon } from "@/components/Icons";
import { TagPicker } from "@/components/TagPicker";
import { READING_MODE_LABELS, READING_MODE_ORDER } from "@/components/ItemCard";

interface QuickCaptureProps {
  allTags: Topic[];
  onCreateTag: (name: string) => Promise<Topic | void>;
  onCapture: (input: {
    url: string;
    notes?: string;
    quote?: string;
    depth_flag?: DepthFlag | null;
    tag_ids: string[];
  }) => Promise<string | null>; // what went wrong, or null
  onWriteNote: () => void;
}

// Only the link is needed; everything else waits behind "Add details".
export function QuickCapture({ allTags, onCreateTag, onCapture, onWriteNote }: QuickCaptureProps) {
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [quote, setQuote] = useState("");
  const [depthFlag, setDepthFlag] = useState<DepthFlag | null>(null);
  const [tagIds, setTagIds] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setUrl("");
    setNotes("");
    setQuote("");
    setDepthFlag(null);
    setTagIds(new Set());
    setExpanded(false);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!url.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const failed = await onCapture({
        url: url.trim(),
        notes: notes.trim() || undefined,
        quote: quote.trim() || undefined,
        depth_flag: depthFlag,
        tag_ids: Array.from(tagIds),
      });
      if (failed) setError(failed);
      else reset();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Paste a link to save..."
          aria-label="Link to save"
          className="min-h-touch min-w-0 flex-1 rounded-control border border-border bg-bg px-3 text-base text-text-primary outline-none focus:border-accent"
        />
        <button
          onClick={handleSubmit}
          disabled={saving || !url.trim()}
          className="min-h-touch shrink-0 rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-purge-text">
          Couldn&apos;t save: {error}. Nothing you typed is lost.
        </p>
      )}

      {expanded ? (
        <div className="flex flex-col gap-3">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Add a note (optional)..."
            aria-label="Note"
            className="w-full rounded-control border border-border bg-bg p-2 text-base text-text-primary outline-none focus:border-accent"
          />
          <textarea
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            rows={2}
            placeholder="Add a quote (optional)..."
            aria-label="Quote"
            className="w-full rounded-control border border-border bg-bg p-2 text-base italic text-text-primary outline-none focus:border-accent"
          />
          <div className="flex flex-wrap items-center gap-2">
            <TagPicker
              allTags={allTags}
              selectedTagIds={tagIds}
              onToggleTag={(id) =>
                setTagIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onCreateTag={onCreateTag}
            />
            <div className="flex rounded-control border border-border">
              {READING_MODE_ORDER.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDepthFlag((prev) => (prev === mode ? null : mode))}
                  aria-pressed={depthFlag === mode}
                  className={`first:rounded-l-control last:rounded-r-control focus-visible:z-10 relative min-h-[32px] px-2.5 py-1 text-xs font-medium transition-colors ${
                    depthFlag === mode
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
      ) : (
        <button
          onClick={() => setExpanded(true)}
          className="min-h-touch rounded-control border border-border px-4 text-sm font-medium text-text-primary hover:border-accent-text"
        >
          Add a note, quote or tags
        </button>
      )}

      <button
        onClick={onWriteNote}
        className="flex min-h-touch items-center justify-center gap-2 border-t border-border pt-3 text-sm font-medium text-accent-text hover:underline"
      >
        <NoteIcon className="h-4 w-4" />
        Write a note instead
      </button>
    </div>
  );
}
