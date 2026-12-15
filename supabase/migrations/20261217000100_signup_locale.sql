-- Migration: keep the language chosen at sign-up.
--
-- Bug: the sign-up form sends the visitor's language in the account metadata ("locale"),
-- but the profile was always created with the default 'en'. Signing in then set the
-- language cookie from the profile, so someone who signed up in Arabic was switched to
-- English. New profiles now take 'ar' or 'en' from the metadata; anything else (or none)
-- keeps the default. Existing profiles are not changed.

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  insert into public.profiles (id, display_name, locale)
  values (new.id, left(coalesce(v_name, ''), 60),
          case when v_locale in ('en', 'ar') then v_locale else 'en' end)
  on conflict (id) do nothing;
  return new;
end;
$$;
