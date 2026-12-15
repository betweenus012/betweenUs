import { describe, expect, it } from "vitest";
import { ADVENTURES, DAILY_CHALLENGES, QUESTIONS, SURPRISES, WEEKLY_CHALLENGES, findPrompt, matches, questionFor, dailyChallengeFor } from "@/lib/world/catalog";
import { toPeaks } from "@/components/voice/use-recorder";
import { PlanSchema } from "@/lib/companion/schema";

describe("catalog", () => {
  it("has unique keys and both languages everywhere", () => {
    const all = [...QUESTIONS, ...DAILY_CHALLENGES, ...WEEKLY_CHALLENGES, ...SURPRISES];
    expect(new Set(all.map((x) => x.key)).size).toBe(all.length);
    for (const x of all) { expect(x.en.trim()).not.toBe(""); expect(x.ar.trim()).not.toBe(""); }
    expect(new Set(ADVENTURES.map((a) => a.key)).size).toBe(ADVENTURES.length);
  });
  it("library adventures satisfy the same rules as generated ones", () => {
    for (const a of ADVENTURES) {
      const r = PlanSchema.safeParse({
        en: { title: a.title.en, description: a.description.en, steps: a.steps.en, prepare: a.prepare.en },
        ar: { title: a.title.ar, description: a.description.ar, steps: a.steps.ar, prepare: a.prepare.ar },
        mood: a.mood, budget: a.budget, place: a.place, mode: a.mode, setting: a.setting, minutes: a.minutes, cover: a.cover,
      });
      expect(r.success, a.key).toBe(true);
    }
  });
  it("gives both friends the same prompt on the same day", () => {
    expect(questionFor("2026-12-15").key).toBe(questionFor("2026-12-15").key);
    const week = new Set(Array.from({ length: 7 }, (_, i) => questionFor(`2026-12-${10 + i}`).key));
    expect(week.size).toBeGreaterThan(3);
    expect(findPrompt(dailyChallengeFor("2026-12-15").key)).not.toBeNull();
    expect(findPrompt("nope")).toBeNull();
  });
  it("filters by budget as a ceiling and by time", () => {
    const a = { mood: "cozy", budget: "affordable", place: "home", mode: "in_person", setting: "indoor", minutes: 120 } as const;
    expect(matches(a, {})).toBe(true);
    expect(matches(a, { budget: "flexible" })).toBe(true);
    expect(matches(a, { budget: "free" })).toBe(false);
    expect(matches(a, { maxMinutes: 60 })).toBe(false);
    expect(matches(a, { place: "out" })).toBe(false);
    expect(ADVENTURES.some((x) => matches(x, { mode: "virtual" }))).toBe(true);
  });
});

describe("waveform peaks", () => {
  it("reduces to the requested bar count, normalised 4–100", () => {
    const p = toPeaks(Array.from({ length: 500 }, (_, i) => (i % 50) / 100), 64);
    expect(p).toHaveLength(64);
    expect(Math.max(...p)).toBe(100);
    expect(Math.min(...p)).toBeGreaterThanOrEqual(4);
  });
  it("handles silence and short recordings", () => {
    expect(toPeaks([])).toEqual([]);
    expect(toPeaks([0, 0, 0], 8)).toHaveLength(8);
    expect(toPeaks([0.5], 4).every((v) => v >= 4 && v <= 100)).toBe(true);
  });
});

import { daysLabel } from "@/lib/world/days";
describe("day counts", () => {
  it("uses singular and plural in English", () => {
    expect(daysLabel(1, "en")).toBe("1 day");
    expect(daysLabel(0, "en")).toBe("0 days");
    expect(daysLabel(7, "en")).toBe("7 days");
  });
  it("uses Arabic singular, dual and plural forms", () => {
    expect(daysLabel(1, "ar")).toBe("يوم واحد");
    expect(daysLabel(2, "ar")).toBe("يومان");
    expect(daysLabel(3, "ar")).toBe("3 أيام");
    expect(daysLabel(14, "ar")).toBe("14 يومًا");
  });
});
