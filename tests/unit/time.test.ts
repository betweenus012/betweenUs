import { describe, expect, it } from "vitest";
import { addDays, dateInZone, startOfWeek, timeInZone, tzOffset, zonedToUtc, partOfDay, diffDays, minutesToTime } from "@/lib/time";

describe("time zones", () => {
  it("Riyadh is UTC+3 all year", () => {
    expect(tzOffset(Date.UTC(2026, 0, 1), "Asia/Riyadh")).toBe(3 * 3600_000);
    expect(tzOffset(Date.UTC(2026, 6, 1), "Asia/Riyadh")).toBe(3 * 3600_000);
  });
  it("converts wall time to UTC", () => {
    expect(new Date(zonedToUtc("2026-12-14", "09:00", "Asia/Riyadh")).toISOString()).toBe("2026-12-14T06:00:00.000Z");
    expect(new Date(zonedToUtc("2026-12-14", "00:30", "Asia/Riyadh")).toISOString()).toBe("2026-12-13T21:30:00.000Z");
  });
  it("handles DST in New York", () => {
    expect(new Date(zonedToUtc("2026-07-01", "09:00", "America/New_York")).toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(new Date(zonedToUtc("2026-01-15", "09:00", "America/New_York")).toISOString()).toBe("2026-01-15T14:00:00.000Z");
    // 02:30 does not exist on 2026-03-08: moves forward, never backwards.
    const gap = zonedToUtc("2026-03-08", "02:30", "America/New_York");
    expect(gap).toBeGreaterThanOrEqual(Date.UTC(2026, 2, 8, 7, 0));
  });
  it("round-trips dates and times", () => {
    const ms = Date.UTC(2026, 11, 14, 22, 15);
    expect(dateInZone(ms, "Asia/Riyadh")).toBe("2026-12-15");
    expect(timeInZone(ms, "Asia/Riyadh")).toBe("01:15");
    expect(dateInZone(ms, "Europe/London")).toBe("2026-12-14");
  });
  it("calendar arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(startOfWeek("2026-12-14")).toBe("2026-12-13"); // Monday → Sunday
    expect(startOfWeek("2026-12-13")).toBe("2026-12-13");
    expect(diffDays("2026-12-13", "2026-12-20")).toBe(7);
    expect(minutesToTime(-30)).toBe("23:30");
  });
  it("part of day uses the user's zone", () => {
    expect(partOfDay(Date.UTC(2026, 11, 14, 6), "Asia/Riyadh")).toBe("morning");
    expect(partOfDay(Date.UTC(2026, 11, 14, 20), "Asia/Riyadh")).toBe("night");
  });
});
