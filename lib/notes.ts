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
      user_id: userId,
      source: "note",
      headline: title || deriveNoteTitle(body),
      personal_notes: body,
      folder_id: input.folder_id ?? null,
      last_captured_at: new Date().toISOString(),
    })
    .select("id")
    .single();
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
  patch: { title?: string; body?: string },
) {
  const { data: existing, error: findError } = await supabase
    .from("articles")
    .select("headline, personal_notes, feed_hidden")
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

  if (headline !== existing.headline || body !== (existing.personal_notes ?? "")) {
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("articles")
      .update({
        headline,
        personal_notes: body,
        note_edited_at: now,
        ...(existing.feed_hidden ? { feed_hidden: false, last_captured_at: now } : {}),
      })
      .eq("id", id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
  return fetchFullArticle(supabase, id);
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
