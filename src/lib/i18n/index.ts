import { ar } from "./ar";
import { en, type Dictionary } from "./en";

export type Locale = "en" | "ar";
export const LOCALES: Locale[] = ["en", "ar"];
export const LOCALE_COOKIE = "bu_locale";

export function dictionary(locale: Locale): Dictionary {
  return locale === "ar" ? ar : en;
}

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "ar";
}

export function dir(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

/** Replaces {name} placeholders. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Best guess for signed-out pages from Accept-Language. */
export function negotiate(acceptLanguage: string | null | undefined): Locale {
  return /^\s*ar\b/i.test(acceptLanguage ?? "") ? "ar" : "en";
}

export type { Dictionary };
