# End-to-end tests

`playwright.config.ts` runs against the local stack (below). `playwright.prod.config.ts` runs the same story
against the deployed site, but only as an approved, temporary test run: see
[docs/production-deployment.md](../../docs/production-deployment.md#end-to-end-tests-against-production).

The suite drives the real app in Chromium with two people (founder on desktop,
friend on a phone-sized viewport) plus an outsider account, against the **local**
Supabase stack. Global setup refuses any non-loopback database or API URL.

Covered: sign-in redirect, founder gate and space creation, email-bound invite
link, outsider isolation, friend account creation through `accept-invite`,
single-use links, realtime messages, connection status, call invitation
accept flow, reminders, life updates, Someday, Arabic/RTL, axe (WCAG 2.1 AA,
serious/critical) on 9 screens, no horizontal overflow on mobile, PWA assets.

## Run

1. `npm run db:start` (local Supabase) and `npm run db:reset`.
2. Serve the Edge Functions locally:
   `SUPABASE_URL=<local API> SUPABASE_SERVICE_ROLE_KEY=<local key> npm run fn:serve-local`
3. Build the app against the test gateway (port 54400 joins the API and the functions):
   `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54400 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<local publishable key> npm run build`
4. `LOCAL_SERVICE_ROLE_KEY=<local key> npm run e2e`

Playwright starts the gateway (`tests/e2e/gateway.mjs`) and `next start` itself.
Local keys come from `npx supabase status`; never use production keys here.
