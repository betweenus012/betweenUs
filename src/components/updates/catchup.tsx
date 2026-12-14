"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { dateInZone, formatDay, formatRelative, startOfWeek } from "@/lib/time";
import { BackLink, Badge, Button, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

const PROMPTS = ["best_part", "stressing", "should_know", "looking_forward"] as const;
type Prompt = (typeof PROMPTS)[number];
interface Catchup { id: string; user_id: string; week_start: string; submitted_at: string | null; best_part: string | null; stressing: string | null; should_know: string | null; looking_forward: string | null }

export function CatchUp() {
  const now = useNow();
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const week = startOfWeek(dateInZone(now, app.me.timezone));
  const partnerName = app.partner?.display_name ?? d.common.friend;
  const [answers, setAnswers] = useState<Record<Prompt, string>>({ best_part: "", stressing: "", should_know: "", looking_forward: "" });
  const [error, setError] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["catchups"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("weekly_catchups")
        .select("id, user_id, week_start, submitted_at, best_part, stressing, should_know, looking_forward")
        .order("week_start", { ascending: false }).limit(20);
      if (error) throw error;
      return data as Catchup[];
    },
  });
  const mine = q.data?.find((c) => c.user_id === app.userId && c.week_start === week);
  const theirs = q.data?.find((c) => c.user_id !== app.userId && c.week_start === week && c.submitted_at);
  const past = q.data?.filter((c) => c.week_start < week && c.submitted_at) ?? [];

  // Load my saved draft/answers into the form whenever the stored copy changes.
  const [loadedFrom, setLoadedFrom] = useState<Catchup | undefined>(undefined);
  if (mine && mine !== loadedFrom) {
    setLoadedFrom(mine);
    setAnswers({ best_part: mine.best_part ?? "", stressing: mine.stressing ?? "", should_know: mine.should_know ?? "", looking_forward: mine.looking_forward ?? "" });
  }

  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      const values = Object.fromEntries(PROMPTS.map((p) => [p, answers[p].trim().slice(0, 2000) || null])) as Record<Prompt, string | null>;
      if (submit && !PROMPTS.some((p) => values[p])) throw new Error("at_least_one");
      const sb = supabaseBrowser();
      const submitted_at = submit || mine?.submitted_at ? new Date().toISOString() : null;
      const { error } = mine
        ? await sb.from("weekly_catchups").update({ ...values, submitted_at }).eq("id", mine.id)
        : await sb.from("weekly_catchups").insert({ space_id: app.spaceId, user_id: app.userId, week_start: week, ...values, submitted_at });
      if (error) throw error;
      return submit;
    },
    onSuccess: (submitted) => {
      setError(null);
      toast(submitted ? d.common.saved : d.catchup.draftSaved, "success");
      void qc.invalidateQueries({ queryKey: ["catchups"] });
    },
    onError: (e) => setError((e as Error).message === "at_least_one" ? d.catchup.atLeastOne : errorMessage(e, d)),
  });

  return (
    <>
      <PageHeader title={d.catchup.title} subtitle={d.catchup.intro}
        back={<BackLink href="/updates">{d.updates.title}</BackLink>} />
      <p className="eyebrow mb-8">{fmt(d.catchup.weekOf, { date: formatDay(week, locale, { day: "numeric", month: "long" }) })}</p>
      {q.isLoading ? <Skeleton lines={6} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <>
          <form className="space-y-9" onSubmit={(e) => { e.preventDefault(); save.mutate(true); }}>
            {PROMPTS.map((p, i) => (
              <div key={p}>
                <label htmlFor={`cu-${p}`} className="mb-3 flex items-baseline gap-3">
                  <span className="serif text-lg italic text-lavender" aria-hidden>{i + 1}</span>
                  <span className="serif text-xl leading-snug">{d.catchup[p]}</span>
                </label>
                <textarea id={`cu-${p}`} rows={3} maxLength={2000} className="field resize-y" value={answers[p]}
                  onChange={(e) => setAnswers((a) => ({ ...a, [p]: e.target.value }))} />
              </div>
            ))}
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" loading={save.isPending && save.variables === true}>
                {mine?.submitted_at ? d.common.save : fmt(d.catchup.submit, { name: partnerName })}
              </Button>
              {!mine?.submitted_at ? (
                <Button variant="secondary" loading={save.isPending && save.variables === false} onClick={() => save.mutate(false)}>{d.catchup.saveDraft}</Button>
              ) : <Badge tone="positive">{fmt(d.catchup.submitted, { time: formatRelative(mine.submitted_at, now, locale) })}</Badge>}
            </div>
          </form>

          <section className="mt-16 border-t rule-soft pt-8" aria-labelledby="theirs-h">
            <h2 id="theirs-h" className="display mb-4 text-3xl">{fmt(d.catchup.theirs, { name: partnerName })}</h2>
            {!mine?.submitted_at ? <p className="serif text-lg italic text-sand">{fmt(d.catchup.theirsHidden, { name: partnerName })}</p>
              : !theirs ? <p className="serif text-lg italic text-sand">{fmt(d.catchup.theirsWaiting, { name: partnerName })}</p>
              : <Answers c={theirs} />}
          </section>

          {past.length ? (
            <section className="mt-16 border-t rule-soft pt-8">
              <h2 className="eyebrow mb-4">{d.catchup.previous}</h2>
              <div className="space-y-3">
                {past.map((c) => (
                  <details key={c.id} className="group border-b rule-soft pb-3">
                    <summary className="cursor-pointer list-none text-lilac">
                      {formatDay(c.week_start, locale, { day: "numeric", month: "long", year: "numeric" })} · {c.user_id === app.userId ? d.common.you : partnerName}
                    </summary>
                    <div className="mt-3"><Answers c={c} /></div>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

function Answers({ c }: { c: Catchup }) {
  const { d } = useI18n();
  return (
    <dl className="space-y-6 border-s-2 border-lavender/50 ps-5">
      {PROMPTS.filter((p) => c[p]).map((p) => (
        <div key={p}>
          <dt className="eyebrow mb-1">{d.catchup[p]}</dt>
          <dd className="serif whitespace-pre-wrap text-lg leading-relaxed">{c[p]}</dd>
        </div>
      ))}
    </dl>
  );
}
