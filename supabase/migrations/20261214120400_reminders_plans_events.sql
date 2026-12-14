-- =============================================================================
-- BETWEEN US — 0005 Don't Forget, Someday, and call/meetup invitations
-- =============================================================================

-- -----------------------------------------------------------------------------
-- reminders ("Don't Forget")
-- -----------------------------------------------------------------------------

create type public.reminder_category as enum (
  'important', 'birthday', 'appointment', 'errand', 'bill', 'health', 'other');

create table public.reminders (
  id                    uuid primary key default gen_random_uuid(),
  space_id              uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by            uuid references public.profiles (id) on delete set null,
  assignee_id           uuid references public.profiles (id) on delete set null,
  title                 text not null check (char_length(trim(title)) between 1 and 120),
  description           text check (description is null or char_length(description) <= 2000),
  category              public.reminder_category not null default 'other',
  due_date              date not null,
  due_time              time,
  timezone              text not null default 'Asia/Riyadh'
                        check (private.is_valid_timezone(timezone)),
  -- Absolute due instant; all-day reminders are anchored at 09:00 local time.
  due_at                timestamptz generated always as
                        ((due_date + coalesce(due_time, time '09:00')) at time zone timezone) stored,
  notify                boolean not null default true,
  notify_minutes_before integer not null default 0
                        check (notify_minutes_before between 0 and 10080),
  completed_at          timestamptz,
  completed_by          uuid references public.profiles (id) on delete set null,
  acknowledged_at       timestamptz,
  acknowledged_by       uuid references public.profiles (id) on delete set null,
  rescheduled_count     integer not null default 0,
  notified_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index reminders_space_due_idx on public.reminders (space_id, due_at);
create index reminders_pending_notify_idx on public.reminders (due_at)
  where notify and completed_at is null and notified_at is null;

create or replace function private.reminders_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.friendship_members m
     where m.space_id = new.space_id and m.user_id = new.assignee_id
  ) then
    raise exception 'assignee_not_member' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.completed_at := null; new.completed_by := null;
    new.acknowledged_at := null; new.acknowledged_by := null;
    new.notified_at := null; new.rescheduled_count := 0;
    return new;
  end if;

  -- Completion / acknowledgement are stamped by the server, not the client.
  if new.completed_at is not null and old.completed_at is null then
    new.completed_at := now(); new.completed_by := v_uid;
  elsif new.completed_at is null then
    new.completed_by := null;
  else
    new.completed_at := old.completed_at; new.completed_by := old.completed_by;
  end if;

  if new.acknowledged_at is not null and old.acknowledged_at is null then
    new.acknowledged_at := now(); new.acknowledged_by := v_uid;
  elsif new.acknowledged_at is null then
    new.acknowledged_by := null;
  else
    new.acknowledged_at := old.acknowledged_at; new.acknowledged_by := old.acknowledged_by;
  end if;

  if (new.due_date, new.due_time, new.timezone) is distinct from (old.due_date, old.due_time, old.timezone)
     or new.notify_minutes_before is distinct from old.notify_minutes_before
     or (new.notify and not old.notify) then
    if (new.due_date, new.due_time, new.timezone) is distinct from (old.due_date, old.due_time, old.timezone) then
      new.rescheduled_count := old.rescheduled_count + 1;
    end if;
    new.notified_at := null;
  end if;

  return new;
end;
$$;

create trigger reminders_before_write
  before insert or update on public.reminders
  for each row execute function private.reminders_before_write();

create trigger reminders_set_updated_at
  before update on public.reminders
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- shared_plans ("Someday")
-- -----------------------------------------------------------------------------

create type public.plan_category as enum (
  'restaurant', 'cafe', 'travel', 'movie_series', 'activity', 'shopping', 'random_idea', 'personal_goal');
create type public.plan_status as enum ('idea', 'want_to_do', 'planned', 'completed');

create table public.shared_plans (
  id                      uuid primary key default gen_random_uuid(),
  space_id                uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by              uuid references public.profiles (id) on delete set null,
  title                   text not null check (char_length(trim(title)) between 1 and 120),
  description             text check (description is null or char_length(description) <= 2000),
  category                public.plan_category not null default 'random_idea',
  status                  public.plan_status not null default 'idea',
  link                    text check (link is null or (link ~* '^https?://' and char_length(link) <= 500)),
  location                text check (location is null or char_length(location) <= 200),
  scheduled_invitation_id uuid,
  completed_at            timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index shared_plans_space_status_idx on public.shared_plans (space_id, status, created_at desc);

create or replace function private.shared_plans_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger shared_plans_before_write
  before insert or update on public.shared_plans
  for each row execute function private.shared_plans_before_write();

create trigger shared_plans_set_updated_at
  before update on public.shared_plans
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- plan_invitations — call & meetup invitations / confirmed events
--
-- State machine (enforced by respond_to_plan_invitation):
--   pending  --accept/decline (by the non-proposer)--> accepted | declined
--   pending|accepted --reschedule (either; becomes proposer)--> pending
--   pending|accepted --cancel (either)--> cancelled
-- A confirmed event is an invitation with status = 'accepted'.
-- -----------------------------------------------------------------------------

create type public.event_kind as enum ('call', 'meetup');
create type public.event_status as enum ('pending', 'accepted', 'declined', 'cancelled');

create table public.plan_invitations (
  id               uuid primary key default gen_random_uuid(),
  space_id         uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null,
  proposed_by      uuid references public.profiles (id) on delete set null,
  kind             public.event_kind not null,
  title            text not null check (char_length(trim(title)) between 1 and 120),
  details          text check (details is null or char_length(details) <= 1000),
  location         text check (location is null or char_length(location) <= 200),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  timezone         text not null default 'Asia/Riyadh' check (private.is_valid_timezone(timezone)),
  status           public.event_status not null default 'pending',
  plan_id          uuid references public.shared_plans (id) on delete set null,
  responded_by     uuid references public.profiles (id) on delete set null,
  responded_at     timestamptz,
  response_note    text check (response_note is null or char_length(response_note) <= 500),
  reschedule_count integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint plan_invitations_time_range check (
    ends_at > starts_at and ends_at - starts_at <= interval '24 hours')
);

create index plan_invitations_space_start_idx on public.plan_invitations (space_id, starts_at);
create index plan_invitations_plan_idx on public.plan_invitations (plan_id) where plan_id is not null;

alter table public.shared_plans
  add constraint shared_plans_scheduled_invitation_fk
  foreign key (scheduled_invitation_id) references public.plan_invitations (id) on delete set null;

create trigger plan_invitations_set_updated_at
  before update on public.plan_invitations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.reminders enable row level security;
alter table public.shared_plans enable row level security;
alter table public.plan_invitations enable row level security;

create policy "reminders: members read"
  on public.reminders for select to authenticated
  using (private.is_space_member(space_id));
create policy "reminders: members create as self"
  on public.reminders for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "reminders: members update"
  on public.reminders for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));
create policy "reminders: creator deletes"
  on public.reminders for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "plans: members read"
  on public.shared_plans for select to authenticated
  using (private.is_space_member(space_id));
create policy "plans: members create as self"
  on public.shared_plans for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "plans: members update"
  on public.shared_plans for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));
create policy "plans: creator deletes"
  on public.shared_plans for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "invitations: members read"
  on public.plan_invitations for select to authenticated
  using (private.is_space_member(space_id));

revoke all on public.reminders, public.shared_plans, public.plan_invitations from anon, authenticated;
grant select, delete on public.reminders to authenticated;
grant insert (space_id, created_by, assignee_id, title, description, category, due_date, due_time,
              timezone, notify, notify_minutes_before)
  on public.reminders to authenticated;
grant update (assignee_id, title, description, category, due_date, due_time, timezone, notify,
              notify_minutes_before, completed_at, acknowledged_at)
  on public.reminders to authenticated;
grant select, delete on public.shared_plans to authenticated;
grant insert (space_id, created_by, title, description, category, status, link, location)
  on public.shared_plans to authenticated;
grant update (title, description, category, status, link, location) on public.shared_plans to authenticated;
grant select on public.plan_invitations to authenticated;

-- -----------------------------------------------------------------------------
-- Invitation RPCs
-- -----------------------------------------------------------------------------

create or replace function public.create_plan_invitation(
  p_kind      public.event_kind,
  p_title     text,
  p_starts_at timestamptz,
  p_ends_at   timestamptz,
  p_details   text default null,
  p_location  text default null,
  p_timezone  text default 'Asia/Riyadh',
  p_plan_id   uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid := private.current_space_id();
  v_id uuid;
begin
  if v_uid is null or v_space is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if private.other_member(v_space, v_uid) is null then
    raise exception 'no_partner' using errcode = 'P0001';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'invalid_time_range' using errcode = '22023';
  end if;
  if p_starts_at < now() - interval '5 minutes' then
    raise exception 'event_in_past' using errcode = '22023';
  end if;
  if p_plan_id is not null and not exists (
    select 1 from public.shared_plans p where p.id = p_plan_id and p.space_id = v_space
  ) then
    raise exception 'plan_not_found' using errcode = 'P0002';
  end if;

  insert into public.plan_invitations
    (space_id, created_by, proposed_by, kind, title, details, location, starts_at, ends_at, timezone, plan_id)
  values
    (v_space, v_uid, v_uid, p_kind, trim(p_title), nullif(trim(p_details), ''), nullif(trim(p_location), ''),
     p_starts_at, p_ends_at, coalesce(p_timezone, 'Asia/Riyadh'), p_plan_id)
  returning id into v_id;

  if p_plan_id is not null then
    update public.shared_plans set scheduled_invitation_id = v_id where id = p_plan_id;
  end if;

  return v_id;
end;
$$;

create or replace function public.respond_to_plan_invitation(
  p_invitation_id uuid,
  p_action        text,
  p_starts_at     timestamptz default null,
  p_ends_at       timestamptz default null,
  p_note          text default null
)
returns public.event_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.plan_invitations%rowtype;
begin
  select * into v_inv from public.plan_invitations i where i.id = p_invitation_id for update;
  if not found or not private.is_space_member(v_inv.space_id) then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;

  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  case p_action
  when 'accept', 'decline' then
    if v_inv.status <> 'pending' then
      raise exception 'invitation_not_pending' using errcode = 'P0001';
    end if;
    if v_inv.proposed_by = v_uid then
      raise exception 'cannot_respond_to_own_proposal' using errcode = 'P0001';
    end if;
    update public.plan_invitations
       set status = case p_action when 'accept' then 'accepted'::public.event_status
                                  else 'declined'::public.event_status end,
           responded_by = v_uid, responded_at = now(), response_note = nullif(trim(p_note), '')
     where id = v_inv.id;
    if p_action = 'accept' and v_inv.plan_id is not null then
      update public.shared_plans
         set status = 'planned', scheduled_invitation_id = v_inv.id
       where id = v_inv.plan_id and status <> 'completed';
    end if;

  when 'reschedule' then
    if v_inv.status not in ('pending', 'accepted') then
      raise exception 'invitation_closed' using errcode = 'P0001';
    end if;
    if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
      raise exception 'invalid_time_range' using errcode = '22023';
    end if;
    if p_starts_at < now() - interval '5 minutes' then
      raise exception 'event_in_past' using errcode = '22023';
    end if;
    update public.plan_invitations
       set starts_at = p_starts_at, ends_at = p_ends_at,
           proposed_by = v_uid, status = 'pending',
           responded_by = null, responded_at = null,
           response_note = nullif(trim(p_note), ''),
           reschedule_count = reschedule_count + 1
     where id = v_inv.id;

  when 'cancel' then
    if v_inv.status not in ('pending', 'accepted') then
      raise exception 'invitation_closed' using errcode = 'P0001';
    end if;
    update public.plan_invitations
       set status = 'cancelled', responded_by = v_uid, responded_at = now(),
           response_note = nullif(trim(p_note), '')
     where id = v_inv.id;
    if v_inv.plan_id is not null then
      update public.shared_plans
         set status = case when status = 'planned' then 'want_to_do'::public.plan_status else status end,
             scheduled_invitation_id = null
       where id = v_inv.plan_id and scheduled_invitation_id = v_inv.id;
    end if;

  else
    raise exception 'invalid_action' using errcode = '22023';
  end case;

  return (select i.status from public.plan_invitations i where i.id = v_inv.id);
end;
$$;

revoke all on function public.create_plan_invitation(public.event_kind, text, timestamptz, timestamptz, text, text, text, uuid) from public, anon;
revoke all on function public.respond_to_plan_invitation(uuid, text, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.create_plan_invitation(public.event_kind, text, timestamptz, timestamptz, text, text, text, uuid) to authenticated;
grant execute on function public.respond_to_plan_invitation(uuid, text, timestamptz, timestamptz, text) to authenticated;

revoke all on function private.reminders_before_write() from public;
revoke all on function private.shared_plans_before_write() from public;
