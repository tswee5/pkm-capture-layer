"use client";

import { useEffect, useRef, useState } from "react";
import type { Article, Folder, Topic } from "@/types";
import { formatSavedDate } from "@/components/ItemCard";
import { NoteBody } from "@/components/NoteBody";
import { FolderPicker } from "@/components/FolderPicker";
import { TagPicker } from "@/components/TagPicker";
import { explicitNoteTitle } from "@/lib/noteTitle";

interface NoteCardProps {
  note: Article;
  allTags: Topic[];
  folders: Folder[];
  onMove: (folderId: string | null) => void;
  onEdit: () => void;
  onToggleTag: (tagId: string, linked: boolean) => void;
  onCreateTag: (name: string) => Promise<Topic | void>;
  onDelete: () => void;
}

export function NoteCard({ note, allTags, folders, onMove, onEdit, onToggleTag, onCreateTag, onDelete }: NoteCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const title = explicitNoteTitle(note);
  const body = note.personal_notes ?? "";
  const linkedTagIds = new Set((note.topics ?? []).map((t) => t.id));

  useEffect(() => {
    const el = bodyRef.current;
    if (!el || expanded) return;
    const observer = new ResizeObserver(() => setOverflows(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [body, expanded]);

  return (
    <article className="flex flex-col gap-2.5 rounded-card border border-border border-l-2 border-l-accent bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-wide text-accent-text">Note</span>
        <div className="flex gap-1">
          <button
            onClick={onEdit}
            className="min-h-[32px] rounded-control px-2 text-xs font-medium text-text-secondary hover:bg-bg hover:text-text-primary"
          >
            Edit
          </button>
          <button
            onClick={onDelete}
            className="min-h-[32px] rounded-control px-2 text-xs font-medium text-text-secondary hover:bg-bg hover:text-purge-text"
          >
            Delete
          </button>
        </div>
      </div>

      {title && <h3 className="wrap-anywhere text-base font-semibold leading-snug text-text-primary">{title}</h3>}

      {body && (
        <div ref={bodyRef} className={expanded ? "" : "max-h-72 overflow-hidden"}>
          <NoteBody markdown={body} />
        </div>
      )}
      {(overflows || expanded) && (
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="min-h-[28px] w-fit text-xs font-medium text-accent-text hover:underline"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <TagPicker
            allTags={allTags}
            selectedTagIds={linkedTagIds}
            onToggleTag={(tagId) => onToggleTag(tagId, !linkedTagIds.has(tagId))}
            onCreateTag={onCreateTag}
          />
          <FolderPicker folders={folders} currentId={note.folder_id} onPick={onMove} />
          {(note.topics ?? []).map((tag) => (
            <span key={tag.id} className="rounded-full bg-bg px-2.5 py-1 text-xs text-text-secondary">
              {tag.name}
            </span>
          ))}
        </div>
        <span className="text-xs text-text-secondary">
          {formatSavedDate(note.last_captured_at)}
          {note.note_edited_at && ` · edited ${formatSavedDate(note.note_edited_at)}`}
        </span>
      </div>
    </article>
  );
}
