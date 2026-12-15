-- Folders (Drive-style), nested tags, and notes that stay out of the feed
-- until edited. Purely additive: the previously deployed app keeps working.
-- Apply via the Supabase MCP (apply_migration).

-- Folders ------------------------------------------------------------------
-- An item is in at most one folder. folder_id null = "General", which is a
-- view, not a row. Folders and tags are unrelated on purpose.

create table folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  parent_id uuid,
  name text not null,
  created_at timestamptz not null default now(),
  constraint folders_name_valid check (name = btrim(name) and length(name) between 1 and 120),
  constraint folders_id_user_key unique (id, user_id),
  -- Including user_id keeps every tree within one account, even for the
  -- service-role client, which bypasses RLS.
  constraint folders_parent_fkey foreign key (parent_id, user_id)
    references folders (id, user_id) on delete cascade
);

create unique index folders_sibling_name_idx
  on folders (user_id, parent_id, lower(name)) nulls not distinct;
create index folders_parent_idx on folders (parent_id, user_id);

alter table folders enable row level security;
create policy "folders_owner_all" on folders
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function folders_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and exists (
    with recursive up as (
      select f.id, f.parent_id from public.folders f where f.id = new.parent_id
      union
      select f.id, f.parent_id from public.folders f join up on f.id = up.parent_id
    )
    select 1 from up where up.id = new.id
  ) then
    raise exception 'A folder can''t be moved inside itself' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger folders_no_cycle
  before insert or update of parent_id on folders
  for each row execute function folders_prevent_cycle();

-- Deleting a folder deletes its subfolders but never an item: items in any of
-- them fall back to General.
alter table articles add column folder_id uuid;
alter table articles add constraint articles_folder_fkey
  foreign key (folder_id, user_id) references folders (id, user_id)
  on delete set null (folder_id);
create index articles_folder_idx on articles (folder_id, user_id);

-- Hidden from the feed (still in Folders and search). Cleared the first time
-- the note's text is edited — see updateNote in lib/notes.ts.
alter table articles add column feed_hidden boolean not null default false;

-- Nested tags --------------------------------------------------------------
-- "AI - Foundations" is a child of "AI". The name carries the hierarchy, so
-- every path that creates a tag (app, capture, MCP) nests it automatically.

alter table topics add constraint topics_id_user_key unique (id, user_id);
alter table topics add column parent_id uuid;
alter table topics add constraint topics_parent_fkey
  foreign key (parent_id, user_id) references topics (id, user_id)
  on delete set null (parent_id);
create index topics_parent_idx on topics (parent_id, user_id);

create or replace function topics_set_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    select t.id into new.parent_id
    from public.topics t
    where t.user_id = new.user_id
      and lower(t.name) = lower(btrim(substring(new.name from '^(.+) - .+$')))
    limit 1;
  end if;
  return new;
end;
$$;

create trigger topics_nest_by_name
  before insert on topics
  for each row execute function topics_set_parent();
