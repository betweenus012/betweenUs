-- =============================================================================
-- BETWEEN US — Our Little World
--
--   adventures (+ options, votes, checklist, notes)  "Our Next Adventure" / "Plan Together"
--   memories (+ memory_photos)                       scrapbook: bucket list, adventures, voice diary
--   shared_plans.priority                            "Our Bucket List" grows out of Someday
--   moments                                          question of the day, songs, photos, challenges, surprises
--   letters                                          "Letters to Future Us", sealed until unlock_at
--
-- Reuses: plan_invitations (an agreed adventure becomes a calendar event, with the
-- existing reschedule / cancel / .ics flows), reminders, notifications, voice_clips.
-- Every table is scoped to the space and protected by RLS; state changes that involve
-- both friends happen in security-definer RPCs, never by trusting the client.
-- =============================================================================

-- Small shared helpers --------------------------------------------------------

create or replace function private.riyadh_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Riyadh')::date; $$;

-- Weeks start on Sunday (as Weekly Catch-up and the app's calendar do).
create or replace function private.week_start(p_day date)
returns date
language sql
immutable
set search_path = ''
as $$ select p_day - extract(dow from p_day)::int; $$;

create or replace function private.valid_text_list(p jsonb, p_max_items int, p_max_len int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= p_max_items
     and not exists (
       select 1 from jsonb_array_elements(p) e
        where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and p_max_len);
$$;

grant execute on function private.valid_text_list(jsonb, int, int) to authenticated;

-- -----------------------------------------------------------------------------
-- Adventures
-- -----------------------------------------------------------------------------

create type public.adventure_status as enum (
  'saved', 'proposed', 'changes_requested', 'approved', 'completed', 'declined', 'cancelled');
create type public.adventure_mood as enum (
  'cozy', 'adventurous', 'creative', 'relaxing', 'spontaneous', 'nostalgic');
create type public.adventure_budget as enum ('free', 'affordable', 'flexible');
create type public.adventure_place as enum ('home', 'out');
create type public.adventure_mode as enum ('in_person', 'virtual');
create type public.adventure_setting as enum ('indoor', 'outdoor');

create table public.adventures (
  id               uuid primary key default gen_random_uuid(),
  space_id         uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null,
  catalog_key      text check (catalog_key is null or catalog_key ~ '^[a-z0-9_-]{1,64}$'),
  title            text not null check (char_length(trim(title)) between 1 and 120),
  description      text check (description is null or char_length(description) <= 2000),
  mood             public.adventure_mood not null,
  budget           public.adventure_budget not null,
  place            public.adventure_place not null,
  mode             public.adventure_mode not null,
  setting          public.adventure_setting not null,
  duration_minutes integer not null check (duration_minutes between 15 and 4320),
  cover            text not null default 'stars' check (cover ~ '^[a-z_]{1,32}$'),
  steps            jsonb not null default '[]' check (private.valid_text_list(steps, 20, 300)),
  location_hint    text check (location_hint is null or char_length(location_hint) <= 200),
  status           public.adventure_status not null default 'saved',
  proposed_by      uuid references public.profiles (id) on delete set null,
  proposed_at      timestamptz,
  responded_by     uuid references public.profiles (id) on delete set null,
  responded_at     timestamptz,
  voice_clip_id    uuid references public.voice_clips (id) on delete set null,
  invitation_id    uuid references public.plan_invitations (id) on delete set null,
  bucket_item_id   uuid references public.shared_plans (id) on delete set null,
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index adventures_space_idx on public.adventures (space_id, status, updated_at desc);
create unique index adventures_invitation_idx on public.adventures (invitation_id) where invitation_id is not null;

create type public.adventure_option_kind as enum ('date', 'choice');

create table public.adventure_options (
  id           uuid primary key default gen_random_uuid(),
  adventure_id uuid not null references public.adventures (id) on delete cascade,
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by   uuid references public.profiles (id) on delete set null,
  kind         public.adventure_option_kind not null,
  label        text check (label is null or char_length(trim(label)) between 1 and 160),
  starts_at    timestamptz,
  ends_at      timestamptz,
  created_at   timestamptz not null default now(),
  constraint adventure_options_shape check (
    (kind = 'date' and starts_at is not null and ends_at > starts_at and ends_at - starts_at <= interval '24 hours')
    or (kind = 'choice' and label is not null and starts_at is null and ends_at is null))
);

create index adventure_options_adventure_idx on public.adventure_options (adventure_id, created_at);

create type public.vote_value as enum ('yes', 'maybe', 'no');

create table public.adventure_votes (
  option_id  uuid not null references public.adventure_options (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  value      public.vote_value not null,
  updated_at timestamptz not null default now(),
  primary key (option_id, user_id)
);

create table public.adventure_checklist (
  id           uuid primary key default gen_random_uuid(),
  adventure_id uuid not null references public.adventures (id) on delete cascade,
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by   uuid references public.profiles (id) on delete set null,
  text         text not null check (char_length(trim(text)) between 1 and 200),
  position     smallint not null default 0 check (position between 0 and 99),
  done_at      timestamptz,
  done_by      uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index adventure_checklist_idx on public.adventure_checklist (adventure_id, position, created_at);

create type public.adventure_note_kind as enum ('comment', 'change_request', 'proposal');

create table public.adventure_notes (
  id            uuid primary key default gen_random_uuid(),
  adventure_id  uuid not null references public.adventures (id) on delete cascade,
  space_id      uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id     uuid references public.profiles (id) on delete set null,
  kind          public.adventure_note_kind not null default 'comment',
  body          text check (body is null or char_length(trim(body)) between 1 and 2000),
  voice_clip_id uuid references public.voice_clips (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint adventure_notes_content check (body is not null or voice_clip_id is not null)
);

create index adventure_notes_idx on public.adventure_notes (adventure_id, created_at);

-- Writes: children take their space from the adventure; authors are stamped server-side.
create or replace function private.adventures_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.voice_clip_id is distinct from old.voice_clip_id then
    perform private.assert_clip_in_space(new.voice_clip_id, new.space_id);
  end if;
  if tg_op = 'INSERT' then
    new.created_by := coalesce((select auth.uid()), new.created_by);
    new.status := 'saved';
    new.proposed_by := null; new.proposed_at := null;
    new.responded_by := null; new.responded_at := null;
    new.invitation_id := null; new.completed_at := null;
  end if;
  if new.bucket_item_id is not null and not exists (
    select 1 from public.shared_plans p where p.id = new.bucket_item_id and p.space_id = new.space_id) then
    raise exception 'bucket_item_not_found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger adventures_before_write
  before insert or update on public.adventures
  for each row execute function private.adventures_before_write();
create trigger adventures_set_updated_at
  before update on public.adventures
  for each row execute function private.set_updated_at();

create or replace function private.adventure_child_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid;
  v_uid uuid := (select auth.uid());
begin
  select a.space_id into v_space from public.adventures a where a.id = new.adventure_id;
  if v_space is null then
    raise exception 'adventure_not_found' using errcode = 'P0002';
  end if;
  new.space_id := v_space;
  if tg_table_name = 'adventure_notes' then
    new.author_id := coalesce(v_uid, new.author_id);
    perform private.assert_clip_in_space(new.voice_clip_id, v_space);
  elsif tg_table_name in ('adventure_options', 'adventure_checklist') then
    new.created_by := coalesce(v_uid, new.created_by);
  end if;
  if tg_table_name = 'adventure_checklist' then
    new.done_at := null; new.done_by := null;
  end if;
  return new;
end;
$$;

create trigger adventure_options_before_insert before insert on public.adventure_options
  for each row execute function private.adventure_child_before_insert();
create trigger adventure_checklist_before_insert before insert on public.adventure_checklist
  for each row execute function private.adventure_child_before_insert();
create trigger adventure_notes_before_insert before insert on public.adventure_notes
  for each row execute function private.adventure_child_before_insert();

-- Whoever suggests an option is for it.
create or replace function private.adventure_options_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.adventure_votes (option_id, user_id, space_id, value)
    values (new.id, new.created_by, new.space_id, 'yes')
    on conflict (option_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger adventure_options_after_insert after insert on public.adventure_options
  for each row execute function private.adventure_options_after_insert();

create or replace function private.adventure_votes_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select o.space_id into new.space_id from public.adventure_options o where o.id = new.option_id;
  if new.space_id is null then
    raise exception 'option_not_found' using errcode = 'P0002';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger adventure_votes_before_write before insert or update on public.adventure_votes
  for each row execute function private.adventure_votes_before_write();

create or replace function private.adventure_checklist_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done_at is not null and old.done_at is null then
    new.done_at := now(); new.done_by := (select auth.uid());
  elsif new.done_at is null then
    new.done_by := null;
  else
    new.done_at := old.done_at; new.done_by := old.done_by;
  end if;
  return new;
end;
$$;

create trigger adventure_checklist_before_update before update on public.adventure_checklist
  for each row execute function private.adventure_checklist_before_update();

-- -----------------------------------------------------------------------------
-- The plan-together flow: propose → accept / request changes / decline → schedule
-- (an agreed date becomes a calendar event) → complete. Cancel at any point.
-- -----------------------------------------------------------------------------

create or replace function public.adventure_action(
  p_adventure_id  uuid,
  p_action        text,
  p_note          text default null,
  p_voice_clip_id uuid default null,
  p_option_id     uuid default null,
  p_remind        boolean default true
)
returns public.adventure_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_a       public.adventures%rowtype;
  v_partner uuid;
  v_opt     public.adventure_options%rowtype;
  v_inv     uuid;
  v_note    text := nullif(trim(coalesce(p_note, '')), '');
  v_day     date;
begin
  select * into v_a from public.adventures a where a.id = p_adventure_id for update;
  if not found or not private.is_space_member(v_a.space_id) then
    raise exception 'adventure_not_found' using errcode = 'P0002';
  end if;
  v_partner := private.other_member(v_a.space_id, v_uid);
  if v_note is not null and char_length(v_note) > 2000 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;
  perform private.assert_clip_in_space(p_voice_clip_id, v_a.space_id);

  case p_action
  when 'propose' then
    if v_partner is null then raise exception 'no_partner' using errcode = 'P0001'; end if;
    if v_a.status not in ('saved', 'changes_requested', 'declined', 'cancelled', 'proposed') then
      raise exception 'adventure_not_proposable' using errcode = 'P0001';
    end if;
    update public.adventures
       set status = 'proposed', proposed_by = v_uid, proposed_at = now(),
           responded_by = null, responded_at = null
     where id = v_a.id;
    if v_note is not null or p_voice_clip_id is not null then
      insert into public.adventure_notes (adventure_id, space_id, author_id, kind, body, voice_clip_id)
      values (v_a.id, v_a.space_id, v_uid, 'proposal', v_note, p_voice_clip_id);
    end if;
    perform private.notify(v_a.space_id, v_partner, v_uid, 'adventure', v_a.id,
      jsonb_build_object('event', 'proposed', 'title', v_a.title), '/world/adventures/' || v_a.id);
    return 'proposed';

  when 'accept', 'request_changes', 'decline' then
    if v_a.status <> 'proposed' then raise exception 'adventure_not_proposed' using errcode = 'P0001'; end if;
    if v_a.proposed_by = v_uid then raise exception 'cannot_respond_to_own_proposal' using errcode = 'P0001'; end if;
    if p_action = 'request_changes' and v_note is null and p_voice_clip_id is null then
      raise exception 'change_note_required' using errcode = '22023';
    end if;
    update public.adventures
       set status = case p_action when 'accept' then 'approved'::public.adventure_status
                                  when 'decline' then 'declined'::public.adventure_status
                                  else 'changes_requested'::public.adventure_status end,
           responded_by = v_uid, responded_at = now()
     where id = v_a.id;
    if v_note is not null or p_voice_clip_id is not null then
      insert into public.adventure_notes (adventure_id, space_id, author_id, kind, body, voice_clip_id)
      values (v_a.id, v_a.space_id, v_uid,
              case p_action when 'request_changes' then 'change_request'::public.adventure_note_kind
                            else 'comment'::public.adventure_note_kind end,
              v_note, p_voice_clip_id);
    end if;
    perform private.notify(v_a.space_id, v_a.proposed_by, v_uid, 'adventure', v_a.id,
      jsonb_build_object('event', p_action, 'title', v_a.title), '/world/adventures/' || v_a.id);
    if p_action = 'accept' and p_option_id is not null then
      v_a.status := 'approved';
    else
      return (select status from public.adventures where id = v_a.id);
    end if;
    -- fall through: accepting together with an agreed date schedules it at once
    p_action := 'schedule';
  else
    null;
  end case;

  if p_action = 'schedule' then
    if v_a.status <> 'approved' then raise exception 'adventure_not_approved' using errcode = 'P0001'; end if;
    if v_a.invitation_id is not null and exists (
      select 1 from public.plan_invitations i where i.id = v_a.invitation_id and i.status in ('pending', 'accepted')) then
      raise exception 'already_scheduled' using errcode = 'P0001';
    end if;
    select * into v_opt from public.adventure_options o
     where o.id = p_option_id and o.adventure_id = v_a.id and o.kind = 'date';
    if not found then raise exception 'option_not_found' using errcode = 'P0002'; end if;
    if v_opt.starts_at < now() - interval '5 minutes' then
      raise exception 'event_in_past' using errcode = '22023';
    end if;
    -- The person scheduling is for it; both must be.
    insert into public.adventure_votes (option_id, user_id, space_id, value)
    values (v_opt.id, v_uid, v_a.space_id, 'yes')
    on conflict (option_id, user_id) do update set value = 'yes', updated_at = now();
    if (select count(*) from public.adventure_votes v
         join public.friendship_members m on m.user_id = v.user_id and m.space_id = v_a.space_id
        where v.option_id = v_opt.id and v.value = 'yes') < 2 then
      raise exception 'date_not_agreed' using errcode = 'P0001';
    end if;

    insert into public.plan_invitations
      (space_id, created_by, proposed_by, kind, title, details, location, starts_at, ends_at, timezone,
       plan_id, status, responded_by, responded_at)
    values
      (v_a.space_id, v_uid, coalesce(v_a.proposed_by, v_uid),
       case v_a.mode when 'virtual' then 'call'::public.event_kind else 'meetup'::public.event_kind end,
       v_a.title, left(v_a.description, 1000), v_a.location_hint, v_opt.starts_at, v_opt.ends_at, 'Asia/Riyadh',
       v_a.bucket_item_id, 'accepted', v_uid, now())
    returning id into v_inv;
    update public.adventures set invitation_id = v_inv where id = v_a.id;
    if v_a.bucket_item_id is not null then
      update public.shared_plans set status = 'planned', scheduled_invitation_id = v_inv
       where id = v_a.bucket_item_id and status <> 'completed';
    end if;

    if p_remind then
      -- A gentle nudge the day before, for both: what to prepare.
      v_day := (v_opt.starts_at at time zone 'Asia/Riyadh')::date - 1;
      if v_day >= private.riyadh_today() then
        insert into public.reminders (space_id, created_by, title, description, category, due_date, due_time, timezone, notify)
        values (v_a.space_id, v_uid, left('✦ ' || v_a.title, 120),
                (select string_agg('• ' || c.text, E'\n' order by c.position, c.created_at)
                   from public.adventure_checklist c where c.adventure_id = v_a.id and c.done_at is null),
                'other', v_day, time '18:00', 'Asia/Riyadh', true);
      end if;
    end if;
    perform private.notify(v_a.space_id, v_partner, v_uid, 'adventure', v_a.id,
      jsonb_build_object('event', 'scheduled', 'title', v_a.title, 'starts_at', v_opt.starts_at),
      '/world/adventures/' || v_a.id);
    return 'approved';
  end if;

  if p_action = 'complete' then
    if v_a.status <> 'approved' then raise exception 'adventure_not_approved' using errcode = 'P0001'; end if;
    update public.adventures set status = 'completed', completed_at = now() where id = v_a.id;
    if v_a.bucket_item_id is not null then
      update public.shared_plans set status = 'completed' where id = v_a.bucket_item_id;
    end if;
    perform private.notify(v_a.space_id, v_partner, v_uid, 'celebration', v_a.id,
      jsonb_build_object('event', 'adventure_completed', 'title', v_a.title), '/world/adventures/' || v_a.id);
    return 'completed';
  end if;

  if p_action = 'cancel' then
    if v_a.status not in ('proposed', 'approved', 'changes_requested') then
      raise exception 'adventure_not_cancellable' using errcode = 'P0001';
    end if;
    update public.adventures set status = 'cancelled' where id = v_a.id;
    update public.plan_invitations set status = 'cancelled', responded_by = v_uid, responded_at = now()
     where id = v_a.invitation_id and status in ('pending', 'accepted');
    if v_note is not null or p_voice_clip_id is not null then
      insert into public.adventure_notes (adventure_id, space_id, author_id, kind, body, voice_clip_id)
      values (v_a.id, v_a.space_id, v_uid, 'comment', v_note, p_voice_clip_id);
    end if;
    perform private.notify(v_a.space_id, v_partner, v_uid, 'adventure', v_a.id,
      jsonb_build_object('event', 'cancelled', 'title', v_a.title), '/world/adventures/' || v_a.id);
    return 'cancelled';
  end if;

  raise exception 'invalid_action' using errcode = '22023';
end;
$$;

-- If the calendar event is cancelled from Our Time, the adventure stays agreed but needs a new date.
create or replace function private.plan_invitations_sync_adventure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('cancelled', 'declined') and old.status is distinct from new.status then
    update public.adventures set invitation_id = null
     where invitation_id = new.id and status = 'approved';
  end if;
  return new;
end;
$$;

create trigger plan_invitations_sync_adventure
  after update of status on public.plan_invitations
  for each row execute function private.plan_invitations_sync_adventure();

create or replace function private.notify_on_adventure_note()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if new.kind <> 'comment' then return new; end if;
  select title into v_title from public.adventures where id = new.adventure_id;
  perform private.notify(new.space_id, private.other_member(new.space_id, new.author_id), new.author_id,
    'adventure', new.adventure_id,
    jsonb_build_object('event', 'note', 'title', v_title, 'preview', left(coalesce(new.body, '🎙️'), 140)),
    '/world/adventures/' || new.adventure_id);
  return new;
end;
$$;

create trigger adventure_notes_notify after insert on public.adventure_notes
  for each row execute function private.notify_on_adventure_note();

-- -----------------------------------------------------------------------------
-- Bucket list: Someday grows priorities and memories
-- -----------------------------------------------------------------------------

alter table public.shared_plans
  add column priority smallint not null default 2 check (priority between 1 and 3);
grant insert (priority), update (priority) on public.shared_plans to authenticated;

create table public.memories (
  id             uuid primary key default gen_random_uuid(),
  space_id       uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id      uuid references public.profiles (id) on delete set null,
  note           text check (note is null or char_length(trim(note)) between 1 and 2000),
  voice_clip_id  uuid references public.voice_clips (id) on delete set null,
  bucket_item_id uuid references public.shared_plans (id) on delete cascade,
  adventure_id   uuid references public.adventures (id) on delete cascade,
  taken_on       date,
  created_at     timestamptz not null default now()
);

create index memories_space_idx on public.memories (space_id, created_at desc);
create index memories_bucket_idx on public.memories (bucket_item_id) where bucket_item_id is not null;
create index memories_adventure_idx on public.memories (adventure_id) where adventure_id is not null;

create table public.memory_photos (
  id           uuid primary key default gen_random_uuid(),
  memory_id    uuid not null references public.memories (id) on delete cascade,
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  uploader_id  uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 512),
  mime         text,
  size_bytes   bigint,
  width        integer check (width is null or width between 1 and 20000),
  height       integer check (height is null or height between 1 and 20000),
  position     smallint not null default 0 check (position between 0 and 9),
  created_at   timestamptz not null default now()
);

create index memory_photos_memory_idx on public.memory_photos (memory_id, position);

create or replace function private.memories_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.author_id := coalesce((select auth.uid()), new.author_id);
  perform private.assert_clip_in_space(new.voice_clip_id, new.space_id);
  if new.bucket_item_id is not null and not exists (
    select 1 from public.shared_plans p where p.id = new.bucket_item_id and p.space_id = new.space_id) then
    raise exception 'bucket_item_not_found' using errcode = 'P0002';
  end if;
  if new.adventure_id is not null and not exists (
    select 1 from public.adventures a where a.id = new.adventure_id and a.space_id = new.space_id) then
    raise exception 'adventure_not_found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger memories_before_insert before insert on public.memories
  for each row execute function private.memories_before_insert();

create or replace function private.memory_photos_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
  v_memory public.memories%rowtype;
begin
  select * into v_memory from public.memories m where m.id = new.memory_id;
  if not found or v_memory.author_id is distinct from (select auth.uid()) then
    raise exception 'memory_not_found' using errcode = 'P0002';
  end if;
  new.space_id := v_memory.space_id;
  new.uploader_id := v_memory.author_id;
  select * into v_meta from private.storage_object_meta('images', new.storage_path, new.space_id, new.uploader_id);
  if coalesce(v_meta.mime, '') not like 'image/%' then
    raise exception 'image_type_invalid' using errcode = '22023';
  end if;
  new.mime := v_meta.mime;
  new.size_bytes := v_meta.size_bytes;
  return new;
end;
$$;

create trigger memory_photos_before_insert before insert on public.memory_photos
  for each row execute function private.memory_photos_before_insert();

-- -----------------------------------------------------------------------------
-- Little moments
-- -----------------------------------------------------------------------------

create type public.moment_kind as enum (
  'answer', 'song', 'photo', 'daily_challenge', 'weekly_challenge', 'surprise');

create table public.moments (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id     uuid not null references public.profiles (id) on delete cascade,
  kind          public.moment_kind not null,
  prompt_key    text check (prompt_key is null or prompt_key ~ '^[a-z0-9_-]{1,64}$'),
  day           date not null default private.riyadh_today(),
  week_start    date not null default private.week_start(private.riyadh_today()),
  body          text check (body is null or char_length(trim(body)) between 1 and 2000),
  link          text check (link is null or (link ~* '^https://' and char_length(link) <= 500)),
  image_path    text check (image_path is null or char_length(image_path) <= 512),
  image_mime    text,
  image_size    bigint,
  voice_clip_id uuid references public.voice_clips (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint moments_content check (
    body is not null or link is not null or image_path is not null or voice_clip_id is not null),
  constraint moments_song_link check (kind <> 'song' or link is not null),
  constraint moments_photo_image check (kind <> 'photo' or image_path is not null),
  constraint moments_prompt check (kind in ('song', 'photo') or prompt_key is not null)
);

create index moments_space_day_idx on public.moments (space_id, day desc, created_at desc);
-- One answer and one daily challenge per person per day, one weekly challenge per week.
create unique index moments_one_answer on public.moments (author_id, day) where kind = 'answer';
create unique index moments_one_daily on public.moments (author_id, day) where kind = 'daily_challenge';
create unique index moments_one_weekly on public.moments (author_id, week_start) where kind = 'weekly_challenge';
create unique index moments_one_surprise on public.moments (author_id, day, prompt_key) where kind = 'surprise';

create or replace function private.moments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
begin
  new.author_id := coalesce((select auth.uid()), new.author_id);
  -- The day is the server's day in Riyadh, never the device's.
  new.day := private.riyadh_today();
  new.week_start := private.week_start(new.day);
  new.created_at := now();
  perform private.assert_clip_in_space(new.voice_clip_id, new.space_id);
  if new.image_path is not null then
    select * into v_meta from private.storage_object_meta('images', new.image_path, new.space_id, new.author_id);
    if coalesce(v_meta.mime, '') not like 'image/%' then
      raise exception 'image_type_invalid' using errcode = '22023';
    end if;
    new.image_mime := v_meta.mime;
    new.image_size := v_meta.size_bytes;
  end if;
  return new;
end;
$$;

create trigger moments_before_insert before insert on public.moments
  for each row execute function private.moments_before_insert();

create or replace function private.notify_on_moment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind in ('song', 'photo') then
    perform private.notify(new.space_id, private.other_member(new.space_id, new.author_id), new.author_id,
      'moment', new.id, jsonb_build_object('kind', new.kind, 'preview', left(coalesce(new.body, ''), 140)), '/world');
  end if;
  return new;
end;
$$;

create trigger moments_notify after insert on public.moments
  for each row execute function private.notify_on_moment();

-- -----------------------------------------------------------------------------
-- Letters to Future Us: sealed until unlock_at — even from the friend's own app.
-- -----------------------------------------------------------------------------

create type public.letter_recipient as enum ('partner', 'both');

create table public.letters (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id     uuid not null references public.profiles (id) on delete cascade,
  recipient     public.letter_recipient not null default 'partner',
  title         text not null check (char_length(trim(title)) between 1 and 120),
  body          text check (body is null or char_length(trim(body)) between 1 and 8000),
  voice_clip_id uuid references public.voice_clips (id) on delete set null,
  unlock_at     timestamptz not null,
  opened_at     timestamptz,
  released_at   timestamptz,
  created_at    timestamptz not null default now(),
  constraint letters_content check (body is not null or voice_clip_id is not null)
);

create index letters_space_idx on public.letters (space_id, unlock_at);
create index letters_release_idx on public.letters (unlock_at) where released_at is null;

create or replace function private.letters_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.author_id := coalesce((select auth.uid()), new.author_id);
  new.created_at := now();
  new.opened_at := null;
  new.released_at := null;
  if new.unlock_at < now() + interval '1 minute' or new.unlock_at > now() + interval '20 years' then
    raise exception 'unlock_date_invalid' using errcode = '22023';
  end if;
  perform private.assert_clip_in_space(new.voice_clip_id, new.space_id);
  return new;
end;
$$;

create trigger letters_before_insert before insert on public.letters
  for each row execute function private.letters_before_insert();

/** Is this voice-bucket object the recording of a letter that is still sealed to the caller? */
create or replace function private.is_sealed_voice(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.letters l
      join public.voice_clips c on c.id = l.voice_clip_id
     where c.storage_path = p_path
       and l.unlock_at > now()
       and l.author_id <> (select auth.uid()));
$$;

create or replace function private.is_sealed_clip(p_clip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.letters l
     where l.voice_clip_id = p_clip and l.unlock_at > now() and l.author_id <> (select auth.uid()));
$$;

drop policy "voice clips: members read" on public.voice_clips;
create policy "voice clips: members read"
  on public.voice_clips for select to authenticated
  using (private.is_space_member(space_id) and not private.is_sealed_clip(id));

drop policy "between-us media: members read" on storage.objects;
create policy "between-us media: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('images', 'voice')
    and private.is_space_member(private.try_uuid((storage.foldername(name))[1]))
    and (bucket_id <> 'voice' or not private.is_sealed_voice(name))
  );

/** What is waiting, without saying what it is. */
create or replace function public.get_sealed_letters()
returns table (id uuid, author_id uuid, recipient public.letter_recipient, unlock_at timestamptz, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.author_id, l.recipient, l.unlock_at, l.created_at
    from public.letters l
   where l.space_id = private.current_space_id()
     and l.author_id <> (select auth.uid())
     and l.unlock_at > now()
   order by l.unlock_at;
$$;

create or replace function public.open_letter(p_letter_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.letters l set opened_at = coalesce(l.opened_at, now())
   where l.id = p_letter_id and l.unlock_at <= now()
     and l.author_id <> (select auth.uid())
     and private.is_space_member(l.space_id);
end;
$$;

-- Runs every few minutes: a letter that has just unlocked arrives as a notification.
create or replace function private.release_letters()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_l record;
begin
  for v_l in
    select * from public.letters where released_at is null and unlock_at <= now()
     order by unlock_at limit 200 for update skip locked
  loop
    perform private.notify(v_l.space_id, private.other_member(v_l.space_id, v_l.author_id), v_l.author_id,
      'letter', v_l.id, jsonb_build_object('event', 'unlocked', 'recipient', v_l.recipient), '/world/letters#' || v_l.id);
    if v_l.recipient = 'both' then
      -- The writer hears about it too (notify skips self-notifications, so insert directly).
      insert into public.notifications (space_id, recipient_id, actor_id, type, entity_id, data, url)
      values (v_l.space_id, v_l.author_id, v_l.author_id, 'letter', v_l.id,
              jsonb_build_object('event', 'unlocked', 'recipient', 'both', 'own', true), '/world/letters#' || v_l.id);
    end if;
    update public.letters set released_at = now() where id = v_l.id;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.adventures enable row level security;
alter table public.adventure_options enable row level security;
alter table public.adventure_votes enable row level security;
alter table public.adventure_checklist enable row level security;
alter table public.adventure_notes enable row level security;
alter table public.memories enable row level security;
alter table public.memory_photos enable row level security;
alter table public.moments enable row level security;
alter table public.letters enable row level security;

create policy "adventures: members read" on public.adventures for select to authenticated
  using (private.is_space_member(space_id));
create policy "adventures: members create" on public.adventures for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "adventures: members edit" on public.adventures for update to authenticated
  using (private.is_space_member(space_id)) with check (private.is_space_member(space_id));
create policy "adventures: creator deletes unscheduled" on public.adventures for delete to authenticated
  using (created_by = (select auth.uid()) and status in ('saved', 'declined', 'cancelled'));

create policy "adventure options: members read" on public.adventure_options for select to authenticated
  using (private.is_space_member(space_id));
create policy "adventure options: members add" on public.adventure_options for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "adventure options: creator removes" on public.adventure_options for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "adventure votes: members read" on public.adventure_votes for select to authenticated
  using (private.is_space_member(space_id));
create policy "adventure votes: vote as self" on public.adventure_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "adventure votes: change own" on public.adventure_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "adventure votes: remove own" on public.adventure_votes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "checklist: members read" on public.adventure_checklist for select to authenticated
  using (private.is_space_member(space_id));
create policy "checklist: members add" on public.adventure_checklist for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "checklist: members tick" on public.adventure_checklist for update to authenticated
  using (private.is_space_member(space_id)) with check (private.is_space_member(space_id));
create policy "checklist: members remove" on public.adventure_checklist for delete to authenticated
  using (private.is_space_member(space_id));

create policy "adventure notes: members read" on public.adventure_notes for select to authenticated
  using (private.is_space_member(space_id));
create policy "adventure notes: comment as self" on public.adventure_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and kind = 'comment' and private.is_space_member(space_id));
create policy "adventure notes: author deletes" on public.adventure_notes for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "memories: members read" on public.memories for select to authenticated
  using (private.is_space_member(space_id));
create policy "memories: add as self" on public.memories for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "memories: author deletes" on public.memories for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "memory photos: members read" on public.memory_photos for select to authenticated
  using (private.is_space_member(space_id));
create policy "memory photos: author adds" on public.memory_photos for insert to authenticated
  with check (uploader_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "memory photos: author removes" on public.memory_photos for delete to authenticated
  using (uploader_id = (select auth.uid()));

create policy "moments: members read" on public.moments for select to authenticated
  using (private.is_space_member(space_id));
create policy "moments: share as self" on public.moments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "moments: author deletes" on public.moments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Sealed: the friend cannot read a letter (not even its title) before it unlocks.
create policy "letters: author or unlocked" on public.letters for select to authenticated
  using (private.is_space_member(space_id) and (author_id = (select auth.uid()) or unlock_at <= now()));
create policy "letters: write as self" on public.letters for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "letters: author withdraws before unlock" on public.letters for delete to authenticated
  using (author_id = (select auth.uid()) and unlock_at > now());

revoke all on public.adventures, public.adventure_options, public.adventure_votes, public.adventure_checklist,
  public.adventure_notes, public.memories, public.memory_photos, public.moments, public.letters
  from anon, authenticated;

grant select, delete on public.adventures to authenticated;
grant insert (space_id, created_by, catalog_key, title, description, mood, budget, place, mode, setting,
              duration_minutes, cover, steps, location_hint, voice_clip_id, bucket_item_id)
  on public.adventures to authenticated;
grant update (title, description, mood, budget, place, mode, setting, duration_minutes, cover, steps,
              location_hint, voice_clip_id, bucket_item_id)
  on public.adventures to authenticated;
grant select, delete on public.adventure_options to authenticated;
grant insert (adventure_id, space_id, created_by, kind, label, starts_at, ends_at) on public.adventure_options to authenticated;
grant select, delete on public.adventure_votes to authenticated;
grant insert (option_id, user_id, space_id, value), update (value) on public.adventure_votes to authenticated;
grant select, delete on public.adventure_checklist to authenticated;
grant insert (adventure_id, space_id, created_by, text, position), update (text, position, done_at)
  on public.adventure_checklist to authenticated;
grant select, delete on public.adventure_notes to authenticated;
grant insert (adventure_id, space_id, author_id, kind, body, voice_clip_id) on public.adventure_notes to authenticated;
grant select, delete on public.memories to authenticated;
grant insert (space_id, author_id, note, voice_clip_id, bucket_item_id, adventure_id, taken_on) on public.memories to authenticated;
grant select, delete on public.memory_photos to authenticated;
grant insert (memory_id, space_id, uploader_id, storage_path, width, height, position) on public.memory_photos to authenticated;
grant select, delete on public.moments to authenticated;
grant insert (space_id, author_id, kind, prompt_key, body, link, image_path, voice_clip_id) on public.moments to authenticated;
grant select, delete on public.letters to authenticated;
grant insert (space_id, author_id, recipient, title, body, voice_clip_id, unlock_at) on public.letters to authenticated;

revoke all on function public.adventure_action(uuid, text, text, uuid, uuid, boolean) from public, anon;
grant execute on function public.adventure_action(uuid, text, text, uuid, uuid, boolean) to authenticated;
revoke all on function public.get_sealed_letters() from public, anon;
grant execute on function public.get_sealed_letters() to authenticated;
revoke all on function public.open_letter(uuid) from public, anon;
grant execute on function public.open_letter(uuid) to authenticated;

revoke all on function private.release_letters() from public;
revoke all on function private.adventures_before_write() from public;
revoke all on function private.adventure_child_before_insert() from public;
revoke all on function private.adventure_options_after_insert() from public;
revoke all on function private.adventure_votes_before_write() from public;
revoke all on function private.plan_invitations_sync_adventure() from public;
revoke all on function private.notify_on_adventure_note() from public;
revoke all on function private.memories_before_insert() from public;
revoke all on function private.memory_photos_before_insert() from public;
revoke all on function private.moments_before_insert() from public;
revoke all on function private.notify_on_moment() from public;
revoke all on function private.letters_before_insert() from public;
grant execute on function private.is_sealed_voice(text) to authenticated;
grant execute on function private.is_sealed_clip(uuid) to authenticated;

-- Realtime: both friends see plans, votes, checklists and moments change live.
alter publication supabase_realtime add table
  public.adventures, public.adventure_options, public.adventure_votes, public.adventure_checklist,
  public.adventure_notes, public.moments, public.memories;

select cron.schedule('between-us-release-letters', '*/5 * * * *', $$select private.release_letters();$$);

-- -----------------------------------------------------------------------------
-- Notifications: new types follow their own preference switches, voice comments
-- have a preview, and an adventure scheduled straight onto the calendar is not
-- announced twice (the adventure notification already says it).
-- -----------------------------------------------------------------------------

create or replace function private.notify(
  p_space_id  uuid,
  p_recipient uuid,
  p_actor     uuid,
  p_type      public.notification_type,
  p_entity_id uuid,
  p_data      jsonb,
  p_url       text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if p_recipient is null or p_recipient is not distinct from p_actor then
    return;
  end if;

  select case p_type
           when 'message' then np.messages
           when 'life_update' then np.life_updates
           when 'comment' then np.comments
           when 'reminder' then np.reminders
           when 'plan_invitation' then np.plan_invitations
           when 'invitation_response' then np.plan_invitations
           when 'weekly_catchup' then np.weekly_catchups
           when 'connection_status' then np.connection_status
           when 'adventure' then np.little_world
           when 'letter' then np.little_world
           when 'moment' then np.little_world
           when 'celebration' then np.play
           else true
         end
    into v_enabled
    from public.notification_preferences np
   where np.user_id = p_recipient;

  if coalesce(v_enabled, true) is false then
    return;
  end if;

  insert into public.notifications (space_id, recipient_id, actor_id, type, entity_id, data, url)
  values (p_space_id, p_recipient, p_actor, p_type, p_entity_id, coalesce(p_data, '{}'::jsonb), p_url);
end;
$$;

create or replace function private.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  select u.author_id into v_author from public.life_updates u where u.id = new.update_id;
  perform private.notify(
    new.space_id, v_author, new.author_id, 'comment', new.update_id,
    jsonb_build_object('preview', left(coalesce(new.body, '🎙️'), 140), 'voice', new.voice_clip_id is not null),
    '/updates/' || new.update_id);
  return null;
end;
$$;

create or replace function private.notify_on_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb := jsonb_build_object(
    'kind', new.kind, 'title', new.title, 'starts_at', new.starts_at, 'ends_at', new.ends_at,
    'timezone', new.timezone);
  v_url text := '/time/events/' || new.id;
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform private.notify(new.space_id, private.other_member(new.space_id, new.proposed_by),
                             new.proposed_by, 'plan_invitation', new.id,
                             v_data || jsonb_build_object('event', 'invited'), v_url);
    end if;
  elsif new.reschedule_count > old.reschedule_count then
    perform private.notify(new.space_id, private.other_member(new.space_id, new.proposed_by),
                           new.proposed_by, 'plan_invitation', new.id,
                           v_data || jsonb_build_object('event', 'rescheduled'), v_url);
  elsif new.status is distinct from old.status and new.status in ('accepted', 'declined', 'cancelled') then
    perform private.notify(new.space_id, private.other_member(new.space_id, new.responded_by),
                           new.responded_by, 'invitation_response', new.id,
                           v_data || jsonb_build_object('event', new.status), v_url);
  end if;
  return null;
end;
$$;
