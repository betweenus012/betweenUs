"use client";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { setLocaleCookie } from "@/components/app/locale-sync";
import { Mark } from "@/components/ui";
import { LittleWorld, Sparkle, StarField } from "@/components/celestial";

/** The doorway: signed-out and onboarding pages. A letter on the left, the form on the right. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const { d, locale } = useI18n();
  const router = useRouter();
  return (
    <div className="mx-auto grid min-h-dvh max-w-6xl md:grid-cols-[1.05fr_1fr]">
      <aside className="relative m-4 hidden border border-line-soft shadow-[var(--shadow-lift)] flex-col justify-between overflow-hidden rounded-[28px] px-12 py-12 md:flex"
        style={{ background: "radial-gradient(80% 60% at 0% 0%, color-mix(in oklab, var(--color-electric) 30%, transparent), transparent 60%), radial-gradient(80% 70% at 100% 15%, color-mix(in oklab, var(--color-bloom) 42%, transparent), transparent 60%), radial-gradient(90% 60% at 50% 105%, color-mix(in oklab, var(--color-pink) 26%, transparent), transparent 65%), var(--color-panel)" }}>
        <StarField seed={3} count={16} />
        <span className="relative flex items-center gap-3"><Mark size={36} /><span className="display text-[1.7rem]">{d.app.name}</span></span>
        <div className="rise relative">
          <LittleWorld className="-ms-4 mb-6 w-80" />
          <p className="display max-w-md text-[2.6rem] leading-[1.08] lg:text-[2.9rem]">{d.auth.frameLine1} <em>{d.auth.frameLine2}</em></p>
          <p className="hand mt-5 -rotate-2 text-[1.6rem] text-lilac">{d.auth.frameNote}</p>
          <p className="serif mt-5 max-w-sm text-lg italic text-sand">{d.app.tagline}</p>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-muted"><Sparkle size={8} hue="sky" />{d.auth.frameFoot}</p>
      </aside>
      <div className="relative flex min-h-dvh flex-col px-6 pb-10 pt-[calc(1.75rem+var(--safe-top))] sm:px-12 md:px-16 md:pt-14">
        <div className="md:hidden"><StarField seed={5} count={8} zone="corner" className="top-16 h-56" /></div>
        <div className="relative mb-14 flex items-center justify-between md:justify-end">
          <span className="flex items-center gap-2.5 md:hidden"><Mark size={30} /><span className="display text-[1.4rem]">{d.app.name}</span></span>
          <button type="button" className="rounded-full border border-line bg-panel/80 px-3.5 py-1.5 text-sm text-sand shadow-[var(--shadow-soft)] transition-colors hover:border-lavender/60 hover:text-cream"
            onClick={() => { setLocaleCookie(locale === "ar" ? "en" : "ar"); router.refresh(); }}>
            {locale === "ar" ? "English" : "العربية"}
          </button>
        </div>
        <main id="main" className="rise relative mx-auto w-full max-w-sm flex-1 md:my-auto md:flex-none">{children}</main>
        <p className="serif mt-12 text-center text-sm italic text-muted md:hidden">{d.app.tagline}</p>
      </div>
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
