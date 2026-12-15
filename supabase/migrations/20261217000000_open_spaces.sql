-- Migration: open private spaces and single-use invitation links.
--
-- Before: one space per deployment, created only by the configured founder email; invitations
-- were bound to one email address.
-- After:  any signed-in person with a confirmed email who is not already in a space can create
--         their own private two-person space. The creator gets a single-use invitation link
--         (256-bit random token, stored only as a SHA-256 hash, 7-day expiry). Whoever opens it
--         first and joins with a confirmed account becomes the second member; the link is then
--         used up. Email-bound invitations keep working exactly as before.
--
-- Privacy is unchanged: every table is still scoped by private.is_space_member, a person can
-- belong to one space only (friendship_members_one_space_per_user) and a space holds at most two
-- people (member_count CHECK, enforced under a row lock).
--
-- Existing rows are not changed. The founder_email row in private.app_config is left as is; it
-- simply no longer restricts who may create a space.

-- Many spaces may now exist, each private to its two members.
drop index if exists public.friendship_spaces_singleton;
comment on table public.friendship_spaces is 'A private home shared by exactly two friends.';

-- Open invitations have no email.
alter table public.space_invites alter column email drop not null;
comment on column public.space_invites.email is 'Invited address, or null for an open single-use link.';

-- -----------------------------------------------------------------------------
-- Create a space: no founder gate, no single-space rule.
-- -----------------------------------------------------------------------------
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
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  -- Serialise concurrent clicks by the same person.
  perform pg_advisory_xact_lock(hashtextextended('create_space:' || v_uid::text, 0));
  if exists (select 1 from public.friendship_members where user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.friendship_spaces (name, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Between Us'), v_uid)
  returning id into v_space;

  insert into public.friendship_members (space_id, user_id, role)
  values (v_space, v_uid, 'founder');

  return v_space;
end;
$$;

-- -----------------------------------------------------------------------------
-- Invite: email optional. Null / blank email = open single-use link.
-- Creating a new link revokes the previous pending one.
-- -----------------------------------------------------------------------------
create or replace function public.create_space_invite(p_email text default null)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid;
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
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

  perform 1 from public.friendship_spaces s where s.id = v_space and s.member_count < 2 for update;
  if not found then
    raise exception 'space_full' using errcode = 'P0001';
  end if;

  if v_email is not null then
    if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception 'invalid_email' using errcode = '22023';
    end if;
    if exists (select 1 from auth.users u where u.id = v_uid and lower(u.email) = v_email) then
      raise exception 'cannot_invite_self' using errcode = 'P0001';
    end if;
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

-- -----------------------------------------------------------------------------
-- Accept: open links need any confirmed account; email-bound links need the matching one.
-- -----------------------------------------------------------------------------
create or replace function private.accept_invite_for(p_uid uuid, p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.space_invites%rowtype;
  v_email text;
  v_current uuid;
begin
  if p_uid is null then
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

  -- Already in this very space (e.g. the page was reloaded after joining): nothing to do.
  select m.space_id into v_current from public.friendship_members m where m.user_id = p_uid;
  if v_current = v_invite.space_id then
    return v_current;
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'invite_not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    update public.space_invites set status = 'expired' where id = v_invite.id;
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;

  select lower(u.email) into v_email
    from auth.users u
   where u.id = p_uid and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  if v_invite.email is not null and v_email is distinct from v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = '42501';
  end if;

  if v_current is not null then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  -- The member_count CHECK constraint rejects a third member here.
  insert into public.friendship_members (space_id, user_id, role)
  values (v_invite.space_id, p_uid, 'member');

  update public.space_invites
     set status = 'accepted', accepted_by = p_uid, accepted_at = now()
   where id = v_invite.id;

  return v_invite.space_id;
end;
$$;
revoke all on function private.accept_invite_for(uuid, text) from public;

-- Kept for callers of the original foundation signature (it is replaced by accept_invite_for).
create or replace function public.accept_space_invite(p_token text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.accept_invite_for((select auth.uid()), p_token);
$$;

-- -----------------------------------------------------------------------------
-- Previews
-- -----------------------------------------------------------------------------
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
           case when exists (select 1 from public.friendship_members m where m.user_id = v_uid and m.space_id = i.space_id)
                then 'accepted'::public.invite_status
                when i.status = 'pending' and i.expires_at <= now()
                then 'expired'::public.invite_status else i.status end,
           i.expires_at,
           i.email is null
             or exists (select 1 from auth.users u where u.id = v_uid and lower(u.email) = i.email)
      from public.space_invites i
      join public.friendship_spaces s on s.id = i.space_id
      join private.space_invite_tokens t on t.invite_id = i.id
      left join public.profiles p on p.id = i.invited_by
     where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
end;
$$;

-- Service role (accept-invite Edge Function): what a signed-out visitor may see.
create or replace function public.invite_redeem_preview(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'space_name',     s.name,
    'inviter_name',   p.display_name,
    'email',          i.email,
    'open',           i.email is null,
    'status',         case when i.status = 'pending' and i.expires_at <= now()
                           then 'expired' else i.status::text end,
    'expires_at',     i.expires_at,
    'account_exists', i.email is not null
                      and exists (select 1 from auth.users u where lower(u.email) = i.email),
    'space_full',     s.member_count >= 2
  )
  from public.space_invites i
  join private.space_invite_tokens t on t.invite_id = i.id
  join public.friendship_spaces s on s.id = i.space_id
  left join public.profiles p on p.id = i.invited_by
  where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

-- -----------------------------------------------------------------------------
-- Onboarding status: anyone confirmed and not in a space may create one.
-- -----------------------------------------------------------------------------
create or replace function public.get_app_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'space_id',     m.space_id,
    'role',         m.role,
    'member_count', s.member_count,
    'space_name',   s.name,
    'can_found',    m.space_id is null
                    and exists (select 1 from auth.users u
                                 where u.id = (select auth.uid()) and u.email_confirmed_at is not null),
    'partner_id',   case when m.space_id is not null
                         then private.other_member(m.space_id, (select auth.uid())) end
  )
  from (select 1) as one
  left join public.friendship_members m on m.user_id = (select auth.uid())
  left join public.friendship_spaces s on s.id = m.space_id;
$$;

revoke all on function public.create_space(text) from public, anon;
revoke all on function public.create_space_invite(text) from public, anon;
revoke all on function public.get_invite_preview(text) from public, anon;
revoke all on function public.accept_space_invite(text) from public, anon;
revoke all on function public.get_app_status() from public, anon;
revoke all on function public.invite_redeem_preview(text) from public, anon, authenticated;
grant execute on function public.create_space(text) to authenticated;
grant execute on function public.create_space_invite(text) to authenticated;
grant execute on function public.get_invite_preview(text) to authenticated;
grant execute on function public.accept_space_invite(text) to authenticated;
grant execute on function public.get_app_status() to authenticated;
grant execute on function public.invite_redeem_preview(text) to service_role;
