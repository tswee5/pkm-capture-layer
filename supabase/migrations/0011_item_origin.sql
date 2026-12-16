-- Where a saved link came from ("substack"), separate from topic tags.
-- Purely additive: the deployed app ignores the column and keeps working.
-- Applied via the Supabase MCP (apply_migration), 2026-12-15.
--
-- articles.source can't hold this: it says which kind of row this is (manual,
-- twitter, note) and the dedup indexes and feed filters depend on it.
-- X bookmarks and notes don't need an origin; lib/itemSource.ts reads theirs
-- from articles.source. Null on a link means "just a website".

alter table articles add column origin text;
alter table articles add constraint articles_origin_valid
  check (origin ~ '^[a-z0-9][a-z0-9-]*$');

-- Backfill: links tagged "Substack" (many are on custom domains, so the URL
-- alone can't tell) plus links on substack.com itself. Tags are not touched.
update articles a
set origin = 'substack'
where a.source = 'manual'
  and (
    a.domain = 'substack.com'
    or a.domain like '%.substack.com'
    or exists (
      select 1
      from article_topics at
      join topics t on t.id = at.topic_id
      where at.article_id = a.id
        and t.user_id = a.user_id
        and lower(t.name) = 'substack'
    )
  );

-- Undo (loses nothing that existed before this migration):
--   alter table articles drop column origin;
