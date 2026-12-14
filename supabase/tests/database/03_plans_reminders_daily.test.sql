-- Invitation state machine, Someday → event, reminders, catch-ups, statuses,
-- notification preferences and scheduled jobs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', 'authenticated', 'authenticated', now()),
  ('22222222-2222-2222-2222-222222222222', 'bea@example.com',   'authenticated', 'authenticated', now()),
  ('33333333-3333-3333-3333-333333333333', 'cara@example.com',  'authenticated', 'authenticated', now());
insert into private.app_config (key, value) values ('founder_email', 'alice@example.com');

set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111"}';
select set_config('test.space', public.create_space('Ours')::text, true);
select throws_ok($$select public.create_plan_invitation('call', 'Chat', now() + interval '1 day', now() + interval '25 hours')$$,
                 'P0001', 'no_partner', 'cannot invite before the partner joins');
select set_config('test.token', (select token from public.create_space_invite('bea@example.com')), true);
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222"}';
select public.accept_space_invite(current_setting('test.token'));

set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- ============================ Invitations =====================================
select throws_ok($$select public.create_plan_invitation('call', 'Past', now() - interval '2 hours', now() - interval '1 hour')$$,
                 '22023', 'event_in_past', 'cannot schedule in the past');
select throws_ok($$select public.create_plan_invitation('call', 'Backwards', now() + interval '2 hours', now() + interval '1 hour')$$,
                 '22023', 'invalid_time_range', 'end must follow start');
select lives_ok($$select set_config('test.inv',
  public.create_plan_invitation('call', 'Evening call', now() + interval '1 day', now() + interval '1 day 1 hour')::text, true)$$,
  'member invites partner to a call');
select throws_ok($$select public.respond_to_plan_invitation(current_setting('test.inv')::uuid, 'accept')$$,
                 'P0001', 'cannot_respond_to_own_proposal', 'proposer cannot accept own proposal');
select throws_ok($$update public.plan_invitations set status = 'accepted'$$, '42501', null,
                 'invitations cannot be changed directly');

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.notifications where type = 'plan_invitation'), 1, 'partner notified of invitation');
select is(public.respond_to_plan_invitation(current_setting('test.inv')::uuid, 'reschedule',
            now() + interval '2 days', now() + interval '2 days 1 hour', 'Tomorrow is packed')::text,
          'pending', 'partner proposes a new time');
select is((select proposed_by from public.plan_invitations), '22222222-2222-2222-2222-222222222222'::uuid,
          'rescheduler becomes the proposer');

set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is(public.respond_to_plan_invitation(current_setting('test.inv')::uuid, 'accept')::text, 'accepted',
          'original inviter accepts the new time');
select is((select count(*)::int from public.notifications where type = 'plan_invitation'), 1,
          'inviter was notified of the reschedule');
select is(public.respond_to_plan_invitation(current_setting('test.inv')::uuid, 'cancel')::text, 'cancelled',
          'either person can cancel a confirmed event');
select throws_ok($$select public.respond_to_plan_invitation(current_setting('test.inv')::uuid, 'accept')$$,
                 'P0001', 'invitation_not_pending', 'cancelled events cannot be accepted');
select throws_ok($$select public.respond_to_plan_invitation(current_setting('test.inv')::uuid, 'explode')$$,
                 '22023', 'invalid_action', 'unknown actions are rejected');

-- ============================ Someday → event ==================================
select lives_ok($$insert into public.shared_plans (space_id, created_by, title, category, status)
                 values (current_setting('test.space')::uuid, auth.uid(), 'Try the new café', 'cafe', 'want_to_do')$$,
                'member adds a Someday idea');
select lives_ok($$select set_config('test.inv2', public.create_plan_invitation('meetup', 'Café date',
                   now() + interval '3 days', now() + interval '3 days 2 hours', null, 'Downtown', 'Asia/Riyadh',
                   (select id from public.shared_plans))::text, true)$$,
                'idea becomes an invitation');
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select public.respond_to_plan_invitation(current_setting('test.inv2')::uuid, 'accept');
select is((select status::text from public.shared_plans), 'planned', 'accepting the event marks the idea planned');
select public.respond_to_plan_invitation(current_setting('test.inv2')::uuid, 'cancel');
select is((select status::text || ':' || coalesce(scheduled_invitation_id::text, 'none') from public.shared_plans),
          'want_to_do:none', 'cancelling returns the idea to the list');

-- ============================ Reminders ========================================
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$insert into public.reminders (space_id, created_by, title, category, due_date, due_time)
                 values (current_setting('test.space')::uuid, auth.uid(), 'Mom''s birthday', 'birthday',
                         (now() at time zone 'Asia/Riyadh')::date + 7, '18:00')$$, 'member creates a reminder');
select throws_ok($$insert into public.reminders (space_id, created_by, title, due_date)
                   values (current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222', 'x', current_date)$$,
                 '42501', null, 'cannot create a reminder as the partner');
select is((select to_char(due_at at time zone 'UTC', 'HH24:MI') from public.reminders), '15:00',
          'due time is converted from Asia/Riyadh');

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
update public.reminders set due_date = due_date + 1, completed_at = '2000-01-01', acknowledged_at = now();
select is((select rescheduled_count from public.reminders), 1, 'rescheduling is counted');
select is((select completed_by::text || ':' || (completed_at > now() - interval '1 minute')::text from public.reminders),
          '22222222-2222-2222-2222-222222222222:true', 'completion is stamped by the server');
delete from public.reminders;
select is((select count(*)::int from public.reminders), 1, 'only the creator can delete a reminder');

-- ============================ Connection status ================================
select throws_ok($$insert into public.connection_status (user_id, space_id, status)
                   values ('11111111-1111-1111-1111-111111111111', current_setting('test.space')::uuid, 'busy')$$,
                 '42501', null, 'cannot set the partner''s status');
select lives_ok($$insert into public.connection_status (user_id, space_id, status)
                 values (auth.uid(), current_setting('test.space')::uuid, 'need_you')$$, 'member sets own status');

-- ============================ Weekly catch-up ==================================
select lives_ok($$insert into public.weekly_catchups (space_id, user_id, week_start, best_part)
                 values (current_setting('test.space')::uuid, auth.uid(), date '2026-12-13', 'Draft thought')$$,
                'member drafts a catch-up');
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select count(*)::int from public.notifications where type = 'connection_status'), 1,
          'partner is told when someone needs them');
select is_empty($$select * from public.weekly_catchups$$, 'catch-up drafts stay private');
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
update public.weekly_catchups set submitted_at = now();
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select count(*)::int from public.weekly_catchups), 1, 'submitted catch-up is shared');

-- ============================ Preferences & scheduled jobs =====================
update public.notification_preferences set reminders = false;
reset role;
insert into public.reminders (space_id, created_by, title, due_date, due_time, timezone)
values (current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222', 'Call the clinic',
        ((now() - interval '2 minutes') at time zone 'UTC')::date,
        ((now() - interval '2 minutes') at time zone 'UTC')::time, 'UTC');
select is(private.enqueue_due_reminders(), 1, 'due reminder is processed once');
select is((select string_agg(recipient_id::text, ',') from public.notifications
            where type = 'reminder' and data ->> 'event' = 'due'),
          '22222222-2222-2222-2222-222222222222', 'muted reminder type is respected');
select is(private.enqueue_due_reminders(), 0, 'reminders are not notified twice');

select * from finish();
rollback;
