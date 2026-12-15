import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateNote } from "@/lib/notes";

// Deleting a note goes through DELETE /api/articles/[id], like any feed item.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const patch: { title?: string; body?: string } = await request.json();
  try {
    const note = await updateNote(supabase, userData.user.id, id, { title: patch.title, body: patch.body });
    return NextResponse.json(note);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Save failed" }, { status: 500 });
  }
}
