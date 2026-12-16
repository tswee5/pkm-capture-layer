// Unsaved note text on this device. It survives a closed tab, a lost connection
// and an expired login, and goes away once the server has the text.

import { deriveNoteTitle } from "../noteTitle";
import type { Article } from "../../types";
import type { Draft, DraftStore } from "./noteSaver";

const PREFIX = "capture-note:";
const OLD_PREFIX = "capture-note-draft:"; // from the editor before 2026-12-16

function readKey(key: string): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof draft?.title !== "string" || typeof draft.body !== "string") return null;
    return { title: draft.title, body: draft.body, base: draft.base ?? null, folder_id: draft.folder_id ?? null };
  } catch {
    return null;
  }
}

export const draftStore = (id: string): DraftStore => ({
  read: () => readKey(PREFIX + id),
  write(draft) {
    try {
      if (draft) localStorage.setItem(PREFIX + id, JSON.stringify(draft));
      else localStorage.removeItem(PREFIX + id);
    } catch {
      // Storage is full or blocked. The text is still in the open editor.
    }
  },
});

export function allDrafts(): { id: string; draft: Draft }[] {
  try {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith(OLD_PREFIX))) {
      const draft = readKey(key);
      const id = key.slice(OLD_PREFIX.length);
      if (draft) {
        const isNew = id === "new";
        draftStore(isNew ? crypto.randomUUID() : id).write({ ...draft, base: isNew ? null : 0 });
      }
      localStorage.removeItem(key);
    }
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .flatMap((key) => {
        const draft = readKey(key);
        return draft ? [{ id: key.slice(PREFIX.length), draft }] : [];
      });
  } catch {
    return [];
  }
}

// A note that exists only on this device so far.
export const NOT_SAVED = -1;
export function localNote(id: string, draft: Pick<Draft, "title" | "body" | "folder_id">): Article {
  const now = new Date().toISOString();
  return {
    id, user_id: "", source: "note", link: null,
    headline: draft.title.trim() || deriveNoteTitle(draft.body),
    summary: null, personal_notes: draft.body, chat_summary: null, depth_flag: null, status: "keep",
    newsletter_date: null, order_index: 0, section_label: null, purged_at: null, created_at: now, updated_at: now,
    tweet_id: null, tweet_type: null, tweet_author_name: null, tweet_author_handle: null,
    tweet_author_avatar_url: null, tweet_posted_at: null, og_image_url: null, og_description: null,
    domain: null, origin: null, canonical_url: null, last_captured_at: now, read_at: null, note_edited_at: null,
    note_revision: NOT_SAVED, folder_id: draft.folder_id ?? null, feed_hidden: false, deleted_at: null,
    topics: [], highlights: [],
  };
}
