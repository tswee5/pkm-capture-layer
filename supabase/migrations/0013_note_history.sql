-- Safe note saving: a revision number for spotting conflicting edits, and older
-- copies of a note's text. Additive: no existing row's content changes, and the
-- previously deployed app keeps working. Applied via the Supabase MCP, 2026-12-16.
--
-- Undo:
--   drop trigger articles_note_history on articles;
--   drop function keep_note_history();
--   drop table note_versions;
--   alter table articles drop column note_revision;

-- Goes up by one whenever a note's title or text changes, whoever changed it
-- (app, MCP, SQL). A save says which revision it started from.
alter table articles add column note_revision integer not null default 0;

create table note_versions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles (id) on delete cascade,
  user_id uuid not null references auth.users,
  title text not null,
  body text not null,
  written_at timestamptz not null, -- when this text was last edited
  created_at timestamptz not null default now() -- when it was replaced
);
create index note_versions_article_idx on note_versions (article_id, created_at desc);

alter table note_versions enable row level security;
create policy "note_versions_owner_read" on note_versions
  for select using ((select auth.uid()) = user_id);
create policy "note_versions_owner_add" on note_versions
  for insert with check (
    (select auth.uid()) = user_id
    and exists (select 1 from articles a where a.id = article_id and a.user_id = (select auth.uid()))
  );

-- Autosave writes every second or so, so a copy is kept at most every 10
-- minutes. The first edit of a sitting always keeps the text as it was.
create or replace function keep_note_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.note_revision := old.note_revision + 1;
  if not exists (
    select 1 from public.note_versions v
    where v.article_id = old.id and v.created_at > now() - interval '10 minutes'
  ) then
    insert into public.note_versions (article_id, user_id, title, body, written_at)
    values (old.id, old.user_id, old.headline, coalesce(old.personal_notes, ''), coalesce(old.note_edited_at, old.created_at));
  end if;
  return new;
end;
$$;

create trigger articles_note_history
  before update of headline, personal_notes on articles
  for each row
  when (old.source = 'note' and (old.headline, old.personal_notes) is distinct from (new.headline, new.personal_notes))
  execute function keep_note_history();
