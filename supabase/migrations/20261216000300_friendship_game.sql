-- =============================================================================
-- BETWEEN US — Friendship streak & points
--
-- Everything is decided on the server: points come from database triggers on the
-- real activity rows (a voice message, a daily answer, a life update, a challenge,
-- a completed plan, a voice memory). Clients cannot write to the ledger at all.
--
--   point_rules     configurable points, daily caps, and what counts for the streak
--   point_events    ledger; unique (user, action, source) so nothing is rewarded twice
--   activity_days   who did something meaningful on which Riyadh day
--   streak_freezes  gentle protection: up to 2 missed days a month are bridged automatically
--
-- A shared streak day is a Riyadh calendar day on which BOTH friends did something
-- that counts. Today never breaks a streak while it is still today.
-- =============================================================================

create table public.point_rules (
  action            text primary key check (action ~ '^[a-z_]{1,40}$'),
  points            smallint not null check (points between 0 and 100),
  daily_cap         smallint not null check (daily_cap between 1 and 20),
  counts_for_streak boolean not null default true,
  enabled           boolean not null default true,
  sort              smallint not null default 0
);

insert into public.point_rules (action, points, daily_cap, counts_for_streak, sort) values
  ('voice_message',    10, 3, true,  1),
  ('voice_update',     10, 2, true,  2),
  ('daily_answer',      5, 1, true,  3),
  ('challenge',        10, 1, true,  4),
  ('weekly_challenge', 20, 1, true,  5),
  ('plan_completed',   15, 2, true,  6),
  ('voice_memory',     10, 2, true,  7),
  ('life_update',       5, 2, true,  8),
  ('voice_note',        5, 2, true,  9),
  ('surprise',          5, 2, true, 10),
  ('little_moment',     2, 2, false, 11);

create table public.point_events (
  id         bigint generated always as identity primary key,
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  action     text not null references public.point_rules (action),
  source_id  uuid not null,
  points     smallint not null check (points >= 0),
  day        date not null,
  week_start date not null,
  created_at timestamptz not null default now(),
  constraint point_events_once unique (user_id, action, source_id)
);

create index point_events_space_week_idx on public.point_events (space_id, week_start, user_id);
create index point_events_user_day_idx on public.point_events (user_id, day, action);

create table public.activity_days (
  space_id uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  day      date not null,
  primary key (space_id, day, user_id)
);

create table public.streak_freezes (
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (space_id, day)
);

create or replace function private.riyadh_day(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$ select (p_at at time zone 'Asia/Riyadh')::date; $$;

-- A day is "kept" if both friends showed up, or a freeze covered it.
create or replace function private.shared_days(p_space uuid)
returns table (day date, frozen boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.day, false from public.activity_days a
   where a.space_id = p_space
   group by a.day having count(distinct a.user_id) >= 2
  union
  select f.day, true from public.streak_freezes f where f.space_id = p_space;
$$;

/**
 * The streak as of p_today (a Riyadh date).
 *   current  — shared days in the run that ends today or yesterday (frozen days keep the run, add nothing)
 *   longest  — the best such run ever
 *   state    — 'active' (kept today), 'waiting' (kept yesterday, today still open),
 *              'new' (no run to continue)
 */
create or replace function private.streak_stats(p_space uuid, p_today date)
returns table (current_streak int, longest_streak int, state text, last_kept date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_day date;
  v_count int := 0;
  v_frozen boolean;
  v_last date;
begin
  select max(s.day) into v_last from private.shared_days(p_space) s where s.day <= p_today;

  if v_last is null or v_last < p_today - 1 then
    state := 'new';
    current_streak := 0;
  else
    state := case when v_last = p_today then 'active' else 'waiting' end;
    v_day := v_last;
    loop
      select s.frozen into v_frozen from private.shared_days(p_space) s where s.day = v_day
       order by s.frozen limit 1;
      exit when not found;
      if not v_frozen then v_count := v_count + 1; end if;
      v_day := v_day - 1;
    end loop;
    current_streak := v_count;
  end if;

  select coalesce(max(run), 0) into longest_streak from (
    select count(*) filter (where not g.frozen) as run
      from (
        select s.day, bool_and(s.frozen) as frozen,
               s.day - (row_number() over (order by s.day))::int as grp
          from private.shared_days(p_space) s
         where s.day <= p_today
         group by s.day
      ) g
     group by g.grp
  ) runs;
  longest_streak := greatest(longest_streak, current_streak);
  last_kept := v_last;
  return next;
end;
$$;

create or replace function private.freezes_left(p_space uuid, p_today date)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, 2 - count(*))::int from public.streak_freezes f
   where f.space_id = p_space and date_trunc('month', f.day) = date_trunc('month', p_today::timestamp);
$$;

/**
 * Records one meaningful action. Idempotent per (user, action, source): replaying the
 * same message, answer or plan never pays twice. Past the daily cap the action still
 * counts as showing up, it just earns no more points that day.
 */
create or replace function private.award(
  p_space  uuid,
  p_user   uuid,
  p_action text,
  p_source uuid,
  p_at     timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule public.point_rules%rowtype;
  v_day date := private.riyadh_day(p_at);
  v_today_count int;
  v_points int;
  v_new_day boolean;
  v_shared_now boolean;
  v_gap int;
  v_prev date;
  v_stats record;
begin
  if p_space is null or p_user is null or p_source is null then return; end if;
  if not exists (select 1 from public.friendship_members m where m.space_id = p_space and m.user_id = p_user) then
    return;
  end if;
  select * into v_rule from public.point_rules where action = p_action and enabled;
  if not found then return; end if;

  -- Serialise awards per person so the daily cap cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':award', 0));

  select count(*) into v_today_count from public.point_events e
   where e.user_id = p_user and e.action = p_action and e.day = v_day and e.points > 0;
  v_points := case when v_today_count < v_rule.daily_cap then v_rule.points else 0 end;

  insert into public.point_events (space_id, user_id, action, source_id, points, day, week_start)
  values (p_space, p_user, p_action, p_source, v_points, v_day, private.week_start(v_day))
  on conflict (user_id, action, source_id) do nothing;
  if not found then return; end if;

  if not v_rule.counts_for_streak then return; end if;

  insert into public.activity_days (space_id, user_id, day) values (p_space, p_user, v_day)
  on conflict do nothing;
  v_new_day := found;
  if not v_new_day then return; end if;

  select count(distinct a.user_id) >= 2 into v_shared_now
    from public.activity_days a where a.space_id = p_space and a.day = v_day;
  if not v_shared_now then return; end if;

  -- Today just became a shared day. If one or two days slipped since the last kept day,
  -- a freeze quietly bridges them (at most 2 per month) so a busy day never costs the streak.
  select max(s.day) into v_prev from private.shared_days(p_space) s where s.day < v_day;
  if v_prev is not null then
    v_gap := v_day - v_prev - 1;
    if v_gap between 1 and private.freezes_left(p_space, v_day) then
      insert into public.streak_freezes (space_id, day)
      select p_space, g::date from generate_series(v_prev + 1, v_day - 1, interval '1 day') g
      on conflict do nothing;
    end if;
  end if;

  select * into v_stats from private.streak_stats(p_space, v_day);
  if v_stats.current_streak in (3, 7, 14, 30, 50, 100, 200, 365) then
    perform private.notify(p_space, m.user_id, null, 'celebration', p_space,
      jsonb_build_object('event', 'streak', 'days', v_stats.current_streak), '/world/game')
      from public.friendship_members m where m.space_id = p_space;
  end if;
end;
$$;

-- Triggers on real activity ----------------------------------------------------

-- Rewards must never block the real action: if awarding fails unexpectedly, the message,
-- update or plan is still saved and the failure is logged as a warning.
create or replace function private.try_award(p_space uuid, p_user uuid, p_action text, p_source uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.award(p_space, p_user, p_action, p_source);
exception when others then
  raise warning 'between-us: award % skipped (%)', p_action, sqlstate;
end;
$$;
revoke all on function private.try_award(uuid, uuid, text, uuid) from public, anon, authenticated;

create or replace function private.award_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'voice' and coalesce(new.attachment_duration_ms, 0) >= 2000 then
    perform private.try_award(new.space_id, new.sender_id, 'voice_message', new.id);
  end if;
  return null;
end;
$$;

create trigger messages_award after insert on public.messages
  for each row execute function private.award_on_message();

create or replace function private.award_on_life_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.try_award(new.space_id, new.author_id, 'life_update', new.id);
  return null;
end;
$$;

create trigger life_updates_award after insert on public.life_updates
  for each row execute function private.award_on_life_update();

create or replace function private.award_on_attachment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  if new.kind = 'audio' and coalesce(new.duration_ms, 0) >= 2000 then
    select u.author_id into v_author from public.life_updates u where u.id = new.update_id;
    -- One reward per update, however many clips it holds.
    perform private.try_award(new.space_id, v_author, 'voice_update', new.update_id);
  end if;
  return null;
end;
$$;

create trigger update_attachments_award after insert on public.update_attachments
  for each row execute function private.award_on_attachment();

create or replace function private.award_on_moment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.try_award(new.space_id, new.author_id,
    case new.kind
      when 'answer' then 'daily_answer'
      when 'daily_challenge' then 'challenge'
      when 'weekly_challenge' then 'weekly_challenge'
      when 'surprise' then 'surprise'
      else 'little_moment'
    end, new.id);
  return null;
end;
$$;

create trigger moments_award after insert on public.moments
  for each row execute function private.award_on_moment();

create or replace function private.award_on_memory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.voice_clip_id is not null then
    perform private.try_award(new.space_id, new.author_id, 'voice_memory', new.id);
  end if;
  return null;
end;
$$;

create trigger memories_award after insert on public.memories
  for each row execute function private.award_on_memory();

create or replace function private.award_on_voice_note()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.voice_clip_id is not null then
    perform private.try_award(new.space_id, new.author_id, 'voice_note', new.id);
  end if;
  return null;
end;
$$;

create trigger update_comments_award after insert on public.update_comments
  for each row execute function private.award_on_voice_note();
create trigger adventure_notes_award after insert on public.adventure_notes
  for each row execute function private.award_on_voice_note();

-- A completed plan is shared: both friends earn it, once.
create or replace function private.award_on_adventure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform private.try_award(new.space_id, m.user_id, 'plan_completed', new.id)
       from public.friendship_members m where m.space_id = new.space_id;
  end if;
  return null;
end;
$$;

create trigger adventures_award after update of status on public.adventures
  for each row execute function private.award_on_adventure();

-- -----------------------------------------------------------------------------
-- Everything the game screen needs, in one call.
-- -----------------------------------------------------------------------------

create or replace function public.get_game_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_space   uuid := private.current_space_id();
  v_partner uuid;
  v_today   date := private.riyadh_today();
  v_week    date := private.week_start(private.riyadh_today());
  v_stats   record;
  v_result  jsonb;
begin
  if v_space is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_partner := private.other_member(v_space, v_uid);
  select * into v_stats from private.streak_stats(v_space, v_today);

  select jsonb_build_object(
    'today', v_today,
    'week_start', v_week,
    'streak', jsonb_build_object(
      'current', v_stats.current_streak,
      'longest', v_stats.longest_streak,
      'state', v_stats.state,
      'last_kept', v_stats.last_kept,
      'me_today', exists (select 1 from public.activity_days a where a.space_id = v_space and a.user_id = v_uid and a.day = v_today),
      'partner_today', exists (select 1 from public.activity_days a where a.space_id = v_space and a.user_id = v_partner and a.day = v_today),
      'freezes_left', private.freezes_left(v_space, v_today),
      'freezes_per_month', 2,
      'milestones', jsonb_build_array(3, 7, 14, 30, 50, 100, 200, 365)
    ),
    'calendar', (
      select jsonb_agg(jsonb_build_object(
               'day', d.day,
               'me', exists (select 1 from public.activity_days a where a.space_id = v_space and a.user_id = v_uid and a.day = d.day),
               'partner', exists (select 1 from public.activity_days a where a.space_id = v_space and a.user_id = v_partner and a.day = d.day),
               'frozen', exists (select 1 from public.streak_freezes f where f.space_id = v_space and f.day = d.day))
             order by d.day)
        from (select (v_today - g)::date as day from generate_series(0, 41) g) d
    ),
    'week', (
      select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'points', coalesce(p.points, 0), 'actions', coalesce(p.actions, 0))), '[]')
        from public.friendship_members m
        left join (
          select e.user_id, sum(e.points)::int as points, count(*)::int as actions
            from public.point_events e where e.space_id = v_space and e.week_start = v_week
           group by e.user_id
        ) p on p.user_id = m.user_id
       where m.space_id = v_space
    ),
    'today_actions', (
      select coalesce(jsonb_object_agg(x.action, x.n), '{}')
        from (select e.action, count(*) filter (where e.points > 0)::int as n
                from public.point_events e where e.user_id = v_uid and e.day = v_today group by e.action) x
    ),
    'history', (
      select coalesce(jsonb_agg(w order by (w ->> 'week_start') desc), '[]') from (
        select jsonb_build_object(
                 'week_start', wk.week_start,
                 'scores', jsonb_agg(jsonb_build_object('user_id', wk.user_id, 'points', wk.points)),
                 'winners', coalesce(jsonb_agg(wk.user_id) filter (where wk.points = wk.top and wk.top > 0), '[]')) as w
          from (
            select e.week_start, e.user_id, sum(e.points)::int as points,
                   max(sum(e.points)::int) over (partition by e.week_start) as top
              from public.point_events e
             where e.space_id = v_space and e.week_start < v_week and e.week_start >= v_week - 7 * 12
             group by e.week_start, e.user_id
          ) wk
         group by wk.week_start
      ) h
    ),
    'totals', (
      select coalesce(jsonb_object_agg(t.user_id, t.points), '{}')
        from (select e.user_id, sum(e.points)::int as points from public.point_events e
               where e.space_id = v_space group by e.user_id) t
    ),
    'achievements', (
      select coalesce(jsonb_agg(jsonb_build_object('key', a.key, 'user_id', a.user_id)), '[]') from (
        select 'first_voice' as key, e.user_id from public.point_events e
         where e.space_id = v_space and e.action in ('voice_message', 'voice_update', 'voice_memory', 'voice_note')
         group by e.user_id
        union all
        select 'voice_25', e.user_id from public.point_events e
         where e.space_id = v_space and e.action in ('voice_message', 'voice_update', 'voice_memory', 'voice_note')
         group by e.user_id having count(*) >= 25
        union all
        select 'curious_7', e.user_id from public.point_events e
         where e.space_id = v_space and e.action = 'daily_answer' group by e.user_id having count(*) >= 7
        union all
        select 'challenger_10', e.user_id from public.point_events e
         where e.space_id = v_space and e.action in ('challenge', 'weekly_challenge') group by e.user_id having count(*) >= 10
        union all
        select 'adventurer', e.user_id from public.point_events e
         where e.space_id = v_space and e.action = 'plan_completed' group by e.user_id
        union all
        select 'letter_writer', l.author_id from public.letters l where l.space_id = v_space group by l.author_id
        union all
        select 'weekly_winner', wk.user_id from (
          select e.week_start, e.user_id, sum(e.points) as points,
                 max(sum(e.points)) over (partition by e.week_start) as top
            from public.point_events e where e.space_id = v_space and e.week_start < v_week
           group by e.week_start, e.user_id
        ) wk where wk.points = wk.top and wk.top > 0 group by wk.user_id
        union all
        select 'streak_' || ms, null::uuid from unnest(array[7, 30, 100]) ms where v_stats.longest_streak >= ms
      ) a
    ),
    'rules', (
      select jsonb_agg(jsonb_build_object('action', r.action, 'points', r.points, 'daily_cap', r.daily_cap,
                                          'counts_for_streak', r.counts_for_streak) order by r.sort)
        from public.point_rules r where r.enabled
    )
  ) into v_result;
  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Access: read-only for the two members, no client writes anywhere.
-- -----------------------------------------------------------------------------

alter table public.point_rules enable row level security;
alter table public.point_events enable row level security;
alter table public.activity_days enable row level security;
alter table public.streak_freezes enable row level security;

create policy "point rules: everyone signed in reads" on public.point_rules for select to authenticated using (true);
create policy "point events: members read" on public.point_events for select to authenticated
  using (private.is_space_member(space_id));
create policy "activity days: members read" on public.activity_days for select to authenticated
  using (private.is_space_member(space_id));
create policy "streak freezes: members read" on public.streak_freezes for select to authenticated
  using (private.is_space_member(space_id));

revoke all on public.point_rules, public.point_events, public.activity_days, public.streak_freezes from anon, authenticated;
grant select on public.point_rules, public.point_events, public.activity_days, public.streak_freezes to authenticated;

revoke all on function public.get_game_state() from public, anon;
grant execute on function public.get_game_state() to authenticated;

revoke all on function private.award(uuid, uuid, text, uuid, timestamptz) from public;
revoke all on function private.shared_days(uuid) from public;
revoke all on function private.streak_stats(uuid, date) from public;
revoke all on function private.freezes_left(uuid, date) from public;
revoke all on function private.award_on_message() from public;
revoke all on function private.award_on_life_update() from public;
revoke all on function private.award_on_attachment() from public;
revoke all on function private.award_on_moment() from public;
revoke all on function private.award_on_memory() from public;
revoke all on function private.award_on_voice_note() from public;
revoke all on function private.award_on_adventure() from public;

alter publication supabase_realtime add table public.point_events, public.activity_days;
