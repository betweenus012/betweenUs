-- Open space creation, onboarding status, activity summary and push helpers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', 'authenticated', 'authenticated', '{"display_name":"Alice"}', now()),
  ('22222222-2222-2222-2222-222222222222', 'bea@example.com',   'authenticated', 'authenticated', '{"display_name":"Bea"}', now()),
  ('33333333-3333-3333-3333-333333333333', 'mallory@example.com', 'authenticated', 'authenticated', '{}', now()),
  ('44444444-4444-4444-4444-444444444444', 'alice2@example.com', 'authenticated', 'authenticated', '{}', null);

-- Anyone confirmed may create their own space; the founder_email config no longer gates it.
set local role authenticated;
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((public.get_app_status() ->> 'can_found')::boolean, true, 'signed-in person without a space: can_found');
select is(public.get_app_status() ->> 'space_id', null, 'stranger: no space');
select is(public.activity_since(null), '{}'::jsonb, 'stranger: empty activity');
select throws_ok($$select * from private.app_config$$, '42501', null, 'config is not readable');
select is(public.get_push_public_key(), null, 'stranger: no push key');

-- Unconfirmed account cannot found --------------------------------------------------
set local request.jwt.claims to '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select throws_ok($$select public.create_space('x')$$, '42501', 'email_not_confirmed', 'email must be confirmed to found');
select is((public.get_app_status() ->> 'can_found')::boolean, false, 'unconfirmed: can_found false');

-- Alice creates a space -------------------------------------------------------------
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$select public.create_space('Our place')$$, 'alice creates a space');
select is(public.get_app_status() ->> 'role', 'founder', 'status: founder role');
select is((public.get_app_status() ->> 'member_count')::int, 1, 'status: one member');
select is(public.get_app_status() ->> 'partner_id', null, 'status: no partner yet');
select is((public.get_app_status() ->> 'can_found')::boolean, false, 'status: cannot found twice');
select throws_ok($$select public.create_space('Second')$$, 'P0001', 'already_member', 'one space per person');
select lives_ok($$select set_config('test.token', (select token from public.create_space_invite('bea@example.com')), true)$$, 'founder invites');

-- Another person can create a separate space at the same time ---------------------------
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select lives_ok($$select public.create_space('Mine')$$, 'a second, separate space can exist');
select is((select count(*)::int from public.friendship_spaces), 1, 'each person sees only their own space');

-- Partner joins and posts ------------------------------------------------------
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select lives_ok($$select public.accept_space_invite(current_setting('test.token'))$$, 'partner accepts');
select is(public.get_app_status() ->> 'partner_id', '11111111-1111-1111-1111-111111111111', 'partner sees founder as partner');
insert into public.messages (conversation_id, sender_id, kind, body)
  select id, auth.uid(), 'text', 'hello' from public.conversations;
insert into public.life_updates (space_id, author_id, kind, body) select id, auth.uid(), 'text', 'my week' from public.friendship_spaces;

set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((public.activity_since(now() - interval '1 hour') ->> 'messages')::int, 1, 'activity: 1 new message from partner');
select is((public.activity_since(now() - interval '1 hour') ->> 'updates')::int, 1, 'activity: 1 new update from partner');

-- Push helpers are service-role only --------------------------------------------
select throws_ok($$select public.push_verify_secret('x')$$, '42501', null, 'authenticated cannot verify push secret');
select throws_ok($$select public.push_vapid_keys(null)$$, '42501', null, 'authenticated cannot read VAPID keys');
select throws_ok($$select public.push_claim(gen_random_uuid())$$, '42501', null, 'authenticated cannot claim pushes');

select throws_ok($$select public.invite_redeem_preview('x')$$, '42501', null, 'authenticated cannot use invite redeem preview');
select throws_ok($$select public.invite_accept_for_user('x', auth.uid())$$, '42501', null, 'authenticated cannot accept for another user');
reset role;
set local role anon;
select throws_ok($$select public.invite_redeem_preview('x')$$, '42501', null, 'anon cannot use invite redeem preview');
reset role;
set local role service_role;
select is(public.invite_redeem_preview('nope'), null, 'unknown token: no preview');
select is(public.invite_redeem_preview(current_setting('test.token')) ->> 'status', 'accepted', 'used invite shows accepted');
select throws_ok(format('select public.invite_accept_for_user(%L, %L)', current_setting('test.token'), '33333333-3333-3333-3333-333333333333'),
                 'P0001', 'invite_not_pending', 'used invite cannot be redeemed again');
select is(public.push_verify_secret('wrong'), false, 'wrong push secret rejected');
select is(public.push_vapid_keys('{"applicationServerKey":"pub","publicKey":{},"privateKey":{}}'::jsonb) ->> 'applicationServerKey',
          'pub', 'VAPID keys stored once');
reset role;

select * from finish();
rollback;
