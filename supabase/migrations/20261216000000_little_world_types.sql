-- =============================================================================
-- BETWEEN US — Our Little World, Voice and Play: notification types & preferences
-- Enum values are added in their own migration so later migrations can use them.
-- =============================================================================

alter type public.notification_type add value if not exists 'adventure';
alter type public.notification_type add value if not exists 'letter';
alter type public.notification_type add value if not exists 'moment';
alter type public.notification_type add value if not exists 'celebration';

-- One switch for each new family. Defaults on; quiet hours still govern push.
alter table public.notification_preferences
  add column if not exists little_world boolean not null default true,
  add column if not exists play boolean not null default true;

grant update (little_world, play) on public.notification_preferences to authenticated;
