-- Migration 11: a signed-in, confirmed account accepts the invitation addressed to its email.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', 'authenticated', 'authenticated', '{"display_name":"Alice"}', now()),
  ('22222222-2222-2222-2222-222222222222', 'Bea@Example.com',   'authenticated', 'authenticated', '{"display_name":"Bea"}', now()),
  ('33333333-3333-3333-3333-333333333333', 'mallory@example.com', 'authenticated', 'authenticated', '{}', now()),
  ('44444444-4444-4444-4444-444444444444', 'cara@example.com',  'authenticated', 'authenticated', '{}', null);
insert into private.app_config (key, value) values ('founder_email', 'alice@example.com')
  on conflict (key) do update set value = excluded.value;

select ok(not has_function_privilege('anon', 'public.get_my_pending_invite()', 'execute'), 'anon cannot look up invitations');
select ok(not has_function_privilege('anon', 'public.accept_my_pending_invite(uuid)', 'execute'), 'anon cannot accept');

set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$select set_config('test.space', public.create_space('Our place')::text, true)$$, 'founder creates the space');
select lives_ok($$select set_config('test.invite', (select invite_id::text from public.create_space_invite('bea@example.com')), true)$$, 'founder invites bea');
select is(public.get_my_pending_invite(), null, 'the founder has no pending invitation');

-- Someone else, confirmed, cannot see or take Bea's invitation --------------------
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is(public.get_my_pending_invite(), null, 'stranger sees no invitation');
select throws_ok($$select public.accept_my_pending_invite(current_setting('test.invite')::uuid)$$, 'P0002', 'invite_not_found',
  'stranger cannot accept another email''s invitation');

-- Bea (email stored with different case) sees and accepts it --------------------------
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(public.get_my_pending_invite() ->> 'invite_id', current_setting('test.invite'), 'bea sees her invitation');
select is(public.get_my_pending_invite() ->> 'space_name', 'Our place', 'with the space name');
select is(public.get_my_pending_invite() ->> 'inviter_name', 'Alice', 'and who invited her');
select is(public.accept_my_pending_invite(current_setting('test.invite')::uuid)::text,
  current_setting('test.space'), 'bea accepts and joins the space');
select is(public.get_app_status() ->> 'partner_id', '11111111-1111-1111-1111-111111111111', 'bea is in the space with alice');
select is(public.get_my_pending_invite(), null, 'nothing pending any more');
select throws_ok($$select public.accept_my_pending_invite(current_setting('test.invite')::uuid)$$, 'P0001', 'invite_not_pending',
  'an accepted invitation cannot be accepted again');
reset role;
select is((select status::text from public.space_invites where id = current_setting('test.invite')::uuid), 'accepted', 'invitation recorded as accepted');
select is((select member_count from public.friendship_spaces), 2::smallint, 'two members');

-- An unconfirmed account never matches --------------------------------------------
update public.space_invites set status = 'pending', accepted_by = null, accepted_at = null, email = 'cara@example.com'
 where id = current_setting('test.invite')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select is(public.get_my_pending_invite(), null, 'unconfirmed account sees nothing (and the space is full)');

select * from finish();
rollback;
