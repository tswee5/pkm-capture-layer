import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchFullArticle } from "@/lib/capture";
import { NoteConflict, updateNote, type NotePatch } from "@/lib/notes";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const note = await fetchFullArticle(supabase, id);
    if (note.source !== "note" || note.deleted_at) throw new Error("Not a note");
    return NextResponse.json(note);
  } catch {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }
}

// Deleting a note goes through DELETE /api/articles/[id], like any feed item.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const patch: NotePatch = await request.json();
  try {
    const note = await updateNote(supabase, userData.user.id, id, {
      title: patch.title,
      body: patch.body,
      base_revision: patch.base_revision,
      keep_current: patch.keep_current,
    });
    return NextResponse.json(note);
  } catch (err) {
    if (err instanceof NoteConflict) {
      return NextResponse.json({ error: err.message, current: err.current }, { status: 409 });
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "Save failed" }, { status: 500 });
  }
}
