"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useUnreadMessages } from "@/lib/queries";
import { DAY, partOfDay } from "@/lib/time";
import { suggestTimes, type Suggestion } from "@/lib/availability";
import { ButtonLink, Section, Skeleton } from "@/components/ui";
import { IconCalendar, IconChat, IconChevron, IconLeaf, IconPhone, IconPlus } from "@/components/icons";
import { PartnerStatusLine, StatusPanel } from "@/components/status/status";
import { LatestUpdates } from "@/components/updates/feed";
import { UpcomingReminders } from "@/components/reminders/reminders";
import { useInvitations } from "@/components/time/data";
import { EventRow } from "@/components/time/plans";
import { SuggestionList, useOverlap } from "@/components/time/overlap";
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

function SinceLastVisit() {
  const { d, fmt } = useI18n();
  const q = useSince();
  if (q.isLoading) return <Skeleton lines={1} />;
  if (q.isError || !q.data) return null;
  const a = q.data;
  const items: { n: number; text: string; href: string }[] = [
    { n: a.messages, text: fmt(d.home.sinceMessages, { n: a.messages }), href: "/messages" },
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
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {items.map((i) => (
            <li key={i.href + i.text}><Link href={i.href} className="link-quiet text-cream">{i.text}</Link></li>
          ))}
        </ul>
      ) : <p className="text-muted">{d.home.sinceNothing}</p>}
    </Section>
  );
}

function PlansBlock() {
  const { d } = useI18n();
  const app = useApp();
  const q = useInvitations();
  const now = useNow();
  const all = q.data ?? [];
  const waiting = all.filter((e) => e.status === "pending" && e.proposed_by !== app.userId && Date.parse(e.ends_at) > now);
  const next = all.find((e) => e.status === "accepted" && Date.parse(e.ends_at) > now);
  return (
    <>
      {waiting.length ? (
        <Section title={d.home.waitingOnYou}>
          <ul className="divide-y divide-line">{waiting.slice(0, 3).map((e) => <EventRow key={e.id} e={e} />)}</ul>
        </Section>
      ) : null}
      <Section title={d.home.nextTogether} action={<Link href="/time?tab=plans" className="link-quiet text-sm">{d.common.seeAll}</Link>}>
        {q.isLoading ? <Skeleton lines={1} /> : next ? <ul><EventRow e={next} /></ul> : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted">{d.home.noNext}</p>
            <ButtonLink href="/time?tab=overlap" size="sm" variant="secondary">{d.home.planSomething}</ButtonLink>
          </div>
        )}
      </Section>
    </>
  );
}

function FreeTogether() {
  const { d } = useI18n();
  const inv = useInvitations();
  const [draft, setDraft] = useState<InvitationDraft | null>(null);
  const [range] = useState(() => {
    const from = Math.ceil(Date.now() / (15 * 60_000)) * 15 * 60_000;
    return { from, to: from + 7 * DAY };
  });
  const o = useOverlap(range.from, range.to);
  const items = useMemo(() => {
    const booked = (inv.data ?? []).filter((e) => e.status === "accepted").map((e) => [Date.parse(e.starts_at), Date.parse(e.ends_at)] as const);
    return suggestTimes(o.shared, range.from, 30, 12, true)
      .filter((s) => !booked.some(([a, b]) => s.start < b && a < s.end))
      .slice(0, 3);
  }, [o.shared, inv.data, range.from]);
  return (
    <Section title={d.home.whenFree} action={<Link href="/time" className="link-quiet text-sm">{d.common.seeAll}</Link>}>
      {o.isLoading ? <Skeleton lines={2} /> : items.length ? (
        <SuggestionList items={items} onInvite={(s: Suggestion) => setDraft({ start: s.start, minutes: Math.min(60, s.minutes), kind: "call" })} />
      ) : (
        <p className="text-muted">
          {d.home.noOverlap}{" "}
          <Link href="/time?tab=mine" className="link-quiet text-cream">{d.time.mine}</Link>
        </p>
      )}
      <InvitationForm open={!!draft} onClose={() => setDraft(null)} draft={draft ?? undefined} />
    </Section>
  );
}

function UnreadLine() {
  const { d, fmt } = useI18n();
  const unread = useUnreadMessages().data ?? 0;
  if (!unread) return null;
  return (
    <Link href="/messages" className="flex items-center justify-between gap-3 border-y rule py-3 hover:text-lilac">
      <span className="flex items-center gap-2"><IconChat size={18} className="text-lavender" />{fmt(d.home.unreadCount, { n: unread })}</span>
      <IconChevron size={16} className="text-muted rtl:-scale-x-100" />
    </Link>
  );
}

function QuickActions() {
  const { d } = useI18n();
  const [open, setOpen] = useState(false);
  const cls = "flex flex-col items-start gap-2 border rule p-3 text-sm transition-colors hover:border-lavender/60 hover:text-lilac";
  return (
    <Section title={d.home.quick}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href="/messages" className={cls}><IconChat size={20} className="text-lavender" />{d.home.qMessage}</Link>
        <Link href="/updates?new=1" className={cls}><IconLeaf size={20} className="text-lavender" />{d.home.qUpdate}</Link>
        <button type="button" onClick={() => setOpen(true)} className={`${cls} text-start`}><IconPhone size={20} className="text-lavender" />{d.home.qInvite}</button>
        <Link href="/reminders?new=1" className={cls}><IconPlus size={20} className="text-lavender" />{d.home.qReminder}</Link>
      </div>
      <InvitationForm open={open} onClose={() => setOpen(false)} draft={{ kind: "call" }} />
    </Section>
  );
}

export function HomePage() {
  const { d, fmt } = useI18n();
  const app = useApp();
  const [part] = useState(() => partOfDay(Date.now(), app.me.timezone));
  const name = app.partner?.display_name ?? d.common.friend;
  return (
    <div className="space-y-9">
      <header className="rise pt-2">
        <p className="eyebrow mb-2 flex items-center gap-2"><IconCalendar size={14} />{d.app.name}</p>
        <h1 className="display text-4xl leading-tight text-cream sm:text-5xl">{fmt(d.home[part], { name: app.me.display_name })}</h1>
        {app.partner ? <div className="mt-3"><PartnerStatusLine /></div> : null}
      </header>

      {!app.partner ? (
        <section className="border border-lavender/40 bg-lavender/5 p-5">
          <h2 className="display text-2xl text-lilac">{d.home.aloneTitle}</h2>
          <p className="mt-2 max-w-md text-muted">{d.home.aloneBody}</p>
          <ButtonLink href="/settings#invite" className="mt-4">{d.invite.inviteFriend}</ButtonLink>
        </section>
      ) : null}

      <StatusPanel />
      {app.partner ? <UnreadLine /> : null}
      {app.partner ? <SinceLastVisit /> : null}
      {app.partner ? <PlansBlock /> : null}
      {app.partner ? <FreeTogether /> : null}
      {app.partner ? (
        <Section title={fmt(d.home.latest, { name })} action={<Link href="/updates" className="link-quiet text-sm">{d.common.seeAll}</Link>}>
          <LatestUpdates limit={3} />
        </Section>
      ) : null}
      <Section title={d.home.dontForget} action={<Link href="/reminders" className="link-quiet text-sm">{d.common.seeAll}</Link>}>
        <UpcomingReminders limit={3} />
      </Section>
      {app.partner ? <QuickActions /> : null}
    </div>
  );
}
