"use client";
import { Sparkle } from "@/components/celestial";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "./context";
import { cx, Mark } from "@/components/ui";
import { ProfileAvatar } from "@/components/avatar";
import { IconBell, IconChat, IconCheck, IconHome, IconLeaf, IconSettings, IconStar, IconTime } from "@/components/icons";
import { useUnreadMessages, useUnreadNotifications } from "@/lib/queries";

function Dot({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={cx("pop absolute -end-2 -top-1.5 min-w-[1.05rem] rounded-full bg-rose px-1 text-center text-[10px] font-bold leading-[1.05rem] text-white ring-2 ring-white", className)}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { d } = useI18n();
  const path = usePathname();
  const app = useApp();
  const unread = useUnreadMessages().data ?? 0;
  const notes = useUnreadNotifications().data ?? 0;
  // The conversation fills the screen between the header and the tab bar: its composer must never be covered.
  const chat = path === "/messages";

  // Every corner of the world has its own colour: the icon in text-safe ink, the pill in a soft wash.
  const tabs = [
    { href: "/", label: d.nav.home, Icon: IconHome, badge: 0, ink: "text-rose", wash: "tint-pink" },
    { href: "/time", label: d.nav.time, Icon: IconTime, badge: 0, ink: "text-sky", wash: "tint-sky" },
    { href: "/messages", label: d.nav.messages, Icon: IconChat, badge: unread, ink: "text-lavender", wash: "tint-violet" },
    { href: "/updates", label: d.nav.updates, Icon: IconLeaf, badge: 0, ink: "text-positive", wash: "tint-mint" },
    { href: "/world", label: d.nav.world, Icon: IconStar, badge: 0, ink: "text-warn", wash: "tint-sun" },
  ];
  const secondary = [
    { href: "/reminders", label: d.nav.reminders, Icon: IconCheck, badge: 0 },
    { href: "/notifications", label: d.nav.notifications, Icon: IconBell, badge: notes },
    { href: "/settings", label: d.nav.settings, Icon: IconSettings, badge: 0 },
  ];
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`) || (href === "/world" && path.startsWith("/someday")));
  const pair = app.partner ? `${app.me.display_name} & ${app.partner.display_name}` : app.me.display_name;

  return (
    <div className={cx("mx-auto flex max-w-6xl", chat ? "h-dvh overflow-hidden" : "min-h-dvh")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-cream focus:px-4 focus:py-2 focus:text-ink">
        {d.common.skipToContent}
      </a>

      {/* Desktop rail */}
      <nav aria-label={d.app.name} className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col px-6 py-9 md:flex">
        <Link href="/" className="mb-12 flex items-center gap-3">
          <Mark size={34} />
          <span className="display text-[1.65rem]">{d.app.name}</span>
        </Link>
        <ul className="space-y-0.5">
          {tabs.map(({ href, label, Icon, badge, ink, wash }) => (
            <li key={href}>
              <Link href={href} aria-current={active(href) ? "page" : undefined}
                className={cx("wiggle-hover group relative flex items-center gap-3.5 rounded-full px-4 py-2.5 text-[0.97rem] transition-all duration-200",
                  active(href) ? cx(wash, "font-semibold text-cream shadow-[var(--shadow-soft)]") : "text-muted hover:bg-panel/60 hover:text-cream")}>
                <span className="wiggle-target relative"><Icon className={ink} /><Dot n={badge} /></span>{label}
              </Link>
            </li>
          ))}
        </ul>
        <hr className="rule-soft mx-4 my-5" />
        <ul className="space-y-0.5">
          {secondary.map(({ href, label, Icon, badge }) => (
            <li key={href}>
              <Link href={href} aria-current={active(href) ? "page" : undefined}
                className={cx("relative flex items-center gap-3.5 rounded-full px-4 py-2 text-sm transition-colors duration-200",
                  active(href) ? "bg-panel font-semibold text-cream shadow-[var(--shadow-soft)]" : "text-muted hover:bg-panel/60 hover:text-cream")}>
                <span className="relative"><Icon size={18} className={active(href) ? "text-lavender" : ""} /><Dot n={badge} /></span>{label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-auto flex items-center gap-3 px-4">
          <span className="flex -space-x-2 rtl:space-x-reverse">
            <ProfileAvatar profile={app.me} size={30} />
            {app.partner ? <ProfileAvatar profile={app.partner} size={30} /> : null}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm text-cream">{app.spaceName}</span>
            <span className="block truncate text-xs text-muted">{pair}</span>
          </span>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone header */}
        <header className="sticky top-0 z-30 flex h-[var(--top-h)] items-end justify-between bg-ink/75 px-4 pb-2 pt-[var(--safe-top)] backdrop-blur-xl md:hidden">
          <Link href="/" className="flex items-center gap-2" aria-label={d.nav.home}>
            <Mark size={28} />
            <span className="display text-[1.3rem]">{d.app.name}</span>
          </Link>
          <div className="flex items-center">
            {secondary.slice(0, 2).map(({ href, label, Icon, badge }) => (
              <Link key={href} href={href} aria-label={label} aria-current={active(href) ? "page" : undefined}
                className={cx("relative grid size-10 place-items-center rounded-full", active(href) ? "text-lavender" : "text-muted")}>
                <span className="relative"><Icon /><Dot n={badge} /></span>
              </Link>
            ))}
            <Link href="/settings" aria-label={d.nav.settings} aria-current={active("/settings") ? "page" : undefined}
              className={cx("ms-1 grid size-10 place-items-center rounded-full", active("/settings") && "ring-1 ring-lavender")}>
              <ProfileAvatar profile={app.me} size={30} />
            </Link>
          </div>
        </header>

        <main id="main" className={cx("mx-auto w-full flex-1",
          chat ? "flex min-h-0 max-w-3xl flex-col" : "max-w-2xl px-5 pb-[calc(var(--tab-h)+2.5rem)] pt-3 md:px-10 md:pb-20 md:pt-12")}>
          {children}
        </main>

        {/* Phone tab bar: part of the layout in a conversation, fixed elsewhere. */}
        <nav aria-label={d.app.name}
          className={cx("z-30 border-t rule-soft bg-panel/90 pb-[var(--safe-bottom)] shadow-[0_-8px_24px_-12px_rgba(112,72,208,.25)] backdrop-blur-xl md:hidden", chat ? "relative" : "fixed inset-x-0 bottom-0")}>
          <ul className="mx-auto grid h-[4.25rem] max-w-lg grid-cols-5">
            {tabs.map(({ href, label, Icon, badge, ink, wash }) => (
              <li key={href}>
                <Link href={href} aria-current={active(href) ? "page" : undefined}
                  className={cx("flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors duration-200",
                    active(href) ? "text-cream" : "text-muted")}>
                  <span className={cx("relative grid h-8 w-12 place-items-center rounded-full transition-all duration-300", active(href) && cx(wash, "shadow-[var(--shadow-soft)]"))}>
                    {active(href) ? <Sparkle size={8} hue="sun" className="shimmer-in absolute -top-1 end-0.5" /> : null}
                    <Icon size={22} className={active(href) ? ink : ""} />
                    <Dot n={badge} />
                  </span>
                  <span>{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
