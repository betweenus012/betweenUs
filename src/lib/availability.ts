// Availability matching. Pure functions, no I/O.
//
// Rules:
// * Weekly entries repeat on a weekday between start_time and end_time in the
//   entry's own time zone. end_time <= start_time means the block crosses
//   midnight into the next day. skip_dates and valid_from/valid_until apply to
//   the local start date.
// * One-time entries override weekly entries wherever they overlap.
// * Within a layer: busy > tentative > free.
// * Combined: both free → free; free/tentative mixes → maybe; any busy → busy;
//   anything unknown → unknown. Adjacent equal segments are merged.
import { addDays, dateInZone, DAY, MINUTE, weekdayOf, zonedToUtc } from "./time";

export type Kind = "free" | "busy" | "tentative";
export type Combined = "free" | "maybe" | "busy" | "unknown";

export interface AvailabilityEntry {
  id?: string;
  user_id: string;
  kind: Kind;
  recurrence: "once" | "weekly";
  starts_at?: string | null;
  ends_at?: string | null;
  weekday?: number | null;
  start_time?: string | null;
  end_time?: string | null;
  timezone: string;
  valid_from?: string | null;
  valid_until?: string | null;
  skip_dates?: string[] | null;
  label?: string | null;
}

export interface Interval<S> {
  start: number;
  end: number;
  state: S;
}

const RANK: Record<Kind, number> = { free: 1, tentative: 2, busy: 3 };

/** Concrete [start, end) instants of an entry that intersect [from, to). */
export function expandEntry(e: AvailabilityEntry, from: number, to: number): Interval<Kind>[] {
  if (from >= to) return [];
  if (e.recurrence === "once") {
    if (!e.starts_at || !e.ends_at) return [];
    const s = Math.max(Date.parse(e.starts_at), from);
    const t = Math.min(Date.parse(e.ends_at), to);
    return s < t ? [{ start: s, end: t, state: e.kind }] : [];
  }
  if (e.weekday == null || !e.start_time || !e.end_time) return [];
  const out: Interval<Kind>[] = [];
  const skip = new Set(e.skip_dates ?? []);
  const crosses = e.end_time.slice(0, 5) <= e.start_time.slice(0, 5);
  // Local dates whose block can touch the range (one day earlier for midnight crossing).
  let date = addDays(dateInZone(from, e.timezone), -1);
  const last = addDays(dateInZone(to, e.timezone), 1);
  for (let guard = 0; date <= last && guard < 400; guard++, date = addDays(date, 1)) {
    if (weekdayOf(date) !== e.weekday) continue;
    if (skip.has(date)) continue;
    if (e.valid_from && date < e.valid_from) continue;
    if (e.valid_until && date > e.valid_until) continue;
    const s = zonedToUtc(date, e.start_time, e.timezone);
    const t = zonedToUtc(crosses ? addDays(date, 1) : date, e.end_time, e.timezone);
    const cs = Math.max(s, from);
    const ct = Math.min(t, to);
    if (cs < ct) out.push({ start: cs, end: ct, state: e.kind });
  }
  return out;
}

/** Merges touching/overlapping segments with the same state; input in any order. */
export function mergeAdjacent<S>(segments: Interval<S>[]): Interval<S>[] {
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const out: Interval<S>[] = [];
  for (const seg of sorted) {
    const prev = out[out.length - 1];
    if (prev && prev.state === seg.state && seg.start <= prev.end) prev.end = Math.max(prev.end, seg.end);
    else out.push({ ...seg });
  }
  return out;
}

function boundaries(lists: Interval<unknown>[][]): number[] {
  const set = new Set<number>();
  for (const list of lists) for (const i of list) { set.add(i.start); set.add(i.end); }
  return [...set].sort((a, b) => a - b);
}

function strongest(list: Interval<Kind>[], s: number, t: number): Kind | null {
  let best: Kind | null = null;
  for (const i of list) {
    if (i.start < t && i.end > s && (!best || RANK[i.state] > RANK[best])) best = i.state;
  }
  return best;
}

/** One person's resolved timeline over [from, to): disjoint, merged segments. */
export function personTimeline(entries: AvailabilityEntry[], from: number, to: number): Interval<Kind>[] {
  const once = entries.filter((e) => e.recurrence === "once").flatMap((e) => expandEntry(e, from, to));
  const weekly = entries.filter((e) => e.recurrence === "weekly").flatMap((e) => expandEntry(e, from, to));
  const cuts = boundaries([once, weekly]);
  const out: Interval<Kind>[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const s = cuts[i];
    const t = cuts[i + 1];
    const state = strongest(once, s, t) ?? strongest(weekly, s, t);
    if (state) out.push({ start: s, end: t, state });
  }
  return mergeAdjacent(out);
}

function stateAt(list: Interval<Kind>[], s: number, t: number): Kind | null {
  for (const i of list) if (i.start <= s && i.end >= t) return i.state;
  return null;
}

export function combineStates(a: Kind | null, b: Kind | null): Combined {
  if (a === "busy" || b === "busy") return "busy";
  if (!a || !b) return "unknown";
  if (a === "free" && b === "free") return "free";
  return "maybe";
}

/** Shared timeline for two people over [from, to), covering the whole range. */
export function combinedTimeline(a: Interval<Kind>[], b: Interval<Kind>[], from: number, to: number): Interval<Combined>[] {
  const cuts = boundaries([a, b, [{ start: from, end: to, state: null }]]).filter((c) => c >= from && c <= to);
  const out: Interval<Combined>[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const s = cuts[i];
    const t = cuts[i + 1];
    out.push({ start: s, end: t, state: combineStates(stateAt(a, s, t), stateAt(b, s, t)) });
  }
  return mergeAdjacent(out);
}

export interface Suggestion {
  start: number;
  end: number;
  quality: "free" | "maybe";
  minutes: number;
}

/**
 * Windows where both are free (then "maybe" windows), at least `minMinutes` long,
 * starting no earlier than `now` (rounded up to 15 minutes).
 */
export function suggestTimes(
  shared: Interval<Combined>[], now: number, minMinutes = 30, limit = 6, includeMaybe = true,
): Suggestion[] {
  const q = 15 * MINUTE;
  const earliest = Math.ceil(now / q) * q;
  const out: Suggestion[] = [];
  for (const seg of shared) {
    if (seg.state !== "free" && !(includeMaybe && seg.state === "maybe")) continue;
    const start = Math.max(seg.start, earliest);
    const minutes = Math.floor((seg.end - start) / MINUTE);
    if (minutes >= minMinutes) out.push({ start, end: seg.end, quality: seg.state as "free" | "maybe", minutes });
  }
  out.sort((x, y) => (x.quality === y.quality ? x.start - y.start : x.quality === "free" ? -1 : 1));
  return out.slice(0, limit).sort((x, y) => x.start - y.start);
}

/** Splits a timeline into per-day slices of the user's local days (for week/month views). */
export function sliceByDay<S>(segments: Interval<S>[], firstDate: string, days: number, timeZone: string) {
  const result: { date: string; start: number; end: number; segments: Interval<S>[] }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(firstDate, i);
    const start = zonedToUtc(date, "00:00", timeZone);
    const end = zonedToUtc(addDays(date, 1), "00:00", timeZone);
    result.push({
      date, start, end,
      segments: segments
        .filter((s) => s.start < end && s.end > start)
        .map((s) => ({ start: Math.max(s.start, start), end: Math.min(s.end, end), state: s.state })),
    });
  }
  return result;
}

export function totalMinutes<S>(segments: Interval<S>[], state: S): number {
  return segments.filter((s) => s.state === state).reduce((n, s) => n + (s.end - s.start) / MINUTE, 0);
}

export const RANGE_LIMIT_MS = 62 * DAY;
