"use client";
import { Sparkle } from "@/components/celestial";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import {
  combinedTimeline, personTimeline, sliceByDay, suggestTimes, totalMinutes, type Combined, type Interval, type Kind, type Suggestion,
} from "@/lib/availability";
import { addDays, dateInZone, daysInMonth, DAY, formatDay, formatDuration, formatTime, startOfMonth, startOfWeek, weekdayOf, zonedToUtc } from "@/lib/time";
import { Button, cx, ErrorState, IconButton, Segmented, Skeleton } from "@/components/ui";
import { IconChevron, IconChevronBack } from "@/components/icons";
import { useAvailability, useInvitations, type Invitation } from "./data";
import { InvitationForm, type InvitationDraft } from "./invitation-form";
import { useNow } from "@/lib/use-now";

const COMBINED_STYLE: Record<Combined, string> = {
  free: "bg-positive", maybe: "bg-lavender/70", busy: "bg-muted/35", unknown: "bg-transparent",
};
const KIND_STYLE: Record<Kind, string> = { free: "bg-positive/80", tentative: "bg-lavender/60", busy: "bg-muted/35" };

/** Shared computation of both timelines for a range. */
export function useOverlap(from: number, to: number) {
  const app = useApp();
  const q = useAvailability();
  const result = useMemo(() => {
    const rows = q.data ?? [];
    const mine = personTimeline(rows.filter((r) => r.user_id === app.userId), from, to);
    const theirs = app.partner ? personTimeline(rows.filter((r) => r.user_id === app.partner!.id), from, to) : [];
    return { mine, theirs, shared: combinedTimeline(mine, theirs, from, to), hasMine: rows.some((r) => r.user_id === app.userId) };
  }, [q.data, from, to, app.userId, app.partner]);
  return { ...result, isLoading: q.isLoading, isError: q.isError, refetch: q.refetch };
}

function Bar<S extends string>({ segments, start, end, style, label, events, strong }: {
  segments: Interval<S>[]; start: number; end: number; style: Record<S, string>; label: string; events?: Invitation[]; strong?: boolean;
}) {
  const span = end - start;
  return (
    <div className="flex items-center gap-3">
      <span className={cx("w-16 shrink-0 truncate text-[11px]", strong ? "font-semibold text-sand" : "text-muted")}>{label}</span>
      <div className={cx("relative flex-1 overflow-hidden rounded-full bg-ink-2 ring-1 ring-line-soft", strong ? "h-3.5" : "h-1.5")} aria-hidden>
        {segments.map((s, i) => (
          <span key={i} className={cx("absolute inset-y-0", style[s.state])}
            style={{ insetInlineStart: `${((s.start - start) / span) * 100}%`, width: `${((s.end - s.start) / span) * 100}%` }} />
        ))}
        {events?.map((e) => {
          const s = Math.max(Date.parse(e.starts_at), start);
          const t = Math.min(Date.parse(e.ends_at), end);
          return t > s ? <span key={e.id} className="absolute inset-y-0 rounded-full bg-cream"
            style={{ insetInlineStart: `${((s - start) / span) * 100}%`, width: `${((t - s) / span) * 100}%` }} /> : null;
        })}
      </div>
    </div>
  );
}

function Hours() {
  return (
    <div className="flex items-center gap-2" aria-hidden>
      <span className="w-16 shrink-0" />
      <div className="relative h-4 flex-1 text-[10px] text-muted">
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h} className="absolute -translate-x-1/2 rtl:translate-x-1/2" style={{ insetInlineStart: `${(h / 24) * 100}%` }}>{h}</span>
        ))}
      </div>
    </div>
  );
}

function Legend() {
  const { d } = useI18n();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label={d.time.legend}>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-positive" />{d.time.free}</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-lavender/70" />{d.time.maybe}</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-muted/35" />{d.time.busy}</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-1 ring-line" />{d.time.unknown}</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-cream" />{d.events.accepted}</li>
    </ul>
  );
}

export function OverlapView() {
  const now = useNow();
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const tz = app.me.timezone;
  const today = dateInZone(now, tz);
  const [mode, setMode] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState(today);
  const [minMinutes, setMinMinutes] = useState(60);
  const [draft, setDraft] = useState<InvitationDraft | null>(null);
  const first = mode === "week" ? startOfWeek(anchor) : startOfMonth(anchor);
  const days = mode === "week" ? 7 : daysInMonth(anchor);
  const from = zonedToUtc(first, "00:00", tz);
  const to = zonedToUtc(addDays(first, days), "00:00", tz);
  const ov = useOverlap(from, to);
  const invitations = useInvitations();
  const accepted = (invitations.data ?? []).filter((i) => i.status === "accepted");

  // Suggestions always look ahead from now, 14 days.
  const sFrom = now;
  const sTo = sFrom + 14 * DAY;
  const ahead = useOverlap(sFrom, sTo);
  const suggestions = useMemo(() => {
    const busy = accepted.map((e) => ({ start: Date.parse(e.starts_at), end: Date.parse(e.ends_at) }));
    return suggestTimes(ahead.shared, sFrom, minMinutes, 8).filter((s) => !busy.some((b) => b.start < s.end && b.end > s.start));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahead.shared, minMinutes, invitations.data]);

  const byDay = useMemo(() => ({
    mine: sliceByDay(ov.mine, first, days, tz),
    theirs: sliceByDay(ov.theirs, first, days, tz),
    shared: sliceByDay(ov.shared, first, days, tz),
  }), [ov.mine, ov.theirs, ov.shared, first, days, tz]);

  const shift = (n: number) => setAnchor(mode === "week" ? addDays(anchor, 7 * n) : addDays(startOfMonth(anchor), n > 0 ? daysInMonth(anchor) : -1));
  const title = mode === "week"
    ? `${formatDay(first, locale, { day: "numeric", month: "short" })} – ${formatDay(addDays(first, 6), locale, { day: "numeric", month: "short" })}`
    : formatDay(first, locale, { month: "long", year: "numeric" });
  const partnerName = app.partner?.display_name ?? d.common.friend;

  if (ov.isError) return <ErrorState onRetry={() => ov.refetch()} />;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label={d.time.overlap} size="sm" value={mode} onChange={setMode}
          options={[{ value: "week", label: d.time.week }, { value: "month", label: d.time.month }]} />
        <div className="flex items-center gap-1">
          <IconButton label={d.time.prev} onClick={() => shift(-1)}><IconChevronBack /></IconButton>
          <Button variant="ghost" size="sm" onClick={() => setAnchor(today)}>{d.time.today}</Button>
          <IconButton label={d.time.next} onClick={() => shift(1)}><IconChevron /></IconButton>
        </div>
      </div>
      <h2 className="display -mt-3 text-[2.2rem]">{title}</h2>

      {ov.isLoading ? <Skeleton lines={7} /> : !ov.hasMine ? (
        <p className="border-s-2 border-lavender/60 ps-4 leading-relaxed text-sand">{d.home.noOverlap} <Link className="link-quiet" href="/time?tab=mine">{d.time.addAvailability}</Link></p>
      ) : null}

      {!ov.isLoading && mode === "week" ? (
        <div className="space-y-6">
          <Hours />
          {byDay.shared.map((day, i) => {
            const freeMin = totalMinutes(day.segments, "free");
            const dayEvents = accepted.filter((e) => Date.parse(e.starts_at) < day.end && Date.parse(e.ends_at) > day.start);
            return (
              <div key={day.date} className={cx("space-y-2 border-s-2 ps-3", day.date === today ? "border-lavender" : "border-transparent", day.date < today && "opacity-55")}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className={cx("serif text-[1.15rem]", day.date === today ? "text-cream" : "text-sand")}>
                    {formatDay(day.date, locale, { weekday: "long", day: "numeric" })}
                    {day.date === today ? <span className="ms-2 inline-flex items-center gap-1 text-xs text-lavender"><Sparkle size={9} hue="sky" twinkle />{d.common.today}</span> : null}
                  </p>
                  {freeMin ? <p className="text-xs text-positive">{fmt(d.time.hours, { n: Math.round((freeMin / 60) * 10) / 10 })}</p> : null}
                </div>
                <Bar segments={byDay.mine[i].segments} start={day.start} end={day.end} style={KIND_STYLE} label={d.time.you} />
                <Bar segments={byDay.theirs[i].segments} start={day.start} end={day.end} style={KIND_STYLE} label={partnerName} />
                <Bar segments={day.segments} start={day.start} end={day.end} style={COMBINED_STYLE} label={d.time.together} events={dayEvents} strong />
                {dayEvents.map((e) => (
                  <Link key={e.id} href={`/time/events/${e.id}`} className="block ps-[4.75rem] text-sm text-cream hover:text-lilac">
                    {formatTime(e.starts_at, tz, locale)} · {e.title}
                  </Link>
                ))}
              </div>
            );
          })}
          <Legend />
        </div>
      ) : null}

      {!ov.isLoading && mode === "month" ? (
        <div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted" aria-hidden>
            {d.time.weekdays.map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: weekdayOf(first) }).map((_, i) => <span key={`b${i}`} />)}
            {byDay.shared.map((day) => {
              const free = totalMinutes(day.segments, "free");
              const maybe = totalMinutes(day.segments, "maybe");
              const hasEvent = accepted.some((e) => Date.parse(e.starts_at) < day.end && Date.parse(e.ends_at) > day.start);
              const intensity = Math.min(1, free / 240);
              return (
                <button key={day.date} type="button" onClick={() => { setAnchor(day.date); setMode("week"); }}
                  aria-label={`${formatDay(day.date, locale)} · ${free ? fmt(d.time.hours, { n: Math.round(free / 6) / 10 }) : d.time.unknown}`}
                  className={cx("relative aspect-square rounded-[var(--radius-md)] border text-xs transition-colors hover:border-lavender/60", day.date === today ? "border-lilac" : "border-line-soft",
                    day.date < today && "opacity-50")}
                  style={{ background: free ? `color-mix(in oklab, var(--color-positive) ${15 + intensity * 55}%, transparent)` : maybe ? "color-mix(in oklab, var(--color-lavender) 18%, transparent)" : undefined }}>
                  <span className="absolute start-1 top-0.5">{Number(day.date.slice(8))}</span>
                  {hasEvent ? <span className="absolute bottom-1 start-1/2 size-1.5 -translate-x-1/2 rounded-full bg-cream" /> : null}
                </button>
              );
            })}
          </div>
          <div className="mt-3"><Legend /></div>
        </div>
      ) : null}

      <section aria-labelledby="sugg-h" className="border-t rule-soft pt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 id="sugg-h" className="display text-[1.6rem]">{d.time.suggestions}</h2>
          <label className="flex items-center gap-2 text-sm text-muted">{d.time.minDuration}
            <select className="field w-auto py-1 text-sm" value={minMinutes} onChange={(e) => setMinMinutes(Number(e.target.value))}>
              {[30, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{formatDuration(m, locale)}</option>)}
            </select>
          </label>
        </div>
        {ahead.isLoading ? <Skeleton lines={3} /> : !suggestions.length ? <p className="serif text-lg italic text-sand">{d.time.noSuggestions}</p> : (
          <SuggestionList items={suggestions} onInvite={(s) => setDraft({ start: s.start, minutes: Math.min(s.minutes, 120) })} />
        )}
      </section>
      <InvitationForm open={!!draft} onClose={() => setDraft(null)} draft={draft ?? undefined} />
    </div>
  );
}

export function SuggestionList({ items, onInvite }: { items: Suggestion[]; onInvite: (s: Suggestion) => void }) {
  const now = useNow();
  const { d, locale } = useI18n();
  const { me } = useApp();
  const today = dateInZone(now, me.timezone);
  return (
    <ul className="divide-y divide-line-soft">
      {items.map((s) => {
        const day = dateInZone(s.start, me.timezone);
        return (
          <li key={s.start} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="serif text-[1.2rem]">
                {day === today ? d.common.today : day === addDays(today, 1) ? d.common.tomorrow : formatDay(day, locale, { weekday: "long", day: "numeric", month: "short" })}
              </p>
              <p className="tabular mt-0.5 text-sand">{formatTime(s.start, me.timezone, locale)}–{formatTime(s.end, me.timezone, locale)}</p>
              <p className="mt-0.5 text-sm text-muted">
                <span className={cx("me-1.5 inline-block size-2 rounded-full", s.quality === "free" ? "bg-positive" : "bg-lavender")} aria-hidden />
                {s.quality === "free" ? d.time.free : d.time.maybe} · {formatDuration(s.minutes, locale)}
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => onInvite(s)}>{d.time.invite}</Button>
          </li>
        );
      })}
    </ul>
  );
}
