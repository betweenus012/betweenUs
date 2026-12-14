#!/usr/bin/env bash
# Two sessions try to become the second member at the same moment, against a
# space that already has one member. Exactly one may succeed.
# Usage: DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres ./two_member_race.sh
# Runs against the LOCAL stack only; it refuses any non-local host.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
case "$DB_URL" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "refusing non-local DB_URL" >&2; exit 2;; esac

A=aaaaaaaa-0000-0000-0000-00000000000a
X=aaaaaaaa-0000-0000-0000-00000000000b
Y=aaaaaaaa-0000-0000-0000-00000000000c
cleanup() { psql "$DB_URL" -qAt -c "delete from public.friendship_spaces; delete from private.app_config where key = 'founder_email'; delete from auth.users where id in ('$A','$X','$Y');" >/dev/null; }
trap cleanup EXIT
cleanup

psql "$DB_URL" -qAt -v ON_ERROR_STOP=1 <<SQL >/dev/null
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('$A','race-a@example.com','authenticated','authenticated',now()),
  ('$X','race-x@example.com','authenticated','authenticated',now()),
  ('$Y','race-y@example.com','authenticated','authenticated',now());
insert into private.app_config (key, value) values ('founder_email','race-a@example.com') on conflict (key) do update set value = excluded.value;
select set_config('request.jwt.claims', '{"sub":"$A"}', false);
select public.create_space('Race');
SQL

join_sql() { cat <<SQL
begin;
insert into public.friendship_members (space_id, user_id)
  select id, '$1' from public.friendship_spaces;
select pg_sleep(1.5);
commit;
SQL
}

set +e
join_sql "$X" | psql "$DB_URL" -qAt -v ON_ERROR_STOP=1 >/tmp/race_x.log 2>&1 & PX=$!
sleep 0.3
join_sql "$Y" | psql "$DB_URL" -qAt -v ON_ERROR_STOP=1 >/tmp/race_y.log 2>&1 & PY=$!
wait $PX; RX=$?; wait $PY; RY=$?
set -e

COUNT=$(psql "$DB_URL" -qAt -c "select count(*) from public.friendship_members")
STORED=$(psql "$DB_URL" -qAt -c "select member_count from public.friendship_spaces")
echo "session X exit=$RX, session Y exit=$RY, members=$COUNT, member_count=$STORED"
grep -h "ERROR" /tmp/race_x.log /tmp/race_y.log || true
if [ "$COUNT" = "2" ] && [ "$STORED" = "2" ] && [ $((RX + RY)) -gt 0 ] && { [ $RX -eq 0 ] || [ $RY -eq 0 ]; }; then
  echo "PASS: exactly one concurrent join succeeded"
else
  echo "FAIL"; exit 1
fi
