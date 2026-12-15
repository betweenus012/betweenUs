-- Our Little World (adventures, plan-together, bucket list memories, moments, sealed letters),
-- voice clips, and the friendship game (points, caps, replay protection, streaks, freezes,
-- Riyadh day boundaries), plus the companion quota.
begin;
create extension if not exists pgtap with schema extensions;
select plan(71);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', 'authenticated', 'authenticated', now()),
  ('22222222-2222-2222-2222-222222222222', 'bea@example.com',   'authenticated', 'authenticated', now()),
  ('33333333-3333-3333-3333-333333333333', 'cara@example.com',  'authenticated', 'authenticated', now());
insert into private.app_config (key, value) values ('founder_email', 'alice@example.com');

set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111"}';
select set_config('test.space', public.create_space('Ours')::text, true);
select set_config('test.token', (select token from public.create_space_invite('bea@example.com')), true);
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222"}';
select public.accept_space_invite(current_setting('test.token'));

-- Recordings uploaded to storage (as the storage API would, with server-side metadata).
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('voice', current_setting('test.space') || '/11111111-1111-1111-1111-111111111111/a1.webm',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"audio/webm","size":42000}'),
  ('voice', current_setting('test.space') || '/11111111-1111-1111-1111-111111111111/letter.webm',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"audio/webm","size":42000}'),
  ('voice', current_setting('test.space') || '/11111111-1111-1111-1111-111111111111/fake.webm',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"text/html","size":42000}'),
  ('voice', current_setting('test.space') || '/22222222-2222-2222-2222-222222222222/b1.webm',
   '22222222-2222-2222-2222-222222222222', '{"mimetype":"audio/mp4","size":30000}');

set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- ============================ Voice clips =====================================
select lives_ok($$
  insert into public.voice_clips (space_id, owner_id, storage_path, duration_ms, peaks)
  values (current_setting('test.space')::uuid, auth.uid(), current_setting('test.space') || '/' || auth.uid() || '/a1.webm',
          4200, '{10,40,90,30}')
$$, 'member saves a recording from their own folder');
select is((select mime || ':' || size_bytes from public.voice_clips), 'audio/webm:42000',
          'type and size come from storage, not the client');
select throws_ok($$
  insert into public.voice_clips (space_id, owner_id, storage_path, duration_ms)
  values (current_setting('test.space')::uuid, auth.uid(), current_setting('test.space') || '/' || auth.uid() || '/fake.webm', 4000)
$$, '22023', 'voice_type_invalid', 'non-audio files are rejected');
select throws_ok($$
  insert into public.voice_clips (space_id, owner_id, storage_path, duration_ms)
  values (current_setting('test.space')::uuid, auth.uid(), current_setting('test.space') || '/22222222-2222-2222-2222-222222222222/b1.webm', 4000)
$$, '22023', 'attachment_path_invalid', 'cannot claim the partner''s recording');
select throws_ok($$
  insert into public.voice_clips (space_id, owner_id, storage_path, duration_ms, peaks)
  values (current_setting('test.space')::uuid, auth.uid(), current_setting('test.space') || '/' || auth.uid() || '/letter.webm', 4000, '{200}')
$$, '23514', null, 'waveform values are bounded');
select set_config('test.clip', (select id::text from public.voice_clips), true);
select lives_ok($$
  insert into public.voice_clips (space_id, owner_id, storage_path, duration_ms)
  values (current_setting('test.space')::uuid, auth.uid(), current_setting('test.space') || '/' || auth.uid() || '/letter.webm', 9000)
$$, 'second recording for a letter');
select set_config('test.letterclip', (select id::text from public.voice_clips where storage_path like '%letter.webm'), true);

-- ============================ Adventures =======================================
select throws_ok($$
  insert into public.adventures (space_id, created_by, title, mood, budget, place, mode, setting, duration_minutes, status)
  values (current_setting('test.space')::uuid, auth.uid(), 'Sneaky', 'cozy', 'free', 'out', 'in_person', 'outdoor', 60, 'approved')
$$, '42501', null, 'clients cannot set the status');
select lives_ok($$
  insert into public.adventures (space_id, created_by, title, description, mood, budget, place, mode, setting,
                                 duration_minutes, steps)
  values (current_setting('test.space')::uuid, auth.uid(), 'Star picnic', 'Blanket, thermos, constellations',
          'cozy', 'free', 'out', 'in_person', 'outdoor', 120, '["Pack the blanket","Find a dark spot"]')
$$, 'member saves an adventure');
select set_config('test.adv', (select id::text from public.adventures), true);
select throws_ok($$
  insert into public.adventures (space_id, created_by, title, mood, budget, place, mode, setting, duration_minutes, steps)
  values (current_setting('test.space')::uuid, auth.uid(), 'Bad', 'cozy', 'free', 'home', 'virtual', 'indoor', 30, '[1,2]')
$$, '23514', null, 'steps must be short text');
select throws_ok($$update public.adventures set status = 'approved'$$, '42501', null,
                 'status only changes through the plan-together flow');

select is(public.adventure_action(current_setting('test.adv')::uuid, 'propose', 'Friday?', current_setting('test.clip')::uuid)::text,
          'proposed', 'propose with a voice note');
select throws_ok($$select public.adventure_action(current_setting('test.adv')::uuid, 'accept')$$,
                 'P0001', 'cannot_respond_to_own_proposal', 'cannot accept own proposal');

insert into public.adventure_options (adventure_id, space_id, created_by, kind, starts_at, ends_at)
values (current_setting('test.adv')::uuid, current_setting('test.space')::uuid, auth.uid(), 'date',
        now() + interval '3 days', now() + interval '3 days 2 hours');
select set_config('test.opt', (select id::text from public.adventure_options), true);
select is((select count(*)::int from public.adventure_votes where value = 'yes'), 1, 'suggesting a date votes for it');
insert into public.adventure_checklist (adventure_id, space_id, created_by, text)
values (current_setting('test.adv')::uuid, current_setting('test.space')::uuid, auth.uid(), 'Hot chocolate');

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.notifications where type = 'adventure'), 1, 'partner hears about the proposal');
select is((select count(*)::int from public.adventure_notes where kind = 'proposal' and voice_clip_id is not null), 1,
          'the spoken proposal is attached');
select throws_ok($$select public.adventure_action(current_setting('test.adv')::uuid, 'request_changes')$$,
                 '22023', 'change_note_required', 'a change request says what to change');
select is(public.adventure_action(current_setting('test.adv')::uuid, 'accept')::text, 'approved', 'partner accepts');
select throws_ok($$
  insert into public.adventure_votes (option_id, user_id, space_id, value)
  values (current_setting('test.opt')::uuid, '11111111-1111-1111-1111-111111111111', current_setting('test.space')::uuid, 'no')
$$, '42501', null, 'cannot vote on someone else''s behalf');
update public.adventure_checklist set done_at = '2000-01-01';
select is((select done_by::text || ':' || (done_at > now() - interval '1 minute')::text from public.adventure_checklist),
          '22222222-2222-2222-2222-222222222222:true', 'ticking the checklist is stamped by the server');

set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
-- Only Alice has voted for the date so far: scheduling needs both.
insert into public.adventure_options (adventure_id, space_id, created_by, kind, starts_at, ends_at)
values (current_setting('test.adv')::uuid, current_setting('test.space')::uuid, auth.uid(), 'date',
        now() + interval '5 days', now() + interval '5 days 2 hours');
select throws_ok($$select public.adventure_action(current_setting('test.adv')::uuid, 'schedule', null, null,
                   (select id from public.adventure_options order by starts_at desc limit 1))$$,
                 'P0001', 'date_not_agreed', 'a date needs both friends');
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select lives_ok($$
  insert into public.adventure_votes (option_id, user_id, space_id, value)
  values (current_setting('test.opt')::uuid, auth.uid(), current_setting('test.space')::uuid, 'yes')
$$, 'partner votes yes on the first date');
select is(public.adventure_action(current_setting('test.adv')::uuid, 'schedule', null, null, current_setting('test.opt')::uuid)::text,
          'approved', 'agreed date is scheduled');
select is((select status::text || ':' || kind::text from public.plan_invitations), 'accepted:meetup',
          'it becomes an accepted event in the shared calendar');
select is((select count(*)::int from public.notifications where type = 'plan_invitation'), 0,
          'no duplicate "invited" notification for an already-agreed date');
select ok((select title like '%Star picnic%' and due_time = '18:00' and due_date = ((now() + interval '3 days') at time zone 'Asia/Riyadh')::date - 1
             from public.reminders), 'a reminder the evening before');
select throws_ok($$select public.adventure_action(current_setting('test.adv')::uuid, 'schedule', null, null, current_setting('test.opt')::uuid)$$,
                 'P0001', 'already_scheduled', 'cannot schedule twice');

-- Cancelling the event from the calendar frees the adventure to pick a new date.
select public.respond_to_plan_invitation((select id from public.plan_invitations), 'cancel');
select is((select status::text || ':' || coalesce(invitation_id::text, 'none') from public.adventures), 'approved:none',
          'cancelled event: adventure stays agreed, ready for a new date');

select is(public.adventure_action(current_setting('test.adv')::uuid, 'complete')::text, 'completed', 'we did it');
select is((select count(*)::int from public.point_events where action = 'plan_completed'), 2,
          'a completed plan rewards both friends');
select throws_ok($$select public.adventure_action(current_setting('test.adv')::uuid, 'complete')$$,
                 'P0001', 'adventure_not_approved', 'completing again is rejected');
-- Replays cannot pay twice, even when the trigger fires again.
reset role;
update public.adventures set status = 'approved' where id = current_setting('test.adv')::uuid;
update public.adventures set status = 'completed' where id = current_setting('test.adv')::uuid;
set local role authenticated;
select is((select count(*)::int from public.point_events where action = 'plan_completed'), 2,
          'replaying completion earns nothing more');

-- ============================ Bucket list & memories ==========================
select lives_ok($$
  insert into public.shared_plans (space_id, created_by, title, category, status, priority)
  values (current_setting('test.space')::uuid, auth.uid(), 'See the northern lights', 'travel', 'want_to_do', 1)
$$, 'dream with a priority');
select throws_ok($$
  insert into public.shared_plans (space_id, created_by, title, category, priority)
  values (current_setting('test.space')::uuid, auth.uid(), 'x', 'travel', 9)
$$, '23514', null, 'priority is 1–3');
select lives_ok($$
  insert into public.memories (space_id, author_id, note, bucket_item_id)
  values (current_setting('test.space')::uuid, auth.uid(), 'We finally did it', (select id from public.shared_plans))
$$, 'a memory on a dream');
select throws_ok($$
  insert into public.memories (space_id, author_id, voice_clip_id)
  values (current_setting('test.space')::uuid, auth.uid(), current_setting('test.clip')::uuid)
$$, 'P0002', 'voice_clip_not_found', 'cannot attach the partner''s recording');

-- ============================ Sealed letters ==================================
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok($$
  insert into public.letters (space_id, author_id, title, body, unlock_at)
  values (current_setting('test.space')::uuid, auth.uid(), 'Too soon', 'x', now())
$$, '22023', 'unlock_date_invalid', 'a letter opens in the future');
select lives_ok($$
  insert into public.letters (space_id, author_id, title, body, voice_clip_id, unlock_at)
  values (current_setting('test.space')::uuid, auth.uid(), 'Open on your birthday', 'Secret words',
          current_setting('test.letterclip')::uuid, now() + interval '30 days')
$$, 'write a sealed letter with a voice note');
select is((select count(*)::int from public.letters), 1, 'the writer can reread it');

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.letters), 0, 'the friend cannot read a sealed letter');
select is((select count(*)::int from public.get_sealed_letters()), 1, 'but knows one is waiting');
select is((select count(*)::int from public.voice_clips where id = current_setting('test.letterclip')::uuid), 0,
          'the sealed recording is hidden');
select is((select count(*)::int from storage.objects where name like '%letter.webm'), 0,
          'and its audio file cannot be downloaded');
select is((select count(*)::int from storage.objects where name like '%a1.webm'), 1, 'other recordings stay shared');

reset role;
update public.letters set unlock_at = now() - interval '1 minute';
select private.release_letters();
select is((select count(*)::int from public.notifications where type = 'letter'), 1, 'unlocking sends a notification');
select private.release_letters();
select is((select count(*)::int from public.notifications where type = 'letter'), 1, 'and only once');
set local role authenticated;
select is((select title from public.letters), 'Open on your birthday', 'unlocked letters can be read');
select public.open_letter((select id from public.letters));
select ok((select opened_at is not null from public.letters), 'opening is recorded');

-- ============================ Moments =========================================
select lives_ok($$
  insert into public.moments (space_id, author_id, kind, prompt_key, body)
  values (current_setting('test.space')::uuid, auth.uid(), 'answer', 'q_childhood', 'The beach house')
$$, 'answer the question of the day');
select throws_ok($$
  insert into public.moments (space_id, author_id, kind, prompt_key, body)
  values (current_setting('test.space')::uuid, auth.uid(), 'answer', 'q_childhood', 'Again')
$$, '23505', null, 'one answer per day');
select is((select day from public.moments), (now() at time zone 'Asia/Riyadh')::date, 'the day is the Riyadh day, set by the server');
select is((select points::int from public.point_events where action = 'daily_answer'), 5, 'answering earns 5');

-- ============================ Points: caps & no client writes ==================
select throws_ok($$
  insert into public.point_events (space_id, user_id, action, source_id, points, day, week_start)
  values (current_setting('test.space')::uuid, auth.uid(), 'challenge', gen_random_uuid(), 100, current_date, current_date)
$$, '42501', null, 'clients cannot write points');
reset role;
select private.award(current_setting('test.space')::uuid, '11111111-1111-1111-1111-111111111111', 'voice_message', gen_random_uuid())
  from generate_series(1, 5);
select is((select count(*) filter (where points > 0)::int || '/' || count(*)::int from public.point_events
            where action = 'voice_message' and user_id = '11111111-1111-1111-1111-111111111111'),
          '3/5', 'past the daily cap, actions still count but earn nothing');
select private.award(current_setting('test.space')::uuid, '33333333-3333-3333-3333-333333333333', 'voice_message', gen_random_uuid());
select is((select count(*)::int from public.point_events where user_id = '33333333-3333-3333-3333-333333333333'), 0,
          'non-members earn nothing');

-- ============================ Riyadh day boundaries ===========================
select is(private.riyadh_day('2026-12-15 20:59:59+00'), '2026-12-15'::date, '23:59 in Riyadh is still today');
select is(private.riyadh_day('2026-12-15 21:00:00+00'), '2026-12-16'::date, 'midnight in Riyadh starts a new day');
select is(private.week_start('2026-12-19'::date), '2026-12-13'::date, 'weeks start on Sunday');

-- ============================ Streaks & freezes ================================
delete from public.activity_days; delete from public.streak_freezes; delete from public.point_events;
-- Both friends active 5 days running, ending on Dec 10.
insert into public.activity_days (space_id, user_id, day)
select current_setting('test.space')::uuid, u, d::date
  from unnest(array['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222']::uuid[]) u,
       generate_series('2026-12-06'::date, '2026-12-10'::date, interval '1 day') d;
select is((select current_streak || ':' || state from private.streak_stats(current_setting('test.space')::uuid, '2026-12-10')),
          '5:active', 'five shared days');
select is((select current_streak || ':' || state from private.streak_stats(current_setting('test.space')::uuid, '2026-12-11')),
          '5:waiting', 'the next day is still open, nothing is lost yet');
insert into public.activity_days values (current_setting('test.space')::uuid, '11111111-1111-1111-1111-111111111111', '2026-12-11');
select is((select current_streak from private.streak_stats(current_setting('test.space')::uuid, '2026-12-11')), 5,
          'a day only counts when both friends show up');

-- Dec 11 and 12 slip by; on Dec 13 both show up again: freezes bridge the gap.
select private.award(current_setting('test.space')::uuid, '11111111-1111-1111-1111-111111111111', 'daily_answer', gen_random_uuid(), '2026-12-13 08:00+03');
select private.award(current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222', 'daily_answer', gen_random_uuid(), '2026-12-13 09:00+03');
select is((select count(*)::int from public.streak_freezes), 2, 'two missed days are bridged automatically');
select is((select current_streak || ':' || longest_streak from private.streak_stats(current_setting('test.space')::uuid, '2026-12-13')),
          '6:6', 'the streak continues (frozen days keep it, they do not add to it)');
select is(private.freezes_left(current_setting('test.space')::uuid, '2026-12-13'), 0, 'two freezes a month');
-- A further gap of 2 days the same month cannot be bridged.
select private.award(current_setting('test.space')::uuid, '11111111-1111-1111-1111-111111111111', 'daily_answer', gen_random_uuid(), '2026-12-16 08:00+03');
select private.award(current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222', 'daily_answer', gen_random_uuid(), '2026-12-16 09:00+03');
select is((select current_streak || ':' || longest_streak from private.streak_stats(current_setting('test.space')::uuid, '2026-12-16')),
          '1:6', 'a fresh start, the best streak is remembered');

-- ============================ Game state & companion quota =====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select ok((select (s -> 'streak') ? 'current' and jsonb_array_length(s -> 'calendar') = 42 and jsonb_array_length(s -> 'week') = 2
             from public.get_game_state() s), 'game state for the member');
select ok((select bool_and(public.consume_companion_quota('weekly')) from generate_series(1, 4)), 'daily allowance');
select is(public.consume_companion_quota('weekly'), false, 'allowance used up');
select is(public.save_space_prompt('question', '{"en":"A","ar":"أ"}') ->> 'en', 'A', 'first prompt stored');
select is(public.save_space_prompt('question', '{"en":"B","ar":"ب"}') ->> 'en', 'A', 'both friends share the same prompt');

set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select throws_ok($$select public.get_game_state()$$, '42501', 'not_a_member', 'outsiders have no game');
select is_empty($$select * from public.adventures union all select * from public.adventures where false$$, 'outsiders see no adventures');

select * from finish();
rollback;
