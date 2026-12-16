-- Purge becomes recoverable. Applied via the Supabase MCP (apply_migration),
-- 2026-12-15.
--
-- deleted_at set = purged: hidden everywhere except the Purged screen, and
-- restorable. Nothing is ever removed automatically. The older status='purge'
-- and purged_at columns belong to the retired triage flow and aren't used.
--
-- Undo: alter table articles drop column deleted_at;
--   (restore purged items first, or they reappear as ordinary items)

alter table articles add column deleted_at timestamptz;
create index articles_deleted_idx on articles (user_id, deleted_at) where deleted_at is not null;
