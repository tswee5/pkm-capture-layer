import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createNote } from "@/lib/notes";

// Creating a note syncs X bookmarks first (up to 6s) — see lib/notes.ts.
export const maxDuration = 30;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const input: { title?: string; body?: string; tag_ids?: string[] } = await request.json();
  if (!input.body?.trim() && !input.title?.trim()) {
    return NextResponse.json({ error: "A note needs some text" }, { status: 400 });
  }

  try {
    const note = await createNote(supabase, userData.user.id, {
      title: input.title,
      body: input.body ?? "",
      tag_ids: input.tag_ids,
    });
    return NextResponse.json(note, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Save failed" }, { status: 500 });
  }
}
