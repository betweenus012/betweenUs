-- =============================================================================
-- BETWEEN US — rollback for migrations 20261214155712 … 20261214161239 (production versions)
--
-- Returns the database to its pre-migration state. Intended ONLY for use
-- before real data exists (immediately after a failed or unwanted deploy):
-- it permanently deletes every BETWEEN US table and the rows in them.
--
-- Run as one transaction. Storage buckets can only be removed while empty:
-- if files were uploaded, delete them through the Storage API/dashboard first
-- (deleting rows from storage.objects does not delete the files themselves).
-- =============================================================================

begin;

-- 0009 application support (app_config is removed with the private schema)
drop function if exists public.get_app_status();
drop function if exists public.activity_since(timestamptz);
drop function if exists public.push_verify_secret(text);
drop function if exists public.push_vapid_keys(jsonb);
drop function if exists public.push_claim(uuid);
drop function if exists public.push_record_result(uuid, boolean, boolean);
drop function if exists public.get_push_public_key();
drop function if exists public.invite_redeem_preview(text);
drop function if exists public.invite_accept_for_user(text, uuid);
delete from vault.secrets where name in ('between_us_push_secret', 'between_us_functions_url');

-- 0008 schedules, push dispatch, realtime
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job
     where jobname in ('between-us-due-reminders', 'between-us-weekly-catchup');
  end if;
end $$;
drop extension if exists pg_cron;
drop extension if exists pg_net;
-- (tables leave the supabase_realtime publication automatically when dropped)

-- 0007 storage
drop policy if exists "between-us media: members read" on storage.objects;
drop policy if exists "between-us media: upload to own folder" on storage.objects;
drop policy if exists "between-us media: delete own" on storage.objects;
do $$
begin
  if exists (select 1 from storage.objects where bucket_id in ('images', 'voice')) then
    raise exception 'Buckets still contain files. Empty "images" and "voice" via the Storage API or dashboard first, then rerun.';
  end if;
end $$;
-- Storage blocks direct deletes by default to avoid orphaned files; the buckets
-- are verified empty above, so lifting the guard for this transaction is safe.
set local storage.allow_delete_query = 'true';
delete from storage.buckets where id in ('images', 'voice');

-- 0001 auth hook
drop trigger if exists on_auth_user_created on auth.users;

-- Public RPCs
drop function if exists public.create_space(text);
drop function if exists public.create_space_invite(text);
drop function if exists public.revoke_space_invite(uuid);
drop function if exists public.get_invite_preview(text);
drop function if exists public.accept_space_invite(text);
drop function if exists public.mark_visit();
drop function if exists public.delete_message(uuid);
drop function if exists public.mark_conversation_read(uuid);
drop function if exists public.unread_message_count();
drop function if exists public.create_plan_invitation(public.event_kind, text, timestamptz, timestamptz, text, text, text, uuid);
drop function if exists public.respond_to_plan_invitation(uuid, text, timestamptz, timestamptz, text);
drop function if exists public.mark_all_notifications_read();
drop function if exists public.register_push_subscription(text, text, text, text);

-- Tables (children first)
drop table if exists
  public.push_subscriptions,
  public.notification_preferences,
  public.notifications,
  public.weekly_catchups,
  public.connection_status,
  public.reminders,
  public.plan_invitations,
  public.shared_plans,
  public.saved_updates,
  public.update_reactions,
  public.update_comments,
  public.update_attachments,
  public.life_updates,
  public.conversation_reads,
  public.saved_messages,
  public.message_reactions,
  public.messages,
  public.conversations,
  public.availability_notes,
  public.availability,
  public.space_invites,
  public.friendship_members,
  public.friendship_spaces,
  public.profiles
  cascade;

-- Helper schema (functions, invite token table)
drop schema if exists private cascade;

-- Types
drop type if exists
  public.notification_type, public.connection_state,
  public.event_status, public.event_kind, public.plan_status, public.plan_category,
  public.reminder_category, public.attachment_kind, public.update_kind,
  public.message_kind, public.availability_recurrence, public.availability_kind,
  public.invite_status, public.member_role;

-- Migration history written by the deploy tool (hosted project only).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'supabase_migrations') then
    delete from supabase_migrations.schema_migrations
     where name in ('foundation', 'availability', 'messages', 'life_updates',
                    'reminders_plans_events', 'daily_experience', 'storage',
                    'realtime_cron_push', 'app_support');
  end if;
end $$;

commit;
