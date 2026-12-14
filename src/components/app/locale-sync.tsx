"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n";

export function setLocaleCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/** Keeps the locale cookie (used for <html lang/dir>) in step with the profile. */
export function LocaleSync({ locale }: { locale: Locale }) {
  const router = useRouter();
  useEffect(() => {
    setLocaleCookie(locale);
    router.refresh();
  }, [locale, router]);
  return null;
}
