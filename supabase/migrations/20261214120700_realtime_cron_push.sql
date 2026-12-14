-- =============================================================================
-- BETWEEN US — 0008 Realtime, schedules and push dispatch
--
-- * Realtime: tables the UI subscribes to (RLS applies to every change event).
-- * pg_cron:  due-reminder notifications (every 5 minutes) and the optional
--             weekly catch-up prompt (Thursdays 20:00 Asia/Riyadh = 17:00 UTC).
-- * pg_net:   each new notification is handed to the `send-push` Edge Function,
--             authenticated by a shared secret kept in Supabase Vault. Until both
--             Vault secrets exist, dispatch is a no-op (in-app notifications
--             still work). No credentials are stored in this file.
-- =============================================================================

alter publication supabase_realtime add table
  public.messages,
  public.message_reactions,
  public.connection_status,
  public.notifications,
  public.life_updates,
  public.update_comments,
  public.update_reactions,
  public.plan_invitations,
  public.reminders,
  public.shared_plans,
  public.availability,
  public.friendship_members;

-- -----------------------------------------------------------------------------
-- Push dispatch
-- -----------------------------------------------------------------------------

create extension if not exists pg_net with schema extensions;

create or replace function private.dispatch_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'between_us_functions_url';
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'between_us_push_secret';

  if v_url is null or v_secret is null then
    return null;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/send-push',
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-between-us-secret', v_secret),
    timeout_milliseconds := 5000
  );
  return null;
exception when others then
  -- Push is best-effort: never block the in-app notification.
  raise warning 'dispatch_push failed: %', sqlerrm;
  return null;
end;
$$;

revoke all on function private.dispatch_push() from public;

create trigger notifications_dispatch_push
  after insert on public.notifications
  for each row execute function private.dispatch_push();

-- -----------------------------------------------------------------------------
-- Schedules
-- -----------------------------------------------------------------------------

create extension if not exists pg_cron;

select cron.schedule(
  'between-us-due-reminders',
  '*/5 * * * *',
  $$select private.enqueue_due_reminders();$$
);

select cron.schedule(
  'between-us-weekly-catchup',
  '0 17 * * 4',
  $$select private.enqueue_weekly_catchup_prompts();$$
);
