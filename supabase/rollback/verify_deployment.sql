-- Read-only post-deployment verification. Every check returns expected vs actual.
with checks(check_name, expected, actual) as (
  values
  ('public tables',                 '24', (select count(*)::text from pg_tables where schemaname = 'public')),
  ('public tables with RLS',        '24', (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
                                             where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity)),
  ('private.space_invite_tokens RLS','true', (select relrowsecurity::text from pg_class where oid = 'private.space_invite_tokens'::regclass)),
  ('private.app_config RLS',        'true', (select relrowsecurity::text from pg_class where oid = 'private.app_config'::regclass)),
  ('push RPCs hidden from users',   '0',  (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                                             where n.nspname = 'public' and p.proname like 'push\_%'
                                               and has_function_privilege('authenticated', p.oid, 'execute'))),
  ('invite redeem RPCs hidden',     '0',  (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                                             where n.nspname = 'public' and p.proname like 'invite\_%'
                                               and (has_function_privilege('authenticated', p.oid, 'execute')
                                                    or has_function_privilege('anon', p.oid, 'execute')))),
  ('public RLS policies',           '57', (select count(*)::text from pg_policies where schemaname = 'public')),
  ('storage policies (between-us)', '3',  (select count(*)::text from pg_policies where schemaname = 'storage' and policyname like 'between-us media:%')),
  ('API functions (public)',        '22', (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public')),
  ('enum types (public)',           '14', (select count(*)::text from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype = 'e')),
  ('private functions',             '34', (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private')),
  ('indexes public+private',        '56', (select count(*)::text from pg_indexes where schemaname in ('public', 'private'))),
  ('triggers on public tables',     '34', (select count(*)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid
                                             join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal)),
  ('auth.users trigger',            'on_auth_user_created', (select string_agg(tgname, ',') from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal)),
  ('buckets',                       'images:false:10485760,voice:false:15728640',
                                    (select string_agg(id || ':' || public || ':' || file_size_limit, ',' order by id) from storage.buckets)),
  ('realtime tables',               '12', (select count(*)::text from pg_publication_tables where pubname = 'supabase_realtime')),
  ('cron jobs',                     'between-us-due-reminders@*/5 * * * *,between-us-weekly-catchup@0 17 * * 4',
                                    (select string_agg(jobname || '@' || schedule, ',' order by jobname) from cron.job)),
  ('cron jobs active',              '2',  (select count(*)::text from cron.job where active)),
  ('service_role DML on public tables','24', (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
                                             and has_table_privilege('service_role', c.oid, 'select')
                                             and has_table_privilege('service_role', c.oid, 'insert')
                                             and has_table_privilege('service_role', c.oid, 'update')
                                             and has_table_privilege('service_role', c.oid, 'delete'))),
  ('anon table privileges (public)','0',  (select count(*)::text from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public')),
  ('anon executable functions',     '0',  (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                                             where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute'))),
  ('definer fns w/o search_path',   '0',  (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                                             where n.nspname in ('public', 'private') and p.prosecdef
                                               and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))),
  ('extensions',                    'pg_cron,pg_net,pg_stat_statements,pgcrypto,plpgsql,supabase_vault,uuid-ossp',
                                    (select string_agg(extname, ',' order by extname) from pg_extension)),
  ('vault: push dispatch secret',   'true', (select (count(*) = 1)::text from vault.secrets where name = 'between_us_push_secret')),
  ('vault: other secrets',          '0',  (select count(*)::text from vault.secrets where name not in ('between_us_push_secret', 'between_us_functions_url'))),
  ('auth users (none yet)',         '0',  (select count(*)::text from auth.users)),
  ('storage objects (none yet)',    '0',  (select count(*)::text from storage.objects)),
  ('spaces (none yet)',             '0',  (select count(*)::text from public.friendship_spaces))
)
select check_name, expected, actual, case when expected = actual then 'PASS' else 'FAIL' end as result
from checks;
