import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ARTICLES_FILTER, FEED_FILTER } from "@/lib/notes";

// Everything the app shows. Leaves out extracted_text, highlights_text and
// search_vector: large, and only search needs them.
const LIST_COLUMNS =
  "id, user_id, source, link, headline, summary, personal_notes, depth_flag, status, created_at, updated_at, newsletter_date, order_index, section_label, purged_at, tweet_type, tweet_author_name, tweet_author_handle, tweet_author_avatar_url, tweet_posted_at, tweet_id, og_image_url, og_description, domain, origin, canonical_url, last_captured_at, read_at, note_edited_at, note_revision, folder_id, feed_hidden, deleted_at, article_topics(topic:topics(*)), highlights(id, text, created_at)";

// Supabase returns at most this many rows per request.
const PAGE_SIZE = 1000;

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
  // Feed only: include notes kept out of the feed (the Library shows everything).
  const includeHidden = searchParams.get("all") === "1";
  // Purged items only ever appear on their own screen.
  const purged = searchParams.get("purged") === "1";
  const articlesOnly = kind === "article" || !!read || !!depthFlag;

  const buildQuery = () => {
    let query = supabase
      .from("articles")
      .select(LIST_COLUMNS)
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

    query = purged ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
    if (feed) {
      query = kind === "note"
        ? query.eq("source", "note")
        : query.or(articlesOnly ? ARTICLES_FILTER : FEED_FILTER);
    }
    if (folder) {
      query = folder === "general" ? query.is("folder_id", null) : query.eq("folder_id", folder);
    } else if (feed && !search && !includeHidden) {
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

    return query.order("id"); // a stable tiebreak, so pages never overlap
  };

  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_SIZE) break;
  }

  let articles = rows.map((article) => ({
    ...article,
    topics: (article.article_topics ?? []).map(
      (entry: { topic: unknown }) => entry.topic,
    ),
    article_topics: undefined,
  }));

  if (topicId) {
    articles = articles.filter((article) =>
      article.topics.some((topic) => (topic as { id: string }).id === topicId),
    );
  }

  return NextResponse.json(articles);
}
