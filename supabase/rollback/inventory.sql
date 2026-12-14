-- Read-only inventory of everything the BETWEEN US migrations touch.
-- Used to compare production before deploy, a pristine database, and a
-- database after migrate + rollback.
select json_build_object(
  'public_tables',      (select count(*) from pg_tables where schemaname = 'public'),
  'public_functions',   (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
  'public_types',       (select count(*) from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype = 'e'),
  'private_schema',     (select count(*) from pg_namespace where nspname = 'private'),
  'cron_schema',        (select count(*) from pg_namespace where nspname = 'cron'),
  'net_schema',         (select count(*) from pg_namespace where nspname = 'net'),
  'buckets',            (select count(*) from storage.buckets),
  'storage_policies',   (select count(*) from pg_policies where schemaname = 'storage'),
  'public_policies',    (select count(*) from pg_policies where schemaname = 'public'),
  'auth_user_triggers', (select count(*) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal),
  'realtime_tables',    (select count(*) from pg_publication_tables where pubname = 'supabase_realtime'),
  'vault_secrets',      (select count(*) from vault.secrets),
  'extensions',         (select string_agg(extname, ',' order by extname) from pg_extension)
) as inventory;
