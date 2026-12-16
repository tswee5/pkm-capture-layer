"use client";

import { useEffect, useRef, useState } from "react";
import type { Article, Topic } from "@/types";
import { NoteBody } from "@/components/NoteBody";
import { TagPicker } from "@/components/TagPicker";
import { applyMarkdown, continueList, type MarkdownAction, type TextEdit } from "@/lib/markdownEdit";
import { explicitNoteTitle } from "@/lib/noteTitle";

export interface NoteDraft {
  title: string;
  body: string;
  tag_ids: string[];
}

interface NoteEditorProps {
  note: Article | null; // null = new note
  allTags: Topic[];
  onCreateTag: (name: string) => Promise<Topic | void>;
  onSave: (draft: NoteDraft) => Promise<boolean>;
  onClose: (draftKept: boolean) => void;
}

const TOOLS: { action: MarkdownAction; label: string; icon: string; className?: string }[] = [
  { action: "heading", label: "Heading", icon: "H", className: "font-semibold" },
  { action: "bold", label: "Bold", icon: "B", className: "font-bold" },
  { action: "italic", label: "Italic", icon: "I", className: "italic" },
  { action: "bullets", label: "Bulleted list", icon: "•" },
  { action: "numbers", label: "Numbered list", icon: "1." },
  { action: "checklist", label: "Checklist", icon: "☐" },
  { action: "quote", label: "Quote", icon: "❝" },
  { action: "link", label: "Link", icon: "🔗" },
];

// Unsaved text lives in localStorage so a closed tab, a dropped connection or
// an expired login doesn't lose it.
const draftKey = (note: Article | null) => `capture-note-draft:${note?.id ?? "new"}`;

function readDraft(key: string): NoteDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null");
    return draft && typeof draft.title === "string" && typeof draft.body === "string" && Array.isArray(draft.tag_ids)
      ? draft
      : null;
  } catch {
    return null;
  }
}

function writeDraft(key: string, draft: NoteDraft | null): boolean {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function NoteEditor({ note, allTags, onCreateTag, onSave, onClose }: NoteEditorProps) {
  const key = draftKey(note);
  const saved: NoteDraft = {
    title: note ? explicitNoteTitle(note) : "",
    body: note?.personal_notes ?? "",
    tag_ids: [],
  };
  const [restored, setRestored] = useState(() => readDraft(key) !== null);
  const [draft, setDraft] = useState<NoteDraft>(() => readDraft(key) ?? saved);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const dirty =
    draft.title !== saved.title || draft.body !== saved.body || draft.tag_ids.length > 0;
  const canSave = !saving && (!!draft.body.trim() || !!draft.title.trim());

  const change = (patch: Partial<NoteDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    writeDraft(key, next);
  };

  const discardDraft = () => {
    writeDraft(key, null);
    setDraft(saved);
    setRestored(false);
  };

  const close = () => {
    if (saving) return;
    if (!dirty) {
      writeDraft(key, null);
      onClose(false);
    } else if (writeDraft(key, draft) || window.confirm("Close without saving? Your changes will be lost.")) {
      onClose(true);
    }
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const ok = await onSave(draft);
    if (ok) {
      writeDraft(key, null);
      onClose(false);
    } else {
      setSaving(false);
    }
  };

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const applyEdit = (edit: TextEdit) => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    // execCommand is deprecated but is the only way to edit a textarea while
    // keeping the browser's own undo history; it fires a normal input event.
    const done = document.execCommand(edit.insert ? "insertText" : "delete", false, edit.insert);
    if (!done && edit.from + edit.insert.length !== edit.to) {
      el.setRangeText(edit.insert, edit.from, edit.to);
      change({ body: el.value });
    }
    requestAnimationFrame(() => el.setSelectionRange(edit.selectionStart, edit.selectionEnd));
  };

  const runTool = (action: MarkdownAction) => {
    const el = textareaRef.current;
    if (el) applyEdit(applyMarkdown(el.value, el.selectionStart, el.selectionEnd, action));
  };

  const handleBodyKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const mod = e.metaKey || e.ctrlKey;
    const shortcut = mod && !e.shiftKey && !e.altKey
      ? ({ b: "bold", i: "italic", k: "link" } as const)[e.key.toLowerCase() as "b" | "i" | "k"]
      : undefined;
    if (shortcut) {
      e.preventDefault();
      runTool(shortcut);
    } else if (
      e.key === "Enter" && !mod && !e.shiftKey && !e.nativeEvent.isComposing && el.selectionStart === el.selectionEnd
    ) {
      const edit = continueList(el.value, el.selectionStart);
      if (edit) {
        e.preventDefault();
        applyEdit(edit);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          save();
        }
      }}
    >
      {/* Controls sit above the text so a phone keyboard never covers them. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={note ? "Edit note" : "New note"}
        className="flex h-dvh w-full max-w-2xl flex-col bg-surface sm:h-[min(80dvh,720px)] sm:rounded-card sm:border sm:border-border sm:shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <button onClick={close} className="min-h-[40px] text-sm text-text-secondary hover:text-text-primary">
            Close
          </button>
          <span className="text-sm font-semibold text-text-primary">{note ? "Edit note" : "New note"}</span>
          <button
            onClick={save}
            disabled={!canSave}
            className="min-h-[40px] rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>

        {restored && (
          <div className="flex items-center justify-between gap-3 border-b border-border bg-bg px-4 py-2 text-xs text-text-secondary">
            <span>Restored your unsaved draft.</span>
            <button onClick={discardDraft} className="min-h-[28px] font-medium text-text-primary hover:text-purge-text">
              Discard draft
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 px-4 pt-3">
          <input
            value={draft.title}
            onChange={(e) => change({ title: e.target.value })}
            placeholder="Title (optional)"
            aria-label="Title"
            className="focus-quiet min-h-[40px] min-w-0 flex-1 bg-transparent text-lg font-semibold text-text-primary outline-none placeholder:text-text-secondary"
          />
          {/* Existing notes are tagged from their card. */}
          {!note && (
            <TagPicker
              allTags={allTags}
              selectedTagIds={new Set(draft.tag_ids)}
              onToggleTag={(id) =>
                change({
                  tag_ids: draft.tag_ids.includes(id)
                    ? draft.tag_ids.filter((t) => t !== id)
                    : [...draft.tag_ids, id],
                })
              }
              onCreateTag={onCreateTag}
              align="right"
            />
          )}
        </div>

        <div className="flex items-center gap-1 border-b border-border px-3 py-1.5">
          <div role="toolbar" aria-label="Formatting" className="flex min-w-0 flex-1 overflow-x-auto">
            {TOOLS.map((tool) => (
              <button
                key={tool.action}
                type="button"
                title={tool.label}
                aria-label={tool.label}
                disabled={preview}
                onMouseDown={(e) => e.preventDefault()} // keep the text selection
                onClick={() => runTool(tool.action)}
                className={`h-9 w-9 shrink-0 rounded-control text-sm text-text-secondary hover:bg-bg hover:text-text-primary disabled:opacity-40 ${tool.className ?? ""}`}
              >
                {tool.icon}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview((p) => !p)}
            className="min-h-[36px] shrink-0 rounded-control border border-border px-3 text-xs font-medium text-text-secondary hover:text-text-primary"
          >
            {preview ? "Write" : "Preview"}
          </button>
        </div>

        {preview ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {draft.body.trim() ? (
              <NoteBody markdown={draft.body} />
            ) : (
              <p className="text-sm text-text-secondary">Nothing to preview yet.</p>
            )}
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            autoFocus
            value={draft.body}
            onChange={(e) => change({ body: e.target.value })}
            onKeyDown={handleBodyKeyDown}
            placeholder="What's on your mind?"
            aria-label="Note"
            className="focus-quiet min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-base leading-relaxed text-text-primary outline-none placeholder:text-text-secondary"
          />
        )}
      </div>
    </div>
  );
}
