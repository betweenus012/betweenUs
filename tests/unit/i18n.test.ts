import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import { ar } from "@/lib/i18n/ar";
import { fmt, negotiate } from "@/lib/i18n";

function shape(o: unknown, prefix = ""): string[] {
  if (typeof o === "string") return [prefix];
  if (Array.isArray(o)) return [`${prefix}[${o.length}]`];
  return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => shape(v, prefix ? `${prefix}.${k}` : k));
}
function placeholders(o: unknown, prefix = ""): string[] {
  if (typeof o === "string") return [...o.matchAll(/\{(\w+)\}/g)].map((m) => `${prefix}:${m[1]}`).sort();
  if (Array.isArray(o)) return [];
  return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => placeholders(v, prefix ? `${prefix}.${k}` : k));
}

describe("i18n", () => {
  it("Arabic has exactly the English keys", () => {
    expect(shape(ar).sort()).toEqual(shape(en).sort());
  });
  it("placeholders match in both languages", () => {
    expect(placeholders(ar).sort()).toEqual(placeholders(en).sort());
  });
  it("formats placeholders", () => {
    expect(fmt("Hi {name}, {n}", { name: "Bea", n: 2 })).toBe("Hi Bea, 2");
    expect(fmt("{missing}")).toBe("{missing}");
  });
  it("negotiates locale", () => {
    expect(negotiate("ar-SA,ar;q=0.9")).toBe("ar");
    expect(negotiate("en-US")).toBe("en");
    expect(negotiate(null)).toBe("en");
  });
});
