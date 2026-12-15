# BETWEEN US — product and UX audit (2026-12-15)

Method: the production database and auth logs were read (read-only) to reconstruct what happened to the real
accounts; every screen was captured on a phone (390×844) and desktop (1280×860) against a local stack holding a
complete two-person space; every component was read. Status column: **fixed** in this branch, or **open**.

## P0 — broken core flows

| # | Problem | Root cause | Status |
|---|---------|-----------|--------|
| 1 | A signed-in person who "went through the invitation" lands on *Waiting for an invitation* and stays there. | The accounts were created in the Supabase Dashboard (*Invite user* / *Add user*). That only creates a login: membership of the space is created **only** by the founder's in-app invitation. In production the founder account (`founder_email`) has never been created, so no space exists and no in-app invitation was ever made. The welcome screen said nothing about any of this, and an invited person who signed in without the link had no way to accept. | fixed (welcome explains the exact state; a pending invitation for your email can be accepted right there) |
| 2 | Dashboard invitation emails left people on the sign-in page with no session and no password. | Supabase sends those links with the session in the URL fragment; the app's PKCE client ignored it. | fixed (eec41f9, deployed) |
| 3 | On phones the message composer is covered by the tab bar: you cannot see or tap where to type. | The chat column is sized to the full viewport while the fixed tab bar sits on top of its bottom 5 rem. Tests typed with the keyboard, so they never noticed. | fixed |
| 4 | Forgotten password = locked out (only the Dashboard could help). | No recovery flow. | fixed (*Forgot password?* → email link → choose a new password) |
| 5 | Invitation links pointed at `localhost:3000` locally baked builds. | `NEXT_PUBLIC_SITE_URL` from `.env.local` leaked into builds. | fixed (eec41f9) |

## P1 — features that work but mislead

| # | Problem | Status |
|---|---------|--------|
| 6 | Home shows the friend's status twice (header line and status panel) and your own status as a third line. | fixed |
| 7 | Home is ten stacked sections of equal weight; free slots are listed again under *Next together* and again on Our Time. Nothing reads as "you two, right now". | fixed (redesign) |
| 8 | Someday: the status filter labelled *All* hides completed ideas. | fixed (*Open* / *All* / per status) |
| 9 | Photo update composer creates a new object URL on every keystroke (memory leak). | fixed |
| 10 | Notifications stay unread while you read them; the bell badge never clears without *Mark all as read*. | fixed (opening the page marks them read after you've seen them) |
| 11 | Buttons wrap onto two lines on phones (*Add reminder*, *Share an update*, *Mark all as read*) and headers collide with titles. | fixed (redesign) |
| 12 | Settings is one long form; the push switch, "send push" toggle and per-type toggles look identical; the password field is cramped. | fixed (redesign) |
| 13 | Messages: actions are hidden behind a small "…" with no long-press; reactions render as tiny pills. | improved (larger targets, menu anchored to the bubble) |

## P2 — visual identity

The UI was a dark, generic dashboard: the same hairline section with an uppercase eyebrow on every screen, square
outline buttons, pill chips everywhere, no hierarchy between what matters (each other) and what is utility
(settings, filters). The redesign (see below) replaces the primitives and recomposes every screen.

## Verified working (no change needed)

Founder gate and two-member limit (database tests), email-bound single-use invitation links, account creation via
`accept-invite`, realtime messages, replies, reactions, saved messages, voice and photo upload paths, availability
overlap and suggestions, plan invitations (accept / decline / reschedule / cancel / .ics), reminders with
acknowledgement, life updates with comments and reactions, weekly catch-up, Arabic RTL, Web Push delivery
(production run), PWA manifest and service worker.

## Open

- The founder account for `betweenus062@gmail.com` must be created (Dashboard → *Invite user* now works end to end:
  the email link signs in, asks for a password, and the founder can create the space). Changing the founder email
  needs the owner's approval and was not done.
- Migration `20261215010000_invite_for_signed_in_email.sql` (accept a pending invitation for your confirmed email
  from the welcome screen) is tested locally but **not applied to production** until the owner approves it. Until
  then, production falls back to the invitation link (which works).
- Password recovery needs `https://between-us-olive-six.vercel.app/**` in Supabase Auth → URL Configuration →
  Redirect URLs (the reset link returns to `/auth/callback`).

## Sign-up (2026-12-15)

- Normal sign-up at `/signup` and on the invitation page; every new address is confirmed by email
  (production: "Confirm email" is on, sign-ups are allowed). The old `accept-invite` *redeem* action, which
  created already-confirmed accounts, is retired in code; the deployed function still has it until it is
  redeployed (owner approval).
- **Open: email delivery.** Production uses Supabase's built-in mailer, which only delivers to members of the
  Supabase organization and a few messages per hour. Confirmation and password-reset emails to anyone else are
  refused. A custom SMTP provider (Supabase → Authentication → Emails → SMTP settings) is required before
  people outside the team can sign up.
