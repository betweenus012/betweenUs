"use client";
import { daysLabel } from "@/lib/world/days";
import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/provider";
import { useApp, usePartnerName } from "@/components/app/context";
import { addDays } from "@/lib/time";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { Button, cx, EmptyState, PageHeader, Section, Skeleton, Tabs } from "@/components/ui";
import { Moon, Sparkle, StarField, TinyHeart } from "@/components/celestial";
import { IconChevron } from "@/components/icons";
import { AdventureCover } from "./cover";
import { MomentComposer, MomentView } from "./moments";
import { fromCompanion, saveDraft, useCompanionStatus, useDaily, useGameState, useMoments, useWeeklyIdeas, type Moment, type PromptText } from "./data";

function promptIn(p: PromptText, locale: "en" | "ar") {
  return p[locale];
}

function DailyPrompt({ kind, prompt, moments, eyebrow }: { kind: "answer" | "daily_challenge" | "weekly_challenge"; prompt: PromptText; moments: Moment[]; eyebrow: string }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const partner = usePartnerName();
  const mine = moments.find((m) => m.author_id === app.userId);
  const theirs = moments.find((m) => m.author_id !== app.userId);
  const text = promptIn(prompt, locale);
  return (
    <article className={cx("relative overflow-hidden rounded-[var(--radius-xl)] border border-line-soft p-5 shadow-[var(--shadow-soft)]", kind === "answer" ? "tint-violet" : "tint-mint")} data-testid={`daily-${kind}`}>
      <Sparkle size={10} hue="sky" twinkle className="absolute end-5 top-5" />
      <p className="eyebrow mb-2">{eyebrow}</p>
      <h3 className="display text-[1.45rem] leading-snug text-cream">{text}</h3>
      <div className="mt-4 space-y-3">
        {mine ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-lavender">{kind === "answer" ? d.world.answered : d.world.challengeDone}</p>
            <MomentView m={mine} compact />
            {theirs ? <><p className="text-xs text-muted">{kind === "answer" ? fmt(d.world.theirAnswer, { name: partner }) : fmt(d.world.theyDidIt, { name: partner })}</p><MomentView m={theirs} compact /></>
              : <p className="text-sm text-muted">{fmt(d.world.waitingForThem, { name: partner })}</p>}
          </>
        ) : (
          <>
            {theirs ? <p className="hand text-lg text-lilac">{kind === "answer" ? fmt(d.world.revealAfter, { name: partner }) : fmt(d.world.theyDidIt, { name: partner })}</p> : null}
            <MomentComposer kind={kind} promptKey={prompt.key} promptText={prompt.key ? null : text} allowPhoto={kind !== "answer"}
              placeholder={kind === "answer" ? d.world.answerPlaceholder : d.world.doneWith}
              submitLabel={kind === "answer" ? d.world.answer : d.world.doneIt} />
          </>
        )}
      </div>
    </article>
  );
}

function WeeklyIdeas() {
  const { d, locale } = useI18n();
  const app = useApp();
  const status = useCompanionStatus();
  const weekly = useWeeklyIdeas(status.data?.available === true);
  const toast = useToast();
  const qc = useQueryClient();
  const [saved, setSaved] = useState<Record<string, string>>({});
  if (!status.data?.available) return null;
  if (weekly.isLoading) return <Section title={d.world.weeklyIdeas}><Skeleton lines={2} /></Section>;
  if (!weekly.data || !weekly.data.available) return null;
  const plans = weekly.data.plans.map((p, i) => fromCompanion(p, locale, i));
  return (
    <Section title={d.world.weeklyIdeas} eyebrow={d.world.weeklyIdeasBody}>
      <div className="scroll-x -mx-5 flex gap-3 px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:px-0">
        {plans.map((p) => (
          <article key={p.key} className="lift w-64 shrink-0 overflow-hidden rounded-[var(--radius-lg)] border border-line-soft bg-panel shadow-[var(--shadow-soft)] md:w-auto">
            <AdventureCover cover={String(p.cover)} seed={p.title} className="h-24" size="sm" />
            <div className="p-3.5">
              <h3 className="font-semibold leading-snug text-cream">{p.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p>
              {saved[p.key] ? (
                <Link href={`/world/adventures/${saved[p.key]}`} className="mt-3 inline-flex text-sm text-lilac">{d.adventures.open} →</Link>
              ) : (
                <Button size="sm" variant="secondary" className="mt-3" onClick={async () => {
                  try {
                    const id = await saveDraft(app.spaceId, app.userId, p);
                    setSaved((s) => ({ ...s, [p.key]: id }));
                    void qc.invalidateQueries({ queryKey: ["adventures"] });
                  } catch (err) { toast(errorMessage(err, d), "error"); }
                }}>{d.adventures.save}</Button>
              )}
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

function LittleMoments({ moments }: { moments: Moment[] }) {
  const { d } = useI18n();
  const [tab, setTab] = useState<"song" | "photo">("song");
  const recent = moments.filter((m) => m.kind === "song" || m.kind === "photo").slice(0, 12);
  return (
    <Section title={d.world.moments} eyebrow={d.world.momentsIntro} id="moments">
      <div className="rounded-[var(--radius-xl)] border border-line bg-panel/50 p-4">
        <Tabs label={d.world.moments} value={tab} onChange={setTab} className="mb-4"
          options={[{ value: "song", label: d.world.shareSong }, { value: "photo", label: d.world.sharePhoto }]} />
        {tab === "song"
          ? <MomentComposer key="song" kind="song" requireLink placeholder={d.world.songNote} />
          : <MomentComposer key="photo" kind="photo" allowPhoto placeholder={d.world.photoNote} />}
      </div>
      <div className="mt-4 space-y-3">
        {recent.length ? recent.map((m) => <MomentView key={m.id} m={m} />) : <p className="text-sm text-muted">{d.world.noMoments}</p>}
      </div>
    </Section>
  );
}

function Tile({ href, title, body, accent, tint }: { href: string; title: string; body: string; accent?: React.ReactNode; tint: string }) {
  return (
    <Link href={href} className={cx("lift wiggle-hover group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-line-soft p-4 shadow-[var(--shadow-soft)]", tint)}>
      <div className="wiggle-target absolute end-3 top-3 transition-transform group-hover:scale-125">{accent}</div>
      <h3 className="display max-w-[85%] text-[1.3rem] leading-tight text-cream">{title}</h3>
      <p className="mt-2 flex items-end justify-between gap-2 text-sm text-muted">
        <span>{body}</span><IconChevron size={16} className="shrink-0 text-lavender" />
      </p>
    </Link>
  );
}

export function WorldHub() {
  const { d, locale } = useI18n();
  const daily = useDaily();
  const game = useGameState();
  const today = daily.data?.today;
  const moments = useMoments(today ? addDays(today, -6) : "2000-01-01");
  const all = moments.data ?? [];
  // One answer / challenge per person per day (weekly: per week) — enforced by the database.
  const forToday = (kind: Moment["kind"]) => all.filter((m) => m.kind === kind && (kind === "weekly_challenge" ? m.week_start === daily.data?.week : m.day === today));
  const streak = game.data?.streak.current ?? 0;

  return (
    <div className="relative">
      <StarField seed={21} count={8} zone="corner" className="-z-0" />
      <PageHeader eyebrow={<span className="inline-flex items-center gap-2"><TinyHeart size={11} className="text-rose" />{d.world.nav}</span>}
        title={<>{d.world.title.split(" ").slice(0, -1).join(" ")} <em>{d.world.title.split(" ").slice(-1)}</em></>}
        subtitle={d.world.intro} />

      <div className="grid grid-cols-2 gap-3">
        <Tile href="/world/adventures" title={d.world.tiles.adventures} body={d.world.tiles.adventuresBody} tint="tint-sky" accent={<Sparkle size={20} hue="sky" twinkle />} />
        <Tile href="/someday" title={d.world.tiles.bucket} body={d.world.tiles.bucketBody} tint="tint-sun" accent={<Moon size={28} glow={false} />} />
        <Tile href="/world/surprise" title={d.world.tiles.surprise} body={d.world.tiles.surpriseBody} tint="tint-violet" accent={<Sparkle size={20} hue="bloom" twinkle />} />
        <Tile href="/world/letters" title={d.world.tiles.letters} body={d.world.tiles.lettersBody} tint="tint-pink" accent={<TinyHeart size={20} className="text-pink" filled />} />
        <Link href="/world/game" className="col-span-2 flex items-center justify-between gap-4 rounded-[var(--radius-lg)] lift border border-line-soft bg-[linear-gradient(120deg,color-mix(in_oklab,var(--color-peach)_40%,white),color-mix(in_oklab,var(--color-sun)_40%,white)_55%,color-mix(in_oklab,var(--color-pink)_30%,white))] p-4 shadow-[var(--shadow-soft)]" data-testid="streak-tile">
          <div>
            <p className="eyebrow mb-1">{d.world.tiles.game}</p>
            <p className="display text-[2rem] leading-none text-cream">{daysLabel(streak, locale)}</p>
          </div>
          <div className="flex items-center gap-1.5 text-sm text-muted">
            <span className={cx("size-2.5 rounded-full", game.data?.streak.me_today ? "bg-lavender" : "bg-line")} aria-hidden />
            <span className={cx("size-2.5 rounded-full", game.data?.streak.partner_today ? "bg-sky" : "bg-line")} aria-hidden />
            <IconChevron size={16} className="text-lavender" />
          </div>
        </Link>
      </div>

      <Section className="mt-12" title={d.world.todayTitle} eyebrow={d.world.optionalNote}>
        {daily.isLoading || moments.isLoading ? <Skeleton lines={4} /> : daily.data ? (
          <div className="space-y-4">
            <DailyPrompt kind="answer" eyebrow={d.world.question} prompt={daily.data.question} moments={forToday("answer")} />
            <DailyPrompt kind="daily_challenge" eyebrow={d.world.dailyChallenge} prompt={daily.data.daily} moments={forToday("daily_challenge")} />
            <DailyPrompt kind="weekly_challenge" eyebrow={d.world.weeklyChallenge} prompt={daily.data.weekly} moments={forToday("weekly_challenge")} />
          </div>
        ) : <EmptyState body={d.common.errorBody} compact />}
      </Section>

      <div className="mt-12"><WeeklyIdeas /></div>
      <div className="mt-12"><LittleMoments moments={all} /></div>
    </div>
  );
}
