import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deleteFolder, FolderError, updateFolder } from "@/lib/folders";

type Context = { params: Promise<{ id: string }> };

const failure = (err: unknown) =>
  NextResponse.json(
    { error: err instanceof Error ? err.message : "Save failed" },
    { status: err instanceof FolderError ? 400 : 500 },
  );

export async function PATCH(request: Request, { params }: Context) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body: { name?: string; parent_id?: string | null } = await request.json();
  try {
    await updateFolder(supabase, userData.user.id, id, { name: body.name, parent_id: body.parent_id });
    return NextResponse.json({ success: true });
  } catch (err) {
    return failure(err);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    await deleteFolder(supabase, userData.user.id, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return failure(err);
  }
}
