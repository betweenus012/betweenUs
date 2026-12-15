-- =============================================================================
-- BETWEEN US — Voice as a first-class content type
--
-- A voice clip is a recording in the private `voice` bucket at
-- `<space_id>/<owner_id>/<file>`. The row is the only way the rest of the app refers
-- to it. MIME type and size are read from the storage object on the server (never
-- trusted from the client); the waveform peaks are display data (0–100).
-- Messages and Life Update attachments keep their own storage paths (existing data is
-- untouched) and gain a waveform column; comments can now be spoken.
-- =============================================================================

create or replace function private.valid_peaks(p smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null
      or (coalesce(array_length(p, 1), 0) <= 160
          and not exists (select 1 from unnest(p) v where v is null or v < 0 or v > 100));
$$;

create table public.voice_clips (
  id           uuid primary key default gen_random_uuid(),
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 512),
  mime         text,
  size_bytes   bigint,
  duration_ms  integer not null check (duration_ms between 300 and 900000),
  peaks        smallint[] check (private.valid_peaks(peaks)),
  created_at   timestamptz not null default now()
);

create index voice_clips_space_idx on public.voice_clips (space_id, created_at desc);

create or replace function private.voice_clips_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
begin
  new.owner_id := coalesce((select auth.uid()), new.owner_id);
  if not exists (select 1 from public.friendship_members m
                  where m.space_id = new.space_id and m.user_id = new.owner_id) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  select * into v_meta from private.storage_object_meta('voice', new.storage_path, new.space_id, new.owner_id);
  if coalesce(v_meta.mime, '') not like 'audio/%' then
    raise exception 'voice_type_invalid' using errcode = '22023';
  end if;
  if coalesce(v_meta.size_bytes, 0) <= 0 or v_meta.size_bytes > 15728640 then
    raise exception 'voice_size_invalid' using errcode = '22023';
  end if;
  new.mime := v_meta.mime;
  new.size_bytes := v_meta.size_bytes;
  new.created_at := now();
  return new;
end;
$$;

create trigger voice_clips_before_insert
  before insert on public.voice_clips
  for each row execute function private.voice_clips_before_insert();

/** A clip may be attached only by the person who recorded it, within its own space. */
create or replace function private.assert_clip_in_space(p_clip uuid, p_space uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_clip is not null and not exists (
    select 1 from public.voice_clips c where c.id = p_clip and c.space_id = p_space
       and ((select auth.uid()) is null or c.owner_id = (select auth.uid()))
  ) then
    raise exception 'voice_clip_not_found' using errcode = 'P0002';
  end if;
end;
$$;

alter table public.voice_clips enable row level security;

create policy "voice clips: members read"
  on public.voice_clips for select to authenticated
  using (private.is_space_member(space_id));
create policy "voice clips: record as self"
  on public.voice_clips for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "voice clips: owner deletes"
  on public.voice_clips for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.voice_clips from anon, authenticated;
grant select, delete on public.voice_clips to authenticated;
grant insert (space_id, owner_id, storage_path, duration_ms, peaks) on public.voice_clips to authenticated;

-- Waveforms for the voice notes that already exist as message / update attachments.
alter table public.messages
  add column waveform smallint[] check (private.valid_peaks(waveform));
alter table public.update_attachments
  add column waveform smallint[] check (private.valid_peaks(waveform));
grant insert (waveform) on public.messages to authenticated;
grant insert (waveform) on public.update_attachments to authenticated;

-- Spoken comments: a comment is text, a voice clip, or both.
alter table public.update_comments
  add column voice_clip_id uuid references public.voice_clips (id) on delete set null;
alter table public.update_comments alter column body drop not null;
alter table public.update_comments drop constraint if exists update_comments_body_check;
alter table public.update_comments
  add constraint update_comments_body_check
    check (body is null or char_length(trim(body)) between 1 and 2000),
  add constraint update_comments_content
    check (body is not null or voice_clip_id is not null);

create or replace function private.update_comments_voice_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_clip_in_space(new.voice_clip_id, new.space_id);
  return new;
end;
$$;

create trigger update_comments_voice_guard
  before insert or update of voice_clip_id on public.update_comments
  for each row execute function private.update_comments_voice_guard();

grant insert (voice_clip_id) on public.update_comments to authenticated;

revoke all on function private.valid_peaks(smallint[]) from public;
revoke all on function private.voice_clips_before_insert() from public;
revoke all on function private.assert_clip_in_space(uuid, uuid) from public;
revoke all on function private.update_comments_voice_guard() from public;
grant execute on function private.valid_peaks(smallint[]) to authenticated;
