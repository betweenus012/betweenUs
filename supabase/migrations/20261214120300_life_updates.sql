-- =============================================================================
-- BETWEEN US — 0004 Life Updates
-- Asynchronous timeline: text, photos, voice notes, moods and daily highlights,
-- with reactions, comments and personal saves.
-- =============================================================================

create type public.update_kind as enum ('text', 'photo', 'voice', 'mood', 'highlight');
create type public.attachment_kind as enum ('image', 'audio');

create table public.life_updates (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  kind       public.update_kind not null,
  body       text check (body is null or char_length(body) <= 5000),
  mood       text check (mood is null or mood in (
               'joyful', 'calm', 'grateful', 'proud', 'excited',
               'tired', 'stressed', 'sad', 'anxious', 'meh')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint life_updates_mood_required check (kind <> 'mood' or mood is not null),
  constraint life_updates_text_required check (
    kind not in ('text', 'highlight') or (body is not null and char_length(trim(body)) > 0)
  )
);

create index life_updates_space_created_idx on public.life_updates (space_id, created_at desc);

create trigger life_updates_set_updated_at
  before update on public.life_updates
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- update_attachments
-- -----------------------------------------------------------------------------

create table public.update_attachments (
  id           uuid primary key default gen_random_uuid(),
  update_id    uuid not null references public.life_updates (id) on delete cascade,
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  uploader_id  uuid not null references public.profiles (id) on delete cascade,
  kind         public.attachment_kind not null,
  storage_path text not null unique check (char_length(storage_path) <= 512),
  mime         text,
  size_bytes   bigint,
  duration_ms  integer check (duration_ms is null or duration_ms between 0 and 900000),
  width        integer check (width is null or width between 1 and 20000),
  height       integer check (height is null or height between 1 and 20000),
  position     smallint not null default 0 check (position between 0 and 9),
  created_at   timestamptz not null default now()
);

create index update_attachments_update_idx on public.update_attachments (update_id, position);

create or replace function private.update_attachments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
begin
  select u.space_id into new.space_id
    from public.life_updates u
   where u.id = new.update_id and u.author_id = new.uploader_id;
  if new.space_id is null then
    raise exception 'update_not_found' using errcode = 'P0002';
  end if;

  if (select count(*) from public.update_attachments a where a.update_id = new.update_id) >= 10 then
    raise exception 'too_many_attachments' using errcode = 'P0001';
  end if;

  select * into v_meta from private.storage_object_meta(
    case new.kind when 'image' then 'images' else 'voice' end,
    new.storage_path, new.space_id, new.uploader_id);
  new.mime := v_meta.mime;
  new.size_bytes := v_meta.size_bytes;
  return new;
end;
$$;

create trigger update_attachments_before_insert
  before insert on public.update_attachments
  for each row execute function private.update_attachments_before_insert();

-- -----------------------------------------------------------------------------
-- update_comments
-- -----------------------------------------------------------------------------

create table public.update_comments (
  id         uuid primary key default gen_random_uuid(),
  update_id  uuid not null references public.life_updates (id) on delete cascade,
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index update_comments_update_idx on public.update_comments (update_id, created_at);

create trigger update_comments_set_updated_at
  before update on public.update_comments
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- update_reactions & saved_updates
-- -----------------------------------------------------------------------------

create table public.update_reactions (
  update_id  uuid not null references public.life_updates (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (update_id, user_id, emoji)
);

create table public.saved_updates (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  update_id  uuid not null references public.life_updates (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, update_id)
);

create index saved_updates_update_idx on public.saved_updates (update_id);

-- Derive space_id from the parent update for comments and reactions.
create or replace function private.set_space_from_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select u.space_id into new.space_id from public.life_updates u where u.id = new.update_id;
  if new.space_id is null then
    raise exception 'update_not_found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger update_comments_set_space
  before insert on public.update_comments
  for each row execute function private.set_space_from_update();

create trigger update_reactions_set_space
  before insert on public.update_reactions
  for each row execute function private.set_space_from_update();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.life_updates enable row level security;
alter table public.update_attachments enable row level security;
alter table public.update_comments enable row level security;
alter table public.update_reactions enable row level security;
alter table public.saved_updates enable row level security;

create policy "updates: members read"
  on public.life_updates for select to authenticated
  using (private.is_space_member(space_id));
create policy "updates: post as self"
  on public.life_updates for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "updates: author edits"
  on public.life_updates for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy "updates: author deletes"
  on public.life_updates for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "attachments: members read"
  on public.update_attachments for select to authenticated
  using (private.is_space_member(space_id));
create policy "attachments: author adds"
  on public.update_attachments for insert to authenticated
  with check (uploader_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "attachments: author removes"
  on public.update_attachments for delete to authenticated
  using (uploader_id = (select auth.uid()));

create policy "comments: members read"
  on public.update_comments for select to authenticated
  using (private.is_space_member(space_id));
create policy "comments: post as self"
  on public.update_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "comments: author edits"
  on public.update_comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy "comments: author deletes"
  on public.update_comments for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "update_reactions: members read"
  on public.update_reactions for select to authenticated
  using (private.is_space_member(space_id));
create policy "update_reactions: add own"
  on public.update_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "update_reactions: remove own"
  on public.update_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "saved_updates: owner only"
  on public.saved_updates for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.life_updates u
                 where u.id = update_id and private.is_space_member(u.space_id))
  );

revoke all on public.life_updates, public.update_attachments, public.update_comments,
              public.update_reactions, public.saved_updates
  from anon, authenticated;
grant select, delete on public.life_updates to authenticated;
grant insert (space_id, author_id, kind, body, mood) on public.life_updates to authenticated;
grant update (body, mood) on public.life_updates to authenticated;
grant select, delete on public.update_attachments to authenticated;
grant insert (update_id, uploader_id, kind, storage_path, duration_ms, width, height, position)
  on public.update_attachments to authenticated;
grant select, delete on public.update_comments to authenticated;
grant insert (update_id, author_id, body) on public.update_comments to authenticated;
grant update (body) on public.update_comments to authenticated;
grant select, delete on public.update_reactions to authenticated;
grant insert (update_id, user_id, emoji) on public.update_reactions to authenticated;
grant select, insert, delete on public.saved_updates to authenticated;

revoke all on function private.update_attachments_before_insert() from public;
revoke all on function private.set_space_from_update() from public;
