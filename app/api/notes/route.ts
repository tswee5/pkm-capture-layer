import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createNote, findNoteByTitle, NoteConflict } from "@/lib/notes";

// Creating a note syncs X bookmarks first (up to 6s) — see lib/notes.ts.
export const maxDuration = 30;

// ?title= resolves a [[Title]] link to { id } (null if there's no such note).
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const title = new URL(request.url).searchParams.get("title");
  if (!title?.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  try {
    return NextResponse.json({ id: await findNoteByTitle(supabase, userData.user.id, title) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Lookup failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const input: { id?: string; title?: string; body?: string; tag_ids?: string[]; folder_id?: string | null } = await request.json();
  if (input.id !== undefined && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(input.id)) {
    return NextResponse.json({ error: "id must be a UUID" }, { status: 400 });
  }
  if (!input.body?.trim() && !input.title?.trim()) {
    return NextResponse.json({ error: "A note needs some text" }, { status: 400 });
  }

  try {
    const note = await createNote(supabase, userData.user.id, {
      id: input.id,
      title: input.title,
      body: input.body ?? "",
      tag_ids: input.tag_ids,
      folder_id: input.folder_id,
    });
    return NextResponse.json(note, { status: 201 });
  } catch (err) {
    if (err instanceof NoteConflict) {
      return NextResponse.json({ error: err.message, current: err.current }, { status: 409 });
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "Save failed" }, { status: 500 });
  }
}
