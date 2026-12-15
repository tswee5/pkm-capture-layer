import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { countGeneral, createFolder, FolderError, listFolders } from "@/lib/folders";

export async function GET() {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [folders, general_count] = await Promise.all([
      listFolders(supabase, userData.user.id),
      countGeneral(supabase, userData.user.id),
    ]);
    return NextResponse.json({ folders, general_count });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Load failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: { name?: string; parent_id?: string | null } = await request.json();
  try {
    const folder = await createFolder(supabase, userData.user.id, {
      name: body.name ?? "",
      parent_id: body.parent_id,
    });
    return NextResponse.json(folder, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Save failed" },
      { status: err instanceof FolderError ? 400 : 500 },
    );
  }
}
