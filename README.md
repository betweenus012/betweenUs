# BETWEEN US

*Being busy shouldn't mean being disconnected.*

Live: **https://between-us-olive-six.vercel.app**

A private space for exactly two friends: shared time, messages, life updates, reminders, someday plans and a
gentle connection status. It is an installable PWA in Arabic and English, with Asia/Riyadh as the default time zone.

Stack: Next.js (App Router) · TypeScript · Tailwind · Supabase (Postgres, Auth, Realtime, Storage, Edge Functions,
Vault, pg_cron, pg_net) · Zod · React Hook Form · Web Push.

## Onboarding (no public registration)

1. The founder's account is created in the Supabase Dashboard (**Authentication → Users → Add user**, with
   *Auto Confirm User* checked) using the email stored in `private.app_config.founder_email`.
2. The founder signs in and creates the space. The database rejects anyone else (see
   [docs/production-deployment.md](docs/production-deployment.md#founder-gate-enforced-by-the-database)).
3. In **Settings → Invite**, the founder creates a private link for the friend's email and sends it to them directly.
4. The friend opens the link and chooses a password. The `accept-invite` function creates an account for that one email only and
   adds it to the space. The space is then complete: it never holds more than two members.

## Environment variables (Vercel)

| Name | Value |
|------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xanqvrgdsuqrkxhxauls.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the project's publishable key (`sb_publishable_…`) |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | `Asia/Riyadh` |

The app needs no server secret: privileged work runs in Supabase Edge Functions, where Supabase injects the service key
itself. Web Push keys are generated inside Supabase.

## Development

```bash
npm install
npm run db:start          # local Supabase (Docker)
npm run db:reset          # apply supabase/migrations locally
npm run dev
```

Checks:

- `npm run lint`
- `npx tsc --noEmit`
- `npm test` (Vitest)
- `npm run db:test` (pgTAP)
- `npm run fn:check` and `npm run fn:unit` (Edge Functions, Deno)
- End-to-end against the local stack: see [tests/e2e/README.md](tests/e2e/README.md)
- End-to-end against production (approved, temporary test accounts only): see
  [docs/production-deployment.md](docs/production-deployment.md#end-to-end-tests-against-production)

`npm run verify:env` refuses to continue if the Supabase settings point at any project other than `xanqvrgdsuqrkxhxauls`.

## Deployment record

See [docs/production-deployment.md](docs/production-deployment.md). It covers the migration checksums, configuration, Edge Functions,
verification results and rollback.
