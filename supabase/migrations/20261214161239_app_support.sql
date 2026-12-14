-- =============================================================================
-- BETWEEN US — 0009 Application support
--
-- * Founder gate: only the configured founder email may create the (single)
--   space. Security therefore does not depend on the project's public sign-up
--   setting: an account created by anyone else can never found or join a space,
--   and RLS gives it access to nothing.
-- * Onboarding status RPC for routing.
-- * "Since your last visit" activity summary.
-- * Web Push infrastructure. VAPID keys are generated inside the send-push
--   Edge Function on first use and stored here, in the private schema. The
--   dispatch secret is generated inside the database. No secret ever appears in
--   source control or leaves Supabase.
-- =============================================================================

create table private.app_config (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
alter table private.app_config enable row level security;
revoke all on private.app_config from public, anon, authenticated;

comment on table private.app_config is 'Deployment configuration. founder_email: the only address allowed to create the space. vapid_keys: Web Push keys (JSON).';

-- -----------------------------------------------------------------------------
-- Founder gate
-- -----------------------------------------------------------------------------

create or replace function private.is_founder_email(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from private.app_config c
      join auth.users u on lower(u.email) = lower(c.value)
     where c.key = 'founder_email'
       and u.id = p_user_id
       and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_founder_email(uuid) from public;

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
  if not private.is_founder_email(v_uid) then
    raise exception 'not_founder' using errcode = '42501';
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
-- Onboarding status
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
    'space_exists', exists (select 1 from public.friendship_spaces),
    'can_found',    not exists (select 1 from public.friendship_spaces)
                    and private.is_founder_email((select auth.uid())),
    'partner_id',   case when m.space_id is not null
                         then private.other_member(m.space_id, (select auth.uid())) end
  )
  from (select 1) as one
  left join public.friendship_members m on m.user_id = (select auth.uid())
  left join public.friendship_spaces s on s.id = m.space_id;
$$;

revoke all on function public.get_app_status() from public, anon;
grant execute on function public.get_app_status() to authenticated;

-- -----------------------------------------------------------------------------
-- "Since your last visit"
-- -----------------------------------------------------------------------------

create or replace function public.activity_since(p_since timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid := private.current_space_id();
  v_since timestamptz := coalesce(p_since, now() - interval '7 days');
begin
  if v_space is null then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'since', v_since,
    'messages', (select count(*) from public.messages
                  where space_id = v_space and sender_id is distinct from v_uid
                    and deleted_at is null and created_at > v_since),
    'updates', (select count(*) from public.life_updates
                 where space_id = v_space and author_id is distinct from v_uid and created_at > v_since),
    'comments', (select count(*) from public.update_comments
                  where space_id = v_space and author_id is distinct from v_uid and created_at > v_since),
    'reminders', (select count(*) from public.reminders
                   where space_id = v_space and created_by is distinct from v_uid and created_at > v_since),
    'plans', (select count(*) from public.shared_plans
               where space_id = v_space and created_by is distinct from v_uid and created_at > v_since),
    'invitations', (select count(*) from public.plan_invitations
                     where space_id = v_space and updated_at > v_since
                       and coalesce(responded_by, proposed_by) is distinct from v_uid),
    'catchups', (select count(*) from public.weekly_catchups
                  where space_id = v_space and user_id <> v_uid and submitted_at > v_since)
  );
end;
$$;

revoke all on function public.activity_since(timestamptz) from public, anon;
grant execute on function public.activity_since(timestamptz) to authenticated;

-- -----------------------------------------------------------------------------
-- Web Push
-- -----------------------------------------------------------------------------

alter table public.notifications add column push_claimed_at timestamptz;

-- Shared secret for pg_net -> send-push, generated inside the database.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'between_us_push_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'between_us_push_secret',
      'BETWEEN US: authenticates pg_net push dispatch to the send-push Edge Function');
  end if;
end $$;

-- Service-role only helpers used by the send-push Edge Function.
create or replace function public.push_verify_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_secret, '') <> ''
     and exists (select 1 from vault.decrypted_secrets
                  where name = 'between_us_push_secret' and decrypted_secret = p_secret);
$$;

-- Stores keys generated by the Edge Function the first time; afterwards always
-- returns the stored keys (concurrency-safe).
create or replace function public.push_vapid_keys(p_candidate jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_candidate is not null then
    insert into private.app_config (key, value) values ('vapid_keys', p_candidate::text)
    on conflict (key) do nothing;
  end if;
  return (select value::jsonb from private.app_config where key = 'vapid_keys');
end;
$$;

-- Claims a notification for push delivery exactly once and returns everything
-- the sender needs (recipient preferences and subscriptions).
create or replace function public.push_claim(p_notification_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n public.notifications%rowtype;
begin
  update public.notifications
     set push_claimed_at = now()
   where id = p_notification_id
     and push_claimed_at is null
     and created_at > now() - interval '15 minutes'
  returning * into v_n;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_n.id,
    'type', v_n.type,
    'data', v_n.data,
    'url', v_n.url,
    'created_at', v_n.created_at,
    'actor_name', (select p.display_name from public.profiles p where p.id = v_n.actor_id),
    'locale', (select p.locale from public.profiles p where p.id = v_n.recipient_id),
    'preferences', (select to_jsonb(np) - 'user_id' - 'updated_at'
                      from public.notification_preferences np where np.user_id = v_n.recipient_id),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint,
                                          'p256dh', s.p256dh, 'auth', s.auth))
        from public.push_subscriptions s where s.user_id = v_n.recipient_id), '[]'::jsonb)
  );
end;
$$;

create or replace function public.push_record_result(p_subscription_id uuid, p_ok boolean, p_gone boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_gone then
    delete from public.push_subscriptions where id = p_subscription_id;
  elsif p_ok then
    update public.push_subscriptions
       set last_success_at = now(), failure_count = 0
     where id = p_subscription_id;
  else
    update public.push_subscriptions
       set failure_count = failure_count + 1
     where id = p_subscription_id;
    delete from public.push_subscriptions
     where id = p_subscription_id and failure_count >= 5;
  end if;
end;
$$;

-- Public half of the VAPID key pair, for browsers subscribing to push.
create or replace function public.get_push_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select (value::jsonb ->> 'applicationServerKey')
    from private.app_config
   where key = 'vapid_keys' and private.current_space_id() is not null;
$$;

revoke all on function public.push_verify_secret(text) from public, anon, authenticated;
revoke all on function public.push_vapid_keys(jsonb) from public, anon, authenticated;
revoke all on function public.push_claim(uuid) from public, anon, authenticated;
revoke all on function public.push_record_result(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.push_verify_secret(text) to service_role;
grant execute on function public.push_vapid_keys(jsonb) to service_role;
grant execute on function public.push_claim(uuid) to service_role;
grant execute on function public.push_record_result(uuid, boolean, boolean) to service_role;

revoke all on function public.get_push_public_key() from public, anon;
grant execute on function public.get_push_public_key() to authenticated;

-- -----------------------------------------------------------------------------
-- Friend onboarding without public sign-up
--
-- The founder shares /invite/<token> privately. The invited friend opens it and
-- chooses a password; the accept-invite Edge Function (service role) then
-- creates an account for the invited address only and joins it to the space.
-- Possession of the single-use, 7-day, 256-bit token is the proof of identity
-- for this one address. Accounts created any other way still need a confirmed
-- matching email (accept_space_invite).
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
  if v_email is distinct from v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = '42501';
  end if;

  if exists (select 1 from public.friendship_members where user_id = p_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.friendship_members (space_id, user_id, role)
  values (v_invite.space_id, p_uid, 'member');

  update public.space_invites
     set status = 'accepted', accepted_by = p_uid, accepted_at = now()
   where id = v_invite.id;

  return v_invite.space_id;
end;
$$;
revoke all on function private.accept_invite_for(uuid, text) from public;

create or replace function public.accept_space_invite(p_token text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.accept_invite_for((select auth.uid()), p_token);
$$;

-- Service role: what the invite page shows before the friend has an account.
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
    'status',         case when i.status = 'pending' and i.expires_at <= now()
                           then 'expired' else i.status::text end,
    'expires_at',     i.expires_at,
    'account_exists', exists (select 1 from auth.users u where lower(u.email) = i.email),
    'space_full',     s.member_count >= 2
  )
  from public.space_invites i
  join private.space_invite_tokens t on t.invite_id = i.id
  join public.friendship_spaces s on s.id = i.space_id
  left join public.profiles p on p.id = i.invited_by
  where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

-- Service role: join a freshly created account to the space.
create or replace function public.invite_accept_for_user(p_token text, p_user_id uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.accept_invite_for(p_user_id, p_token);
$$;

revoke all on function public.invite_redeem_preview(text) from public, anon, authenticated;
revoke all on function public.invite_accept_for_user(text, uuid) from public, anon, authenticated;
grant execute on function public.invite_redeem_preview(text) to service_role;
grant execute on function public.invite_accept_for_user(text, uuid) to service_role;
