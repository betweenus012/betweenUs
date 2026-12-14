-- =============================================================================
-- BETWEEN US — 0002 Our Time: manual availability
--
-- Two shapes of entry:
--   * recurrence = 'weekly' — a weekday plus local start/end wall-clock times in
--     the entry's IANA timezone. end_time <= start_time means the block crosses
--     midnight (end_time = start_time means a full 24 hours). Specific dates can
--     be skipped through skip_dates.
--   * recurrence = 'once'   — an absolute [starts_at, ends_at) interval.
--     One-time entries take precedence over weekly entries where they overlap,
--     which is how one-off exceptions ("busy this Tuesday") are expressed.
--
-- Private notes live in a separate owner-only table so they can never be read
-- by the partner, regardless of the columns a client selects.
-- =============================================================================

create type public.availability_kind as enum ('free', 'busy', 'tentative');
create type public.availability_recurrence as enum ('once', 'weekly');

create table public.availability (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        public.availability_kind not null,
  recurrence  public.availability_recurrence not null,
  label       text check (label is null or char_length(label) <= 80),
  -- one-time
  starts_at   timestamptz,
  ends_at     timestamptz,
  -- weekly (0 = Sunday … 6 = Saturday, local to `timezone`)
  weekday     smallint check (weekday between 0 and 6),
  start_time  time,
  end_time    time,
  timezone    text not null default 'Asia/Riyadh'
              check (private.is_valid_timezone(timezone)),
  valid_from  date,
  valid_until date,
  skip_dates  date[] not null default '{}'
              check (cardinality(skip_dates) <= 366),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint availability_once_shape check (
    recurrence <> 'once' or (
      starts_at is not null and ends_at is not null and ends_at > starts_at
      and ends_at - starts_at <= interval '31 days'
      and weekday is null and start_time is null and end_time is null
    )
  ),
  constraint availability_weekly_shape check (
    recurrence <> 'weekly' or (
      weekday is not null and start_time is not null and end_time is not null
      and starts_at is null and ends_at is null
    )
  ),
  constraint availability_valid_range check (
    valid_from is null or valid_until is null or valid_until >= valid_from
  )
);

comment on column public.availability.label is 'Optional label shared with the partner (e.g. "Work"). Private notes belong in availability_notes.';
comment on column public.availability.end_time is 'Local end time. <= start_time means the block ends the next day (crosses midnight).';

create index availability_space_user_idx on public.availability (space_id, user_id);
create index availability_once_range_idx on public.availability (space_id, starts_at, ends_at)
  where recurrence = 'once';

create trigger availability_set_updated_at
  before update on public.availability
  for each row execute function private.set_updated_at();

create table public.availability_notes (
  availability_id uuid primary key references public.availability (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  note            text not null check (char_length(note) between 1 and 500),
  updated_at      timestamptz not null default now()
);

comment on table public.availability_notes is 'Owner-only private notes on availability entries. Never visible to the partner.';

create trigger availability_notes_set_updated_at
  before update on public.availability_notes
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.availability enable row level security;
alter table public.availability_notes enable row level security;

create policy "availability: members read"
  on public.availability for select to authenticated
  using (private.is_space_member(space_id));

create policy "availability: insert own"
  on public.availability for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "availability: update own"
  on public.availability for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "availability: delete own"
  on public.availability for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "availability_notes: owner only"
  on public.availability_notes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.availability a
       where a.id = availability_id and a.user_id = (select auth.uid())
    )
  );

revoke all on public.availability, public.availability_notes from anon, authenticated;
grant select, insert, delete on public.availability to authenticated;
grant update (kind, recurrence, label, starts_at, ends_at, weekday, start_time, end_time,
              timezone, valid_from, valid_until, skip_dates)
  on public.availability to authenticated;
grant select, insert, update, delete on public.availability_notes to authenticated;
