import { NextResponse } from "next/server";
import { listVersions, saveVersion } from "@/lib/notes";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  try {
    return NextResponse.json(await listVersions(supabase, userData.user.id, id));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't load history" }, { status: 500 });
  }
}

// Keeps text that was never saved, such as the side not chosen in a conflict.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const version: { title?: unknown; body?: unknown } = await request.json();
  if (typeof version.title !== "string" || typeof version.body !== "string") {
    return NextResponse.json({ error: "title and body are required" }, { status: 400 });
  }
  try {
    await saveVersion(supabase, userData.user.id, id, { title: version.title, body: version.body });
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't keep that version" }, { status: 500 });
  }
}
