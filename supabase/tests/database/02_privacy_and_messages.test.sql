-- Availability privacy, impersonation, messages, storage and read state.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', 'authenticated', 'authenticated', now()),
  ('22222222-2222-2222-2222-222222222222', 'bea@example.com',   'authenticated', 'authenticated', now()),
  ('33333333-3333-3333-3333-333333333333', 'cara@example.com',  'authenticated', 'authenticated', now());
insert into private.app_config (key, value) values ('founder_email', 'alice@example.com');

-- Fixture: Alice + Bea share the space.
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111"}';
select set_config('test.space', public.create_space('Ours')::text, true);
select set_config('test.token', (select token from public.create_space_invite('bea@example.com')), true);
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222"}';
select public.accept_space_invite(current_setting('test.token'));
select set_config('test.conv', (select id::text from public.conversations), true);

-- ============================ Availability =====================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select lives_ok($$
  insert into public.availability (space_id, user_id, kind, recurrence, weekday, start_time, end_time, label)
  values (current_setting('test.space')::uuid, auth.uid(), 'free', 'weekly', 4, '22:00', '01:00', 'Late night')
$$, 'owner adds a midnight-crossing weekly block');

select throws_ok($$
  insert into public.availability (space_id, user_id, kind, recurrence, starts_at, ends_at)
  values (current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222', 'busy', 'once', now(), now() + interval '1 hour')
$$, '42501', null, 'cannot add availability for the partner');

select throws_ok($$
  insert into public.availability (space_id, user_id, kind, recurrence, starts_at, ends_at)
  values (current_setting('test.space')::uuid, auth.uid(), 'busy', 'once', now(), now() - interval '1 hour')
$$, '23514', null, 'one-time entries need a positive range');

select throws_ok($$
  insert into public.availability (space_id, user_id, kind, recurrence, weekday, start_time, end_time, starts_at)
  values (current_setting('test.space')::uuid, auth.uid(), 'busy', 'weekly', 1, '09:00', '17:00', now())
$$, '23514', null, 'weekly entries cannot carry absolute times');

select lives_ok($$
  insert into public.availability_notes (availability_id, user_id, note)
  select id, auth.uid(), 'Only after the kids sleep' from public.availability where user_id = auth.uid()
$$, 'owner adds a private note');

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.availability), 1, 'partner sees shared availability');
select is_empty($$select * from public.availability_notes$$, 'partner cannot see private notes');
select throws_ok($$
  insert into public.availability_notes (availability_id, user_id, note)
  select id, auth.uid(), 'sneaky' from public.availability
$$, '42501', null, 'partner cannot attach notes to someone else''s entry');

update public.availability set kind = 'busy';
delete from public.availability;
reset role;
select is((select kind::text from public.availability), 'free', 'partner cannot edit or delete the other''s availability');

-- ============================ Messages =========================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select lives_ok($$
  insert into public.messages (conversation_id, sender_id, body)
  values (current_setting('test.conv')::uuid, auth.uid(), 'Hi Bea!')
$$, 'member sends a text message');

select throws_ok($$
  insert into public.messages (conversation_id, sender_id, body)
  values (current_setting('test.conv')::uuid, '22222222-2222-2222-2222-222222222222', 'I am Bea')
$$, '42501', null, 'cannot send as the partner');

select throws_ok($$
  insert into public.messages (conversation_id, sender_id, kind, attachment_path)
  values (current_setting('test.conv')::uuid, auth.uid(), 'image',
          current_setting('test.space') || '/' || auth.uid() || '/chat/missing.jpg')
$$, 'P0002', 'attachment_not_found', 'attachments must exist in storage');

select throws_ok($$
  insert into public.messages (conversation_id, sender_id, kind, attachment_path)
  values (current_setting('test.conv')::uuid, auth.uid(), 'image',
          current_setting('test.space') || '/22222222-2222-2222-2222-222222222222/chat/x.jpg')
$$, '22023', 'attachment_path_invalid', 'cannot reference another person''s upload');

-- Storage policies
select lives_ok($$
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('images', current_setting('test.space') || '/' || auth.uid() || '/chat/a.jpg', auth.uid()::text,
          '{"mimetype":"image/jpeg","size":2048}')
$$, 'member uploads into own folder');
select throws_ok($$
  insert into storage.objects (bucket_id, name, owner_id)
  values ('images', current_setting('test.space') || '/22222222-2222-2222-2222-222222222222/chat/b.jpg', auth.uid()::text)
$$, '42501', null, 'cannot upload into the partner''s folder');

select lives_ok($$
  insert into public.messages (conversation_id, sender_id, kind, body, attachment_path)
  values (current_setting('test.conv')::uuid, auth.uid(), 'image', 'Look!',
          current_setting('test.space') || '/' || auth.uid() || '/chat/a.jpg')
$$, 'image message referencing own upload');
select is((select attachment_mime || ':' || attachment_size from public.messages where kind = 'image'),
          'image/jpeg:2048', 'attachment metadata comes from storage, not the client');

-- Bea's view
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(public.unread_message_count(), 2, 'partner has two unread messages');
select is((select count(*)::int from storage.objects where bucket_id = 'images'), 1, 'partner can read shared media');
select lives_ok($$
  insert into public.messages (conversation_id, sender_id, body, reply_to_id)
  select current_setting('test.conv')::uuid, auth.uid(), 'Hello!', id from public.messages where body = 'Hi Bea!'
$$, 'partner replies');
select lives_ok($$
  insert into public.message_reactions (message_id, user_id, emoji)
  select id, auth.uid(), '💜' from public.messages where body = 'Hi Bea!'
$$, 'partner reacts');
select lives_ok($$select public.mark_conversation_read(current_setting('test.conv')::uuid)$$, 'partner marks read');
select is(public.unread_message_count(), 0, 'unread cleared');
select throws_ok($$select public.delete_message((select id from public.messages where body = 'Hi Bea!'))$$,
                 'P0002', 'message_not_found', 'cannot delete the other person''s message');

-- Alice's view
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is_empty($$select * from public.conversation_reads$$, 'read state is never shared (no forced read receipts)');
select is_empty($$select * from public.notifications where recipient_id <> auth.uid()$$, 'only own notifications visible');
select lives_ok($$select public.delete_message((select id from public.messages where body = 'Hi Bea!'))$$,
                'sender deletes own message');
select is((select coalesce(body, '<erased>') from public.messages where deleted_at is not null), '<erased>',
          'deleted message content is erased');

-- Outsider
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is_empty($$select * from public.messages$$, 'outsider sees no messages');
select is_empty($$select * from storage.objects where bucket_id in ('images','voice')$$, 'outsider sees no media');

select * from finish();
rollback;
