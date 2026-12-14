-- Migration 11: let a signed-in person accept the invitation addressed to their own email.
--
-- Why: accounts can be created outside the invitation link (Supabase Dashboard "Invite user" /
-- "Add user", or the friend signs up before opening the link). Such a person signs in, is not a
-- member, and had no way to find or accept the founder's invitation without the original link.
--
-- Trust model: identical to accept_space_invite(token) for accounts created any other way — the
-- invitation is bound to one email and is accepted only by a signed-in account whose email is
-- CONFIRMED and equal to it. The founder gate (create_space / is_founder_email) is not touched.
-- The two-member limit is still enforced by the member_count CHECK + trigger.

create or replace function public.get_my_pending_invite()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'invite_id',    i.id,
    'space_name',   s.name,
    'inviter_name', p.display_name,
    'expires_at',   i.expires_at
  )
  from auth.users u
  join public.space_invites i on i.email = lower(u.email)
  join public.friendship_spaces s on s.id = i.space_id
  left join public.profiles p on p.id = i.invited_by
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null
    and i.status = 'pending'
    and i.expires_at > now()
    and s.member_count < 2
    and not exists (select 1 from public.friendship_members m where m.user_id = u.id)
  order by i.created_at desc
  limit 1;
$$;

create or replace function public.accept_my_pending_invite(p_invite_id uuid)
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

  select i.* into v_invite from public.space_invites i where i.id = p_invite_id for update;
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;

  select lower(u.email) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  -- Checked before the invite's state, so nobody learns anything about an invitation for someone else.
  if v_email is distinct from v_invite.email then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'invite_not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    update public.space_invites set status = 'expired' where id = v_invite.id;
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendship_members where user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.friendship_members (space_id, user_id, role)
  values (v_invite.space_id, v_uid, 'member');

  update public.space_invites
     set status = 'accepted', accepted_by = v_uid, accepted_at = now()
   where id = v_invite.id;

  return v_invite.space_id;
end;
$$;

revoke all on function public.get_my_pending_invite() from public, anon;
revoke all on function public.accept_my_pending_invite(uuid) from public, anon;
grant execute on function public.get_my_pending_invite() to authenticated;
grant execute on function public.accept_my_pending_invite(uuid) to authenticated;
