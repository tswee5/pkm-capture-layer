// Folder reads and writes — /api/folders* and the MCP tools both call this.
// Next-free with no "@/" aliases, same constraint as capture.ts.

import type { SupabaseLike } from "./capture";
import { FEED_FILTER } from "./notes";

export interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  item_count: number;
}

interface DbError {
  code?: string;
  message: string;
}

export class FolderError extends Error {}

function fail(error: DbError): never {
  if (error.code === "23505") throw new FolderError("There's already a folder with that name here");
  if (error.code === "23503") throw new FolderError("That folder no longer exists");
  if (error.code === "23514" && error.message.includes("inside itself")) throw new FolderError(error.message);
  throw new Error(error.message);
}

function cleanName(name: string): string {
  const clean = name.trim();
  if (!clean) throw new FolderError("A folder needs a name");
  if (clean.length > 120) throw new FolderError("Folder names can be up to 120 characters");
  return clean;
}

export async function listFolders(supabase: SupabaseLike, userId: string): Promise<FolderRow[]> {
  const { data, error } = await supabase
    .from("folders")
    .select("id, name, parent_id, articles(count)")
    .eq("user_id", userId)
    .is("articles.deleted_at", null) // counts only; folders without items stay
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map(
    (f: { id: string; name: string; parent_id: string | null; articles?: { count: number }[] }) => ({
      id: f.id,
      name: f.name,
      parent_id: f.parent_id,
      item_count: f.articles?.[0]?.count ?? 0,
    }),
  );
}

// Everything saved that isn't in a folder.
export async function countGeneral(supabase: SupabaseLike, userId: string): Promise<number> {
  const { count, error } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("folder_id", null)
    .is("deleted_at", null)
    .or(FEED_FILTER);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function createFolder(
  supabase: SupabaseLike,
  userId: string,
  input: { name: string; parent_id?: string | null },
): Promise<FolderRow> {
  const { data, error } = await supabase
    .from("folders")
    .insert({ user_id: userId, name: cleanName(input.name), parent_id: input.parent_id ?? null })
    .select("id, name, parent_id")
    .single();
  if (error) fail(error);
  return { ...data, item_count: 0 };
}

// Omitted fields stay as they are; parent_id null moves it to the top level.
export async function updateFolder(
  supabase: SupabaseLike,
  userId: string,
  id: string,
  patch: { name?: string; parent_id?: string | null },
): Promise<void> {
  const update: Record<string, unknown> = {};
  if (patch.name !== undefined) update.name = cleanName(patch.name);
  if (patch.parent_id !== undefined) update.parent_id = patch.parent_id;
  if (Object.keys(update).length === 0) return;
  const { data, error } = await supabase
    .from("folders")
    .update(update)
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) fail(error);
  if (!data?.length) throw new FolderError("That folder no longer exists");
}

// Subfolders go with it; every item inside moves to General (DB foreign keys).
export async function deleteFolder(supabase: SupabaseLike, userId: string, id: string): Promise<void> {
  const { error } = await supabase.from("folders").delete().eq("id", id).eq("user_id", userId);
  if (error) fail(error);
}

// folderId null = General. Moving isn't editing: it doesn't change an item's
// place in the feed or unhide it.
export async function moveItem(
  supabase: SupabaseLike,
  userId: string,
  itemId: string,
  folderId: string | null,
): Promise<void> {
  const { data, error } = await supabase
    .from("articles")
    .update({ folder_id: folderId })
    .eq("id", itemId)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .select("id");
  if (error) fail(error);
  if (!data?.length) throw new FolderError("That item no longer exists");
}
