-- =============================================================================
-- BETWEEN US — 0006 Daily experience
-- Connection statuses, weekly catch-ups, in-app notifications, notification
-- preferences (incl. quiet hours) and Web Push subscriptions.
--
-- Notifications store a type plus structured `data`; clients and the push
-- sender render localized (Arabic/English) text from it. Statuses are always
-- set manually — nothing is ever inferred from activity or inactivity.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- connection_status
-- -----------------------------------------------------------------------------

create type public.connection_state as enum (
  'available', 'busy', 'thinking_of_you', 'lets_catch_up', 'need_you');

create table public.connection_status (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  status     public.connection_state not null default 'available',
  message    text check (message is null or char_length(message) <= 140),
  updated_at timestamptz not null default now()
);

create index connection_status_space_idx on public.connection_status (space_id);

create trigger connection_status_set_updated_at
  before update on public.connection_status
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- weekly_catchups — optional, independent answers per person per week
-- -----------------------------------------------------------------------------

create table public.weekly_catchups (
  id              uuid primary key default gen_random_uuid(),
  space_id        uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  week_start      date not null check (extract(dow from week_start) = 0),
  best_part       text check (best_part is null or char_length(best_part) <= 2000),
  stressing       text check (stressing is null or char_length(stressing) <= 2000),
  should_know     text check (should_know is null or char_length(should_know) <= 2000),
  looking_forward text check (looking_forward is null or char_length(looking_forward) <= 2000),
  submitted_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint weekly_catchups_one_per_week unique (space_id, user_id, week_start)
);

comment on column public.weekly_catchups.week_start is 'Sunday that starts the week (local to the space timezone).';
comment on column public.weekly_catchups.submitted_at is 'Drafts (null) stay private; submitted answers are shared with the partner.';

create or replace function private.weekly_catchups_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.submitted_at is not null
     and (tg_op = 'INSERT' or old.submitted_at is null) then
    new.submitted_at := now();
  elsif tg_op = 'UPDATE' and new.submitted_at is not null then
    new.submitted_at := old.submitted_at;
  end if;
  return new;
end;
$$;

create trigger weekly_catchups_before_write
  before insert or update on public.weekly_catchups
  for each row execute function private.weekly_catchups_before_write();

create trigger weekly_catchups_set_updated_at
  before update on public.weekly_catchups
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- notifications & preferences
-- -----------------------------------------------------------------------------

create type public.notification_type as enum (
  'message', 'life_update', 'comment', 'reminder', 'plan_invitation',
  'invitation_response', 'weekly_catchup', 'connection_status', 'member_joined');

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id     uuid references public.profiles (id) on delete set null,
  type         public.notification_type not null,
  entity_id    uuid,
  data         jsonb not null default '{}'::jsonb,
  url          text check (url is null or (url like '/%' and char_length(url) <= 300)),
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);

create index notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);
create index notifications_recipient_unread_idx on public.notifications (recipient_id) where read_at is null;

create table public.notification_preferences (
  user_id             uuid primary key references public.profiles (id) on delete cascade,
  messages            boolean not null default true,
  life_updates        boolean not null default true,
  comments            boolean not null default true,
  reminders           boolean not null default true,
  plan_invitations    boolean not null default true,
  weekly_catchups     boolean not null default true,
  connection_status   boolean not null default true,
  push_enabled        boolean not null default true,
  quiet_hours_enabled boolean not null default false,
  quiet_start         time not null default '23:00',
  quiet_end           time not null default '08:00',
  timezone            text not null default 'Asia/Riyadh' check (private.is_valid_timezone(timezone)),
  updated_at          timestamptz not null default now()
);

comment on table public.notification_preferences is 'Per-type toggles control whether a notification is created at all. push_enabled and quiet hours control Web Push delivery only.';

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function private.set_updated_at();

create or replace function private.create_notification_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notification_preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger profiles_create_notification_preferences
  after insert on public.profiles
  for each row execute function private.create_notification_preferences();

insert into public.notification_preferences (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- push_subscriptions (Web Push)
-- -----------------------------------------------------------------------------

create table public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  endpoint        text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh          text not null check (char_length(p256dh) <= 200),
  auth            text not null check (char_length(auth) <= 100),
  user_agent      text check (user_agent is null or char_length(user_agent) <= 300),
  created_at      timestamptz not null default now(),
  last_success_at timestamptz,
  failure_count   integer not null default 0
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- -----------------------------------------------------------------------------
-- Notification fan-out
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

create or replace function private.notify_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(
    new.space_id, private.other_member(new.space_id, new.sender_id), new.sender_id,
    'message', new.id,
    jsonb_build_object('kind', new.kind, 'preview', left(new.body, 140)),
    '/messages');
  return null;
end;
$$;

create trigger messages_notify
  after insert on public.messages
  for each row execute function private.notify_on_message();

create or replace function private.notify_on_life_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(
    new.space_id, private.other_member(new.space_id, new.author_id), new.author_id,
    'life_update', new.id,
    jsonb_build_object('kind', new.kind, 'mood', new.mood, 'preview', left(new.body, 140)),
    '/updates/' || new.id);
  return null;
end;
$$;

create trigger life_updates_notify
  after insert on public.life_updates
  for each row execute function private.notify_on_life_update();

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
    jsonb_build_object('preview', left(new.body, 140)),
    '/updates/' || new.update_id);
  return null;
end;
$$;

create trigger update_comments_notify
  after insert on public.update_comments
  for each row execute function private.notify_on_comment();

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
    perform private.notify(new.space_id, private.other_member(new.space_id, new.proposed_by),
                           new.proposed_by, 'plan_invitation', new.id,
                           v_data || jsonb_build_object('event', 'invited'), v_url);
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

create trigger plan_invitations_notify
  after insert or update on public.plan_invitations
  for each row execute function private.notify_on_invitation();

create or replace function private.notify_on_reminder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.notify then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.created_by), new.created_by,
      'reminder', new.id,
      jsonb_build_object('event', 'created', 'title', new.title, 'category', new.category,
                         'due_at', new.due_at, 'all_day', new.due_time is null),
      '/reminders');
  end if;
  return null;
end;
$$;

create trigger reminders_notify
  after insert on public.reminders
  for each row execute function private.notify_on_reminder();

create or replace function private.notify_on_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('thinking_of_you', 'lets_catch_up', 'need_you')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.user_id), new.user_id,
      'connection_status', new.user_id,
      jsonb_build_object('status', new.status, 'message', new.message),
      '/');
  end if;
  return null;
end;
$$;

create trigger connection_status_notify
  after insert or update on public.connection_status
  for each row execute function private.notify_on_status();

create or replace function private.notify_on_catchup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.submitted_at is not null and (tg_op = 'INSERT' or old.submitted_at is null) then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.user_id), new.user_id,
      'weekly_catchup', new.id,
      jsonb_build_object('event', 'submitted', 'week_start', new.week_start),
      '/updates/catch-up');
  end if;
  return null;
end;
$$;

create trigger weekly_catchups_notify
  after insert or update on public.weekly_catchups
  for each row execute function private.notify_on_catchup();

create or replace function private.notify_on_member_joined()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'member' then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.user_id), new.user_id,
      'member_joined', new.user_id, '{}'::jsonb, '/');
  end if;
  return null;
end;
$$;

create trigger friendship_members_notify
  after insert on public.friendship_members
  for each row execute function private.notify_on_member_joined();

-- Scheduled: reminders whose notification time has arrived (called by pg_cron).
create or replace function private.enqueue_due_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select * from public.reminders
     where notify and completed_at is null and notified_at is null
       and due_at - make_interval(mins => notify_minutes_before) <= now()
       and due_at > now() - interval '1 day'
     for update skip locked
  loop
    if r.assignee_id is not null then
      perform private.notify(r.space_id, r.assignee_id, null, 'reminder', r.id,
        jsonb_build_object('event', 'due', 'title', r.title, 'category', r.category,
                           'due_at', r.due_at, 'all_day', r.due_time is null), '/reminders');
    else
      perform private.notify(r.space_id, m.user_id, null, 'reminder', r.id,
        jsonb_build_object('event', 'due', 'title', r.title, 'category', r.category,
                           'due_at', r.due_at, 'all_day', r.due_time is null), '/reminders')
         from public.friendship_members m where m.space_id = r.space_id;
    end if;
    update public.reminders set notified_at = now() where id = r.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Scheduled: gentle, optional weekly catch-up prompt (called by pg_cron).
create or replace function private.enqueue_weekly_catchup_prompts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  r record;
begin
  for r in
    select m.space_id, m.user_id,
           ((now() at time zone s.timezone)::date
             - extract(dow from (now() at time zone s.timezone))::integer) as week_start
      from public.friendship_members m
      join public.friendship_spaces s on s.id = m.space_id
     where s.member_count = 2
  loop
    if not exists (
      select 1 from public.weekly_catchups c
       where c.user_id = r.user_id and c.week_start = r.week_start and c.submitted_at is not null
    ) then
      perform private.notify(r.space_id, r.user_id, null, 'weekly_catchup', null,
        jsonb_build_object('event', 'prompt', 'week_start', r.week_start), '/updates/catch-up');
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.connection_status enable row level security;
alter table public.weekly_catchups enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "status: members read"
  on public.connection_status for select to authenticated
  using (private.is_space_member(space_id));
create policy "status: set own"
  on public.connection_status for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "status: update own"
  on public.connection_status for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "catchups: own drafts and shared answers"
  on public.weekly_catchups for select to authenticated
  using (user_id = (select auth.uid())
         or (submitted_at is not null and private.is_space_member(space_id)));
create policy "catchups: write own"
  on public.weekly_catchups for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "catchups: update own"
  on public.weekly_catchups for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "catchups: delete own"
  on public.weekly_catchups for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: recipient reads"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "notifications: recipient marks read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
create policy "notifications: recipient deletes"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

create policy "preferences: owner only"
  on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "preferences: owner updates"
  on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "push: owner reads"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "push: owner deletes"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.connection_status, public.weekly_catchups, public.notifications,
              public.notification_preferences, public.push_subscriptions
  from anon, authenticated;
grant select on public.connection_status to authenticated;
grant insert (user_id, space_id, status, message) on public.connection_status to authenticated;
grant update (status, message) on public.connection_status to authenticated;
grant select, delete on public.weekly_catchups to authenticated;
grant insert (space_id, user_id, week_start, best_part, stressing, should_know, looking_forward, submitted_at)
  on public.weekly_catchups to authenticated;
grant update (best_part, stressing, should_know, looking_forward, submitted_at)
  on public.weekly_catchups to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select on public.notification_preferences to authenticated;
grant update (messages, life_updates, comments, reminders, plan_invitations, weekly_catchups,
              connection_status, push_enabled, quiet_hours_enabled, quiet_start, quiet_end, timezone)
  on public.notification_preferences to authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- -----------------------------------------------------------------------------
-- RPCs
-- -----------------------------------------------------------------------------

create or replace function public.mark_all_notifications_read()
returns integer
language sql
security definer
set search_path = ''
as $$
  with updated as (
    update public.notifications
       set read_at = now()
     where recipient_id = (select auth.uid()) and read_at is null
    returning 1
  )
  select count(*)::integer from updated;
$$;

-- Registers (or re-assigns) a browser's push subscription to the caller.
create or replace function public.register_push_subscription(
  p_endpoint   text,
  p_p256dh     text,
  p_auth       text,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or private.current_space_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
     set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
         user_agent = excluded.user_agent, failure_count = 0
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public, anon;
revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

revoke all on function private.notify(uuid, uuid, uuid, public.notification_type, uuid, jsonb, text) from public;
revoke all on function private.enqueue_due_reminders() from public;
revoke all on function private.enqueue_weekly_catchup_prompts() from public;
revoke all on function private.weekly_catchups_before_write() from public;
revoke all on function private.create_notification_preferences() from public;
revoke all on function private.notify_on_message() from public;
revoke all on function private.notify_on_life_update() from public;
revoke all on function private.notify_on_comment() from public;
revoke all on function private.notify_on_invitation() from public;
revoke all on function private.notify_on_reminder() from public;
revoke all on function private.notify_on_status() from public;
revoke all on function private.notify_on_catchup() from public;
revoke all on function private.notify_on_member_joined() from public;
