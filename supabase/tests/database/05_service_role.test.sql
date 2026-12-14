-- Edge Functions use the service role for direct table access (push-keys,
-- accept-invite). Recent projects do not grant it by default: migration 0010 does.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
     and not (has_table_privilege('service_role', c.oid, 'select')
          and has_table_privilege('service_role', c.oid, 'insert')
          and has_table_privilege('service_role', c.oid, 'update')
          and has_table_privilege('service_role', c.oid, 'delete'))),
  0, 'service_role can read and write every public table');

select is(
  (select count(*)::int from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'),
  0, 'anon still has no table privileges');

select ok(not has_table_privilege('authenticated', 'public.friendship_members', 'insert'),
  'authenticated still cannot insert members directly');

select * from finish();
rollback;
