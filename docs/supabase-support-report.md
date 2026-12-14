# Supabase support report — Auth "Allow new users to sign up" change not taking effect

**Project reference:** `xanqvrgdsuqrkxhxauls` ("betweenus012's Project", region ap-southeast-1, Postgres 17.12.0.002, status ACTIVE_HEALTHY)
**Organisation:** `zqbdeadislwybpcnwrqk` (Free plan)
**Auth server version (from auth logs):** GoTrue v2.199.0

## Expected
After turning off **Authentication → Sign In / Providers → User Signups → "Allow new users to sign up"** and saving (done at least twice by the owner on 2026-12-14, the second attempt shortly before 14:59 UTC):

`GET https://xanqvrgdsuqrkxhxauls.supabase.co/auth/v1/settings` → `"disable_signup": true`

## Actual
`"disable_signup": false` on every read-only check from 14:18 UTC to 15:03 UTC (more than 40 checks, every 10 s during 14:51–14:54 and 14:59–15:02). Responses are not cached (`cf-cache-status: DYNAMIC`, cache-busting query string).

| Time (UTC) | `disable_signup` | Request id |
|---|---|---|
| 14:56:09 | false | (cf-cache-status DYNAMIC) |
| 14:57:05 | false | — |
| 14:59:03 | false | `01a27510-7673-737d-9a9b-bc3d77a5729a` |
| 15:02:24 | false | (poll) |
| 15:03:02 | false | `01a27514-1a00-7f5b-a63f-82ce0e361a65` |

## Log evidence (project log explorer, 2026-12-14)
- **auth_logs:** the only `"msg":"reloading api with new configuration"` (component `reloader`, `notify_enabled: true`) is at **12:41:45**, during initial provisioning. There is **no configuration reload after that**, i.e. no auth config change has reached the auth service since the project was created.
- **edge_logs:** the dashboard opened the project at **14:53:10 and 14:53:59** (`@supabase-infra/mgmt-api/v1.1075.2` → `/admin/v1/network-bans/retrieve`, `/auth/v1/health`, `/rest-admin/v1/ready`) and loaded the providers page at **14:54:08** (`GET /auth/v1/admin/custom-providers`, Windows/Chrome, status 200).
- **No further dashboard or management-API traffic** for this project appears in auth or edge logs after 14:54:09 (checked through 15:03).

## What has NOT been done
- No migrations applied; `supabase_migrations` schema does not exist; 0 public tables.
- No auth users, no storage buckets or objects, no Vault secrets.
- No Management API write calls; no configuration changes from tools. All diagnostics were read-only (`/auth/v1/settings` GETs, log queries, catalog `SELECT`s).

## What we need Support to investigate
1. Whether the dashboard save for `disable_signup` (Auth config `PATCH /v1/projects/xanqvrgdsuqrkxhxauls/config/auth`) was received and stored for this project, and if so why it was **not propagated** to the auth service (no reload event since 12:41:45).
2. If it was not stored: whether the dashboard save is failing for this project or for Free-plan projects (no error was visibly confirmed to the owner).
3. The current **stored** value of `disable_signup` versus the **running** value.

## Optional owner-side check (read-only)
With a personal access token from https://supabase.com/dashboard/account/tokens :
```bash
curl -s -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" https://api.supabase.com/v1/projects/xanqvrgdsuqrkxhxauls/config/auth | grep -o '"disable_signup":[a-z]*'
```
If this prints `true` while `/auth/v1/settings` prints `false`, the problem is propagation (platform-side).
