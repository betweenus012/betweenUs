# BETWEEN US — Production migration review

**Target:** Supabase project `xanqvrgdsuqrkxhxauls` (`https://xanqvrgdsuqrkxhxauls.supabase.co`, Southeast Asia / Singapore, Postgres 17.12, Free plan)
**Branch:** `claude/brave-volta-tj1cm4`
**Status:** Prepared and tested locally. **Nothing has been applied to production.**

---

## 1. Migration files

Eight files in `supabase/migrations/`, applied in filename order. Their full contents are reproduced verbatim in the [Appendix](#appendix--full-migration-contents). The checksums let you confirm that what gets applied is exactly what you reviewed. I re-check them immediately before applying.

| # | File | SHA-256 |
|---|------|---------|
| 1 | `20261214120000_foundation.sql` | `39cd22c74c119b41311d38bea064c0d32e1a8e8d4de038573a94b7eb4bd71697` |
| 2 | `20261214120100_availability.sql` | `153ab021c8a7785e0a1d7e1323646d95bf75aed8c6a449ffaab840ee201a60d4` |
| 3 | `20261214120200_messages.sql` | `be024aea7bf2cc4ba0fdb566e7af76e59251a458dc99c5911972aa3fc8ec9dce` |
| 4 | `20261214120300_life_updates.sql` | `24394fb9b64a80d9841f8ad762e201bce359af7bc59a13ecb0c083163a7902fb` |
| 5 | `20261214120400_reminders_plans_events.sql` | `28bf8cf56071d8b885f8ebbf1bccd52decb672a7b520536cbf4fc16f22632875` |
| 6 | `20261214120500_daily_experience.sql` | `4e4393dc3cefbdba7f19d2f85130762b79159f4a948190920ad6bd10fc0a4f94` |
| 7 | `20261214120600_storage.sql` | `69e18f8fdfe76c403bc9f802b0fcc76003e3203c30545683f4c9774375f1eae9` |
| 8 | `20261214120700_realtime_cron_push.sql` | `a71bb20cd757eabb3b00c70cb0fdc3021396bd26a73506a0265d727e4e38af5c` |

## 2. Production objects that will be created or modified

The current production state was verified read-only on 2026-12-14, and it matches a pristine Supabase database exactly:
- 0 tables, functions, enum types, policies, buckets or files;
- 0 auth users and 0 triggers on `auth.users`;
- 0 realtime tables and 0 Vault secrets;
- no migration history;
- extensions: `pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp`.

### Created (new objects)
| Kind | Count | Details |
|------|------:|---------|
| Schema | 1 | `private` (not exposed through the API; holds helper functions and invite-token hashes) |
| Tables in `public` | 24 | profiles, friendship_spaces, friendship_members, space_invites, availability, availability_notes, conversations, messages, message_reactions, saved_messages, conversation_reads, life_updates, update_attachments, update_comments, update_reactions, saved_updates, reminders, shared_plans, plan_invitations, connection_status, weekly_catchups, notifications, notification_preferences, push_subscriptions |
| Table in `private` | 1 | `space_invite_tokens` (SHA-256 hashes only; RLS on, no grants) |
| Enum types | 14 | member_role, invite_status, availability_kind, availability_recurrence, message_kind, update_kind, attachment_kind, reminder_category, plan_category, plan_status, event_kind, event_status, connection_state, notification_type |
| API functions (RPC) | 13 | listed in §4.5 |
| Private functions | 32 | helpers and trigger functions (§4.3) |
| RLS policies | 57 on `public` tables + 3 on `storage.objects` | §4.1, §4.2 |
| Indexes | 55 | PKs, uniques, FK and query indexes |
| Extensions | 2 | `pg_net` (creates schema `net`) and `pg_cron` (creates schema `cron`) |
| Scheduled jobs | 2 | §4.4 |

### Modified (existing platform objects)
| Object | Change | Reversible |
|--------|--------|------------|
| `auth.users` | **adds** trigger `on_auth_user_created` (creates profile + notification preferences). No columns or rows changed. | Yes: `drop trigger` |
| `storage.buckets` | **inserts** 2 rows: `images` (private, 10 MB, image MIME types) and `voice` (private, 15 MB, audio MIME types) | Yes, while empty |
| `storage.objects` | **adds** 3 RLS policies (scoped to those two buckets only) | Yes: `drop policy` |
| publication `supabase_realtime` | **adds** 12 tables (§4.6) | Yes: automatic on table drop |
| `supabase_migrations.schema_migrations` | created by the deploy tool; 8 history rows | Yes |

Nothing is dropped, altered or deleted in any existing schema. No auth configuration is changed by the migrations.

## 3. Backup / recovery point

**No Supabase recovery point is available.** Per the Supabase docs, daily backups exist only on Pro, Team and Enterprise plans, and point-in-time recovery is a paid add-on. This organisation is on the **Free** plan. Supabase's recommendation for Free projects is to export regularly with `supabase db dump`.

Why it's still safe to proceed, and what to do:
1. **There is no user data to lose.** Production holds no user-created objects, no users and no files. The pre-migration state is the platform default, recorded above by `supabase/rollback/inventory.sql`.
2. **A tested rollback replaces the backup.** `supabase/rollback/20261214_initial_schema_down.sql` restores that exact inventory. I tested it locally:
   - after all 8 migrations (with data present);
   - from partial states (after migrations 1, 4 and 7);
   - with files present in storage, where it refuses and changes nothing, so files are never orphaned.

   After each run, the inventory matched pristine exactly, and auth users were kept.
3. **An optional off-site schema snapshot.** If you want one anyway, run it from your own computer. This container can't reach the database port; only the HTTPS API host is allowed. You'll need the database password (Dashboard → Project Settings → Database). Never commit the output.

   Log in to the Supabase CLI:
   ```bash
   npx supabase login
   ```
   Link this folder to the project:
   ```bash
   npx supabase link --project-ref xanqvrgdsuqrkxhxauls
   ```
   Dump the schema:
   ```bash
   npx supabase db dump --linked -f backup_schema_pre_between_us.sql
   ```
   Dump the data (empty today):
   ```bash
   npx supabase db dump --linked --data-only -f backup_data_pre_between_us.sql
   ```
4. **Once real data exists**, the rollback is no longer appropriate (it deletes the BETWEEN US tables). From then on, take regular `db dump` exports, or upgrade to Pro for daily backups. All later schema changes will be forward-only migrations.

## 4. Security review

### 4.1 Row-level security (tables)

Verified by catalog queries on the migrated local database:
- **RLS:** every `public` table has RLS enabled (24/24).
- **Signed-out access:** the `anon` role has **no privileges** on any table and **cannot execute** any function.
- **Elevated-privilege functions:** every `SECURITY DEFINER` function pins `search_path = ''`, so it can't be hijacked through the search path.
- **Write rules:**
  - Writes from signed-in users are limited to **specific columns**. Server-controlled fields (ids, `space_id` on child rows, timestamps, `completed_by`, `attachment_mime`/`attachment_size`, invitation status…) can't be set by clients.
  - `space_id` on messages, reactions, comments and attachments is always derived by trigger from the parent row, never trusted from the client.
- **Membership checks:** all use `private.is_space_member()` / `private.shares_space_with()`, which read `friendship_members` for the signed-in user.

| Table | Policy | Command | Roles |
|-------|--------|---------|-------|
| availability | availability: delete own | DELETE | authenticated |
| availability | availability: insert own | INSERT | authenticated |
| availability | availability: members read | SELECT | authenticated |
| availability | availability: update own | UPDATE | authenticated |
| availability_notes | availability_notes: owner only | ALL | authenticated |
| connection_status | status: set own | INSERT | authenticated |
| connection_status | status: members read | SELECT | authenticated |
| connection_status | status: update own | UPDATE | authenticated |
| conversation_reads | conversation_reads: owner only | ALL | authenticated |
| conversations | conversations: members read | SELECT | authenticated |
| friendship_members | members: members read | SELECT | authenticated |
| friendship_spaces | spaces: members read | SELECT | authenticated |
| friendship_spaces | spaces: members rename | UPDATE | authenticated |
| life_updates | updates: author deletes | DELETE | authenticated |
| life_updates | updates: post as self | INSERT | authenticated |
| life_updates | updates: members read | SELECT | authenticated |
| life_updates | updates: author edits | UPDATE | authenticated |
| message_reactions | reactions: remove own | DELETE | authenticated |
| message_reactions | reactions: add own | INSERT | authenticated |
| message_reactions | reactions: members read | SELECT | authenticated |
| messages | messages: send as self | INSERT | authenticated |
| messages | messages: members read | SELECT | authenticated |
| notification_preferences | preferences: owner only | SELECT | authenticated |
| notification_preferences | preferences: owner updates | UPDATE | authenticated |
| notifications | notifications: recipient deletes | DELETE | authenticated |
| notifications | notifications: recipient reads | SELECT | authenticated |
| notifications | notifications: recipient marks read | UPDATE | authenticated |
| plan_invitations | invitations: members read | SELECT | authenticated |
| profiles | profiles: read self and partner | SELECT | authenticated |
| profiles | profiles: update self | UPDATE | authenticated |
| push_subscriptions | push: owner deletes | DELETE | authenticated |
| push_subscriptions | push: owner reads | SELECT | authenticated |
| reminders | reminders: creator deletes | DELETE | authenticated |
| reminders | reminders: members create as self | INSERT | authenticated |
| reminders | reminders: members read | SELECT | authenticated |
| reminders | reminders: members update | UPDATE | authenticated |
| saved_messages | saved_messages: owner only | ALL | authenticated |
| saved_updates | saved_updates: owner only | ALL | authenticated |
| shared_plans | plans: creator deletes | DELETE | authenticated |
| shared_plans | plans: members create as self | INSERT | authenticated |
| shared_plans | plans: members read | SELECT | authenticated |
| shared_plans | plans: members update | UPDATE | authenticated |
| space_invites | invites: members read | SELECT | authenticated |
| update_attachments | attachments: author removes | DELETE | authenticated |
| update_attachments | attachments: author adds | INSERT | authenticated |
| update_attachments | attachments: members read | SELECT | authenticated |
| update_comments | comments: author deletes | DELETE | authenticated |
| update_comments | comments: post as self | INSERT | authenticated |
| update_comments | comments: members read | SELECT | authenticated |
| update_comments | comments: author edits | UPDATE | authenticated |
| update_reactions | update_reactions: remove own | DELETE | authenticated |
| update_reactions | update_reactions: add own | INSERT | authenticated |
| update_reactions | update_reactions: members read | SELECT | authenticated |
| weekly_catchups | catchups: delete own | DELETE | authenticated |
| weekly_catchups | catchups: write own | INSERT | authenticated |
| weekly_catchups | catchups: own drafts and shared answers | SELECT | authenticated |
| weekly_catchups | catchups: update own | UPDATE | authenticated |

What each person can and can't do:
- **Own data only:**
  - availability, connection status and catch-ups;
  - profile edits;
  - deleting their own messages, updates, comments, reactions and media.
- **No impersonation:** `user_id`/`sender_id`/`author_id`/`created_by` must equal the signed-in user (tested).
- **Owner-only private data:** availability notes, saved messages and updates, read positions (so no read receipts), notifications, notification preferences, push subscriptions.
- **Shared by design:**
  - reminders and Someday plans: both can edit or complete them; only the creator can delete;
  - catch-ups, after submission (drafts are private).
- **Never directly writable:** memberships, invites and call/meetup invitations change only through validated functions.

### 4.2 Storage policies
| Bucket | Public | Size limit | Allowed types |
|--------|--------|-----------:|---------------|
| `images` | no | 10 MB | image/jpeg, png, webp, gif, heic, heif |
| `voice` | no | 15 MB | audio/webm, ogg, mp4, mpeg, aac, wav, x-m4a |

Path layout: `<space_id>/<uploader_id>/<area>/<file>`.

| Policy on `storage.objects` | Command | Rule |
|---|---|---|
| between-us media: members read | SELECT | bucket is images/voice **and** the reader is a member of `<space_id>` |
| between-us media: upload to own folder | INSERT | bucket is images/voice **and** `<uploader_id>` = signed-in user **and** member of `<space_id>` |
| between-us media: delete own | DELETE | bucket is images/voice **and** `<uploader_id>` = signed-in user |

- **No UPDATE policy:** files can't be overwritten.
- **Signed URLs only:** the buckets are private, so files are served through signed URLs.
- **Attachment checks:** a message or attachment row can only reference an object that already exists in the uploader's own folder. MIME type and size are copied from Storage's server-side metadata (tested: a client-supplied `text/html` is ignored).
- **Scope:** the policies are limited to these two buckets and don't affect any other bucket.

### 4.3 Triggers
| Table | Trigger | Timing | Function |
|-------|---------|--------|----------|
| `auth.users` | on_auth_user_created | AFTER INSERT | `private.handle_new_user` |
| `public.availability` | availability_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.availability_notes` | availability_notes_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.connection_status` | connection_status_notify | AFTER INSERT/UPDATE | `private.notify_on_status` |
| `public.connection_status` | connection_status_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.friendship_members` | friendship_members_count_del | AFTER DELETE | `private.friendship_members_count` |
| `public.friendship_members` | friendship_members_count_ins | AFTER INSERT | `private.friendship_members_count` |
| `public.friendship_members` | friendship_members_guard_update | BEFORE UPDATE | `private.friendship_members_guard_update` |
| `public.friendship_members` | friendship_members_notify | AFTER INSERT | `private.notify_on_member_joined` |
| `public.friendship_spaces` | friendship_spaces_create_conversation | AFTER INSERT | `private.create_space_conversation` |
| `public.friendship_spaces` | friendship_spaces_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.life_updates` | life_updates_notify | AFTER INSERT | `private.notify_on_life_update` |
| `public.life_updates` | life_updates_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.message_reactions` | message_reactions_set_space | BEFORE INSERT | `private.message_reactions_set_space` |
| `public.messages` | messages_before_insert | BEFORE INSERT | `private.messages_before_insert` |
| `public.messages` | messages_notify | AFTER INSERT | `private.notify_on_message` |
| `public.notification_preferences` | notification_preferences_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.notifications` | notifications_dispatch_push | AFTER INSERT | `private.dispatch_push` |
| `public.plan_invitations` | plan_invitations_notify | AFTER INSERT/UPDATE | `private.notify_on_invitation` |
| `public.plan_invitations` | plan_invitations_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.profiles` | profiles_create_notification_preferences | AFTER INSERT | `private.create_notification_preferences` |
| `public.profiles` | profiles_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.reminders` | reminders_before_write | BEFORE INSERT/UPDATE | `private.reminders_before_write` |
| `public.reminders` | reminders_notify | AFTER INSERT | `private.notify_on_reminder` |
| `public.reminders` | reminders_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.shared_plans` | shared_plans_before_write | BEFORE INSERT/UPDATE | `private.shared_plans_before_write` |
| `public.shared_plans` | shared_plans_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.update_attachments` | update_attachments_before_insert | BEFORE INSERT | `private.update_attachments_before_insert` |
| `public.update_comments` | update_comments_notify | AFTER INSERT | `private.notify_on_comment` |
| `public.update_comments` | update_comments_set_space | BEFORE INSERT | `private.set_space_from_update` |
| `public.update_comments` | update_comments_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |
| `public.update_reactions` | update_reactions_set_space | BEFORE INSERT | `private.set_space_from_update` |
| `public.weekly_catchups` | weekly_catchups_before_write | BEFORE INSERT/UPDATE | `private.weekly_catchups_before_write` |
| `public.weekly_catchups` | weekly_catchups_notify | AFTER INSERT/UPDATE | `private.notify_on_catchup` |
| `public.weekly_catchups` | weekly_catchups_set_updated_at | BEFORE UPDATE | `private.set_updated_at` |

Notes:
- **Two-member guard:** `friendship_members_count_ins` increments `friendship_spaces.member_count`, which has `CHECK (member_count between 0 and 2)`. The update row-locks the space, so concurrent joins are serialised. A real two-session race test confirms exactly one of two simultaneous joins succeeds.
- **Server-stamped fields:**
  - `reminders_before_write` stamps `completed_at/by` and `acknowledged_at/by`, counts reschedules, and rejects assignees who aren't members.
  - `weekly_catchups_before_write` stamps `submitted_at`.
- **Notifications:** created only by `*_notify` triggers. They respect per-type preferences and never notify you about your own actions.
- **Push dispatch:** `notifications_dispatch_push` hands each notification to the `send-push` Edge Function. It does **nothing** until two Vault secrets are configured, which is a separate step needing your approval. Errors never block the in-app notification.

### 4.4 Scheduled jobs (pg_cron, UTC)
| Job | Schedule | Action |
|-----|----------|--------|
| `between-us-due-reminders` | `*/5 * * * *` (every 5 min) | `private.enqueue_due_reminders()`: notifies once per reminder when its notify time arrives (`FOR UPDATE SKIP LOCKED`, `notified_at` prevents duplicates; tested) |
| `between-us-weekly-catchup` | `0 17 * * 4` (Thu 20:00 Asia/Riyadh) | `private.enqueue_weekly_catchup_prompts()`: optional prompt; skipped for anyone who already submitted that week or muted it |

Both jobs only insert notifications. Neither job deletes anything.

### 4.5 Invitation security
- **Who can invite:** `create_space_invite(email)` requires the caller to be a member of a space with fewer than 2 members (checked under a row lock). It rejects your own address and malformed emails, and revokes any earlier pending invite (only one pending invite at a time).
- **The token:**
  - 32 random bytes from `gen_random_bytes`, returned **once** to the inviter.
  - Only its SHA-256 hash is stored, in `private.space_invite_tokens`, which no client role can read (tested).
- **Accepting:** `accept_space_invite(token)` requires all of:
  - a signed-in user;
  - an invite that is pending and not expired (7 days);
  - an email that **matches the invited address and is verified** (`email_confirmed_at` set). This was added during this review, so a leaked link alone is useless.
  - the user isn't already a member.

  The row is locked during acceptance, so an invite works only once (tested), and the database rejects a third member even through privileged writes (tested).
- **Preview:** `get_invite_preview(token)` reveals only the space name, inviter name, status, expiry and whether *your* email matches. It's for signed-in users only.
- **Creating the space:**
  - `create_space()` allows exactly one space per deployment (unique index) and requires a verified email.
  - **Risk:** if public sign-ups were open when the migrations land, a stranger could create the space first. Hence the required order in §7: disable sign-ups **before** applying. Production has 0 users today, so nobody has signed up yet.
- **Other functions callable through the API:** `revoke_space_invite`, `mark_visit`, `delete_message` (sender only), `mark_conversation_read`, `unread_message_count`, `create_plan_invitation`, `respond_to_plan_invitation`, `mark_all_notifications_read`, `register_push_subscription`. Each validates membership and role inside the function.
  - **Call/meetup invitation rules:** only the person who didn't propose the time can accept or decline; whoever reschedules becomes the proposer; either person can cancel. Bad actions, past times and inverted time ranges are rejected (tested).
  - **Known low risk:** `register_push_subscription` re-assigns a browser endpoint to the current user if it already exists (a shared device switching accounts). Endpoints are unguessable and not readable by the partner.

### 4.6 Realtime
These tables are added to `supabase_realtime`: `availability`, `connection_status`, `friendship_members`, `life_updates`, `message_reactions`, `messages`, `notifications`, `plan_invitations`, `reminders`, `shared_plans`, `update_comments`, `update_reactions`. Realtime applies the same RLS to every change event, so each person receives only rows they could already read.

## 5. Order, atomicity and tracking

- **Order:** the files depend only on earlier files (e.g. 0003's attachment validator is reused by 0004; 0005 adds a foreign key between plans and invitations). They apply cleanly in order to a fresh database. This was verified with repeated full resets and all **92 database tests passing** (plus the race test and `supabase db lint`).
- **Hosted vs local:** local runs used the same Postgres major/minor version (17.12) and the same platform roles as production. One difference: local runs use Supabase CLI 3.6.0, while production will be applied through the Supabase connector.
- **Atomicity:** each migration is applied as one unit; if one fails, it isn't recorded and I stop immediately. Every partial state can be undone with the rollback script (tested after 1, 4 and 7 migrations).
- **Tracking:** I'll apply each file with the Supabase connector's `apply_migration`, using the file's name. It records each migration in `supabase_migrations.schema_migrations` with a version timestamp **it assigns at apply time**. To keep the repository and production in lock-step, I'll then:
  1. read the recorded history (`list_migrations`) and confirm all 8 names in order;
  2. rename the repo files to the recorded versions, so the repo and remote history match exactly;
  3. commit and push. From then on, `supabase migration list` and future deploys see an identical history.
- **Post-deploy verification:**
  - the inventory query must match the tested local result (24 tables, 13 API functions, 14 types, 57 + 3 policies, 2 buckets, 12 realtime tables, 1 `auth.users` trigger, 2 cron jobs);
  - then I'll run Supabase's security and performance advisors.

## 6. Operations that cannot be safely rolled back

| Operation | Why | Mitigation |
|-----------|-----|------------|
| Data written by users after deploy | Rollback drops every BETWEEN US table **and its rows** | Rollback is only for immediately after deploy, before onboarding. After that, fix forward with new migrations. |
| Uploaded files | Deleting storage rows via SQL would orphan the files | Rollback refuses while the buckets contain files; empty them via the Storage API or dashboard first |
| Auth users created after deploy | Rollback intentionally keeps `auth.users` | Remove them in Dashboard → Authentication if needed |
| Enum values | Postgres can add enum values but not remove them in place | Treat enums as forward-only; changes via new migrations |
| pg_cron runs / pg_net calls already made | Side effects already happened (notification rows; HTTP calls) | No HTTP calls happen until Vault secrets are configured (separate approval) |

None of the 8 migrations deletes or rewrites existing data or objects. On today's empty production database, every change they make can be undone.

## 7. Disabling public sign-ups without locking out the two of you

**Production now:** `disable_signup: false` (verified via the project's public auth settings), with 0 users.

**Verified on the local auth server** (same software, with `enable_signup = false`):

| Attempt | Result |
|---|---|
| Stranger signs up with email + password | **422 `signup_disabled`** |
| Stranger requests a passwordless code / magic link | **422 `signup_disabled`** |
| Admin **invites** a user (what Dashboard → Users → *Invite user* does) | **200**, user created |
| Admin **creates** a user (Dashboard → *Add user*) | **200**, user created |
| An existing (invited) user requests a sign-in code | **200** |
| Profile + notification preferences auto-created for both | yes |

**Planned onboarding:**
1. **You** switch off *Allow new users to sign up* in Dashboard → Authentication → Sign In / Providers, **before** the migrations are applied. I'll then verify it read-only (`disable_signup: true`).
2. The **founder** is invited from Dashboard → Authentication → Users → *Invite user*, clicks the email link (which verifies the address), opens the app and creates the space.
3. The founder enters the **friend's** email in the app. The app creates an email-bound invite and sends a Supabase admin invite through a server-side Edge Function; admin invites are allowed while sign-ups are off. The friend clicks the link, signs in, and joins. A third person can't join, by design.

Not part of this deploy; each needs a separate approval:
- **Custom SMTP** (e.g. Resend): needed so the friend's email actually arrives, because the built-in sender only delivers to your Supabase team members.
- **Auth URL settings:** Site URL and redirect URLs for the Vercel domain.
- **Email template** using a 6-digit code (better inside an installed PWA).
- **The Edge Functions.**
- **The push Vault secrets.**

## 8. Isolation from unrelated projects and configuration

- **Supabase connector:** it can see **only** `xanqvrgdsuqrkxhxauls` (`list_projects` returns one project). Before applying, I re-run `get_project` and `get_project_url` and stop on any mismatch.
- **The other project (`qqvvlornhvfykusaxaid`):** its credentials in this session's inherited variables are never used. The repo guard `npm run verify:env` fails if any Supabase setting points elsewhere. The only contact ever made with it was one HTTPS request, which the network proxy refused before it connected.
- **Cloud environment:** this session runs on the dedicated `betweenUs` environment, whose network allows only `xanqvrgdsuqrkxhxauls.supabase.co` among Supabase hosts. Your Default, Jadarah and wasl environments were not modified.
- **Migration SQL:** it contains no hostnames, project refs, keys or emails. The push URL and secret will live in Vault, set later.
- **GitHub:** only branch `claude/brave-volta-tj1cm4` of `betweenus012/betweenUs` is written to. Nothing is merged into `main`.
- **Production auth settings and other platform configuration:** unchanged. The only planned auth change is your own sign-up toggle (§7).

## Proposed execution plan (awaiting approval)
1. You disable public sign-ups; I verify `disable_signup: true` (read-only).
2. I re-verify project ID/URL and the file checksums above.
3. I apply migrations 1→8 one at a time, stopping at the first error (rollback ready).
4. I verify the production inventory, migration history and advisors.
5. I align the repo migration versions with the recorded history, then commit and push.

---

## Appendix — full migration contents

### 1. `supabase/migrations/20261214120000_foundation.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0001 Foundation
-- Profiles, the single friendship space, its two members and private invites.
--
-- Security model
--   * Every private table has RLS enabled; the `anon` role gets no privileges.
--   * Membership checks go through SECURITY DEFINER helpers in the `private`
--     schema, which is not exposed through the Data API.
--   * Membership rows are only ever written by SECURITY DEFINER functions, and
--     the two-member limit is enforced by a counter column guarded by a CHECK
--     constraint, which serialises concurrent joins at the row level.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.is_valid_timezone(p_tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_tz is not null
     and exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz);
$$;

-- Safely turn a storage path segment into a uuid (null when malformed).
create or replace function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.member_role as enum ('founder', 'member');
create type public.invite_status as enum ('pending', 'accepted', 'revoked', 'expired');

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default ''
               check (char_length(display_name) <= 60),
  avatar_path  text check (avatar_path is null or char_length(avatar_path) <= 512),
  timezone     text not null default 'Asia/Riyadh'
               check (private.is_valid_timezone(timezone)),
  locale       text not null default 'en' check (locale in ('en', 'ar')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. Visible to the user and their friendship-space partner.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create a profile automatically for every new auth user.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(v_name, ''), 60))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- friendship_spaces — exactly one per deployment
-- -----------------------------------------------------------------------------

create table public.friendship_spaces (
  id           uuid primary key default gen_random_uuid(),
  name         text not null default 'Between Us'
               check (char_length(trim(name)) between 1 and 80),
  timezone     text not null default 'Asia/Riyadh'
               check (private.is_valid_timezone(timezone)),
  member_count smallint not null default 0
               check (member_count between 0 and 2),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.friendship_spaces is 'The private home shared by exactly two friends. One space per deployment.';
comment on column public.friendship_spaces.member_count is 'Maintained by trigger. The CHECK constraint is the transaction-safe two-member guard.';

-- BETWEEN US is built for one friendship: allow a single space per deployment.
create unique index friendship_spaces_singleton on public.friendship_spaces ((true));

create trigger friendship_spaces_set_updated_at
  before update on public.friendship_spaces
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- friendship_members
-- -----------------------------------------------------------------------------

create table public.friendship_members (
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.member_role not null default 'member',
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz,
  primary key (space_id, user_id),
  constraint friendship_members_one_space_per_user unique (user_id)
);

create index friendship_members_user_idx on public.friendship_members (user_id);

-- Two-member limit. Incrementing the counter takes a row lock on the space, so
-- concurrent joins are serialised; the third join violates the CHECK
-- constraint (READ COMMITTED) or fails with a serialisation error (stricter
-- isolation levels). Either way the transaction aborts.
create or replace function private.friendship_members_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.friendship_spaces
       set member_count = member_count + 1
     where id = new.space_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.friendship_spaces
       set member_count = greatest(member_count - 1, 0)
     where id = old.space_id;
    return old;
  end if;
  return null;
end;
$$;

create trigger friendship_members_count_ins
  after insert on public.friendship_members
  for each row execute function private.friendship_members_count();

create trigger friendship_members_count_del
  after delete on public.friendship_members
  for each row execute function private.friendship_members_count();

-- Membership identity is immutable.
create or replace function private.friendship_members_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.space_id is distinct from old.space_id
     or new.user_id is distinct from old.user_id
     or new.joined_at is distinct from old.joined_at then
    raise exception 'membership_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger friendship_members_guard_update
  before update on public.friendship_members
  for each row execute function private.friendship_members_guard_update();

-- -----------------------------------------------------------------------------
-- Membership helpers (used by RLS policies everywhere)
-- -----------------------------------------------------------------------------

create or replace function private.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.friendship_members m
     where m.space_id = p_space_id
       and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.current_space_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.space_id
    from public.friendship_members m
   where m.user_id = (select auth.uid());
$$;

create or replace function private.shares_space_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.friendship_members a
      join public.friendship_members b on b.space_id = a.space_id
     where a.user_id = (select auth.uid())
       and b.user_id = p_user_id
  );
$$;

-- The other member of a space, relative to p_user_id (null when alone).
create or replace function private.other_member(p_space_id uuid, p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
    from public.friendship_members m
   where m.space_id = p_space_id
     and m.user_id <> p_user_id
   limit 1;
$$;

revoke all on function private.is_space_member(uuid) from public;
revoke all on function private.current_space_id() from public;
revoke all on function private.shares_space_with(uuid) from public;
revoke all on function private.other_member(uuid, uuid) from public;
revoke all on function private.try_uuid(text) from public;
revoke all on function private.is_valid_timezone(text) from public;
grant execute on function private.is_space_member(uuid) to authenticated, service_role;
grant execute on function private.current_space_id() to authenticated, service_role;
grant execute on function private.shares_space_with(uuid) to authenticated, service_role;
grant execute on function private.other_member(uuid, uuid) to service_role;
grant execute on function private.try_uuid(text) to authenticated, service_role;
grant execute on function private.is_valid_timezone(text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- space_invites — private, email-bound, single-use invitations
-- -----------------------------------------------------------------------------

create table public.space_invites (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.friendship_spaces (id) on delete cascade,
  email       text not null
              check (email = lower(email)
                     and char_length(email) <= 254
                     and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  invited_by  uuid references public.profiles (id) on delete set null,
  status      public.invite_status not null default 'pending',
  expires_at  timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);

-- Token hashes live outside the API-exposed schema. The raw token is returned
-- once to the inviter and never stored.
create table private.space_invite_tokens (
  invite_id  uuid primary key references public.space_invites (id) on delete cascade,
  token_hash text not null unique
);
alter table private.space_invite_tokens enable row level security; -- defence in depth: no policies, no grants
revoke all on private.space_invite_tokens from public, anon, authenticated;

create unique index space_invites_one_pending_per_space
  on public.space_invites (space_id) where status = 'pending';

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.friendship_spaces enable row level security;
alter table public.friendship_members enable row level security;
alter table public.space_invites enable row level security;

create policy "profiles: read self and partner"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_space_with(id));

create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "spaces: members read"
  on public.friendship_spaces for select to authenticated
  using (private.is_space_member(id));

create policy "spaces: members rename"
  on public.friendship_spaces for update to authenticated
  using (private.is_space_member(id))
  with check (private.is_space_member(id));

create policy "members: members read"
  on public.friendship_members for select to authenticated
  using (private.is_space_member(space_id));

create policy "invites: members read"
  on public.space_invites for select to authenticated
  using (private.is_space_member(space_id));

-- Privileges: no anon access; column-scoped updates only.
revoke all on public.profiles, public.friendship_spaces, public.friendship_members, public.space_invites
  from anon, authenticated;
grant select on public.profiles, public.friendship_spaces, public.friendship_members to authenticated;
grant update (display_name, avatar_path, timezone, locale) on public.profiles to authenticated;
grant update (name, timezone) on public.friendship_spaces to authenticated;
grant select on public.space_invites to authenticated;

-- -----------------------------------------------------------------------------
-- RPCs (validated server-side mutations)
-- -----------------------------------------------------------------------------

-- Create the (single) space and become its founder.
create or replace function public.create_space(p_name text default 'Between Us')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if exists (select 1 from public.friendship_members where user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  if exists (select 1 from public.friendship_spaces) then
    raise exception 'space_exists' using errcode = 'P0001';
  end if;

  insert into public.friendship_spaces (name, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Between Us'), v_uid)
  returning id into v_space;

  insert into public.friendship_members (space_id, user_id, role)
  values (v_space, v_uid, 'founder');

  return v_space;
end;
$$;

-- Invite the second member. Returns the raw token exactly once.
create or replace function public.create_space_invite(p_email text)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid;
  v_email text := lower(trim(p_email));
  v_token text;
  v_id uuid;
  v_expires timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select m.space_id into v_space from public.friendship_members m where m.user_id = v_uid;
  if v_space is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  -- Lock the space so the member count cannot change underneath us.
  perform 1 from public.friendship_spaces s where s.id = v_space and s.member_count < 2 for update;
  if not found then
    raise exception 'space_full' using errcode = 'P0001';
  end if;

  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u where u.id = v_uid and lower(u.email) = v_email) then
    raise exception 'cannot_invite_self' using errcode = 'P0001';
  end if;

  update public.space_invites i
     set status = 'revoked'
   where i.space_id = v_space and i.status = 'pending';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.space_invites (space_id, email, invited_by)
  values (v_space, v_email, v_uid)
  returning id, space_invites.expires_at into v_id, v_expires;

  insert into private.space_invite_tokens (invite_id, token_hash)
  values (v_id, encode(extensions.digest(v_token, 'sha256'), 'hex'));

  return query select v_id, v_token, v_expires;
end;
$$;

create or replace function public.revoke_space_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.space_invites i
     set status = 'revoked'
   where i.id = p_invite_id
     and i.status = 'pending'
     and private.is_space_member(i.space_id);
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- What an invited (signed-in) person may learn before accepting.
create or replace function public.get_invite_preview(p_token text)
returns table (
  space_name    text,
  inviter_name  text,
  status        public.invite_status,
  expires_at    timestamptz,
  email_matches boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return query
    select s.name,
           p.display_name,
           case when i.status = 'pending' and i.expires_at <= now()
                then 'expired'::public.invite_status else i.status end,
           i.expires_at,
           exists (select 1 from auth.users u where u.id = v_uid and lower(u.email) = i.email)
      from public.space_invites i
      join public.friendship_spaces s on s.id = i.space_id
      join private.space_invite_tokens t on t.invite_id = i.id
      left join public.profiles p on p.id = i.invited_by
     where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
end;
$$;

-- Join the space. Bound to the invited email address; single use.
create or replace function public.accept_space_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.space_invites%rowtype;
  v_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select i.* into v_invite
    from public.space_invites i
    join private.space_invite_tokens t on t.invite_id = i.id
   where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
   for update of i;

  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'invite_not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    update public.space_invites set status = 'expired' where id = v_invite.id;
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;

  -- The address must be verified (clicked invite link / entered a code), so a
  -- leaked token alone is useless.
  select lower(u.email) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is distinct from v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = '42501';
  end if;

  if exists (select 1 from public.friendship_members where user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  -- The member_count CHECK constraint rejects a third member here.
  insert into public.friendship_members (space_id, user_id, role)
  values (v_invite.space_id, v_uid, 'member');

  update public.space_invites
     set status = 'accepted', accepted_by = v_uid, accepted_at = now()
   where id = v_invite.id;

  return v_invite.space_id;
end;
$$;

-- "Since your last visit": returns the previous visit time and records now.
create or replace function public.mark_visit()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev timestamptz;
begin
  select m.last_seen_at into v_prev
    from public.friendship_members m
   where m.user_id = (select auth.uid())
   for update;
  update public.friendship_members
     set last_seen_at = now()
   where user_id = (select auth.uid());
  return v_prev;
end;
$$;

revoke all on function public.create_space(text) from public, anon;
revoke all on function public.create_space_invite(text) from public, anon;
revoke all on function public.revoke_space_invite(uuid) from public, anon;
revoke all on function public.get_invite_preview(text) from public, anon;
revoke all on function public.accept_space_invite(text) from public, anon;
revoke all on function public.mark_visit() from public, anon;
grant execute on function public.create_space(text) to authenticated;
grant execute on function public.create_space_invite(text) to authenticated;
grant execute on function public.revoke_space_invite(uuid) to authenticated;
grant execute on function public.get_invite_preview(text) to authenticated;
grant execute on function public.accept_space_invite(text) to authenticated;
grant execute on function public.mark_visit() to authenticated;

-- Trigger-only functions must not be callable through the API.
revoke all on function private.set_updated_at() from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.friendship_members_count() from public;
revoke all on function private.friendship_members_guard_update() from public;
```

### 2. `supabase/migrations/20261214120100_availability.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0002 Our Time: manual availability
--
-- Two shapes of entry:
--   * recurrence = 'weekly' — a weekday plus local start/end wall-clock times in
--     the entry's IANA timezone. end_time <= start_time means the block crosses
--     midnight (end_time = start_time means a full 24 hours). Specific dates can
--     be skipped through skip_dates.
--   * recurrence = 'once'   — an absolute [starts_at, ends_at) interval.
--     One-time entries take precedence over weekly entries where they overlap,
--     which is how one-off exceptions ("busy this Tuesday") are expressed.
--
-- Private notes live in a separate owner-only table so they can never be read
-- by the partner, regardless of the columns a client selects.
-- =============================================================================

create type public.availability_kind as enum ('free', 'busy', 'tentative');
create type public.availability_recurrence as enum ('once', 'weekly');

create table public.availability (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        public.availability_kind not null,
  recurrence  public.availability_recurrence not null,
  label       text check (label is null or char_length(label) <= 80),
  -- one-time
  starts_at   timestamptz,
  ends_at     timestamptz,
  -- weekly (0 = Sunday … 6 = Saturday, local to `timezone`)
  weekday     smallint check (weekday between 0 and 6),
  start_time  time,
  end_time    time,
  timezone    text not null default 'Asia/Riyadh'
              check (private.is_valid_timezone(timezone)),
  valid_from  date,
  valid_until date,
  skip_dates  date[] not null default '{}'
              check (cardinality(skip_dates) <= 366),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint availability_once_shape check (
    recurrence <> 'once' or (
      starts_at is not null and ends_at is not null and ends_at > starts_at
      and ends_at - starts_at <= interval '31 days'
      and weekday is null and start_time is null and end_time is null
    )
  ),
  constraint availability_weekly_shape check (
    recurrence <> 'weekly' or (
      weekday is not null and start_time is not null and end_time is not null
      and starts_at is null and ends_at is null
    )
  ),
  constraint availability_valid_range check (
    valid_from is null or valid_until is null or valid_until >= valid_from
  )
);

comment on column public.availability.label is 'Optional label shared with the partner (e.g. "Work"). Private notes belong in availability_notes.';
comment on column public.availability.end_time is 'Local end time. <= start_time means the block ends the next day (crosses midnight).';

create index availability_space_user_idx on public.availability (space_id, user_id);
create index availability_once_range_idx on public.availability (space_id, starts_at, ends_at)
  where recurrence = 'once';

create trigger availability_set_updated_at
  before update on public.availability
  for each row execute function private.set_updated_at();

create table public.availability_notes (
  availability_id uuid primary key references public.availability (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  note            text not null check (char_length(note) between 1 and 500),
  updated_at      timestamptz not null default now()
);

comment on table public.availability_notes is 'Owner-only private notes on availability entries. Never visible to the partner.';

create trigger availability_notes_set_updated_at
  before update on public.availability_notes
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.availability enable row level security;
alter table public.availability_notes enable row level security;

create policy "availability: members read"
  on public.availability for select to authenticated
  using (private.is_space_member(space_id));

create policy "availability: insert own"
  on public.availability for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "availability: update own"
  on public.availability for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "availability: delete own"
  on public.availability for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "availability_notes: owner only"
  on public.availability_notes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.availability a
       where a.id = availability_id and a.user_id = (select auth.uid())
    )
  );

revoke all on public.availability, public.availability_notes from anon, authenticated;
grant select, insert, delete on public.availability to authenticated;
grant update (kind, recurrence, label, starts_at, ends_at, weekday, start_time, end_time,
              timezone, valid_from, valid_until, skip_dates)
  on public.availability to authenticated;
grant select, insert, update, delete on public.availability_notes to authenticated;
```

### 3. `supabase/migrations/20261214120200_messages.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0003 Messages
-- One private conversation per space, text/image/voice messages, replies,
-- reactions, per-user saved messages and private (never shared) read state.
-- =============================================================================

create type public.message_kind as enum ('text', 'image', 'voice');

-- -----------------------------------------------------------------------------
-- conversations — created automatically with the space
-- -----------------------------------------------------------------------------

create table public.conversations (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null unique references public.friendship_spaces (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function private.create_space_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.conversations (space_id) values (new.id)
  on conflict (space_id) do nothing;
  return new;
end;
$$;

create trigger friendship_spaces_create_conversation
  after insert on public.friendship_spaces
  for each row execute function private.create_space_conversation();

-- Backfill for any space that already exists.
insert into public.conversations (space_id)
select s.id from public.friendship_spaces s
on conflict (space_id) do nothing;

-- -----------------------------------------------------------------------------
-- Storage-backed attachment validation (shared with Life Updates)
--
-- Attachment paths must be `<space_id>/<uploader_id>/...` inside the expected
-- bucket and the object must already exist. MIME type and size are copied from
-- the storage object's server-side metadata, never trusted from the client.
-- -----------------------------------------------------------------------------

create or replace function private.storage_object_meta(
  p_bucket text, p_path text, p_space_id uuid, p_uploader uuid,
  out mime text, out size_bytes bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_path is null
     or split_part(p_path, '/', 1) <> p_space_id::text
     or split_part(p_path, '/', 2) <> p_uploader::text then
    raise exception 'attachment_path_invalid' using errcode = '22023';
  end if;

  select o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint
    into mime, size_bytes
    from storage.objects o
   where o.bucket_id = p_bucket and o.name = p_path;

  if not found then
    raise exception 'attachment_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function private.storage_object_meta(text, text, uuid, uuid) from public;

-- -----------------------------------------------------------------------------
-- messages
-- -----------------------------------------------------------------------------

create table public.messages (
  id                     uuid primary key default gen_random_uuid(),
  conversation_id        uuid not null references public.conversations (id) on delete cascade,
  space_id               uuid not null references public.friendship_spaces (id) on delete cascade,
  sender_id              uuid references public.profiles (id) on delete set null,
  kind                   public.message_kind not null default 'text',
  body                   text check (body is null or char_length(body) <= 4000),
  attachment_path        text check (attachment_path is null or char_length(attachment_path) <= 512),
  attachment_mime        text,
  attachment_size        bigint,
  attachment_duration_ms integer check (attachment_duration_ms is null or attachment_duration_ms between 0 and 900000),
  reply_to_id            uuid references public.messages (id) on delete set null,
  client_id              uuid,
  created_at             timestamptz not null default now(),
  deleted_at             timestamptz,

  constraint messages_content check (
    deleted_at is not null
    or (kind = 'text'  and body is not null and char_length(trim(body)) > 0 and attachment_path is null)
    or (kind = 'image' and attachment_path is not null)
    or (kind = 'voice' and attachment_path is not null)
  ),
  constraint messages_client_id_unique unique (sender_id, client_id)
);

comment on column public.messages.client_id is 'Client-generated id for idempotent optimistic sends.';
comment on column public.messages.deleted_at is 'Sender-controlled deletion: content is erased, the row remains as a tombstone for reply threads.';

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_space_created_idx on public.messages (space_id, created_at desc);
create index messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;

create or replace function private.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
begin
  -- space_id is always derived from the conversation, never trusted.
  select c.space_id into new.space_id from public.conversations c where c.id = new.conversation_id;
  if new.space_id is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  new.created_at := now();
  new.deleted_at := null;

  if new.reply_to_id is not null and not exists (
    select 1 from public.messages m
     where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
  ) then
    raise exception 'reply_target_invalid' using errcode = '22023';
  end if;

  if new.kind = 'text' then
    new.attachment_path := null;
    new.attachment_mime := null;
    new.attachment_size := null;
    new.attachment_duration_ms := null;
  else
    select * into v_meta from private.storage_object_meta(
      case new.kind when 'image' then 'images' else 'voice' end,
      new.attachment_path, new.space_id, new.sender_id);
    new.attachment_mime := v_meta.mime;
    new.attachment_size := v_meta.size_bytes;
    if new.kind = 'voice' then
      new.body := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger messages_before_insert
  before insert on public.messages
  for each row execute function private.messages_before_insert();

-- -----------------------------------------------------------------------------
-- message_reactions
-- -----------------------------------------------------------------------------

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index message_reactions_space_idx on public.message_reactions (space_id);

create or replace function private.message_reactions_set_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select m.space_id into new.space_id
    from public.messages m
   where m.id = new.message_id and m.deleted_at is null;
  if new.space_id is null then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger message_reactions_set_space
  before insert on public.message_reactions
  for each row execute function private.message_reactions_set_space();

-- -----------------------------------------------------------------------------
-- saved_messages (personal bookmarks)
-- -----------------------------------------------------------------------------

create table public.saved_messages (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

create index saved_messages_message_idx on public.saved_messages (message_id);

-- -----------------------------------------------------------------------------
-- conversation_reads — private unread tracking (no forced read receipts)
-- -----------------------------------------------------------------------------

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

comment on table public.conversation_reads is 'Each person''s own read position. Readable only by its owner, so it never acts as a read receipt.';

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.saved_messages enable row level security;
alter table public.conversation_reads enable row level security;

create policy "conversations: members read"
  on public.conversations for select to authenticated
  using (private.is_space_member(space_id));

create policy "messages: members read"
  on public.messages for select to authenticated
  using (private.is_space_member(space_id));

create policy "messages: send as self"
  on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "reactions: members read"
  on public.message_reactions for select to authenticated
  using (private.is_space_member(space_id));

create policy "reactions: add own"
  on public.message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "reactions: remove own"
  on public.message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "saved_messages: owner only"
  on public.saved_messages for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.messages m
                 where m.id = message_id and private.is_space_member(m.space_id))
  );

create policy "conversation_reads: owner only"
  on public.conversation_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.conversations c
                 where c.id = conversation_id and private.is_space_member(c.space_id))
  );

revoke all on public.conversations, public.messages, public.message_reactions,
              public.saved_messages, public.conversation_reads
  from anon, authenticated;
grant select on public.conversations to authenticated;
grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, kind, body, attachment_path,
              attachment_duration_ms, reply_to_id, client_id)
  on public.messages to authenticated;
grant select, delete on public.message_reactions to authenticated;
grant insert (message_id, user_id, emoji) on public.message_reactions to authenticated;
grant select, insert, delete on public.saved_messages to authenticated;
grant select, insert, update, delete on public.conversation_reads to authenticated;

-- -----------------------------------------------------------------------------
-- RPCs
-- -----------------------------------------------------------------------------

-- Sender-controlled deletion. Erases content; returns the storage path (if
-- any) so the client can remove the file from storage afterwards.
create or replace function public.delete_message(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  select m.attachment_path into v_path
    from public.messages m
   where m.id = p_message_id
     and m.sender_id = (select auth.uid())
     and m.deleted_at is null
   for update;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;

  update public.messages
     set deleted_at = now(),
         body = null,
         attachment_path = null,
         attachment_mime = null,
         attachment_size = null,
         attachment_duration_ms = null
   where id = p_message_id;

  delete from public.message_reactions where message_id = p_message_id;
  delete from public.saved_messages where message_id = p_message_id;

  return v_path;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.conversations c
                  where c.id = p_conversation_id and private.is_space_member(c.space_id)) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, (select auth.uid()), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

create or replace function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.messages m
    join public.friendship_members fm
      on fm.space_id = m.space_id and fm.user_id = (select auth.uid())
    left join public.conversation_reads r
      on r.conversation_id = m.conversation_id and r.user_id = fm.user_id
   where m.sender_id is distinct from fm.user_id
     and m.deleted_at is null
     and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz);
$$;

revoke all on function public.delete_message(uuid) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.unread_message_count() from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.unread_message_count() to authenticated;

revoke all on function private.create_space_conversation() from public;
revoke all on function private.messages_before_insert() from public;
revoke all on function private.message_reactions_set_space() from public;
```

### 4. `supabase/migrations/20261214120300_life_updates.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0004 Life Updates
-- Asynchronous timeline: text, photos, voice notes, moods and daily highlights,
-- with reactions, comments and personal saves.
-- =============================================================================

create type public.update_kind as enum ('text', 'photo', 'voice', 'mood', 'highlight');
create type public.attachment_kind as enum ('image', 'audio');

create table public.life_updates (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  kind       public.update_kind not null,
  body       text check (body is null or char_length(body) <= 5000),
  mood       text check (mood is null or mood in (
               'joyful', 'calm', 'grateful', 'proud', 'excited',
               'tired', 'stressed', 'sad', 'anxious', 'meh')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint life_updates_mood_required check (kind <> 'mood' or mood is not null),
  constraint life_updates_text_required check (
    kind not in ('text', 'highlight') or (body is not null and char_length(trim(body)) > 0)
  )
);

create index life_updates_space_created_idx on public.life_updates (space_id, created_at desc);

create trigger life_updates_set_updated_at
  before update on public.life_updates
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- update_attachments
-- -----------------------------------------------------------------------------

create table public.update_attachments (
  id           uuid primary key default gen_random_uuid(),
  update_id    uuid not null references public.life_updates (id) on delete cascade,
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  uploader_id  uuid not null references public.profiles (id) on delete cascade,
  kind         public.attachment_kind not null,
  storage_path text not null unique check (char_length(storage_path) <= 512),
  mime         text,
  size_bytes   bigint,
  duration_ms  integer check (duration_ms is null or duration_ms between 0 and 900000),
  width        integer check (width is null or width between 1 and 20000),
  height       integer check (height is null or height between 1 and 20000),
  position     smallint not null default 0 check (position between 0 and 9),
  created_at   timestamptz not null default now()
);

create index update_attachments_update_idx on public.update_attachments (update_id, position);

create or replace function private.update_attachments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
begin
  select u.space_id into new.space_id
    from public.life_updates u
   where u.id = new.update_id and u.author_id = new.uploader_id;
  if new.space_id is null then
    raise exception 'update_not_found' using errcode = 'P0002';
  end if;

  if (select count(*) from public.update_attachments a where a.update_id = new.update_id) >= 10 then
    raise exception 'too_many_attachments' using errcode = 'P0001';
  end if;

  select * into v_meta from private.storage_object_meta(
    case new.kind when 'image' then 'images' else 'voice' end,
    new.storage_path, new.space_id, new.uploader_id);
  new.mime := v_meta.mime;
  new.size_bytes := v_meta.size_bytes;
  return new;
end;
$$;

create trigger update_attachments_before_insert
  before insert on public.update_attachments
  for each row execute function private.update_attachments_before_insert();

-- -----------------------------------------------------------------------------
-- update_comments
-- -----------------------------------------------------------------------------

create table public.update_comments (
  id         uuid primary key default gen_random_uuid(),
  update_id  uuid not null references public.life_updates (id) on delete cascade,
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index update_comments_update_idx on public.update_comments (update_id, created_at);

create trigger update_comments_set_updated_at
  before update on public.update_comments
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- update_reactions & saved_updates
-- -----------------------------------------------------------------------------

create table public.update_reactions (
  update_id  uuid not null references public.life_updates (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (update_id, user_id, emoji)
);

create table public.saved_updates (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  update_id  uuid not null references public.life_updates (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, update_id)
);

create index saved_updates_update_idx on public.saved_updates (update_id);

-- Derive space_id from the parent update for comments and reactions.
create or replace function private.set_space_from_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select u.space_id into new.space_id from public.life_updates u where u.id = new.update_id;
  if new.space_id is null then
    raise exception 'update_not_found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger update_comments_set_space
  before insert on public.update_comments
  for each row execute function private.set_space_from_update();

create trigger update_reactions_set_space
  before insert on public.update_reactions
  for each row execute function private.set_space_from_update();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.life_updates enable row level security;
alter table public.update_attachments enable row level security;
alter table public.update_comments enable row level security;
alter table public.update_reactions enable row level security;
alter table public.saved_updates enable row level security;

create policy "updates: members read"
  on public.life_updates for select to authenticated
  using (private.is_space_member(space_id));
create policy "updates: post as self"
  on public.life_updates for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "updates: author edits"
  on public.life_updates for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy "updates: author deletes"
  on public.life_updates for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "attachments: members read"
  on public.update_attachments for select to authenticated
  using (private.is_space_member(space_id));
create policy "attachments: author adds"
  on public.update_attachments for insert to authenticated
  with check (uploader_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "attachments: author removes"
  on public.update_attachments for delete to authenticated
  using (uploader_id = (select auth.uid()));

create policy "comments: members read"
  on public.update_comments for select to authenticated
  using (private.is_space_member(space_id));
create policy "comments: post as self"
  on public.update_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "comments: author edits"
  on public.update_comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy "comments: author deletes"
  on public.update_comments for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "update_reactions: members read"
  on public.update_reactions for select to authenticated
  using (private.is_space_member(space_id));
create policy "update_reactions: add own"
  on public.update_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "update_reactions: remove own"
  on public.update_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "saved_updates: owner only"
  on public.saved_updates for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.life_updates u
                 where u.id = update_id and private.is_space_member(u.space_id))
  );

revoke all on public.life_updates, public.update_attachments, public.update_comments,
              public.update_reactions, public.saved_updates
  from anon, authenticated;
grant select, delete on public.life_updates to authenticated;
grant insert (space_id, author_id, kind, body, mood) on public.life_updates to authenticated;
grant update (body, mood) on public.life_updates to authenticated;
grant select, delete on public.update_attachments to authenticated;
grant insert (update_id, uploader_id, kind, storage_path, duration_ms, width, height, position)
  on public.update_attachments to authenticated;
grant select, delete on public.update_comments to authenticated;
grant insert (update_id, author_id, body) on public.update_comments to authenticated;
grant update (body) on public.update_comments to authenticated;
grant select, delete on public.update_reactions to authenticated;
grant insert (update_id, user_id, emoji) on public.update_reactions to authenticated;
grant select, insert, delete on public.saved_updates to authenticated;

revoke all on function private.update_attachments_before_insert() from public;
revoke all on function private.set_space_from_update() from public;
```

### 5. `supabase/migrations/20261214120400_reminders_plans_events.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0005 Don't Forget, Someday, and call/meetup invitations
-- =============================================================================

-- -----------------------------------------------------------------------------
-- reminders ("Don't Forget")
-- -----------------------------------------------------------------------------

create type public.reminder_category as enum (
  'important', 'birthday', 'appointment', 'errand', 'bill', 'health', 'other');

create table public.reminders (
  id                    uuid primary key default gen_random_uuid(),
  space_id              uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by            uuid references public.profiles (id) on delete set null,
  assignee_id           uuid references public.profiles (id) on delete set null,
  title                 text not null check (char_length(trim(title)) between 1 and 120),
  description           text check (description is null or char_length(description) <= 2000),
  category              public.reminder_category not null default 'other',
  due_date              date not null,
  due_time              time,
  timezone              text not null default 'Asia/Riyadh'
                        check (private.is_valid_timezone(timezone)),
  -- Absolute due instant; all-day reminders are anchored at 09:00 local time.
  due_at                timestamptz generated always as
                        ((due_date + coalesce(due_time, time '09:00')) at time zone timezone) stored,
  notify                boolean not null default true,
  notify_minutes_before integer not null default 0
                        check (notify_minutes_before between 0 and 10080),
  completed_at          timestamptz,
  completed_by          uuid references public.profiles (id) on delete set null,
  acknowledged_at       timestamptz,
  acknowledged_by       uuid references public.profiles (id) on delete set null,
  rescheduled_count     integer not null default 0,
  notified_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index reminders_space_due_idx on public.reminders (space_id, due_at);
create index reminders_pending_notify_idx on public.reminders (due_at)
  where notify and completed_at is null and notified_at is null;

create or replace function private.reminders_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.friendship_members m
     where m.space_id = new.space_id and m.user_id = new.assignee_id
  ) then
    raise exception 'assignee_not_member' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.completed_at := null; new.completed_by := null;
    new.acknowledged_at := null; new.acknowledged_by := null;
    new.notified_at := null; new.rescheduled_count := 0;
    return new;
  end if;

  -- Completion / acknowledgement are stamped by the server, not the client.
  if new.completed_at is not null and old.completed_at is null then
    new.completed_at := now(); new.completed_by := v_uid;
  elsif new.completed_at is null then
    new.completed_by := null;
  else
    new.completed_at := old.completed_at; new.completed_by := old.completed_by;
  end if;

  if new.acknowledged_at is not null and old.acknowledged_at is null then
    new.acknowledged_at := now(); new.acknowledged_by := v_uid;
  elsif new.acknowledged_at is null then
    new.acknowledged_by := null;
  else
    new.acknowledged_at := old.acknowledged_at; new.acknowledged_by := old.acknowledged_by;
  end if;

  if (new.due_date, new.due_time, new.timezone) is distinct from (old.due_date, old.due_time, old.timezone)
     or new.notify_minutes_before is distinct from old.notify_minutes_before
     or (new.notify and not old.notify) then
    if (new.due_date, new.due_time, new.timezone) is distinct from (old.due_date, old.due_time, old.timezone) then
      new.rescheduled_count := old.rescheduled_count + 1;
    end if;
    new.notified_at := null;
  end if;

  return new;
end;
$$;

create trigger reminders_before_write
  before insert or update on public.reminders
  for each row execute function private.reminders_before_write();

create trigger reminders_set_updated_at
  before update on public.reminders
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- shared_plans ("Someday")
-- -----------------------------------------------------------------------------

create type public.plan_category as enum (
  'restaurant', 'cafe', 'travel', 'movie_series', 'activity', 'shopping', 'random_idea', 'personal_goal');
create type public.plan_status as enum ('idea', 'want_to_do', 'planned', 'completed');

create table public.shared_plans (
  id                      uuid primary key default gen_random_uuid(),
  space_id                uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by              uuid references public.profiles (id) on delete set null,
  title                   text not null check (char_length(trim(title)) between 1 and 120),
  description             text check (description is null or char_length(description) <= 2000),
  category                public.plan_category not null default 'random_idea',
  status                  public.plan_status not null default 'idea',
  link                    text check (link is null or (link ~* '^https?://' and char_length(link) <= 500)),
  location                text check (location is null or char_length(location) <= 200),
  scheduled_invitation_id uuid,
  completed_at            timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index shared_plans_space_status_idx on public.shared_plans (space_id, status, created_at desc);

create or replace function private.shared_plans_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger shared_plans_before_write
  before insert or update on public.shared_plans
  for each row execute function private.shared_plans_before_write();

create trigger shared_plans_set_updated_at
  before update on public.shared_plans
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- plan_invitations — call & meetup invitations / confirmed events
--
-- State machine (enforced by respond_to_plan_invitation):
--   pending  --accept/decline (by the non-proposer)--> accepted | declined
--   pending|accepted --reschedule (either; becomes proposer)--> pending
--   pending|accepted --cancel (either)--> cancelled
-- A confirmed event is an invitation with status = 'accepted'.
-- -----------------------------------------------------------------------------

create type public.event_kind as enum ('call', 'meetup');
create type public.event_status as enum ('pending', 'accepted', 'declined', 'cancelled');

create table public.plan_invitations (
  id               uuid primary key default gen_random_uuid(),
  space_id         uuid not null references public.friendship_spaces (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null,
  proposed_by      uuid references public.profiles (id) on delete set null,
  kind             public.event_kind not null,
  title            text not null check (char_length(trim(title)) between 1 and 120),
  details          text check (details is null or char_length(details) <= 1000),
  location         text check (location is null or char_length(location) <= 200),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  timezone         text not null default 'Asia/Riyadh' check (private.is_valid_timezone(timezone)),
  status           public.event_status not null default 'pending',
  plan_id          uuid references public.shared_plans (id) on delete set null,
  responded_by     uuid references public.profiles (id) on delete set null,
  responded_at     timestamptz,
  response_note    text check (response_note is null or char_length(response_note) <= 500),
  reschedule_count integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint plan_invitations_time_range check (
    ends_at > starts_at and ends_at - starts_at <= interval '24 hours')
);

create index plan_invitations_space_start_idx on public.plan_invitations (space_id, starts_at);
create index plan_invitations_plan_idx on public.plan_invitations (plan_id) where plan_id is not null;

alter table public.shared_plans
  add constraint shared_plans_scheduled_invitation_fk
  foreign key (scheduled_invitation_id) references public.plan_invitations (id) on delete set null;

create trigger plan_invitations_set_updated_at
  before update on public.plan_invitations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.reminders enable row level security;
alter table public.shared_plans enable row level security;
alter table public.plan_invitations enable row level security;

create policy "reminders: members read"
  on public.reminders for select to authenticated
  using (private.is_space_member(space_id));
create policy "reminders: members create as self"
  on public.reminders for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "reminders: members update"
  on public.reminders for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));
create policy "reminders: creator deletes"
  on public.reminders for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "plans: members read"
  on public.shared_plans for select to authenticated
  using (private.is_space_member(space_id));
create policy "plans: members create as self"
  on public.shared_plans for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_space_member(space_id));
create policy "plans: members update"
  on public.shared_plans for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));
create policy "plans: creator deletes"
  on public.shared_plans for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "invitations: members read"
  on public.plan_invitations for select to authenticated
  using (private.is_space_member(space_id));

revoke all on public.reminders, public.shared_plans, public.plan_invitations from anon, authenticated;
grant select, delete on public.reminders to authenticated;
grant insert (space_id, created_by, assignee_id, title, description, category, due_date, due_time,
              timezone, notify, notify_minutes_before)
  on public.reminders to authenticated;
grant update (assignee_id, title, description, category, due_date, due_time, timezone, notify,
              notify_minutes_before, completed_at, acknowledged_at)
  on public.reminders to authenticated;
grant select, delete on public.shared_plans to authenticated;
grant insert (space_id, created_by, title, description, category, status, link, location)
  on public.shared_plans to authenticated;
grant update (title, description, category, status, link, location) on public.shared_plans to authenticated;
grant select on public.plan_invitations to authenticated;

-- -----------------------------------------------------------------------------
-- Invitation RPCs
-- -----------------------------------------------------------------------------

create or replace function public.create_plan_invitation(
  p_kind      public.event_kind,
  p_title     text,
  p_starts_at timestamptz,
  p_ends_at   timestamptz,
  p_details   text default null,
  p_location  text default null,
  p_timezone  text default 'Asia/Riyadh',
  p_plan_id   uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space uuid := private.current_space_id();
  v_id uuid;
begin
  if v_uid is null or v_space is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if private.other_member(v_space, v_uid) is null then
    raise exception 'no_partner' using errcode = 'P0001';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'invalid_time_range' using errcode = '22023';
  end if;
  if p_starts_at < now() - interval '5 minutes' then
    raise exception 'event_in_past' using errcode = '22023';
  end if;
  if p_plan_id is not null and not exists (
    select 1 from public.shared_plans p where p.id = p_plan_id and p.space_id = v_space
  ) then
    raise exception 'plan_not_found' using errcode = 'P0002';
  end if;

  insert into public.plan_invitations
    (space_id, created_by, proposed_by, kind, title, details, location, starts_at, ends_at, timezone, plan_id)
  values
    (v_space, v_uid, v_uid, p_kind, trim(p_title), nullif(trim(p_details), ''), nullif(trim(p_location), ''),
     p_starts_at, p_ends_at, coalesce(p_timezone, 'Asia/Riyadh'), p_plan_id)
  returning id into v_id;

  if p_plan_id is not null then
    update public.shared_plans set scheduled_invitation_id = v_id where id = p_plan_id;
  end if;

  return v_id;
end;
$$;

create or replace function public.respond_to_plan_invitation(
  p_invitation_id uuid,
  p_action        text,
  p_starts_at     timestamptz default null,
  p_ends_at       timestamptz default null,
  p_note          text default null
)
returns public.event_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.plan_invitations%rowtype;
begin
  select * into v_inv from public.plan_invitations i where i.id = p_invitation_id for update;
  if not found or not private.is_space_member(v_inv.space_id) then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;

  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  case p_action
  when 'accept', 'decline' then
    if v_inv.status <> 'pending' then
      raise exception 'invitation_not_pending' using errcode = 'P0001';
    end if;
    if v_inv.proposed_by = v_uid then
      raise exception 'cannot_respond_to_own_proposal' using errcode = 'P0001';
    end if;
    update public.plan_invitations
       set status = case p_action when 'accept' then 'accepted'::public.event_status
                                  else 'declined'::public.event_status end,
           responded_by = v_uid, responded_at = now(), response_note = nullif(trim(p_note), '')
     where id = v_inv.id;
    if p_action = 'accept' and v_inv.plan_id is not null then
      update public.shared_plans
         set status = 'planned', scheduled_invitation_id = v_inv.id
       where id = v_inv.plan_id and status <> 'completed';
    end if;

  when 'reschedule' then
    if v_inv.status not in ('pending', 'accepted') then
      raise exception 'invitation_closed' using errcode = 'P0001';
    end if;
    if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
      raise exception 'invalid_time_range' using errcode = '22023';
    end if;
    if p_starts_at < now() - interval '5 minutes' then
      raise exception 'event_in_past' using errcode = '22023';
    end if;
    update public.plan_invitations
       set starts_at = p_starts_at, ends_at = p_ends_at,
           proposed_by = v_uid, status = 'pending',
           responded_by = null, responded_at = null,
           response_note = nullif(trim(p_note), ''),
           reschedule_count = reschedule_count + 1
     where id = v_inv.id;

  when 'cancel' then
    if v_inv.status not in ('pending', 'accepted') then
      raise exception 'invitation_closed' using errcode = 'P0001';
    end if;
    update public.plan_invitations
       set status = 'cancelled', responded_by = v_uid, responded_at = now(),
           response_note = nullif(trim(p_note), '')
     where id = v_inv.id;
    if v_inv.plan_id is not null then
      update public.shared_plans
         set status = case when status = 'planned' then 'want_to_do'::public.plan_status else status end,
             scheduled_invitation_id = null
       where id = v_inv.plan_id and scheduled_invitation_id = v_inv.id;
    end if;

  else
    raise exception 'invalid_action' using errcode = '22023';
  end case;

  return (select i.status from public.plan_invitations i where i.id = v_inv.id);
end;
$$;

revoke all on function public.create_plan_invitation(public.event_kind, text, timestamptz, timestamptz, text, text, text, uuid) from public, anon;
revoke all on function public.respond_to_plan_invitation(uuid, text, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.create_plan_invitation(public.event_kind, text, timestamptz, timestamptz, text, text, text, uuid) to authenticated;
grant execute on function public.respond_to_plan_invitation(uuid, text, timestamptz, timestamptz, text) to authenticated;

revoke all on function private.reminders_before_write() from public;
revoke all on function private.shared_plans_before_write() from public;
```

### 6. `supabase/migrations/20261214120500_daily_experience.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0006 Daily experience
-- Connection statuses, weekly catch-ups, in-app notifications, notification
-- preferences (incl. quiet hours) and Web Push subscriptions.
--
-- Notifications store a type plus structured `data`; clients and the push
-- sender render localized (Arabic/English) text from it. Statuses are always
-- set manually — nothing is ever inferred from activity or inactivity.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- connection_status
-- -----------------------------------------------------------------------------

create type public.connection_state as enum (
  'available', 'busy', 'thinking_of_you', 'lets_catch_up', 'need_you');

create table public.connection_status (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  status     public.connection_state not null default 'available',
  message    text check (message is null or char_length(message) <= 140),
  updated_at timestamptz not null default now()
);

create index connection_status_space_idx on public.connection_status (space_id);

create trigger connection_status_set_updated_at
  before update on public.connection_status
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- weekly_catchups — optional, independent answers per person per week
-- -----------------------------------------------------------------------------

create table public.weekly_catchups (
  id              uuid primary key default gen_random_uuid(),
  space_id        uuid not null references public.friendship_spaces (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  week_start      date not null check (extract(dow from week_start) = 0),
  best_part       text check (best_part is null or char_length(best_part) <= 2000),
  stressing       text check (stressing is null or char_length(stressing) <= 2000),
  should_know     text check (should_know is null or char_length(should_know) <= 2000),
  looking_forward text check (looking_forward is null or char_length(looking_forward) <= 2000),
  submitted_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint weekly_catchups_one_per_week unique (space_id, user_id, week_start)
);

comment on column public.weekly_catchups.week_start is 'Sunday that starts the week (local to the space timezone).';
comment on column public.weekly_catchups.submitted_at is 'Drafts (null) stay private; submitted answers are shared with the partner.';

create or replace function private.weekly_catchups_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.submitted_at is not null
     and (tg_op = 'INSERT' or old.submitted_at is null) then
    new.submitted_at := now();
  elsif tg_op = 'UPDATE' and new.submitted_at is not null then
    new.submitted_at := old.submitted_at;
  end if;
  return new;
end;
$$;

create trigger weekly_catchups_before_write
  before insert or update on public.weekly_catchups
  for each row execute function private.weekly_catchups_before_write();

create trigger weekly_catchups_set_updated_at
  before update on public.weekly_catchups
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- notifications & preferences
-- -----------------------------------------------------------------------------

create type public.notification_type as enum (
  'message', 'life_update', 'comment', 'reminder', 'plan_invitation',
  'invitation_response', 'weekly_catchup', 'connection_status', 'member_joined');

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  space_id     uuid not null references public.friendship_spaces (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id     uuid references public.profiles (id) on delete set null,
  type         public.notification_type not null,
  entity_id    uuid,
  data         jsonb not null default '{}'::jsonb,
  url          text check (url is null or (url like '/%' and char_length(url) <= 300)),
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);

create index notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);
create index notifications_recipient_unread_idx on public.notifications (recipient_id) where read_at is null;

create table public.notification_preferences (
  user_id             uuid primary key references public.profiles (id) on delete cascade,
  messages            boolean not null default true,
  life_updates        boolean not null default true,
  comments            boolean not null default true,
  reminders           boolean not null default true,
  plan_invitations    boolean not null default true,
  weekly_catchups     boolean not null default true,
  connection_status   boolean not null default true,
  push_enabled        boolean not null default true,
  quiet_hours_enabled boolean not null default false,
  quiet_start         time not null default '23:00',
  quiet_end           time not null default '08:00',
  timezone            text not null default 'Asia/Riyadh' check (private.is_valid_timezone(timezone)),
  updated_at          timestamptz not null default now()
);

comment on table public.notification_preferences is 'Per-type toggles control whether a notification is created at all. push_enabled and quiet hours control Web Push delivery only.';

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function private.set_updated_at();

create or replace function private.create_notification_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notification_preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger profiles_create_notification_preferences
  after insert on public.profiles
  for each row execute function private.create_notification_preferences();

insert into public.notification_preferences (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- push_subscriptions (Web Push)
-- -----------------------------------------------------------------------------

create table public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  endpoint        text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh          text not null check (char_length(p256dh) <= 200),
  auth            text not null check (char_length(auth) <= 100),
  user_agent      text check (user_agent is null or char_length(user_agent) <= 300),
  created_at      timestamptz not null default now(),
  last_success_at timestamptz,
  failure_count   integer not null default 0
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- -----------------------------------------------------------------------------
-- Notification fan-out
-- -----------------------------------------------------------------------------

create or replace function private.notify(
  p_space_id  uuid,
  p_recipient uuid,
  p_actor     uuid,
  p_type      public.notification_type,
  p_entity_id uuid,
  p_data      jsonb,
  p_url       text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if p_recipient is null or p_recipient is not distinct from p_actor then
    return;
  end if;

  select case p_type
           when 'message' then np.messages
           when 'life_update' then np.life_updates
           when 'comment' then np.comments
           when 'reminder' then np.reminders
           when 'plan_invitation' then np.plan_invitations
           when 'invitation_response' then np.plan_invitations
           when 'weekly_catchup' then np.weekly_catchups
           when 'connection_status' then np.connection_status
           else true
         end
    into v_enabled
    from public.notification_preferences np
   where np.user_id = p_recipient;

  if coalesce(v_enabled, true) is false then
    return;
  end if;

  insert into public.notifications (space_id, recipient_id, actor_id, type, entity_id, data, url)
  values (p_space_id, p_recipient, p_actor, p_type, p_entity_id, coalesce(p_data, '{}'::jsonb), p_url);
end;
$$;

create or replace function private.notify_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(
    new.space_id, private.other_member(new.space_id, new.sender_id), new.sender_id,
    'message', new.id,
    jsonb_build_object('kind', new.kind, 'preview', left(new.body, 140)),
    '/messages');
  return null;
end;
$$;

create trigger messages_notify
  after insert on public.messages
  for each row execute function private.notify_on_message();

create or replace function private.notify_on_life_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(
    new.space_id, private.other_member(new.space_id, new.author_id), new.author_id,
    'life_update', new.id,
    jsonb_build_object('kind', new.kind, 'mood', new.mood, 'preview', left(new.body, 140)),
    '/updates/' || new.id);
  return null;
end;
$$;

create trigger life_updates_notify
  after insert on public.life_updates
  for each row execute function private.notify_on_life_update();

create or replace function private.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  select u.author_id into v_author from public.life_updates u where u.id = new.update_id;
  perform private.notify(
    new.space_id, v_author, new.author_id, 'comment', new.update_id,
    jsonb_build_object('preview', left(new.body, 140)),
    '/updates/' || new.update_id);
  return null;
end;
$$;

create trigger update_comments_notify
  after insert on public.update_comments
  for each row execute function private.notify_on_comment();

create or replace function private.notify_on_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb := jsonb_build_object(
    'kind', new.kind, 'title', new.title, 'starts_at', new.starts_at, 'ends_at', new.ends_at,
    'timezone', new.timezone);
  v_url text := '/time/events/' || new.id;
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.space_id, private.other_member(new.space_id, new.proposed_by),
                           new.proposed_by, 'plan_invitation', new.id,
                           v_data || jsonb_build_object('event', 'invited'), v_url);
  elsif new.reschedule_count > old.reschedule_count then
    perform private.notify(new.space_id, private.other_member(new.space_id, new.proposed_by),
                           new.proposed_by, 'plan_invitation', new.id,
                           v_data || jsonb_build_object('event', 'rescheduled'), v_url);
  elsif new.status is distinct from old.status and new.status in ('accepted', 'declined', 'cancelled') then
    perform private.notify(new.space_id, private.other_member(new.space_id, new.responded_by),
                           new.responded_by, 'invitation_response', new.id,
                           v_data || jsonb_build_object('event', new.status), v_url);
  end if;
  return null;
end;
$$;

create trigger plan_invitations_notify
  after insert or update on public.plan_invitations
  for each row execute function private.notify_on_invitation();

create or replace function private.notify_on_reminder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.notify then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.created_by), new.created_by,
      'reminder', new.id,
      jsonb_build_object('event', 'created', 'title', new.title, 'category', new.category,
                         'due_at', new.due_at, 'all_day', new.due_time is null),
      '/reminders');
  end if;
  return null;
end;
$$;

create trigger reminders_notify
  after insert on public.reminders
  for each row execute function private.notify_on_reminder();

create or replace function private.notify_on_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('thinking_of_you', 'lets_catch_up', 'need_you')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.user_id), new.user_id,
      'connection_status', new.user_id,
      jsonb_build_object('status', new.status, 'message', new.message),
      '/');
  end if;
  return null;
end;
$$;

create trigger connection_status_notify
  after insert or update on public.connection_status
  for each row execute function private.notify_on_status();

create or replace function private.notify_on_catchup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.submitted_at is not null and (tg_op = 'INSERT' or old.submitted_at is null) then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.user_id), new.user_id,
      'weekly_catchup', new.id,
      jsonb_build_object('event', 'submitted', 'week_start', new.week_start),
      '/updates/catch-up');
  end if;
  return null;
end;
$$;

create trigger weekly_catchups_notify
  after insert or update on public.weekly_catchups
  for each row execute function private.notify_on_catchup();

create or replace function private.notify_on_member_joined()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'member' then
    perform private.notify(
      new.space_id, private.other_member(new.space_id, new.user_id), new.user_id,
      'member_joined', new.user_id, '{}'::jsonb, '/');
  end if;
  return null;
end;
$$;

create trigger friendship_members_notify
  after insert on public.friendship_members
  for each row execute function private.notify_on_member_joined();

-- Scheduled: reminders whose notification time has arrived (called by pg_cron).
create or replace function private.enqueue_due_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select * from public.reminders
     where notify and completed_at is null and notified_at is null
       and due_at - make_interval(mins => notify_minutes_before) <= now()
       and due_at > now() - interval '1 day'
     for update skip locked
  loop
    if r.assignee_id is not null then
      perform private.notify(r.space_id, r.assignee_id, null, 'reminder', r.id,
        jsonb_build_object('event', 'due', 'title', r.title, 'category', r.category,
                           'due_at', r.due_at, 'all_day', r.due_time is null), '/reminders');
    else
      perform private.notify(r.space_id, m.user_id, null, 'reminder', r.id,
        jsonb_build_object('event', 'due', 'title', r.title, 'category', r.category,
                           'due_at', r.due_at, 'all_day', r.due_time is null), '/reminders')
         from public.friendship_members m where m.space_id = r.space_id;
    end if;
    update public.reminders set notified_at = now() where id = r.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Scheduled: gentle, optional weekly catch-up prompt (called by pg_cron).
create or replace function private.enqueue_weekly_catchup_prompts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  r record;
begin
  for r in
    select m.space_id, m.user_id,
           ((now() at time zone s.timezone)::date
             - extract(dow from (now() at time zone s.timezone))::integer) as week_start
      from public.friendship_members m
      join public.friendship_spaces s on s.id = m.space_id
     where s.member_count = 2
  loop
    if not exists (
      select 1 from public.weekly_catchups c
       where c.user_id = r.user_id and c.week_start = r.week_start and c.submitted_at is not null
    ) then
      perform private.notify(r.space_id, r.user_id, null, 'weekly_catchup', null,
        jsonb_build_object('event', 'prompt', 'week_start', r.week_start), '/updates/catch-up');
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.connection_status enable row level security;
alter table public.weekly_catchups enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "status: members read"
  on public.connection_status for select to authenticated
  using (private.is_space_member(space_id));
create policy "status: set own"
  on public.connection_status for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "status: update own"
  on public.connection_status for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "catchups: own drafts and shared answers"
  on public.weekly_catchups for select to authenticated
  using (user_id = (select auth.uid())
         or (submitted_at is not null and private.is_space_member(space_id)));
create policy "catchups: write own"
  on public.weekly_catchups for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));
create policy "catchups: update own"
  on public.weekly_catchups for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "catchups: delete own"
  on public.weekly_catchups for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: recipient reads"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "notifications: recipient marks read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
create policy "notifications: recipient deletes"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

create policy "preferences: owner only"
  on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "preferences: owner updates"
  on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "push: owner reads"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "push: owner deletes"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.connection_status, public.weekly_catchups, public.notifications,
              public.notification_preferences, public.push_subscriptions
  from anon, authenticated;
grant select on public.connection_status to authenticated;
grant insert (user_id, space_id, status, message) on public.connection_status to authenticated;
grant update (status, message) on public.connection_status to authenticated;
grant select, delete on public.weekly_catchups to authenticated;
grant insert (space_id, user_id, week_start, best_part, stressing, should_know, looking_forward, submitted_at)
  on public.weekly_catchups to authenticated;
grant update (best_part, stressing, should_know, looking_forward, submitted_at)
  on public.weekly_catchups to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select on public.notification_preferences to authenticated;
grant update (messages, life_updates, comments, reminders, plan_invitations, weekly_catchups,
              connection_status, push_enabled, quiet_hours_enabled, quiet_start, quiet_end, timezone)
  on public.notification_preferences to authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- -----------------------------------------------------------------------------
-- RPCs
-- -----------------------------------------------------------------------------

create or replace function public.mark_all_notifications_read()
returns integer
language sql
security definer
set search_path = ''
as $$
  with updated as (
    update public.notifications
       set read_at = now()
     where recipient_id = (select auth.uid()) and read_at is null
    returning 1
  )
  select count(*)::integer from updated;
$$;

-- Registers (or re-assigns) a browser's push subscription to the caller.
create or replace function public.register_push_subscription(
  p_endpoint   text,
  p_p256dh     text,
  p_auth       text,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or private.current_space_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
     set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
         user_agent = excluded.user_agent, failure_count = 0
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public, anon;
revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

revoke all on function private.notify(uuid, uuid, uuid, public.notification_type, uuid, jsonb, text) from public;
revoke all on function private.enqueue_due_reminders() from public;
revoke all on function private.enqueue_weekly_catchup_prompts() from public;
revoke all on function private.weekly_catchups_before_write() from public;
revoke all on function private.create_notification_preferences() from public;
revoke all on function private.notify_on_message() from public;
revoke all on function private.notify_on_life_update() from public;
revoke all on function private.notify_on_comment() from public;
revoke all on function private.notify_on_invitation() from public;
revoke all on function private.notify_on_reminder() from public;
revoke all on function private.notify_on_status() from public;
revoke all on function private.notify_on_catchup() from public;
revoke all on function private.notify_on_member_joined() from public;
```

### 7. `supabase/migrations/20261214120600_storage.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0007 Media storage
--
-- Two private buckets with server-enforced type and size limits:
--   images — photos for chat, life updates and avatars (10 MB)
--   voice  — voice messages and voice notes (15 MB)
--
-- Object paths: <space_id>/<uploader_id>/<area>/<uuid>.<ext>
--   * read:   members of <space_id> only (served through signed URLs)
--   * upload: only into your own <uploader_id> folder of your own space
--   * delete: only your own objects
--   * update/overwrite: not allowed (uploads are immutable)
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('images', 'images', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']),
  ('voice', 'voice', false, 15728640,
   array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-m4a'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "between-us media: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('images', 'voice')
    and private.is_space_member(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "between-us media: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('images', 'voice')
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.is_space_member(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "between-us media: delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('images', 'voice')
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
```

### 8. `supabase/migrations/20261214120700_realtime_cron_push.sql`

```sql
-- =============================================================================
-- BETWEEN US — 0008 Realtime, schedules and push dispatch
--
-- * Realtime: tables the UI subscribes to (RLS applies to every change event).
-- * pg_cron:  due-reminder notifications (every 5 minutes) and the optional
--             weekly catch-up prompt (Thursdays 20:00 Asia/Riyadh = 17:00 UTC).
-- * pg_net:   each new notification is handed to the `send-push` Edge Function,
--             authenticated by a shared secret kept in Supabase Vault. Until both
--             Vault secrets exist, dispatch is a no-op (in-app notifications
--             still work). No credentials are stored in this file.
-- =============================================================================

alter publication supabase_realtime add table
  public.messages,
  public.message_reactions,
  public.connection_status,
  public.notifications,
  public.life_updates,
  public.update_comments,
  public.update_reactions,
  public.plan_invitations,
  public.reminders,
  public.shared_plans,
  public.availability,
  public.friendship_members;

-- -----------------------------------------------------------------------------
-- Push dispatch
-- -----------------------------------------------------------------------------

create extension if not exists pg_net with schema extensions;

create or replace function private.dispatch_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'between_us_functions_url';
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'between_us_push_secret';

  if v_url is null or v_secret is null then
    return null;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/send-push',
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-between-us-secret', v_secret),
    timeout_milliseconds := 5000
  );
  return null;
exception when others then
  -- Push is best-effort: never block the in-app notification.
  raise warning 'dispatch_push failed: %', sqlerrm;
  return null;
end;
$$;

revoke all on function private.dispatch_push() from public;

create trigger notifications_dispatch_push
  after insert on public.notifications
  for each row execute function private.dispatch_push();

-- -----------------------------------------------------------------------------
-- Schedules
-- -----------------------------------------------------------------------------

create extension if not exists pg_cron;

select cron.schedule(
  'between-us-due-reminders',
  '*/5 * * * *',
  $$select private.enqueue_due_reminders();$$
);

select cron.schedule(
  'between-us-weekly-catchup',
  '0 17 * * 4',
  $$select private.enqueue_weekly_catchup_prompts();$$
);
```

### Rollback: `supabase/rollback/20261214_initial_schema_down.sql`

```sql
-- =============================================================================
-- BETWEEN US — rollback for migrations 20261214120000 … 20261214120700
--
-- Returns the database to its pre-migration state. Intended ONLY for use
-- before real data exists (immediately after a failed or unwanted deploy):
-- it permanently deletes every BETWEEN US table and the rows in them.
--
-- Run as one transaction. Storage buckets can only be removed while empty:
-- if files were uploaded, delete them through the Storage API/dashboard first
-- (deleting rows from storage.objects does not delete the files themselves).
-- =============================================================================

begin;

-- 0008 schedules, push dispatch, realtime
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job
     where jobname in ('between-us-due-reminders', 'between-us-weekly-catchup');
  end if;
end $$;
drop extension if exists pg_cron;
drop extension if exists pg_net;
-- (tables leave the supabase_realtime publication automatically when dropped)

-- 0007 storage
drop policy if exists "between-us media: members read" on storage.objects;
drop policy if exists "between-us media: upload to own folder" on storage.objects;
drop policy if exists "between-us media: delete own" on storage.objects;
do $$
begin
  if exists (select 1 from storage.objects where bucket_id in ('images', 'voice')) then
    raise exception 'Buckets still contain files. Empty "images" and "voice" via the Storage API or dashboard first, then rerun.';
  end if;
end $$;
-- Storage blocks direct deletes by default to avoid orphaned files; the buckets
-- are verified empty above, so lifting the guard for this transaction is safe.
set local storage.allow_delete_query = 'true';
delete from storage.buckets where id in ('images', 'voice');

-- 0001 auth hook
drop trigger if exists on_auth_user_created on auth.users;

-- Public RPCs
drop function if exists public.create_space(text);
drop function if exists public.create_space_invite(text);
drop function if exists public.revoke_space_invite(uuid);
drop function if exists public.get_invite_preview(text);
drop function if exists public.accept_space_invite(text);
drop function if exists public.mark_visit();
drop function if exists public.delete_message(uuid);
drop function if exists public.mark_conversation_read(uuid);
drop function if exists public.unread_message_count();
drop function if exists public.create_plan_invitation(public.event_kind, text, timestamptz, timestamptz, text, text, text, uuid);
drop function if exists public.respond_to_plan_invitation(uuid, text, timestamptz, timestamptz, text);
drop function if exists public.mark_all_notifications_read();
drop function if exists public.register_push_subscription(text, text, text, text);

-- Tables (children first)
drop table if exists
  public.push_subscriptions,
  public.notification_preferences,
  public.notifications,
  public.weekly_catchups,
  public.connection_status,
  public.reminders,
  public.plan_invitations,
  public.shared_plans,
  public.saved_updates,
  public.update_reactions,
  public.update_comments,
  public.update_attachments,
  public.life_updates,
  public.conversation_reads,
  public.saved_messages,
  public.message_reactions,
  public.messages,
  public.conversations,
  public.availability_notes,
  public.availability,
  public.space_invites,
  public.friendship_members,
  public.friendship_spaces,
  public.profiles
  cascade;

-- Helper schema (functions, invite token table)
drop schema if exists private cascade;

-- Types
drop type if exists
  public.notification_type, public.connection_state,
  public.event_status, public.event_kind, public.plan_status, public.plan_category,
  public.reminder_category, public.attachment_kind, public.update_kind,
  public.message_kind, public.availability_recurrence, public.availability_kind,
  public.invite_status, public.member_role;

-- Migration history written by the deploy tool (hosted project only).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'supabase_migrations') then
    delete from supabase_migrations.schema_migrations
     where name in ('foundation', 'availability', 'messages', 'life_updates',
                    'reminders_plans_events', 'daily_experience', 'storage',
                    'realtime_cron_push');
  end if;
end $$;

commit;
```
