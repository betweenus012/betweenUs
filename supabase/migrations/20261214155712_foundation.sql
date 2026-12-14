-- =============================================================================
-- BETWEEN US — 0001 Foundation
-- Profiles, the single friendship space, its two members and private invites.
--
-- Security model
--   * Every private table has RLS enabled; the `anon` role gets no privileges.
--   * Membership checks go through SECURITY DEFINER helpers in the `private`
--     schema, which is not exposed through the Data API.
--   * Membership rows are only ever written by SECURITY DEFINER functions, and
--     the two-member limit is enforced by a counter column guarded by a CHECK
--     constraint, which serialises concurrent joins at the row level.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.is_valid_timezone(p_tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_tz is not null
     and exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz);
$$;

-- Safely turn a storage path segment into a uuid (null when malformed).
create or replace function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.member_role as enum ('founder', 'member');
create type public.invite_status as enum ('pending', 'accepted', 'revoked', 'expired');

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default ''
               check (char_length(display_name) <= 60),
  avatar_path  text check (avatar_path is null or char_length(avatar_path) <= 512),
  timezone     text not null default 'Asia/Riyadh'
               check (private.is_valid_timezone(timezone)),
  locale       text not null default 'en' check (locale in ('en', 'ar')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. Visible to the user and their friendship-space partner.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create a profile automatically for every new auth user.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(v_name, ''), 60))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- friendship_spaces — exactly one per deployment
-- -----------------------------------------------------------------------------

create table public.friendship_spaces (
  id           uuid primary key default gen_random_uuid(),
  name         text not null default 'Between Us'
               check (char_length(trim(name)) between 1 and 80),
  timezone     text not null default 'Asia/Riyadh'
               check (private.is_valid_timezone(timezone)),
  member_count smallint not null default 0
               check (member_count between 0 and 2),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.friendship_spaces is 'The private home shared by exactly two friends. One space per deployment.';
comment on column public.friendship_spaces.member_count is 'Maintained by trigger. The CHECK constraint is the transaction-safe two-member guard.';

-- BETWEEN US is built for one friendship: allow a single space per deployment.
create unique index friendship_spaces_singleton on public.friendship_spaces ((true));

create trigger friendship_spaces_set_updated_at
  before update on public.friendship_spaces
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- friendship_members
-- -----------------------------------------------------------------------------

create table public.friendship_members (
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.member_role not null default 'member',
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz,
  primary key (space_id, user_id),
  constraint friendship_members_one_space_per_user unique (user_id)
);

create index friendship_members_user_idx on public.friendship_members (user_id);

-- Two-member limit. Incrementing the counter takes a row lock on the space, so
-- concurrent joins are serialised; the third join violates the CHECK
-- constraint (READ COMMITTED) or fails with a serialisation error (stricter
-- isolation levels). Either way the transaction aborts.
create or replace function private.friendship_members_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.friendship_spaces
       set member_count = member_count + 1
     where id = new.space_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.friendship_spaces
       set member_count = greatest(member_count - 1, 0)
     where id = old.space_id;
    return old;
  end if;
  return null;
end;
$$;

create trigger friendship_members_count_ins
  after insert on public.friendship_members
  for each row execute function private.friendship_members_count();

create trigger friendship_members_count_del
  after delete on public.friendship_members
  for each row execute function private.friendship_members_count();

-- Membership identity is immutable.
create or replace function private.friendship_members_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.space_id is distinct from old.space_id
     or new.user_id is distinct from old.user_id
     or new.joined_at is distinct from old.joined_at then
    raise exception 'membership_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger friendship_members_guard_update
  before update on public.friendship_members
  for each row execute function private.friendship_members_guard_update();

-- -----------------------------------------------------------------------------
-- Membership helpers (used by RLS policies everywhere)
-- -----------------------------------------------------------------------------

create or replace function private.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.friendship_members m
     where m.space_id = p_space_id
       and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.current_space_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.space_id
    from public.friendship_members m
   where m.user_id = (select auth.uid());
$$;

create or replace function private.shares_space_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.friendship_members a
      join public.friendship_members b on b.space_id = a.space_id
     where a.user_id = (select auth.uid())
       and b.user_id = p_user_id
  );
$$;

-- The other member of a space, relative to p_user_id (null when alone).
create or replace function private.other_member(p_space_id uuid, p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
    from public.friendship_members m
   where m.space_id = p_space_id
     and m.user_id <> p_user_id
   limit 1;
$$;

revoke all on function private.is_space_member(uuid) from public;
revoke all on function private.current_space_id() from public;
revoke all on function private.shares_space_with(uuid) from public;
revoke all on function private.other_member(uuid, uuid) from public;
revoke all on function private.try_uuid(text) from public;
revoke all on function private.is_valid_timezone(text) from public;
grant execute on function private.is_space_member(uuid) to authenticated, service_role;
grant execute on function private.current_space_id() to authenticated, service_role;
grant execute on function private.shares_space_with(uuid) to authenticated, service_role;
grant execute on function private.other_member(uuid, uuid) to service_role;
grant execute on function private.try_uuid(text) to authenticated, service_role;
grant execute on function private.is_valid_timezone(text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- space_invites — private, email-bound, single-use invitations
-- -----------------------------------------------------------------------------

create table public.space_invites (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.friendship_spaces (id) on delete cascade,
  email       text not null
              check (email = lower(email)
                     and char_length(email) <= 254
                     and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  invited_by  uuid references public.profiles (id) on delete set null,
  status      public.invite_status not null default 'pending',
  expires_at  timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);

-- Token hashes live outside the API-exposed schema. The raw token is returned
-- once to the inviter and never stored.
create table private.space_invite_tokens (
  invite_id  uuid primary key references public.space_invites (id) on delete cascade,
  token_hash text not null unique
);
alter table private.space_invite_tokens enable row level security; -- defence in depth: no policies, no grants
revoke all on private.space_invite_tokens from public, anon, authenticated;

create unique index space_invites_one_pending_per_space
  on public.space_invites (space_id) where status = 'pending';

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.friendship_spaces enable row level security;
alter table public.friendship_members enable row level security;
alter table public.space_invites enable row level security;

create policy "profiles: read self and partner"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_space_with(id));

create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "spaces: members read"
  on public.friendship_spaces for select to authenticated
  using (private.is_space_member(id));

create policy "spaces: members rename"
  on public.friendship_spaces for update to authenticated
  using (private.is_space_member(id))
  with check (private.is_space_member(id));

create policy "members: members read"
  on public.friendship_members for select to authenticated
  using (private.is_space_member(space_id));

create policy "invites: members read"
  on public.space_invites for select to authenticated
  using (private.is_space_member(space_id));

-- Privileges: no anon access; column-scoped updates only.
revoke all on public.profiles, public.friendship_spaces, public.friendship_members, public.space_invites
  from anon, authenticated;
grant select on public.profiles, public.friendship_spaces, public.friendship_members to authenticated;
grant update (display_name, avatar_path, timezone, locale) on public.profiles to authenticated;
grant update (name, timezone) on public.friendship_spaces to authenticated;
grant select on public.space_invites to authenticated;

-- -----------------------------------------------------------------------------
-- RPCs (validated server-side mutations)
-- -----------------------------------------------------------------------------

-- Create the (single) space and become its founder.
create or replace function public.create_space(p_name text default 'Between Us')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if exists (select 1 from public.friendship_members where user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  if exists (select 1 from public.friendship_spaces) then
    raise exception 'space_exists' using errcode = 'P0001';
  end if;

  insert into public.friendship_spaces (name, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Between Us'), v_uid)
  returning id into v_space;

  insert into public.friendship_members (space_id, user_id, role)
  values (v_space, v_uid, 'founder');

  return v_space;
end;
$$;

-- Invite the second member. Returns the raw token exactly once.
create or replace function public.create_space_invite(p_email text)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid;
  v_email text := lower(trim(p_email));
  v_token text;
  v_id uuid;
  v_expires timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select m.space_id into v_space from public.friendship_members m where m.user_id = v_uid;
  if v_space is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  -- Lock the space so the member count cannot change underneath us.
  perform 1 from public.friendship_spaces s where s.id = v_space and s.member_count < 2 for update;
  if not found then
    raise exception 'space_full' using errcode = 'P0001';
  end if;

  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u where u.id = v_uid and lower(u.email) = v_email) then
    raise exception 'cannot_invite_self' using errcode = 'P0001';
  end if;

  update public.space_invites i
     set status = 'revoked'
   where i.space_id = v_space and i.status = 'pending';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.space_invites (space_id, email, invited_by)
  values (v_space, v_email, v_uid)
  returning id, space_invites.expires_at into v_id, v_expires;

  insert into private.space_invite_tokens (invite_id, token_hash)
  values (v_id, encode(extensions.digest(v_token, 'sha256'), 'hex'));

  return query select v_id, v_token, v_expires;
end;
$$;

create or replace function public.revoke_space_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.space_invites i
     set status = 'revoked'
   where i.id = p_invite_id
     and i.status = 'pending'
     and private.is_space_member(i.space_id);
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- What an invited (signed-in) person may learn before accepting.
create or replace function public.get_invite_preview(p_token text)
returns table (
  space_name    text,
  inviter_name  text,
  status        public.invite_status,
  expires_at    timestamptz,
  email_matches boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return query
    select s.name,
           p.display_name,
           case when i.status = 'pending' and i.expires_at <= now()
                then 'expired'::public.invite_status else i.status end,
           i.expires_at,
           exists (select 1 from auth.users u where u.id = v_uid and lower(u.email) = i.email)
      from public.space_invites i
      join public.friendship_spaces s on s.id = i.space_id
      join private.space_invite_tokens t on t.invite_id = i.id
      left join public.profiles p on p.id = i.invited_by
     where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
end;
$$;

-- Join the space. Bound to the invited email address; single use.
create or replace function public.accept_space_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.space_invites%rowtype;
  v_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select i.* into v_invite
    from public.space_invites i
    join private.space_invite_tokens t on t.invite_id = i.id
   where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
   for update of i;

  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'invite_not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    update public.space_invites set status = 'expired' where id = v_invite.id;
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;

  -- The address must be verified (clicked invite link / entered a code), so a
  -- leaked token alone is useless.
  select lower(u.email) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is distinct from v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = '42501';
  end if;

  if exists (select 1 from public.friendship_members where user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  -- The member_count CHECK constraint rejects a third member here.
  insert into public.friendship_members (space_id, user_id, role)
  values (v_invite.space_id, v_uid, 'member');

  update public.space_invites
     set status = 'accepted', accepted_by = v_uid, accepted_at = now()
   where id = v_invite.id;

  return v_invite.space_id;
end;
$$;

-- "Since your last visit": returns the previous visit time and records now.
create or replace function public.mark_visit()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev timestamptz;
begin
  select m.last_seen_at into v_prev
    from public.friendship_members m
   where m.user_id = (select auth.uid())
   for update;
  update public.friendship_members
     set last_seen_at = now()
   where user_id = (select auth.uid());
  return v_prev;
end;
$$;

revoke all on function public.create_space(text) from public, anon;
revoke all on function public.create_space_invite(text) from public, anon;
revoke all on function public.revoke_space_invite(uuid) from public, anon;
revoke all on function public.get_invite_preview(text) from public, anon;
revoke all on function public.accept_space_invite(text) from public, anon;
revoke all on function public.mark_visit() from public, anon;
grant execute on function public.create_space(text) to authenticated;
grant execute on function public.create_space_invite(text) to authenticated;
grant execute on function public.revoke_space_invite(uuid) to authenticated;
grant execute on function public.get_invite_preview(text) to authenticated;
grant execute on function public.accept_space_invite(text) to authenticated;
grant execute on function public.mark_visit() to authenticated;

-- Trigger-only functions must not be callable through the API.
revoke all on function private.set_updated_at() from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.friendship_members_count() from public;
revoke all on function private.friendship_members_guard_update() from public;
