import { NextResponse } from "next/server";
import { deleteForever, purgeItem } from "@/lib/purge";
import { createClient } from "@/lib/supabase/server";

// Purges an item, which can be undone (see ./restore). ?forever=1 deletes an
// already purged item for good.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const forever = new URL(request.url).searchParams.get("forever") === "1";
  try {
    await (forever ? deleteForever : purgeItem)(supabase, userData.user.id, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Delete failed" }, { status: 500 });
  }
}
