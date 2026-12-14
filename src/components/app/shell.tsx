"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "./context";
import { cx } from "@/components/ui";
import { IconBell, IconChat, IconHome, IconLeaf, IconSettings, IconStar, IconTime, IconCheck } from "@/components/icons";
import { useUnreadMessages, useUnreadNotifications } from "@/lib/queries";

function Count({ n }: { n: number }) {
  if (!n) return null;
  return <span className="absolute -top-1 -end-2 min-w-4 rounded-full bg-lavender px-1 text-center text-[10px] font-bold leading-4 text-ink">{n > 99 ? "99+" : n}</span>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { d } = useI18n();
  const path = usePathname();
  const app = useApp();
  const unread = useUnreadMessages().data ?? 0;
  const notes = useUnreadNotifications().data ?? 0;

  const tabs = [
    { href: "/", label: d.nav.home, Icon: IconHome, badge: 0 },
    { href: "/time", label: d.nav.time, Icon: IconTime, badge: 0 },
    { href: "/messages", label: d.nav.messages, Icon: IconChat, badge: unread },
    { href: "/updates", label: d.nav.updates, Icon: IconLeaf, badge: 0 },
    { href: "/someday", label: d.nav.someday, Icon: IconStar, badge: 0 },
  ];
  const secondary = [
    { href: "/reminders", label: d.nav.reminders, Icon: IconCheck, badge: 0 },
    { href: "/notifications", label: d.nav.notifications, Icon: IconBell, badge: notes },
    { href: "/settings", label: d.nav.settings, Icon: IconSettings, badge: 0 },
  ];
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl">
      {/* Desktop rail */}
      <nav aria-label={d.app.name} className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-e rule px-5 py-8 md:flex">
        <Link href="/" className="display mb-10 text-3xl text-cream">{d.app.name}</Link>
        <ul className="space-y-1">
          {[...tabs, ...secondary].map(({ href, label, Icon, badge }) => (
            <li key={href}>
              <Link href={href} aria-current={active(href) ? "page" : undefined}
                className={cx("flex items-center gap-3 rounded-md px-3 py-2 text-[0.95rem] transition-colors",
                  active(href) ? "bg-panel text-cream" : "text-muted hover:text-cream")}>
                <span className="relative"><Icon /><Count n={badge} /></span>{label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-auto text-xs text-muted">{app.spaceName}</p>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b rule bg-ink/90 px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur md:hidden">
          <Link href="/" className="display text-xl">{d.app.name}</Link>
          <div className="flex items-center gap-1">
            {secondary.map(({ href, label, Icon, badge }) => (
              <Link key={href} href={href} aria-label={label} aria-current={active(href) ? "page" : undefined}
                className={cx("relative grid size-10 place-items-center rounded-md", active(href) ? "text-cream" : "text-muted")}>
                <span className="relative"><Icon /><Count n={badge} /></span>
              </Link>
            ))}
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 pb-[calc(6rem+var(--safe-bottom))] pt-4 md:px-8 md:pb-16 md:pt-10">
          {children}
        </main>

        {/* Mobile tab bar */}
        <nav aria-label={d.app.name} className="fixed inset-x-0 bottom-0 z-30 border-t rule bg-ink/95 pb-[var(--safe-bottom)] backdrop-blur md:hidden">
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {tabs.map(({ href, label, Icon, badge }) => (
              <li key={href}>
                <Link href={href} aria-current={active(href) ? "page" : undefined}
                  className={cx("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                    active(href) ? "text-cream" : "text-muted")}>
                  <span className="relative"><Icon size={22} /><Count n={badge} /></span>
                  <span className={cx("h-px w-4 transition-colors", active(href) ? "bg-lavender" : "bg-transparent")} />
                  <span className="-mt-1">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
