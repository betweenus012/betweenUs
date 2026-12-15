-- The language chosen at sign-up becomes the profile language.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('b0000000-0000-0000-0000-000000000001', 'ar@example.com', 'authenticated', 'authenticated', '{"display_name":"رؤى","locale":"ar"}'),
  ('b0000000-0000-0000-0000-000000000002', 'en@example.com', 'authenticated', 'authenticated', '{"locale":"en"}'),
  ('b0000000-0000-0000-0000-000000000003', 'xx@example.com', 'authenticated', 'authenticated', '{"locale":"fr"}');
select is((select locale from public.profiles where id = 'b0000000-0000-0000-0000-000000000001'), 'ar', 'Arabic sign-up keeps Arabic');
select is((select locale from public.profiles where id = 'b0000000-0000-0000-0000-000000000002'), 'en', 'English sign-up keeps English');
select is((select locale from public.profiles where id = 'b0000000-0000-0000-0000-000000000003'), 'en', 'unknown language falls back to English');
select * from finish();
rollback;
