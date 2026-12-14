// Time-zone aware helpers built on Intl only (no external date library).
// Instants are epoch milliseconds or ISO strings; wall-clock values are
// "YYYY-MM-DD" dates and "HH:mm" times in an IANA time zone.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface WallParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
}

const partsCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string) {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short",
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function wallParts(ms: number, timeZone: string): WallParts {
  const out: Record<string, string> = {};
  for (const p of partsFormatter(timeZone).formatToParts(new Date(ms))) out[p.type] = p.value;
  return {
    year: Number(out.year), month: Number(out.month), day: Number(out.day),
    hour: Number(out.hour) % 24, minute: Number(out.minute), weekday: WEEKDAYS.indexOf(out.weekday),
  };
}

/** Offset of `timeZone` from UTC at instant `ms`, in milliseconds. */
export function tzOffset(ms: number, timeZone: string): number {
  const out: Record<string, string> = {};
  for (const p of partsFormatter(timeZone).formatToParts(new Date(ms))) out[p.type] = p.value;
  const asUtc = Date.UTC(Number(out.year), Number(out.month) - 1, Number(out.day),
    Number(out.hour) % 24, Number(out.minute), Number(out.second));
  return asUtc - Math.floor(ms / 1000) * 1000;
}

export function parseDate(date: string): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y, m, d];
}

export function parseTime(time: string): [number, number] {
  const [h, m] = time.split(":").map(Number);
  return [h, m || 0];
}

/** Instant for a wall-clock date/time in a zone. Non-existent (DST gap) times move forward. */
export function zonedToUtc(date: string, time: string, timeZone: string): number {
  const [y, mo, d] = parseDate(date);
  const [h, mi] = parseTime(time);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let ms = guess - tzOffset(guess, timeZone);
  const second = guess - tzOffset(ms, timeZone);
  if (second !== ms) ms = Math.max(ms, second);
  return ms;
}

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Wall-clock date string ("YYYY-MM-DD") of an instant in a zone. */
export function dateInZone(ms: number, timeZone: string): string {
  const p = wallParts(ms, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function timeInZone(ms: number, timeZone: string): string {
  const p = wallParts(ms, timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Calendar arithmetic on date strings (zone independent). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = parseDate(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function weekdayOf(date: string): number {
  const [y, m, d] = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Sunday on or before `date` (weeks start on Sunday). */
export function startOfWeek(date: string): string {
  return addDays(date, -weekdayOf(date));
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function daysInMonth(date: string): number {
  const [y, m] = parseDate(date);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function diffDays(a: string, b: string): number {
  const [y1, m1, d1] = parseDate(a);
  const [y2, m2, d2] = parseDate(b);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY);
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function timeToMinutes(time: string): number {
  const [h, m] = parseTime(time);
  return h * 60 + m;
}

export function minutesToTime(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

// --- Formatting ---------------------------------------------------------------

export type Locale = "en" | "ar";
const intlLocale = (l: Locale) => (l === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB");

export function formatTime(iso: string | number, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone, hour: "numeric", minute: "2-digit", hour12: locale === "ar" ? true : false })
    .format(new Date(iso));
}

export function formatDate(iso: string | number, timeZone: string, locale: Locale, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone, weekday: "short", day: "numeric", month: "short", ...opts })
    .format(new Date(iso));
}

export function formatDateTime(iso: string | number, timeZone: string, locale: Locale): string {
  return `${formatDate(iso, timeZone, locale)} · ${formatTime(iso, timeZone, locale)}`;
}

/** Formats a wall-clock date string without zone conversion. */
export function formatDay(date: string, locale: Locale, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }): string {
  const [y, m, d] = parseDate(date);
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "UTC", ...opts }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function formatRelative(iso: string | number, now: number, locale: Locale): string {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale === "ar" ? "ar" : "en", { numeric: "auto" });
  if (abs < MINUTE) return rtf.format(0, "second");
  if (abs < HOUR) return rtf.format(Math.round(diff / MINUTE), "minute");
  if (abs < DAY) return rtf.format(Math.round(diff / HOUR), "hour");
  if (abs < 7 * DAY) return rtf.format(Math.round(diff / DAY), "day");
  return rtf.format(Math.round(diff / (7 * DAY)), "week");
}

export function formatDuration(minutes: number, locale: Locale): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (locale === "ar") return [h ? `${h} س` : "", m ? `${m} د` : ""].filter(Boolean).join(" ");
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ");
}

/** Part of day for greetings, in the user's zone. */
export function partOfDay(ms: number, timeZone: string): "morning" | "afternoon" | "evening" | "night" {
  const h = wallParts(ms, timeZone).hour;
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}
