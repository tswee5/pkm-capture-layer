import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ARTICLES_FILTER, FEED_FILTER } from "@/lib/notes";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const topicId = searchParams.get("topic_id");
  const source = searchParams.get("source");
  const tweetType = searchParams.get("tweet_type");
  const depthFlag = searchParams.get("depth_flag");
  const search = searchParams.get("q");
  // feed=1 is the dashboard's unified feed: everything the user saved
  // themselves — manual captures, Twitter *bookmarks*, and notes. Liked tweets
  // (tweet_type='like') may exist in the DB for the AI librarian but are
  // never shown here. TLDR rows stay excluded (dormant, see CLAUDE.md).
  const feed = searchParams.get("feed") === "1";
  const read = searchParams.get("read"); // "read" | "unread"
  // Feed only: "note" = just notes, "article" = everything but notes. Notes
  // have no read state or depth, so those filters imply "article".
  const kind = searchParams.get("kind");
  // Feed only: a folder id, or "general" for items in no folder.
  const folder = searchParams.get("folder");
  const articlesOnly = kind === "article" || !!read || !!depthFlag;

  let query = supabase
    .from("articles")
    .select("*, article_topics(topic:topics(*)), highlights(id, text, created_at)")
    .order("created_at", { foreignTable: "highlights", ascending: true });

  // Manual captures move to the top on any recapture (note/quote/tag added,
  // or just the bare link shared again) — see lib/capture.ts. Other sources
  // (TLDR/Twitter, currently dormant per CLAUDE.md) keep their original sort.
  if (feed || source === "manual") {
    query = query.order("last_captured_at", { ascending: false });
  } else {
    query = query
      .order("newsletter_date", { ascending: false, nullsFirst: false })
      .order("source", { ascending: true }) // tldr before tldr_ai within same day
      .order("order_index", { ascending: true })
      .order("created_at", { ascending: false });
  }

  if (feed) {
    query = kind === "note"
      ? query.eq("source", "note")
      : query.or(articlesOnly ? ARTICLES_FILTER : FEED_FILTER);
  }
  if (folder) {
    query = folder === "general" ? query.is("folder_id", null) : query.eq("folder_id", folder);
  } else if (feed && !search) {
    // Notes that stay out of the feed until edited; folders and search show them.
    query = query.eq("feed_hidden", false);
  }
  if (read === "unread") query = query.is("read_at", null);
  if (read === "read") query = query.not("read_at", "is", null);
  if (status) {
    query = query.eq("status", status);
  }
  if (source) {
    query = query.eq("source", source);
  }
  if (tweetType) {
    query = query.eq("tweet_type", tweetType);
  }
  // depth_flag=none = items with no reading mode chosen yet ("Unsorted").
  if (depthFlag === "none") {
    query = query.is("depth_flag", null);
  } else if (depthFlag) {
    query = query.eq("depth_flag", depthFlag);
  }
  if (search) {
    query = query.textSearch("search_vector", search, { type: "websearch" });
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let articles = (data ?? []).map((article) => ({
    ...article,
    topics: (article.article_topics ?? []).map(
      (entry: { topic: unknown }) => entry.topic,
    ),
    article_topics: undefined,
  }));

  if (topicId) {
    articles = articles.filter((article) =>
      article.topics.some((topic: { id: string }) => topic.id === topicId),
    );
  }

  return NextResponse.json(articles);
}
