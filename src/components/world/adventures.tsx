"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/provider";
import { useApp, usePartnerName } from "@/components/app/context";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDuration } from "@/lib/time";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast";
import { Badge, BackLink, Button, Chip, cx, EmptyState, ErrorState, Field, PageHeader, Section, Segmented, Sheet, Skeleton, Tabs } from "@/components/ui";
import { Sparkle, StarField } from "@/components/celestial";
import { IconCheck, IconChevron } from "@/components/icons";
import { ADVENTURES, BUDGETS, matches, MOODS, type Budget, type Filters, type Mode, type Mood, type Place, type Setting } from "@/lib/world/catalog";
import { VoiceCapture, UploadProgress, useClipUpload } from "@/components/voice/capture";
import type { RecordedVoice } from "@/components/voice/use-recorder";
import { AdventureCover } from "./cover";
import { fromCompanion, fromLibrary, requestPlans, requestVoicePlan, saveDraft, useAdventures, useCompanionStatus, type Adventure, type CompanionReason, type DraftPlan } from "./data";

type Time = "60" | "180" | "480" | "any";

function PlanMeta({ p }: { p: Pick<DraftPlan, "minutes" | "budget" | "mode" | "place" | "mood"> }) {
  const { d, locale } = useI18n();
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge tone="muted">{d.adventures.moods[p.mood]}</Badge>
      <Badge tone="muted">{formatDuration(p.minutes, locale)}</Badge>
      <Badge tone="muted">{d.adventures.budgets[p.budget]}</Badge>
      <Badge tone="muted">{p.mode === "virtual" ? d.adventures.modes.virtual : d.adventures.places[p.place]}</Badge>
    </div>
  );
}

export function PlanCard({ plan, badge }: { plan: DraftPlan; badge?: string }) {
  const { d, fmt } = useI18n();
  const app = useApp();
  const partner = usePartnerName();
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"save" | "propose" | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  async function save(p: DraftPlan, propose: boolean) {
    setBusy(propose ? "propose" : "save");
    try {
      const id = savedId ?? await saveDraft(app.spaceId, app.userId, p);
      setSavedId(id);
      if (propose) {
        const { error } = await supabaseBrowser().rpc("adventure_action", { p_adventure_id: id, p_action: "propose" });
        if (error) throw error;
      }
      await qc.invalidateQueries({ queryKey: ["adventures"] });
      if (propose) router.push(`/world/adventures/${id}`);
    } catch (err) {
      toast(errorMessage(err, d), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="overflow-hidden rounded-[var(--radius-xl)] border border-line bg-panel/70" data-testid="plan-card">
      <AdventureCover cover={String(plan.cover)} seed={plan.key} className="h-32" />
      <div className="p-4">
        {badge ? <p className="eyebrow mb-1.5 inline-flex items-center gap-1.5"><Sparkle size={8} hue="sky" />{badge}</p> : null}
        <h3 className="display text-[1.45rem] leading-tight text-cream">{plan.title}</h3>
        <p className="mt-1.5 leading-relaxed text-sand">{plan.description}</p>
        <div className="mt-3"><PlanMeta p={plan} /></div>
        {open ? (
          <div className="fade mt-4 space-y-4 text-sm">
            <div>
              <p className="mb-1.5 font-semibold text-cream">{d.adventures.steps}</p>
              <ol className="space-y-1.5">
                {plan.steps.map((s, i) => (
                  <li key={i} className="flex gap-2.5 text-sand"><span className="tabular-nums text-lavender">{i + 1}.</span><span>{s}</span></li>
                ))}
              </ol>
            </div>
            {plan.prepare.length ? (
              <div>
                <p className="mb-1.5 font-semibold text-cream">{d.adventures.prepare}</p>
                <ul className="flex flex-wrap gap-1.5">{plan.prepare.map((x, i) => <li key={i} className="rounded-full border border-line px-2.5 py-0.5 text-muted">{x}</li>)}</ul>
              </div>
            ) : null}
            {plan.location ? <p className="text-muted"><span className="font-semibold text-cream">{d.adventures.location}: </span>{plan.location}</p> : null}
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? d.common.close : d.adventures.steps}</Button>
          <span className="flex-1" />
          {savedId && !busy ? (
            <Link href={`/world/adventures/${savedId}`} className="inline-flex items-center gap-1 text-sm text-lilac"><IconCheck size={16} />{d.adventures.savedIt}</Link>
          ) : (
            <>
              <Button size="sm" variant="quiet" onClick={() => setEditing(true)}>{d.adventures.customize}</Button>
              <Button size="sm" variant="secondary" loading={busy === "save"} onClick={() => void save(plan, false)}>{d.adventures.save}</Button>
            </>
          )}
          {app.partner ? (
            <Button size="sm" loading={busy === "propose"} onClick={() => void save(plan, true)}>{fmt(d.adventures.saveAndPropose, { name: partner })}</Button>
          ) : null}
        </div>
      </div>
      <CustomizeSheet open={editing} plan={plan} onClose={() => setEditing(false)} onSave={async (p) => { setEditing(false); await save(p, false); }} />
    </article>
  );
}

export function CustomizeSheet({ open, plan, onClose, onSave }: { open: boolean; plan: DraftPlan; onClose: () => void; onSave: (p: DraftPlan) => Promise<void> | void }) {
  const { d } = useI18n();
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description);
  const [steps, setSteps] = useState(plan.steps.join("\n"));
  const [prepare, setPrepare] = useState(plan.prepare.join("\n"));
  const [location, setLocation] = useState(plan.location ?? "");
  const [minutes, setMinutes] = useState(String(plan.minutes));
  const [mood, setMood] = useState<Mood>(plan.mood);
  const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  const valid = title.trim().length > 0 && Number(minutes) >= 15 && Number(minutes) <= 4320;
  return (
    <Sheet open={open} onClose={onClose} title={d.adventures.customizeTitle}
      footer={<Button block disabled={!valid} onClick={() => void onSave({
        ...plan, origin: plan.origin === "library" ? "library" : plan.origin, title: title.trim(), description: description.trim(),
        steps: lines(steps), prepare: lines(prepare), location: location.trim() || null, minutes: Number(minutes), mood,
      })}>{d.adventures.save}</Button>}>
      <div className="space-y-4">
        <Field label={d.adventures.titleLabel} htmlFor="c-title"><input id="c-title" className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={d.adventures.descriptionLabel} htmlFor="c-desc"><textarea id="c-desc" className="field" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label={d.adventures.mood} htmlFor="c-mood">
          <div className="flex flex-wrap gap-1.5">{MOODS.map((m) => <Chip key={m} active={mood === m} onClick={() => setMood(m)}>{d.adventures.moods[m]}</Chip>)}</div>
        </Field>
        <Field label={d.adventures.stepsLabel} htmlFor="c-steps"><textarea id="c-steps" className="field" rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} /></Field>
        <Field label={d.adventures.prepareLabel} htmlFor="c-prep" optional><textarea id="c-prep" className="field" rows={3} value={prepare} onChange={(e) => setPrepare(e.target.value)} /></Field>
        <Field label={d.adventures.locationLabel} htmlFor="c-loc" optional><input id="c-loc" className="field" maxLength={200} value={location} onChange={(e) => setLocation(e.target.value)} /></Field>
        <Field label={d.adventures.minutesLabel} htmlFor="c-min"><input id="c-min" className="field" type="number" min={15} max={4320} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}

function reasonText(reason: CompanionReason, d: ReturnType<typeof useI18n>["d"]) {
  return reason === "quota" ? d.adventures.companionQuota : reason === "not_configured" ? d.adventures.companionOff : reason === "unclear" ? d.adventures.unclear : d.adventures.companionBusy;
}

function Explorer() {
  const { d, locale, fmt } = useI18n();
  const status = useCompanionStatus();
  const available = status.data?.available === true;
  const [mood, setMood] = useState<Mood | undefined>();
  const [budget, setBudget] = useState<Budget | "any">("any");
  const [time, setTime] = useState<Time>("any");
  const [place, setPlace] = useState<Place | undefined>();
  const [mode, setMode] = useState<Mode | undefined>();
  const [setting, setSetting] = useState<Setting | undefined>();
  const [idea, setIdea] = useState("");
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const [generated, setGenerated] = useState<{ plans: DraftPlan[]; fromIdea: boolean; heard?: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"plans" | "voice" | null>(null);
  const clip = useClipUpload("ideas");

  const filters: Filters = { mood, budget: budget === "any" ? undefined : budget, maxMinutes: time === "any" ? undefined : Number(time), place, mode, setting };
  const library = useMemo(() => ADVENTURES.filter((a) => matches(a, filters)).map((a) => fromLibrary(a, locale)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mood, budget, time, place, mode, setting, locale]);

  async function dream() {
    setBusy("plans"); setNotice(null);
    try {
      const out = await requestPlans(filters, idea);
      if (out.available) setGenerated({ plans: out.plans.map((p, i) => fromCompanion(p, locale, i)), fromIdea: !!idea.trim() });
      else setNotice(reasonText(out.reason, d));
    } catch {
      setNotice(d.adventures.companionBusy);
    } finally { setBusy(null); }
  }

  async function fromVoice() {
    if (!voice) return;
    setBusy("voice"); setNotice(null);
    try {
      const saved = await clip.upload(voice);
      const out = await requestVoicePlan(saved.id, filters);
      if (out.available) { setGenerated({ plans: out.plans.map((p, i) => fromCompanion(p, locale, i)), fromIdea: true, heard: out.transcript }); setVoice(null); }
      else setNotice(reasonText(out.reason, d));
    } catch {
      setNotice(d.adventures.companionBusy);
    } finally { setBusy(null); }
  }

  const opt = <T extends string>(value: T | undefined, set: (v: T | undefined) => void, options: T[], labels: Record<T, string>) => (
    <div className="flex flex-wrap gap-1.5">
      <Chip active={value === undefined} onClick={() => set(undefined)}>{d.adventures.any}</Chip>
      {options.map((o) => <Chip key={o} active={value === o} onClick={() => set(value === o ? undefined : o)}>{labels[o]}</Chip>)}
    </div>
  );

  return (
    <div className="space-y-10">
      <section aria-labelledby="filters-h" className="space-y-5 rounded-[var(--radius-xl)] border border-line bg-panel/50 p-5">
        <h2 id="filters-h" className="display text-[1.5rem]">{d.adventures.filters}</h2>
        <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.adventures.mood}</p>{opt(mood, setMood, MOODS, d.adventures.moods)}</div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.adventures.budget}</p>
            <Segmented size="sm" label={d.adventures.budget} value={budget} onChange={setBudget}
              options={[{ value: "any" as const, label: d.adventures.any }, ...BUDGETS.map((b) => ({ value: b, label: d.adventures.budgets[b] }))]} /></div>
          <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.adventures.time}</p>
            <Segmented size="sm" label={d.adventures.time} value={time} onChange={setTime}
              options={(["60", "180", "480", "any"] as Time[]).map((t) => ({ value: t, label: d.adventures.times[t] }))} /></div>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.adventures.together}</p>{opt(mode, setMode, ["in_person", "virtual"], d.adventures.modes)}</div>
          <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.adventures.where}</p>{opt(place, setPlace, ["home", "out"], d.adventures.places)}</div>
          <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.adventures.setting}</p>{opt(setting, setSetting, ["indoor", "outdoor"], d.adventures.settings)}</div>
        </div>
        {available ? (
          <div className="space-y-4 border-t rule-soft pt-5">
            <label htmlFor="idea" className="sr-only">{d.adventures.ideaPlaceholder}</label>
            <textarea id="idea" rows={2} maxLength={1000} className="field resize-y" placeholder={d.adventures.ideaPlaceholder} value={idea} onChange={(e) => setIdea(e.target.value)} />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void dream()} loading={busy === "plans"} loadingText={d.adventures.dreaming} data-testid="dream-up">
                <Sparkle size={12} hue="sky" />{d.adventures.dreamUp}
              </Button>
              <span className="text-sm text-muted">{d.common.or}</span>
              <VoiceCapture value={voice} onChange={setVoice} compact label={d.adventures.sayIt} maxSeconds={120} />
            </div>
            {voice ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={() => void fromVoice()} loading={busy === "voice"} loadingText={d.adventures.listening}>{d.adventures.sayIt}</Button>
                <span className="text-sm text-muted">{d.adventures.sayItHelp}</span>
              </div>
            ) : null}
            <UploadProgress progress={clip.progress} waiting={clip.waiting} />
          </div>
        ) : null}
      </section>

      {notice ? <p role="status" className="rounded-[var(--radius-lg)] border border-line bg-panel/60 px-4 py-3 text-sm text-sand">{notice}</p> : null}
      {status.data && !available ? <p className="text-sm text-muted">{d.adventures.companionOff}</p> : null}

      {generated ? (
        <Section title={generated.fromIdea ? d.adventures.fromYourIdea : d.adventures.madeForYou}
          eyebrow={generated.heard ? fmt(d.adventures.heard, { text: generated.heard.slice(0, 160) }) : undefined}>
          <div className="grid gap-5 md:grid-cols-2" data-testid="generated-plans">
            {generated.plans.map((p) => <PlanCard key={p.key} plan={p} badge={d.adventures.madeForYou} />)}
          </div>
        </Section>
      ) : null}

      <Section title={d.adventures.fromLibrary}>
        {library.length ? (
          <div className="grid gap-5 md:grid-cols-2">{library.map((p) => <PlanCard key={p.key} plan={p} />)}</div>
        ) : <EmptyState body={d.adventures.noMatches} compact />}
      </Section>
    </div>
  );
}

export function AdventureRow({ a }: { a: Adventure }) {
  const { d, locale } = useI18n();
  const tone = a.status === "approved" ? "positive" : a.status === "proposed" || a.status === "changes_requested" ? "lavender" : a.status === "completed" ? "rose" : "muted";
  return (
    <Link href={`/world/adventures/${a.id}`} className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-line bg-panel/60 p-3 pe-4 transition-colors hover:border-lavender/50" data-testid="adventure-row">
      <AdventureCover cover={a.cover} seed={a.id} size="sm" className="size-16 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-cream">{a.title}</p>
        <p className="mt-0.5 text-sm text-muted">{d.adventures.moods[a.mood]} · {formatDuration(a.duration_minutes, locale)}</p>
      </div>
      <Badge tone={tone}>{d.adventures.statuses[a.status]}</Badge>
      <IconChevron size={16} className="text-muted" />
    </Link>
  );
}

function OurPlans() {
  const { d } = useI18n();
  const list = useAdventures();
  const [filter, setFilter] = useState<"active" | "saved" | "done">("active");
  if (list.isLoading) return <Skeleton lines={4} />;
  if (list.isError) return <ErrorState onRetry={() => void list.refetch()} />;
  const all = list.data ?? [];
  const groups = {
    active: all.filter((a) => ["proposed", "changes_requested", "approved"].includes(a.status)),
    saved: all.filter((a) => ["saved", "declined", "cancelled"].includes(a.status)),
    done: all.filter((a) => a.status === "completed"),
  };
  const shown = groups[filter];
  return (
    <div className="space-y-5">
      <Tabs label={d.adventures.mine} value={filter} onChange={setFilter} options={[
        { value: "active", label: d.adventures.agreed, count: groups.active.length },
        { value: "saved", label: d.adventures.saved, count: groups.saved.length },
        { value: "done", label: d.adventures.done, count: groups.done.length },
      ]} />
      {shown.length ? <div className="space-y-2.5">{shown.map((a) => <AdventureRow key={a.id} a={a} />)}</div>
        : <EmptyState body={d.adventures.nothingSaved} compact />}
    </div>
  );
}

export function AdventuresPage() {
  const { d } = useI18n();
  const [tab, setTab] = useState<"explore" | "mine">("explore");
  return (
    <div className="relative">
      <StarField seed={5} count={7} zone="corner" />
      <BackLink href="/world">{d.world.nav}</BackLink>
      <PageHeader title={<>{d.adventures.title.split(" ").slice(0, -1).join(" ")} <em>{d.adventures.title.split(" ").slice(-1)}</em></>} subtitle={d.adventures.intro} />
      <Tabs label={d.adventures.title} value={tab} onChange={setTab} className="mb-8"
        options={[{ value: "explore", label: d.adventures.filters.replace(/\?$/, "") }, { value: "mine", label: d.adventures.mine }]} />
      <div className={cx(tab === "explore" ? "" : "hidden")}><Explorer /></div>
      {tab === "mine" ? <OurPlans /> : null}
    </div>
  );
}
