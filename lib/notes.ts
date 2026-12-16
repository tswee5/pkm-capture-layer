// Standalone notes: articles rows with source = 'note', no link, and their
// Markdown body in personal_notes. The only place notes are created or
// edited — /api/notes and the MCP tools both call this. Next-free with no
// "@/" aliases, same constraint as capture.ts (mcp-server imports it).

import { applyTags, fetchFullArticle, type SupabaseLike } from "./capture";
import { deriveNoteTitle, explicitNoteTitle } from "./noteTitle";
import { syncTwitterQuietly } from "./twitter";

// PostgREST filters for what the feed shows: things the user saved (links, X
// bookmarks — never likes) and notes they wrote.
export const ARTICLES_FILTER = "source.eq.manual,and(source.eq.twitter,tweet_type.eq.bookmark)";
export const FEED_FILTER = `${ARTICLES_FILTER},source.eq.note`;

export interface NoteInput {
  title?: string;
  body: string;
  tag_ids?: string[];
  tag_names?: string[];
  folder_id?: string | null; // null/omitted = General
  id?: string; // chosen by the app, so retrying a save can't make a second note
}

// The note changed since the text being saved was loaded. `current` is the
// version that's stored now.
export class NoteConflict extends Error {
  constructor(readonly current: { id: string; headline: string; personal_notes: string | null; note_revision: number }) {
    super("This note was changed somewhere else");
  }
}

export interface NotePatch {
  title?: string;
  body?: string;
  base_revision?: number; // refuse to save over anything newer than this
  keep_current?: boolean; // put the replaced text in the history, however recent
}

export async function createNote(supabase: SupabaseLike, userId: string, input: NoteInput) {
  const body = input.body.trim();
  const title = input.title?.trim() ?? "";
  if (!body && !title) throw new Error("A note needs some text");

  // Same reason as captureItem: bookmarks made before this note must be
  // stored before it's timestamped, or they'd sort above it.
  await syncTwitterQuietly(supabase, userId);

  const { data, error } = await supabase
    .from("articles")
    .insert({
      ...(input.id ? { id: input.id } : {}),
      user_id: userId,
      source: "note",
      headline: title || deriveNoteTitle(body),
      personal_notes: body,
      folder_id: input.folder_id ?? null,
      last_captured_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error?.code === "23505" && input.id) {
    // An earlier try was saved but its answer never arrived.
    return updateNote(supabase, userId, input.id, { title, body, base_revision: 0 });
  }
  if (error) throw new Error(error.message);

  await applyTags(supabase, userId, data.id, input.tag_ids, input.tag_names);
  return fetchFullArticle(supabase, data.id);
}

// Omitted fields stay as they are; title "" means "use the first line".
// An edited note keeps its place in the feed, except that the first edit of a
// feed_hidden note (e.g. an imported one) brings it into the feed, at the top.
export async function updateNote(
  supabase: SupabaseLike,
  userId: string,
  id: string,
  patch: NotePatch,
) {
  // Each write only applies to the revision it was based on, so two saves at
  // once can't overwrite each other: the loser reads again.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: existing, error: findError } = await supabase
      .from("articles")
      .select("id, headline, personal_notes, feed_hidden, note_revision, note_edited_at, created_at")
      .eq("id", id)
      .eq("user_id", userId)
      .eq("source", "note")
      .is("deleted_at", null)
      .maybeSingle();
    if (findError) throw new Error(findError.message);
    if (!existing) throw new Error("Note not found");

    const body = patch.body === undefined ? (existing.personal_notes ?? "") : patch.body.trim();
    const title = patch.title === undefined ? explicitNoteTitle(existing) : patch.title.trim();
    if (!body && !title) throw new Error("A note needs some text");
    const headline = title || deriveNoteTitle(body);

    if (headline === existing.headline && body === (existing.personal_notes ?? "")) break;
    if (patch.base_revision !== undefined && patch.base_revision !== existing.note_revision) {
      throw new NoteConflict(existing);
    }
    if (patch.keep_current) {
      await saveVersion(supabase, userId, id, {
        title: existing.headline,
        body: existing.personal_notes ?? "",
        written_at: existing.note_edited_at ?? existing.created_at,
      });
    }

    const now = new Date().toISOString();
    const { data: written, error } = await supabase
      .from("articles")
      .update({
        headline,
        personal_notes: body,
        note_edited_at: now,
        ...(existing.feed_hidden ? { feed_hidden: false, last_captured_at: now } : {}),
      })
      .eq("id", id)
      .eq("user_id", userId)
      .eq("note_revision", existing.note_revision)
      .select("id");
    if (error) throw new Error(error.message);
    if (written?.length) break;
    if (attempt === 2) throw new Error("This note is being changed elsewhere. Try again");
  }
  return fetchFullArticle(supabase, id);
}

export async function saveVersion(
  supabase: SupabaseLike,
  userId: string,
  noteId: string,
  version: { title: string; body: string; written_at?: string },
) {
  const { error } = await supabase.from("note_versions").insert({
    article_id: noteId,
    user_id: userId,
    title: version.title,
    body: version.body,
    written_at: version.written_at ?? new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

// Older text of a note, newest first. A database trigger keeps it (0013).
export async function listVersions(supabase: SupabaseLike, userId: string, noteId: string) {
  const { data, error } = await supabase
    .from("note_versions")
    .select("id, title, body, written_at, created_at")
    .eq("article_id", noteId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Where a [[Title]] link points. Case-insensitive; oldest wins on duplicates.
export async function findNoteByTitle(
  supabase: SupabaseLike,
  userId: string,
  title: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("articles")
    .select("id")
    .eq("user_id", userId)
    .eq("source", "note")
    .is("deleted_at", null)
    .ilike("headline", title.trim().replace(/[\\%_]/g, "\\$&"))
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(error.message);
  return data?.[0]?.id ?? null;
}
