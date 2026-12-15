-- =============================================================================
-- BETWEEN US — the planning companion (AI-assisted suggestions)
--
-- The model is called only from the server (Next.js route handlers, with the
-- provider key in a server-only environment variable). The database keeps:
--   companion_usage  a per-person daily allowance, so cost stays bounded
--   space_prompts    what was generated for the two of them for a day / week, so both
--                    friends see the same question, challenge and weekly ideas
-- Requests run with the signed-in member's own session: RLS applies throughout.
-- =============================================================================

create table public.companion_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day     date not null,
  kind    text not null check (kind ~ '^[a-z_]{1,32}$'),
  count   integer not null default 0,
  primary key (user_id, day, kind)
);

alter table public.companion_usage enable row level security;
create policy "companion usage: own" on public.companion_usage for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.companion_usage from anon, authenticated;
grant select on public.companion_usage to authenticated;

/** Takes one use from today's allowance (Riyadh day). False when it is used up. */
create or replace function public.consume_companion_quota(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := private.riyadh_today();
  v_cap int := case p_kind
                 when 'plan' then 12
                 when 'voice_plan' then 8
                 when 'weekly' then 4
                 when 'prompt' then 12
                 when 'transcribe' then 20
                 else 0 end;
  v_count int;
begin
  if v_uid is null or private.current_space_id() is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if v_cap = 0 then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  insert into public.companion_usage (user_id, day, kind, count) values (v_uid, v_day, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = public.companion_usage.count + 1
  where public.companion_usage.count < v_cap
  returning count into v_count;
  return v_count is not null;
end;
$$;

create table public.space_prompts (
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  kind         text not null check (kind in ('question', 'daily_challenge', 'weekly_challenge', 'weekly_ideas')),
  period_start date not null,
  payload      jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 32768),
  created_at   timestamptz not null default now(),
  primary key (space_id, kind, period_start)
);

alter table public.space_prompts enable row level security;
create policy "space prompts: members read" on public.space_prompts for select to authenticated
  using (private.is_space_member(space_id));
revoke all on public.space_prompts from anon, authenticated;
grant select on public.space_prompts to authenticated;

/**
 * Stores what was generated for the current period. The first one wins, so when both
 * friends open the app at once they still share one question. Returns the stored payload.
 * The period is computed here (Riyadh day, or the Sunday that starts the week).
 */
create or replace function public.save_space_prompt(p_kind text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := private.current_space_id();
  v_period date;
  v_out jsonb;
begin
  if v_space is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_period := case when p_kind in ('weekly_challenge', 'weekly_ideas')
                   then private.week_start(private.riyadh_today()) else private.riyadh_today() end;
  insert into public.space_prompts (space_id, kind, period_start, payload)
  values (v_space, p_kind, v_period, p_payload)
  on conflict (space_id, kind, period_start) do nothing;
  select payload into v_out from public.space_prompts
   where space_id = v_space and kind = p_kind and period_start = v_period;
  return v_out;
end;
$$;

-- Moments keep the words of the question they answer (generated prompts have no catalog key).
alter table public.moments
  add column prompt_text text check (prompt_text is null or char_length(prompt_text) between 1 and 500);
alter table public.moments drop constraint moments_prompt;
alter table public.moments
  add constraint moments_prompt check (kind in ('song', 'photo') or prompt_key is not null or prompt_text is not null);
grant insert (prompt_text) on public.moments to authenticated;

-- Where an adventure came from: the library, the companion, or their own idea.
alter table public.adventures
  add column origin text not null default 'library' check (origin in ('library', 'companion', 'own'));
grant insert (origin) on public.adventures to authenticated;

revoke all on function public.consume_companion_quota(text) from public, anon;
grant execute on function public.consume_companion_quota(text) to authenticated;
revoke all on function public.save_space_prompt(text, jsonb) from public, anon;
grant execute on function public.save_space_prompt(text, jsonb) to authenticated;

alter publication supabase_realtime add table public.space_prompts;
