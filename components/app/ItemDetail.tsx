"use client";

import { useAppData } from "@/components/app/AppData";
import { FolderPicker } from "@/components/FolderPicker";
import { formatSavedDate, ItemCard } from "@/components/ItemCard";
import { NoteBody } from "@/components/NoteBody";
import { TagPicker } from "@/components/TagPicker";
import { explicitNoteTitle } from "@/lib/noteTitle";
import type { Article } from "@/types";

// The open item: a note to read, or a link with all of its details.
export function ItemDetail({ id, onDeleted }: { id: string; onDeleted: (item: Article) => void }) {
  const app = useAppData();
  const item = app.items?.find((a) => a.id === id);
  if (!item) {
    return <p className="text-sm text-text-secondary">{app.items ? "That item no longer exists." : "Loading…"}</p>;
  }

  const remove = async () => {
    if (await app.deleteItem(item)) onDeleted(item);
  };
  if (item.source === "note") return <NoteView note={item} onDelete={remove} />;
  return (
    <ItemCard
      // A re-capture can add to the note, so start fresh when it does.
      key={`${item.id}:${item.last_captured_at}`}
      article={item}
      allTags={app.tags}
      folders={app.folders}
      onMove={(folderId) => app.moveItem(item.id, folderId)}
      onSaveNotes={(notes) => app.saveNotes(item.id, notes)}
      onSaveTitle={(title) => app.saveTitle(item.id, title)}
      onSetReadingMode={(mode) => app.setDepth(item.id, mode)}
      onToggleRead={(read) => app.setRead(item.id, read)}
      onToggleTag={(tagId, linked) => app.toggleTag(item.id, tagId, linked)}
      onCreateTag={app.createTag}
      onDelete={remove}
      onDeleteHighlight={(highlightId) => app.deleteHighlight(item.id, highlightId)}
    />
  );
}

function NoteView({ note, onDelete }: { note: Article; onDelete: () => void }) {
  const app = useAppData();
  const topics = note.topics ?? [];
  const tagIds = new Set(topics.map((t) => t.id));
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
          allTags={app.tags}
          selectedTagIds={tagIds}
          onToggleTag={(tagId) => app.toggleTag(note.id, tagId, !tagIds.has(tagId))}
          onCreateTag={app.createTag}
        />
        <button
          onClick={onDelete}
          className="ml-auto min-h-9 rounded-control px-2 text-xs font-medium text-text-secondary hover:text-purge-text pointer-coarse:min-h-touch"
        >
          Delete
        </button>
      </div>
      {topics.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {topics.map((t) => (
            <span key={t.id} className="rounded-full bg-surface px-2.5 py-1 text-xs text-text-secondary">
              {t.name}
            </span>
          ))}
        </div>
      )}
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
