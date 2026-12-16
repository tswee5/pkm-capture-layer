import { NextResponse } from "next/server";
import { withDescendants } from "@/lib/folderTree";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("topics")
    .select("*, article_topics(article_id, article:articles(deleted_at))")
    .order("name");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // A tag's count includes its nested tags, matching what filtering by it
  // shows. An item tagged with both parent and child counts once.
  const rows = data ?? [];
  const topics = rows.map((topic) => {
    const family = withDescendants(rows, topic.id);
    const items = new Set(
      rows
        .filter((t) => family.has(t.id))
        .flatMap((t) => (t.article_topics ?? [])
            .filter((a: { article: { deleted_at: string | null } | null }) => a.article && !a.article.deleted_at)
            .map((a: { article_id: string }) => a.article_id)),
    );
    return { ...topic, article_count: items.size, article_topics: undefined };
  });

  return NextResponse.json(topics);
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: { name?: string; description?: string } = await request.json();
  if (!body.name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("topics")
    .insert({
      user_id: userData.user.id,
      name: body.name,
      description: body.description ?? null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}
