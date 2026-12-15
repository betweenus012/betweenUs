"use client";
import { LittleWorld, Moon, Sparkle, StarField } from "@/components/celestial";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useUnreadMessages } from "@/lib/queries";
import { dateInZone, DAY, formatDay, formatRelative, formatTime, partOfDay, addDays } from "@/lib/time";
import { suggestTimes } from "@/lib/availability";
import { Button, ButtonLink, cx, Motif, MoreLink, Section, Skeleton } from "@/components/ui";
import { ProfileAvatar } from "@/components/avatar";
import { IconChat, IconLeaf, IconPhone, IconPin, IconPlus } from "@/components/icons";
import { MyStatus, PartnerStatusQuote } from "@/components/status/status";
import { LatestUpdates } from "@/components/updates/feed";
import { UpcomingReminders } from "@/components/reminders/reminders";
import { useInvitations, type Invitation } from "@/components/time/data";
import { useOverlap } from "@/components/time/overlap";
import { InvitationForm, type InvitationDraft } from "@/components/time/invitation-form";

/**
 * Records this visit once per browser tab session and returns the previous visit
 * time, so "Since your last visit" stays stable while navigating within the app.
 */
function useSince() {
  const { userId } = useApp();
  const key = `bu_since:${userId}`;
  return useQuery({
    queryKey: ["since"],
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async () => {
      let since = sessionStorage.getItem(key);
      if (since === null) {
        const { data, error } = await supabaseBrowser().rpc("mark_visit");
        if (error) throw error;
        since = data ?? "";
        sessionStorage.setItem(key, since);
      }
      const { data, error } = await supabaseBrowser().rpc("activity_since", { p_since: since || new Date(Date.now() - 7 * DAY).toISOString() });
      if (error) throw error;
      return data as Record<string, number>;
    },
  });
}

function Hero() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const now = useNow();
  const [part] = useState(() => partOfDay(Date.now(), app.me.timezone));
  const today = dateInZone(now, app.me.timezone);
  return (
    <header className="relative pt-4 md:pt-2">
      <StarField seed={11} count={6} zone="corner" className="-top-6 h-44" />
      <p className="eyebrow rise relative flex items-center gap-2"><Sparkle size={9} hue="sky" twinkle />{formatDay(today, locale, { weekday: "long", day: "numeric", month: "long" })}</p>
      <h1 className="display rise rise-1 relative mt-3 text-[2.9rem] sm:text-[3.6rem]">{fmt(d.home[part], { name: app.me.display_name })}</h1>
      {app.partner ? (
        <div className="card tint-pink mt-8 grid grid-cols-[auto_1fr] items-start gap-5 p-5">
          <div className="rise rise-1 relative mt-1 flex flex-col items-center" aria-hidden>
            <div className="relative flex">
              <ProfileAvatar profile={app.partner} size={58} />
              <span className="-ms-4 opacity-90"><ProfileAvatar profile={app.me} size={58} /></span>
              <Sparkle size={13} hue="cream" twinkle duration={5.5} className="absolute -top-1.5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2" />
            </div>
            <span className="hand mt-2 text-[1.05rem] text-lilac/90">{d.home.usNote}</span>
          </div>
          <div className="min-w-0"><PartnerStatusQuote /></div>
        </div>
      ) : null}
    </header>
  );
}

function Alone() {
  const { d } = useI18n();
  return (
    <section className="card tint-violet rise rise-2 relative flex flex-col items-start gap-5 overflow-hidden p-7">
      <LittleWorld className="-ms-3 w-56" />
      <h2 className="display text-[2rem]"><em>{d.home.aloneTitle}</em></h2>
      <p className="max-w-md leading-relaxed text-sand">{d.home.aloneBody}</p>
      <ButtonLink href="/settings#invite">{d.invite.inviteFriend}</ButtonLink>
    </section>
  );
}

const DOTS = ["bg-pink", "bg-sky", "bg-mint", "bg-sun", "bg-bloom", "bg-peach"];

function SinceLastVisit() {
  const { d, fmt } = useI18n();
  const q = useSince();
  const unread = useUnreadMessages().data ?? 0;
  if (q.isLoading) return <Skeleton lines={2} />;
  if (q.isError || !q.data) return null;
  const a = q.data;
  const items: { n: number; text: string; href: string }[] = [
    { n: Math.max(unread, a.messages ?? 0), text: fmt(d.home.sinceMessages, { n: Math.max(unread, a.messages ?? 0) }), href: "/messages" },
    { n: a.updates, text: fmt(d.home.sinceUpdates, { n: a.updates }), href: "/updates" },
    { n: a.comments, text: fmt(d.home.sinceComments, { n: a.comments }), href: "/updates" },
    { n: a.invitations, text: fmt(d.home.sinceInvitations, { n: a.invitations }), href: "/time?tab=plans" },
    { n: a.reminders, text: fmt(d.home.sinceReminders, { n: a.reminders }), href: "/reminders" },
    { n: a.plans, text: fmt(d.home.sincePlans, { n: a.plans }), href: "/someday" },
    { n: a.catchups, text: d.home.sinceCatchups, href: "/updates/catch-up" },
  ].filter((i) => i.n > 0);
  return (
    <Section title={d.home.since}>
      {items.length ? (
        <ul className="card divide-y divide-line-soft overflow-hidden">
          {items.map((i, n) => (
            <li key={i.href + i.text}>
              <Link href={i.href} className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-panel-2">
                <span className="flex items-center gap-3"><span aria-hidden className={cx("size-2.5 rounded-full", DOTS[n % DOTS.length])} />{i.text}</span>
                <span aria-hidden className="text-muted rtl:-scale-x-100">→</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="serif text-lg italic text-sand">{d.home.sinceNothing}</p>}
    </Section>
  );
}

function DateBlock({ ms }: { ms: number }) {
  const { locale } = useI18n();
  const { me } = useApp();
  const day = dateInZone(ms, me.timezone);
  return (
    <div className="flex w-16 shrink-0 flex-col items-center border-e rule-soft pe-4 text-center">
      <span className="eyebrow">{formatDay(day, locale, { month: "short" })}</span>
      <span className="display text-[2.6rem] leading-none">{Number(day.slice(8))}</span>
      <span className="mt-1 text-xs text-muted">{formatDay(day, locale, { weekday: "short" })}</span>
    </div>
  );
}

function PlanFeature({ e, waiting }: { e: Invitation; waiting?: boolean }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const now = useNow();
  const start = Date.parse(e.starts_at);
  return (
    <Link href={`/time/events/${e.id}`} className="row-link -mx-3 flex items-center gap-5 px-3 py-4">
      <DateBlock ms={start} />
      <div className="min-w-0 flex-1">
        {waiting ? <p className="mb-1 text-sm text-rose">{fmt(d.home.invitedYou, { name: app.partner?.display_name ?? d.common.friend })}</p> : null}
        <p className="serif truncate text-xl">{e.title}</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-sand">
          {e.kind === "call" ? <IconPhone size={15} /> : <IconPin size={15} />}
          <span className="tabular">{formatTime(e.starts_at, app.me.timezone, locale)}–{formatTime(e.ends_at, app.me.timezone, locale)}</span>
          <span className="text-muted">· {formatRelative(e.starts_at, now, locale)}</span>
        </p>
      </div>
      <span aria-hidden className="text-muted rtl:-scale-x-100">→</span>
    </Link>
  );
}

function Together() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const q = useInvitations();
  const now = useNow();
  const [draft, setDraft] = useState<InvitationDraft | null>(null);
  const [range] = useState(() => {
    const from = Math.ceil(Date.now() / (15 * 60_000)) * 15 * 60_000;
    return { from, to: from + 7 * DAY };
  });
  const o = useOverlap(range.from, range.to);
  const all = useMemo(() => q.data ?? [], [q.data]);
  const waiting = all.filter((e) => e.status === "pending" && e.proposed_by !== app.userId && Date.parse(e.ends_at) > now);
  const upcoming = all.filter((e) => e.status === "accepted" && Date.parse(e.ends_at) > now);
  const slot = useMemo(() => {
    const booked = all.filter((e) => e.status === "accepted").map((e) => [Date.parse(e.starts_at), Date.parse(e.ends_at)] as const);
    return suggestTimes(o.shared, range.from, 30, 6, true).find((s) => !booked.some(([a, b]) => s.start < b && a < s.end));
  }, [o.shared, all, range.from]);
  const today = dateInZone(now, app.me.timezone);
  const slotDay = slot ? dateInZone(slot.start, app.me.timezone) : null;
  const dayWord = slotDay === today ? d.common.today : slotDay === addDays(today, 1) ? d.common.tomorrow
    : slotDay ? formatDay(slotDay, locale, { weekday: "long" }) : "";

  return (
    <Section title={d.home.nextTogether} action={<MoreLink href="/time?tab=plans">{d.time.title}</MoreLink>}>
      {q.isLoading ? <Skeleton lines={2} /> : (
        <div className="space-y-1">
          {waiting.slice(0, 2).map((e) => <PlanFeature key={e.id} e={e} waiting />)}
          {upcoming.slice(0, 2).map((e) => <PlanFeature key={e.id} e={e} />)}
          {!waiting.length && !upcoming.length ? (
            o.isLoading ? <Skeleton lines={1} /> : slot ? (
              <div className="flex flex-wrap items-center justify-between gap-4 py-2">
                <p className="serif max-w-sm text-xl leading-snug">
                  {fmt(d.home.bothFree, { day: dayWord, from: formatTime(slot.start, app.me.timezone, locale), to: formatTime(slot.end, app.me.timezone, locale) })}
                </p>
                <Button size="sm" onClick={() => setDraft({ start: slot.start, minutes: Math.min(60, slot.minutes), kind: "call" })}>{d.home.planIt}</Button>
              </div>
            ) : (
              <p className="leading-relaxed text-sand">
                {o.hasMine ? d.home.noNext : d.home.noOverlap}{" "}
                <Link href={o.hasMine ? "/time" : "/time?tab=mine"} className="link-quiet">{o.hasMine ? d.home.planSomething : d.time.addAvailability}</Link>
              </p>
            )
          ) : null}
        </div>
      )}
      <InvitationForm open={!!draft} onClose={() => setDraft(null)} draft={draft ?? undefined} />
    </Section>
  );
}

function Gestures() {
  const { d } = useI18n();
  const [open, setOpen] = useState(false);
  const item = "group flex flex-col items-center gap-2 text-center text-[13px] text-sand transition-colors hover:text-cream";
  const ring = "grid size-14 place-items-center rounded-full border border-line text-lavender transition-colors duration-200 group-hover:border-lavender/70 group-hover:bg-panel";
  return (
    <nav aria-label={d.home.quick} className="grid grid-cols-4 gap-2 border-t rule-soft pt-8">
      <Link href="/messages" className={item}><span className={ring}><IconChat size={22} /></span>{d.home.qMessage}</Link>
      <Link href="/updates?new=1" className={item}><span className={ring}><IconLeaf size={22} /></span>{d.home.qUpdate}</Link>
      <button type="button" onClick={() => setOpen(true)} className={item}><span className={ring}><IconPhone size={22} /></span>{d.home.qInvite}</button>
      <Link href="/reminders?new=1" className={item}><span className={ring}><IconPlus size={22} /></span>{d.home.qReminder}</Link>
      <InvitationForm open={open} onClose={() => setOpen(false)} draft={{ kind: "call" }} />
    </nav>
  );
}

export function HomePage() {
  const { d, fmt } = useI18n();
  const app = useApp();
  const name = app.partner?.display_name ?? d.common.friend;
  return (
    <div className="space-y-14">
      <Hero />
      {app.partner ? <div className="rise rise-3"><MyStatus /></div> : <Alone />}
      {app.partner ? <SinceLastVisit /> : null}
      {app.partner ? <Together /> : null}
      {app.partner ? (
        <Section title={fmt(d.home.latest, { name })} action={<MoreLink href="/updates">{d.common.seeAll}</MoreLink>}>
          <LatestUpdates limit={1} />
        </Section>
      ) : null}
      <Section title={d.home.dontForget} action={<MoreLink href="/reminders">{d.common.seeAll}</MoreLink>}>
        <UpcomingReminders limit={3} />
      </Section>
      {app.partner ? <Gestures /> : null}
      <div className="flex flex-col items-center gap-3 pb-4">
        <div className="relative h-12 w-28" aria-hidden>
          <Moon size={30} className="drift absolute start-9 top-1" />
          <Sparkle size={8} hue="sky" twinkle delay={1} className="absolute start-2 top-5" />
          <Sparkle size={6} hue="lilac" twinkle delay={2.4} className="absolute end-3 top-0" />
        </div>
        <p className={cx("serif text-center text-sm italic text-muted")}>{d.app.tagline}</p>
      </div>
    </div>
  );
}
