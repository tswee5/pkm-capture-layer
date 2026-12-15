-- Standalone notes in the unified feed. Applied via the Supabase MCP
-- (apply_migration), 2026-12-14.
--
-- A note is an articles row with source = 'note', no link, and its Markdown
-- body in personal_notes (already covered by search_vector), so tags, search
-- and the feed query work unchanged. See lib/notes.ts.

alter table articles drop constraint if exists articles_source_check;
alter table articles add constraint articles_source_check
  check (source in ('tldr', 'tldr_ai', 'twitter', 'manual', 'note'));

-- Set only when a note's title or body changes. updated_at can't be used: it
-- bumps on any write to the row.
alter table articles add column if not exists note_edited_at timestamptz;
