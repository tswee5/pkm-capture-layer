import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { FolderError, moveItem } from "@/lib/folders";

// Move an item into a folder; folder_id null = General.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: { article_id?: string; folder_id?: string | null } = await request.json();
  if (!body.article_id || body.folder_id === undefined) {
    return NextResponse.json({ error: "article_id and folder_id are required" }, { status: 400 });
  }
  try {
    await moveItem(supabase, userData.user.id, body.article_id, body.folder_id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Move failed" },
      { status: err instanceof FolderError ? 400 : 500 },
    );
  }
}
