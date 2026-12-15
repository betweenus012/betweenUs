-- Foundation: profiles, spaces, invites, two-member limit, isolation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', 'authenticated', 'authenticated', '{"display_name":"Alice"}', now()),
  ('22222222-2222-2222-2222-222222222222', 'bea@example.com',   'authenticated', 'authenticated', '{"display_name":"Bea"}', now()),
  ('33333333-3333-3333-3333-333333333333', 'cara@example.com',  'authenticated', 'authenticated', '{}', now());
insert into private.app_config (key, value) values ('founder_email', 'alice@example.com');

-- Auth trigger side effects ----------------------------------------------------
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
          'Alice', 'profile created from metadata');
select is((select display_name from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
          'cara', 'profile name falls back to email local part');
select is((select count(*)::int from public.notification_preferences), 3, 'notification preferences created');

-- Anonymous visitors get nothing ----------------------------------------------
set local role anon;
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon cannot read profiles');
select throws_ok($$select public.create_space('x')$$, '42501', null, 'anon cannot call create_space');
reset role;

-- Alice founds the space ---------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$select set_config('test.space', public.create_space('Our place')::text, true)$$, 'founder creates space');
select is((select role::text from public.friendship_members where user_id = auth.uid()), 'founder', 'creator is founder');
select is((select count(*)::int from public.conversations), 1, 'conversation created with the space');
select throws_ok($$select public.create_space_invite('alice@example.com')$$, 'P0001', 'cannot_invite_self', 'cannot invite yourself');
select throws_ok($$select public.create_space_invite('not-an-email')$$, '22023', 'invalid_email', 'email validated');
select lives_ok($$select set_config('test.token', (select token from public.create_space_invite('Bea@Example.com')), true)$$,
                'founder invites partner');
select throws_ok($$select * from private.space_invite_tokens$$, '42501', null, 'token hashes are not readable');

-- Cara (an outsider) -------------------------------------------------------------
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((public.get_app_status() ->> 'can_found')::boolean, true, 'outsider may create a space of their own');
select is_empty($$select * from public.friendship_spaces$$, 'outsider cannot see the space');
select is_empty($$select * from public.profiles where id <> auth.uid()$$, 'outsider cannot see member profiles');
select is_empty($$select * from public.space_invites$$, 'outsider cannot see invites');
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('test.token')),
                 '42501', 'invite_email_mismatch', 'invite is bound to the invited email');
select throws_ok($$insert into public.friendship_members (space_id, user_id) values (current_setting('test.space')::uuid, auth.uid())$$,
                 '42501', null, 'cannot insert membership directly');

-- An unverified address cannot found or join -----------------------------------
reset role;
update auth.users set email_confirmed_at = null where id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('test.token')),
                 '42501', 'email_not_confirmed', 'invitee must verify their email before joining');
select throws_ok($$select public.create_space('Mine')$$, '42501', 'email_not_confirmed', 'unverified users cannot found a space');
reset role;
update auth.users set email_confirmed_at = now() where id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;

-- Bea accepts ------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select email_matches from public.get_invite_preview(current_setting('test.token'))), true, 'preview recognises invitee');
select lives_ok(format('select public.accept_space_invite(%L)', current_setting('test.token')), 'partner accepts invite');
select is(public.accept_space_invite(current_setting('test.token')), current_setting('test.space')::uuid, 'accepting again is a no-op for the member');
select is((select member_count from public.friendship_spaces), 2::smallint, 'space has two members');
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'Alice',
          'partner can read founder profile');

update public.profiles set display_name = 'Hacked' where id = '11111111-1111-1111-1111-111111111111';
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'Alice',
          'partner cannot edit the other profile');

-- Third member is impossible -------------------------------------------------------
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok($$select public.create_space_invite('cara@example.com')$$, 'P0001', 'space_full', 'no invites once full');
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('test.token')),
                 'P0001', 'invite_not_pending', 'invite is single use');
reset role;
select throws_ok(
  $$insert into public.friendship_members (space_id, user_id) values (current_setting('test.space')::uuid, '33333333-3333-3333-3333-333333333333')$$,
  '23514', null, 'database rejects a third member even for privileged writes');

-- Founder notified when partner joined
select is((select count(*)::int from public.notifications
            where recipient_id = '11111111-1111-1111-1111-111111111111' and type = 'member_joined'),
          1, 'founder notified that partner joined');

select * from finish();
rollback;
