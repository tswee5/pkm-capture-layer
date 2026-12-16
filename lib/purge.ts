// Purging is always recoverable: it sets articles.deleted_at, and nothing
// clears that on its own. Every query that lists items must skip purged rows.

import type { SupabaseLike } from "./capture";

async function setDeletedAt(supabase: SupabaseLike, userId: string, id: string, value: string | null) {
  const { data, error } = await supabase
    .from("articles")
    .update({ deleted_at: value })
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That item no longer exists");
}

export const purgeItem = (supabase: SupabaseLike, userId: string, id: string) =>
  setDeletedAt(supabase, userId, id, new Date().toISOString());

export const restoreItem = (supabase: SupabaseLike, userId: string, id: string) =>
  setDeletedAt(supabase, userId, id, null);

// Can't be undone, so it only works on something already purged.
export async function deleteForever(supabase: SupabaseLike, userId: string, id: string) {
  const { data, error } = await supabase
    .from("articles")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .not("deleted_at", "is", null)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Only purged items can be deleted forever");
}
