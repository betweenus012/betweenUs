-- Open spaces: anyone may create a private two-person space and share a single-use link.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'shahad@example.com', 'authenticated', 'authenticated', '{"display_name":"Shahad"}', now()),
  ('a0000000-0000-0000-0000-000000000002', 'roaa@example.com',   'authenticated', 'authenticated', '{"display_name":"Roaa"}', now()),
  ('a0000000-0000-0000-0000-000000000003', 'third@example.com',  'authenticated', 'authenticated', '{}', now()),
  ('a0000000-0000-0000-0000-000000000004', 'unverified@example.com', 'authenticated', 'authenticated', '{}', null),
  ('a0000000-0000-0000-0000-000000000005', 'eve@example.com',    'authenticated', 'authenticated', '{}', now());

set local role authenticated;

-- Shahad creates a space and gets an open link ------------------------------------
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select set_config('t.space', public.create_space('Shahad & Roaa')::text, true)$$, 'anyone can create a space');
select lives_ok($$select set_config('t.token', (select token from public.create_space_invite()), true)$$, 'open link without an email');
select is((select email from public.space_invites where status = 'pending'), null, 'open invite stores no email');
select ok(current_setting('t.token') ~ '^[0-9a-f]{64}$', 'token is 256 random bits, hex');
select lives_ok($$select set_config('t.token_blank', (select token from public.create_space_invite('  ')), true)$$, 'blank email also makes an open link');
select is((select count(*)::int from public.space_invites where status = 'pending'), 1, 'a new link replaces the old one');
select is((select count(*)::int from public.space_invites where status = 'revoked'), 1, 'previous link revoked');
-- Keep the first token revoked; use the latest.
select set_config('t.old', current_setting('t.token'), true);
select set_config('t.token', current_setting('t.token_blank'), true);

-- An unverified account cannot use the link ------------------------------------------
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('t.token')),
                 '42501', 'email_not_confirmed', 'unverified account cannot join');

-- Roaa opens the link ------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select email_matches from public.get_invite_preview(current_setting('t.token'))), true, 'open link: anyone may accept');
select is((select space_name from public.get_invite_preview(current_setting('t.token'))), 'Shahad & Roaa', 'preview shows space name');
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('t.old')),
                 'P0001', 'invite_not_pending', 'revoked link cannot be used');
select is(public.accept_space_invite(current_setting('t.token')), current_setting('t.space')::uuid, 'roaa joins with the link');
select is((select member_count from public.friendship_spaces), 2::smallint, 'space now has two members');
select is((select status::text from public.get_invite_preview(current_setting('t.token'))), 'accepted', 'preview: accepted for the member');
select is(public.accept_space_invite(current_setting('t.token')), current_setting('t.space')::uuid, 'reopening the link is harmless');
select is((select display_name from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), 'Shahad', 'roaa sees shahad');

-- A third person holding the same link is turned away -------------------------------------
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('t.token')),
                 'P0001', 'invite_not_pending', 'link is single use');
select is_empty($$select * from public.friendship_spaces$$, 'third person cannot see the space');
select is_empty($$select * from public.profiles where id <> auth.uid()$$, 'third person cannot see the members');
select is_empty($$select * from public.space_invites$$, 'third person cannot see invites');

-- Shahad cannot invite anyone else now ------------------------------------------------
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.create_space_invite()$$, 'P0001', 'space_full', 'no more links once two are in');

-- Separate spaces stay separate ----------------------------------------------------------
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000005","role":"authenticated"}';
select lives_ok($$select set_config('t.eve_space', public.create_space('Eve')::text, true)$$, 'eve creates her own space');
select lives_ok($$select set_config('t.eve_token', (select token from public.create_space_invite()), true)$$, 'eve makes a link');
insert into public.messages (conversation_id, sender_id, kind, body)
  select id, auth.uid(), 'text', 'secret' from public.conversations;

set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('t.eve_token')),
                 'P0001', 'already_member', 'a member of one space cannot join another');
select is_empty($$select * from public.messages where body = 'secret'$$, 'roaa cannot read another space''s messages');
select is((select count(*)::int from public.friendship_spaces), 1, 'roaa sees only her own space');

-- Expired open link ----------------------------------------------------------------------
reset role;
update public.space_invites set expires_at = now() - interval '1 minute' where space_id = current_setting('t.eve_space')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(format('select public.accept_space_invite(%L)', current_setting('t.eve_token')),
                 'P0001', 'invite_expired', 'expired link cannot be used');

-- Signed-out preview (service role, used by the accept-invite function) ------------------
reset role;
set local role service_role;
select is(public.invite_redeem_preview(current_setting('t.token')) ->> 'open', 'true', 'preview marks the link as open');

select * from finish();
rollback;
