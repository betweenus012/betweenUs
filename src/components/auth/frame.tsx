"use client";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { setLocaleCookie } from "@/components/app/locale-sync";

/** Quiet editorial frame for signed-out and onboarding pages. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const { d, locale } = useI18n();
  const router = useRouter();
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10 pt-[calc(2.5rem+env(safe-area-inset-top))]">
      <div className="mb-14 flex items-center justify-between">
        <span className="display text-2xl">{d.app.name}</span>
        <button type="button" className="text-sm text-muted hover:text-cream"
          onClick={() => { setLocaleCookie(locale === "ar" ? "en" : "ar"); router.refresh(); }}>
          {locale === "ar" ? "English" : "العربية"}
        </button>
      </div>
      <main id="main" className="flex-1">{children}</main>
      <p className="mt-12 text-sm italic text-muted display">{d.app.tagline}</p>
    </div>
  );
}

export function SignOutButton({ next, label }: { next?: string; label: string }) {
  return (
    <form method="post" action={`/auth/signout${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
      <button type="submit" className="link-quiet text-sm">{label}</button>
    </form>
  );
}
