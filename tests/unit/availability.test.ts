import { describe, expect, it } from "vitest";
import {
  combinedTimeline, expandEntry, mergeAdjacent, personTimeline, sliceByDay, suggestTimes, type AvailabilityEntry,
} from "@/lib/availability";
import { zonedToUtc } from "@/lib/time";

const R = "Asia/Riyadh";
const at = (date: string, time: string, tz = R) => zonedToUtc(date, time, tz);
const iso = (ms: number) => new Date(ms).toISOString();
// 2026-12-13 is a Sunday.
const from = at("2026-12-13", "00:00");
const to = at("2026-12-20", "00:00");

const weekly = (user: string, weekday: number, s: string, e: string, kind: AvailabilityEntry["kind"] = "free", extra: Partial<AvailabilityEntry> = {}): AvailabilityEntry =>
  ({ user_id: user, kind, recurrence: "weekly", weekday, start_time: s, end_time: e, timezone: R, skip_dates: [], ...extra });
const once = (user: string, s: number, e: number, kind: AvailabilityEntry["kind"]): AvailabilityEntry =>
  ({ user_id: user, kind, recurrence: "once", starts_at: iso(s), ends_at: iso(e), timezone: R });

describe("expandEntry", () => {
  it("expands a weekly block in its own time zone", () => {
    const out = expandEntry(weekly("a", 1, "18:00", "20:00"), from, to);
    expect(out).toHaveLength(1);
    expect(iso(out[0].start)).toBe("2026-12-14T15:00:00.000Z");
    expect(iso(out[0].end)).toBe("2026-12-14T17:00:00.000Z");
  });
  it("crosses midnight when end <= start", () => {
    const out = expandEntry(weekly("a", 4, "22:00", "02:00"), from, to);
    expect(out).toHaveLength(1);
    expect(iso(out[0].start)).toBe(iso(at("2026-12-17", "22:00")));
    expect(iso(out[0].end)).toBe(iso(at("2026-12-18", "02:00")));
  });
  it("includes the tail of a block that started before the range", () => {
    const out = expandEntry(weekly("a", 6, "22:00", "02:00"), from, to); // Sat 12th 22:00 → Sun 13th 02:00
    expect(out.map((i) => iso(i.start))).toContain(iso(from));
  });
  it("honours skip dates and validity", () => {
    expect(expandEntry(weekly("a", 1, "18:00", "20:00", "free", { skip_dates: ["2026-12-14"] }), from, to)).toHaveLength(0);
    expect(expandEntry(weekly("a", 1, "18:00", "20:00", "free", { valid_from: "2026-12-15" }), from, to)).toHaveLength(0);
    expect(expandEntry(weekly("a", 1, "18:00", "20:00", "free", { valid_until: "2026-12-13" }), from, to)).toHaveLength(0);
  });
  it("converts another person's zone", () => {
    const london = { ...weekly("b", 1, "16:00", "17:00"), timezone: "Europe/London" };
    const out = expandEntry(london, from, to);
    expect(iso(out[0].start)).toBe("2026-12-14T16:00:00.000Z");
  });
  it("clips one-time entries to the range", () => {
    const out = expandEntry(once("a", from - 3600_000, from + 3600_000, "busy"), from, to);
    expect(out[0].start).toBe(from);
  });
});

describe("personTimeline", () => {
  it("merges adjacent free blocks", () => {
    const tl = personTimeline([weekly("a", 1, "09:00", "10:00"), weekly("a", 1, "10:00", "11:00")], from, to);
    expect(tl).toHaveLength(1);
    expect(iso(tl[0].start)).toBe(iso(at("2026-12-14", "09:00")));
    expect(iso(tl[0].end)).toBe(iso(at("2026-12-14", "11:00")));
  });
  it("busy beats free within the same layer", () => {
    const tl = personTimeline([weekly("a", 1, "09:00", "12:00"), weekly("a", 1, "10:00", "11:00", "busy")], from, to);
    expect(tl.map((s) => s.state)).toEqual(["free", "busy", "free"]);
  });
  it("one-time entries override weekly ones, even when weaker", () => {
    const tl = personTimeline([
      weekly("a", 1, "09:00", "17:00", "busy"),
      once("a", at("2026-12-14", "12:00"), at("2026-12-14", "13:00"), "free"),
    ], from, to);
    expect(tl.map((s) => s.state)).toEqual(["busy", "free", "busy"]);
  });
});

describe("combined", () => {
  const a = personTimeline([weekly("a", 1, "18:00", "22:00"), weekly("a", 2, "18:00", "20:00", "tentative")], from, to);
  const b = personTimeline([weekly("b", 1, "20:00", "23:00"), weekly("b", 2, "19:00", "21:00")], from, to);
  const shared = combinedTimeline(a, b, from, to);

  it("finds the overlap and covers the full range", () => {
    expect(shared[0].start).toBe(from);
    expect(shared[shared.length - 1].end).toBe(to);
    const free = shared.filter((s) => s.state === "free");
    expect(free).toHaveLength(1);
    expect(iso(free[0].start)).toBe(iso(at("2026-12-14", "20:00")));
    expect(iso(free[0].end)).toBe(iso(at("2026-12-14", "22:00")));
  });
  it("tentative + free is maybe", () => {
    const maybe = shared.filter((s) => s.state === "maybe");
    expect(iso(maybe[0].start)).toBe(iso(at("2026-12-15", "19:00")));
    expect(iso(maybe[0].end)).toBe(iso(at("2026-12-15", "20:00")));
  });
  it("suggests free windows first, then maybe, respecting duration and now", () => {
    const s = suggestTimes(shared, from, 60);
    expect(s.map((x) => x.quality)).toEqual(["free", "maybe"]);
    expect(s[0].minutes).toBe(120);
    expect(suggestTimes(shared, from, 121)).toHaveLength(0);
    // Halfway through the free window: only the remainder is suggested.
    const later = suggestTimes(shared, at("2026-12-14", "21:00"), 30, 6, false);
    expect(later[0].minutes).toBe(60);
  });
  it("slices into local days", () => {
    const days = sliceByDay(shared, "2026-12-13", 7, R);
    expect(days).toHaveLength(7);
    expect(days[1].segments.some((x) => x.state === "free")).toBe(true);
  });
  it("busy wins over everything", () => {
    const x = combinedTimeline(
      personTimeline([weekly("a", 1, "09:00", "10:00", "busy")], from, to),
      personTimeline([weekly("b", 1, "09:00", "10:00")], from, to), from, to);
    expect(x.find((s) => s.start === at("2026-12-14", "09:00"))?.state).toBe("busy");
  });
});

describe("mergeAdjacent", () => {
  it("merges overlapping and touching equal segments only", () => {
    expect(mergeAdjacent([
      { start: 0, end: 10, state: "free" }, { start: 10, end: 20, state: "free" },
      { start: 15, end: 30, state: "free" }, { start: 30, end: 40, state: "busy" },
    ])).toEqual([{ start: 0, end: 30, state: "free" }, { start: 30, end: 40, state: "busy" }]);
  });
});
