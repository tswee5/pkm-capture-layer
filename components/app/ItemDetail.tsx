"use client";

import { useAppData } from "@/components/app/AppData";
import { LinkDetail } from "@/components/app/LinkDetail";
import { FolderPicker } from "@/components/FolderPicker";
import { NoteBody } from "@/components/NoteBody";
import { TagChips, TagPicker } from "@/components/TagPicker";
import { formatSavedDate } from "@/lib/feedDates";
import { explicitNoteTitle } from "@/lib/noteTitle";
import { isSourceTag } from "@/lib/tags";
import type { Article, DepthFlag } from "@/types";

// The open item: a note, or a link with all of its details.
export function ItemDetail({ id, onDepth, onPurge }: {
  id: string;
  onDepth?: (item: Article, depth: DepthFlag | null) => void;
  onPurge: (item: Article) => void;
}) {
  const app = useAppData();
  const item = app.items?.find((a) => a.id === id);
  if (!item) {
    return (
      <p className="text-sm text-text-secondary">
        {app.items ? "This item isn't here any more. If you purged it, you can restore it from Settings, Purged items." : "Loading…"}
      </p>
    );
  }
  if (item.source === "note") return <NoteView note={item} onPurge={() => onPurge(item)} />;
  return (
    <LinkDetail
      key={item.id}
      item={item}
      onDepth={(depth) => (onDepth ? onDepth(item, depth) : app.setDepth(item.id, depth))}
      onPurge={() => onPurge(item)}
    />
  );
}

function NoteView({ note, onPurge }: { note: Article; onPurge: () => void }) {
  const app = useAppData();
  const topics = (note.topics ?? []).filter((t) => !isSourceTag(t));
  return (
    <article className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => app.editNote(note)}
          className="min-h-9 rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover pointer-coarse:min-h-touch"
        >
          Edit
        </button>
        <FolderPicker folders={app.folders} currentId={note.folder_id} onPick={(target) => app.moveItem(note.id, target)} />
        <TagPicker
          selectedTagIds={new Set(topics.map((t) => t.id))}
          onToggleTag={(tag, selected) => app.toggleTag(note.id, tag, selected)}
        />
        <TagChips topics={topics} />
        <button
          onClick={onPurge}
          className="ml-auto min-h-9 rounded-control px-2 text-sm text-text-secondary hover:text-purge-text pointer-coarse:min-h-touch"
        >
          Delete
        </button>
      </div>
      {explicitNoteTitle(note) && (
        <h1 className="wrap-anywhere text-xl font-semibold leading-snug text-text-primary">{note.headline}</h1>
      )}
      <NoteBody markdown={note.personal_notes ?? ""} />
      <p className="text-xs text-text-secondary">
        {note.note_edited_at
          ? `Edited ${formatSavedDate(note.note_edited_at)}`
          : `Added ${formatSavedDate(note.created_at)}`}
      </p>
    </article>
  );
}
