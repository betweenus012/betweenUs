import type { Dictionary } from "./i18n";

/** Maps Supabase/PostgREST/function errors to calm user-facing copy. */
export function errorMessage(err: unknown, d: Dictionary): string {
  const e = err as { message?: string; code?: string; status?: number; name?: string } | null;
  const msg = e?.message ?? "";
  if (typeof navigator !== "undefined" && !navigator.onLine) return d.errors.network;
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return d.errors.network;
  if (/already_member/.test(msg)) return d.invite.alreadyInSpace;
  if (/invite_not_pending/.test(msg)) return d.invite.usedUp;
  if (/invite_expired/.test(msg)) return d.invite.expired;
  if (/invite_not_found/.test(msg)) return d.invite.notFound;
  if (/invite_email_mismatch/.test(msg)) return d.invite.notFound;
  if (/^email_not_confirmed$/.test(msg)) return d.auth.notConfirmed;
  if (e?.code === "42501" || /permission denied|row-level security/i.test(msg)) return d.errors.notAllowed;
  if (/event_in_past/.test(msg)) return d.events.inPast;
  if (/no_partner/.test(msg)) return d.events.noPartner;
  if (/invalid_time_range/.test(msg)) return d.time.invalidRange;
  if (/space_full/.test(msg)) return d.invite.full;
  if (/invalid_email/.test(msg)) return d.common.invalid;
  if (/Invalid login credentials/i.test(msg)) return d.auth.invalidCredentials;
  if (e?.code === "email_not_confirmed" || /Email not confirmed/i.test(msg)) return d.auth.notConfirmed;
  if (e?.code === "weak_password") return d.auth.weakPassword;
  if (/rate limit|too many/i.test(msg)) return d.auth.rateLimited;
  return d.errors.generic;
}
