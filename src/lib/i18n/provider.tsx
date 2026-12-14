"use client";
import { createContext, useContext, useMemo } from "react";
import { dictionary, dir, fmt, type Dictionary, type Locale } from "./index";

interface I18n {
  locale: Locale;
  d: Dictionary;
  dir: "rtl" | "ltr";
  fmt: typeof fmt;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, d: dictionary(locale), dir: dir(locale), fmt }), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
