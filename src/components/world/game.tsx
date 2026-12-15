"use client";
import { daysLabel } from "@/lib/world/days";
import { useEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "@/components/app/context";
import { useNameOf } from "@/lib/queries";
import { formatDay } from "@/lib/time";
import { BackLink, Badge, cx, ErrorState, PageHeader, Section, Skeleton } from "@/components/ui";
import { IconCheck } from "@/components/icons";
import { Moon, Sparkle, StarField } from "@/components/celestial";
import { ProfileAvatar } from "@/components/avatar";
import { useCelebrate, StarBurst } from "./celebrate";
import { useGameState, type GameState } from "./data";

function StreakHero({ g }: { g: GameState }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const s = g.streak;
  const next = s.milestones.find((m) => m > s.current);
  const celebrate = useCelebrate();
  const seen = useRef(false);
  const { current: days, state, milestones } = s;
  // Celebrate a milestone once per device, the first time it is seen.
  useEffect(() => {
    if (seen.current || !milestones.includes(days) || state !== "active") return;
    seen.current = true;
    const key = `bu_milestone_${app.spaceId}_${days}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch { return; }
    celebrate(fmt(d.game.celebrate, { n: days }));
  }, [days, state, milestones, app.spaceId, celebrate, d.game.celebrate, fmt]);

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-xl)] border border-lavender/40 bg-[radial-gradient(120%_120%_at_80%_0%,color-mix(in_oklab,var(--color-sky)_22%,transparent),color-mix(in_oklab,var(--color-lavender)_12%,transparent)_45%,transparent_75%)] p-6" data-testid="streak-hero">
      {s.state === "active" ? <StarBurst count={10} /> : null}
      <Moon size={40} className="drift absolute end-5 top-5" />
      <p className="eyebrow mb-2">{d.game.streak}</p>
      <p className="display text-[4.5rem] leading-none text-cream" data-testid="streak-count">{s.current}</p>
      <p className="mt-1 text-sm text-muted">{fmt(d.game.best, { n: s.longest })}{next ? ` · ${fmt(d.game.nextMilestone, { n: daysLabel(next, locale) })}` : ""}</p>
      <p className="mt-4 max-w-md text-sand">{s.state === "active" ? d.game.stateActive : s.state === "waiting" ? d.game.stateWaiting : d.game.stateNew}</p>
      <div className="mt-5 flex flex-wrap gap-3 text-sm">
        <span className={cx("inline-flex items-center gap-2 rounded-full border px-3 py-1", s.me_today ? "border-lavender/60 text-cream" : "border-line text-muted")}>
          {s.me_today ? <IconCheck size={14} className="text-lavender" /> : <span className="size-2 rounded-full bg-line" />}{d.game.meToday}
        </span>
        {app.partner ? (
          <span className={cx("inline-flex items-center gap-2 rounded-full border px-3 py-1", s.partner_today ? "border-sky/60 text-cream" : "border-line text-muted")}>
            {s.partner_today ? <IconCheck size={14} className="text-sky" /> : <span className="size-2 rounded-full bg-line" />}{fmt(d.game.themToday, { name: app.partner.display_name })}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function Calendar({ g }: { g: GameState }) {
  const { d, locale } = useI18n();
  // Six rows of seven, oldest first, aligned so each row starts on Sunday.
  const days = g.calendar;
  const firstDow = new Date(`${days[0].day}T12:00:00Z`).getUTCDay();
  const cells: (GameState["calendar"][number] | null)[] = [...Array(firstDow).fill(null), ...days];
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5" role="list" aria-label={d.game.calendar}>
        {cells.map((c, i) => {
          if (!c) return <span key={`x${i}`} />;
          const both = c.me && c.partner;
          const label = `${formatDay(c.day, locale, { day: "numeric", month: "short" })}: ${both ? d.game.legendBoth : c.frozen ? d.game.legendFrozen : c.me || c.partner ? d.game.legendOne : "—"}`;
          return (
            <span key={c.day} role="listitem" aria-label={label} title={label}
              className={cx("relative grid aspect-square place-items-center rounded-md text-[11px] tabular-nums",
                both ? "bg-[linear-gradient(135deg,var(--color-lavender),var(--color-sky))] text-ink" : c.frozen ? "border border-sky/50 bg-sky/10 text-sky" : c.me || c.partner ? "bg-lavender/20 text-lilac" : "bg-panel/60 text-muted",
                c.day === g.today && "ring-2 ring-cream/70")}>
              {both ? <Sparkle size={9} hue="cream" className="absolute end-0.5 top-0.5" /> : null}
              {c.frozen && !both ? "❄" : Number(c.day.slice(8))}
            </span>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-[linear-gradient(135deg,var(--color-lavender),var(--color-sky))]" />{d.game.legendBoth}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-lavender/20" />{d.game.legendOne}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border border-sky/50 bg-sky/10" />{d.game.legendFrozen}</span>
      </div>
    </div>
  );
}

function Leaderboard({ g }: { g: GameState }) {
  const { d, fmt } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const rows = [...g.week].sort((a, b) => b.points - a.points);
  const top = rows[0]?.points ?? 0;
  const tied = rows.length > 1 && rows[0].points === rows[1].points;
  const max = Math.max(top, 1);
  const profiles = [app.me, ...(app.partner ? [app.partner] : [])];
  return (
    <div className="space-y-3" data-testid="leaderboard">
      {rows.map((r) => {
        const p = profiles.find((x) => x.id === r.user_id);
        return (
          <div key={r.user_id} className="flex items-center gap-3">
            {p ? <ProfileAvatar profile={p} size={36} /> : null}
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="truncate text-cream">{nameOf(r.user_id, d.common.you)}</span>
                <span className="tabular-nums text-lilac">{fmt(d.game.points, { n: r.points })}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-line">
                <div className={cx("h-full rounded-full transition-[width] duration-700", r.user_id === app.userId ? "bg-[linear-gradient(90deg,var(--color-lavender),var(--color-lilac))]" : "bg-[linear-gradient(90deg,var(--color-sky),var(--color-lilac))]")}
                  style={{ width: `${(r.points / max) * 100}%` }} />
              </div>
            </div>
            {r.points === top && top > 0 && !tied ? <Badge tone="lavender">{d.game.leading}</Badge> : null}
          </div>
        );
      })}
      {tied && top > 0 ? <p className="text-sm text-muted">{d.game.tied}</p> : null}
    </div>
  );
}

export function GamePage() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const q = useGameState();
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const g = q.data;
  const badges = g.achievements;
  return (
    <div className="relative space-y-12">
      <StarField seed={12} count={9} zone="corner" />
      <div>
        <BackLink href="/world">{d.world.nav}</BackLink>
        <PageHeader title={<em>{d.game.title}</em>} subtitle={d.game.intro} />
        <StreakHero g={g} />
      </div>

      <Section title={d.game.calendar} eyebrow={`${d.game.freezes} · ${fmt(d.game.freezesLeft, { n: g.streak.freezes_left })}`}>
        <Calendar g={g} />
        <p className="mt-3 text-sm text-muted">{fmt(d.game.freezesHelp, { n: g.streak.freezes_per_month })}</p>
      </Section>

      <Section title={d.game.leaderboard}><Leaderboard g={g} /></Section>

      <Section title={d.game.previousWeeks}>
        {g.history.length ? (
          <ul className="space-y-2.5">
            {g.history.map((w) => (
              <li key={w.week_start} className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-line bg-panel/50 px-4 py-3">
                <span className="text-sm text-muted">{fmt(d.game.weekOf, { date: formatDay(w.week_start, locale, { day: "numeric", month: "short" }) })}</span>
                <span className="text-sm text-cream">
                  {w.winners.length > 1 ? d.game.bothWon : w.winners.length ? <>✦ {nameOf(w.winners[0], d.common.you)}</> : "—"}
                  <span className="ms-2 text-muted">{w.scores.map((s) => s.points).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">{d.game.noHistory}</p>}
      </Section>

      <Section title={d.game.badges}>
        {badges.length ? (
          <ul className="flex flex-wrap gap-2.5">
            {badges.map((b, i) => (
              <li key={`${b.key}-${b.user_id ?? "us"}-${i}`} className="inline-flex items-center gap-2 rounded-full border border-lavender/40 bg-lavender/10 px-3.5 py-1.5 text-sm">
                <Sparkle size={9} hue={b.user_id === app.userId ? "lilac" : "sky"} />
                <span className="text-cream">{d.game.badgeNames[b.key as keyof typeof d.game.badgeNames] ?? b.key}</span>
                <span className="text-xs text-muted">{b.user_id ? nameOf(b.user_id, d.common.you) : d.letters.toBoth}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">{d.game.noBadges}</p>}
      </Section>

      <Section title={d.game.whatCounts} eyebrow={d.game.whatCountsHelp}>
        <ul className="divide-y divide-[var(--color-line-soft)]">
          {g.rules.map((r) => {
            const doneToday = g.today_actions[r.action] ?? 0;
            return (
              <li key={r.action} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-cream">{d.game.actions[r.action as keyof typeof d.game.actions] ?? r.action}</p>
                  <p className="text-xs text-muted">{fmt(d.game.perDay, { n: r.daily_cap })}{r.counts_for_streak ? "" : ` · ${d.game.notStreak}`}</p>
                </div>
                <span className="flex items-center gap-2">
                  {doneToday ? <Badge tone="positive">{doneToday}/{r.daily_cap}</Badge> : null}
                  <span className="tabular-nums text-lilac">+{r.points}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
