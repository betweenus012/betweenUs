"use client";
import { useNow } from "@/lib/use-now";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/provider";
import { useApp, usePartnerName } from "@/components/app/context";
import { useNameOf } from "@/lib/queries";
import { supabaseBrowser } from "@/lib/supabase/client";
import { DAY, formatDateTime, formatDuration, formatRelative, zonedToUtc, dateInZone, timeInZone } from "@/lib/time";
import { suggestTimes } from "@/lib/availability";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast";
import { useOverlap } from "@/components/time/overlap";
import { Badge, BackLink, Button, cx, EmptyState, ErrorState, Field, IconButton, Section, Skeleton } from "@/components/ui";
import { IconCalendar, IconCheck, IconTrash } from "@/components/icons";
import { Sparkle } from "@/components/celestial";
import { VoiceCapture, UploadProgress, useClipUpload } from "@/components/voice/capture";
import { VoicePlayer } from "@/components/voice/player";
import type { RecordedVoice } from "@/components/voice/use-recorder";
import { AdventureCover } from "./cover";
import { useCelebrate } from "./celebrate";
import { MemoryComposer, MemoryList } from "./memories";
import { ADVENTURE_SELECT, VOICE_SELECT, type Adventure, type Clip } from "./data";

interface Option { id: string; created_by: string | null; kind: "date" | "choice"; label: string | null; starts_at: string | null; ends_at: string | null; votes: { user_id: string; value: "yes" | "maybe" | "no" }[] }
interface CheckItem { id: string; text: string; position: number; done_at: string | null; done_by: string | null; created_by: string | null }
interface Note { id: string; author_id: string | null; kind: "comment" | "change_request" | "proposal"; body: string | null; created_at: string; voice: Clip | null }

function useAdventure(id: string) {
  return useQuery({
    queryKey: ["adventure", id],
    queryFn: async () => {
      const sb = supabaseBrowser();
      const [a, o, c, n] = await Promise.all([
        sb.from("adventures").select(ADVENTURE_SELECT).eq("id", id).maybeSingle(),
        sb.from("adventure_options").select("id, created_by, kind, label, starts_at, ends_at, votes:adventure_votes(user_id, value)").eq("adventure_id", id).order("starts_at"),
        sb.from("adventure_checklist").select("id, text, position, done_at, done_by, created_by").eq("adventure_id", id).order("position").order("created_at"),
        sb.from("adventure_notes").select(`id, author_id, kind, body, created_at, voice:voice_clips(${VOICE_SELECT})`).eq("adventure_id", id).order("created_at"),
      ]);
      for (const r of [a, o, c, n]) if (r.error) throw r.error;
      const adv = a.data as unknown as Adventure | null;
      let event: { starts_at: string; ends_at: string; status: string } | null = null;
      let bucketTitle: string | null = null;
      if (adv?.invitation_id) {
        const { data } = await sb.from("plan_invitations").select("starts_at, ends_at, status").eq("id", adv.invitation_id).maybeSingle();
        event = data;
      }
      if (adv?.bucket_item_id) {
        const { data } = await sb.from("shared_plans").select("title").eq("id", adv.bucket_item_id).maybeSingle();
        bucketTitle = data?.title ?? null;
      }
      return { adventure: adv, options: (o.data ?? []) as unknown as Option[], checklist: (c.data ?? []) as CheckItem[], notes: (n.data ?? []) as unknown as Note[], event, bucketTitle };
    },
  });
}

async function act(id: string, action: string, extra: { note?: string | null; voiceClipId?: string | null; optionId?: string | null; remind?: boolean } = {}) {
  const { data, error } = await supabaseBrowser().rpc("adventure_action", {
    p_adventure_id: id, p_action: action, p_note: extra.note ?? undefined, p_voice_clip_id: extra.voiceClipId ?? undefined,
    p_option_id: extra.optionId ?? undefined, p_remind: extra.remind ?? true,
  });
  if (error) throw error;
  return data;
}

/** Text + optional voice, used to propose, suggest changes and leave notes. */
function Say({ placeholder, submit, submitLabel, requireSomething, area = "plans", variant = "primary" }: {
  placeholder: string; submitLabel: string; area?: string; requireSomething?: boolean; variant?: "primary" | "secondary";
  submit: (note: string | null, clipId: string | null) => Promise<void>;
}) {
  const { d } = useI18n();
  const toast = useToast();
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const [busy, setBusy] = useState(false);
  const clip = useClipUpload(area);
  const empty = !text.trim() && !voice;
  return (
    <div className="space-y-3">
      <textarea className="field resize-y" rows={2} maxLength={2000} placeholder={placeholder} aria-label={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <VoiceCapture value={voice} onChange={setVoice} compact label={d.voice.addVoice} />
        <Button size="sm" variant={variant} className="ms-auto" loading={busy} disabled={requireSomething && empty}
          onClick={async () => {
            setBusy(true);
            try {
              const saved = voice ? await clip.upload(voice) : null;
              await submit(text.trim() || null, saved?.id ?? null);
              setText(""); setVoice(null);
            } catch (err) { toast(errorMessage(err, d), "error"); } finally { setBusy(false); }
          }}>{submitLabel}</Button>
      </div>
      <UploadProgress progress={clip.progress} waiting={clip.waiting} failed={clip.failed} />
    </div>
  );
}

function DatePicker({ adventure, options, onChanged }: { adventure: Adventure; options: Option[]; onChanged: () => void }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const toast = useToast();
  const celebrate = useCelebrate();
  const tz = app.me.timezone;
  const [range] = useState(() => { const from = Math.ceil(Date.now() / (15 * 60_000)) * 15 * 60_000; return { from, to: from + 14 * DAY }; });
  const o = useOverlap(range.from, range.to);
  const minutes = Math.min(adventure.duration_minutes, 24 * 60);
  const free = useMemo(() => suggestTimes(o.shared, range.from, Math.min(minutes, 180), 6, false), [o.shared, range.from, minutes]);
  const now = useNow();
  const [date, setDate] = useState(() => dateInZone(Date.now() + DAY, tz));
  const [start, setStart] = useState("18:00");
  const [remind, setRemind] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  async function addOption(startMs: number) {
    const endMs = startMs + Math.min(minutes, 24 * 60 - 1) * 60_000;
    setBusy("add");
    try {
      if (startMs < now) throw new Error("event_in_past");
      const { error } = await supabaseBrowser().from("adventure_options").insert({
        adventure_id: adventure.id, space_id: app.spaceId, created_by: app.userId, kind: "date",
        starts_at: new Date(startMs).toISOString(), ends_at: new Date(endMs).toISOString(),
      });
      if (error) throw error;
      onChanged();
    } catch (err) { toast(errorMessage(err, d), "error"); } finally { setBusy(null); }
  }

  async function vote(option: Option, value: "yes" | "maybe" | "no") {
    const sb = supabaseBrowser();
    // Only a vote's value may change, so update an existing vote and insert a new one otherwise.
    const had = option.votes.some((v) => v.user_id === app.userId);
    let { error } = had
      ? await sb.from("adventure_votes").update({ value }).match({ option_id: option.id, user_id: app.userId })
      : await sb.from("adventure_votes").insert({ option_id: option.id, user_id: app.userId, space_id: app.spaceId, value });
    if (error?.code === "23505") ({ error } = await sb.from("adventure_votes").update({ value }).match({ option_id: option.id, user_id: app.userId }));
    if (error) toast(errorMessage(error, d), "error");
    onChanged();
  }

  const dates = options.filter((x) => x.kind === "date" && x.starts_at);
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm font-medium text-sand">{d.plan.freeTimes}</p>
        {o.isLoading ? <Skeleton lines={2} /> : free.length ? (
          <div className="flex flex-wrap gap-2">
            {free.map((s) => (
              <button key={s.start} type="button" disabled={!!busy} onClick={() => void addOption(s.start)}
                className="rounded-full border border-positive/40 px-3 py-1.5 text-sm text-cream hover:bg-positive/10">
                {formatDateTime(s.start, tz, locale)}
              </button>
            ))}
          </div>
        ) : <p className="text-sm text-muted">{d.plan.noFreeTimes}</p>}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={d.plan.dateLabel} htmlFor="opt-date"><input id="opt-date" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={d.plan.startLabel} htmlFor="opt-start"><input id="opt-start" type="time" className="field" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Button variant="secondary" loading={busy === "add"} onClick={() => void addOption(zonedToUtc(date, start, tz))}>{d.plan.addDate}</Button>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-sand">{d.plan.options}</p>
        {dates.length ? (
          <ul className="space-y-2.5">
            {dates.map((opt) => {
              const mine = opt.votes.find((v) => v.user_id === app.userId)?.value;
              const yes = opt.votes.filter((v) => v.value === "yes").length;
              const both = yes >= 2;
              const past = Date.parse(opt.starts_at!) < now;
              return (
                <li key={opt.id} className={cx("rounded-[var(--radius-lg)] border p-3", both ? "border-positive/50 bg-positive/5" : "border-line")} data-testid="date-option">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-cream">{formatDateTime(opt.starts_at!, tz, locale)} – {timeInZone(Date.parse(opt.ends_at!), tz)}</span>
                    {both ? <Badge tone="positive">{d.plan.bothYes}</Badge> : null}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {(["yes", "maybe", "no"] as const).map((v) => (
                      <button key={v} type="button" aria-pressed={mine === v} disabled={past} onClick={() => void vote(opt, v)}
                        className={cx("rounded-full border px-3 py-1 text-xs", mine === v ? "border-lavender bg-lavender/20 text-cream" : "border-line text-muted hover:text-cream")}>
                        {v === "yes" ? d.plan.voteYes : v === "maybe" ? d.plan.voteMaybe : d.plan.voteNo}
                      </button>
                    ))}
                    <span className="flex-1" />
                    {opt.created_by === app.userId ? (
                      <IconButton label={d.common.delete} className="size-8" onClick={async () => { await supabaseBrowser().from("adventure_options").delete().eq("id", opt.id); onChanged(); }}><IconTrash size={15} /></IconButton>
                    ) : null}
                    {both && !past ? (
                      <Button size="sm" loading={busy === opt.id} data-testid="schedule" onClick={async () => {
                        setBusy(opt.id);
                        try {
                          await act(adventure.id, "schedule", { optionId: opt.id, remind });
                          celebrate(d.plan.agreedTitle);
                          onChanged();
                        } catch (e) { toast(errorMessage(e, d), "error"); } finally { setBusy(null); }
                      }}><IconCalendar size={16} />{d.plan.schedule}</Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted">{d.plan.noOptions}</p>}
        <label className="mt-3 flex items-center gap-2 text-sm text-sand">
          <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} className="accent-[var(--color-lavender)]" />{d.plan.remindMe}
        </label>
        <p className="mt-1 text-xs text-muted">{fmt(d.plan.pickDateHelp, {})}</p>
      </div>
    </div>
  );
}

function Checklist({ adventureId, items, onChanged, readOnly }: { adventureId: string; items: CheckItem[]; onChanged: () => void; readOnly?: boolean }) {
  const { d } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const toast = useToast();
  const [text, setText] = useState("");
  return (
    <div className="space-y-2">
      {items.length ? (
        <ul className="space-y-1">
          {items.map((it) => (
            <li key={it.id} className="group flex items-center gap-3 py-1.5" data-testid="check-item">
              <button type="button" role="checkbox" aria-checked={!!it.done_at} disabled={readOnly}
                onClick={async () => {
                  const { error } = await supabaseBrowser().from("adventure_checklist").update({ done_at: it.done_at ? null : new Date().toISOString() }).eq("id", it.id);
                  if (error) toast(errorMessage(error, d), "error");
                  onChanged();
                }}
                className={cx("grid size-6 shrink-0 place-items-center rounded-full border transition-colors", it.done_at ? "border-positive bg-positive text-ink" : "border-line hover:border-lavender")}>
                {it.done_at ? <IconCheck size={14} /> : null}
                <span className="sr-only">{it.text}</span>
              </button>
              <span className={cx("flex-1", it.done_at ? "text-muted line-through" : "text-cream")}>{it.text}</span>
              {it.done_by ? <span className="text-xs text-muted">{nameOf(it.done_by, d.common.you)}</span> : null}
              {!readOnly ? (
                <IconButton label={d.common.delete} className="size-8 opacity-0 group-hover:opacity-100 focus:opacity-100"
                  onClick={async () => { await supabaseBrowser().from("adventure_checklist").delete().eq("id", it.id); onChanged(); }}><IconTrash size={14} /></IconButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">{d.plan.nothingToPrepare}</p>}
      {!readOnly ? (
        <form className="flex gap-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          const { error } = await supabaseBrowser().from("adventure_checklist").insert({ adventure_id: adventureId, space_id: app.spaceId, created_by: app.userId, text: text.trim().slice(0, 200), position: Math.min(99, items.length) });
          if (error) return toast(errorMessage(error, d), "error");
          setText("");
          onChanged();
        }}>
          <input className="field" maxLength={200} placeholder={d.plan.addItem} aria-label={d.plan.addItem} value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!text.trim()}>{d.common.add}</Button>
        </form>
      ) : null}
    </div>
  );
}

function Notes({ adventureId, notes, onChanged }: { adventureId: string; notes: Note[]; onChanged: () => void }) {
  const { d, locale } = useI18n();
  const now = useNow();
  const app = useApp();
  const nameOf = useNameOf();
  return (
    <div className="space-y-4">
      {notes.length ? (
        <ul className="space-y-3">
          {notes.map((n) => (
            <li key={n.id} className={cx("rounded-[var(--radius-lg)] border p-3", n.kind === "change_request" ? "border-warn/40" : n.author_id === app.userId ? "border-lavender/25 bg-lavender/[.05]" : "border-line bg-panel/50")} data-testid="adventure-note">
              <p className="mb-1 text-xs text-muted">
                {nameOf(n.author_id, d.common.you)} · {formatRelative(n.created_at, now, locale)}
                {n.kind === "change_request" ? <> · <span className="text-warn">{d.plan.suggestChanges}</span></> : n.kind === "proposal" ? <> · {d.adventures.statuses.proposed}</> : null}
              </p>
              {n.body ? <p dir="auto" className="whitespace-pre-wrap text-cream">{n.body}</p> : null}
              {n.voice ? <VoicePlayer className="mt-2" path={n.voice.storage_path} durationMs={n.voice.duration_ms} peaks={n.voice.peaks} /> : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">{d.plan.noNotes}</p>}
      <Say placeholder={d.plan.addNote} submitLabel={d.common.send} requireSomething variant="secondary"
        submit={async (note, clipId) => {
          const { error } = await supabaseBrowser().from("adventure_notes").insert({ adventure_id: adventureId, space_id: app.spaceId, author_id: app.userId, kind: "comment", body: note, voice_clip_id: clipId });
          if (error) throw error;
          onChanged();
        }} />
    </div>
  );
}

export function AdventureDetail({ id }: { id: string }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const partner = usePartnerName();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const celebrate = useCelebrate();
  const q = useAdventure(id);
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<"changes" | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["adventure", id] }); void qc.invalidateQueries({ queryKey: ["adventures"] }); void qc.invalidateQueries({ queryKey: ["game"] }); };

  if (q.isLoading) return <Skeleton lines={6} />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  const a = q.data?.adventure;
  if (!a) return <EmptyState body={d.common.errorBody} />;
  const { options, checklist, notes, event, bucketTitle } = q.data!;
  const iProposed = a.proposed_by === app.userId;
  const tz = app.me.timezone;

  const run = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try { await fn(); after?.(); refresh(); } catch (e) { toast(errorMessage(e, d), "error"); } finally { setBusy(null); }
  };

  const live = event && (event.status === "accepted" || event.status === "pending");

  return (
    <article className="relative">
      <BackLink href="/world/adventures">{d.plan.back}</BackLink>
      <AdventureCover cover={a.cover} seed={a.id} size="lg" className="-mx-5 mb-6 h-44 md:mx-0 md:rounded-[var(--radius-xl)]" />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Badge tone={a.status === "approved" ? "positive" : a.status === "completed" ? "rose" : "lavender"}>{d.adventures.statuses[a.status]}</Badge>
        <span className="text-sm text-muted">{d.adventures.moods[a.mood]} · {formatDuration(a.duration_minutes, locale)} · {d.adventures.budgets[a.budget]} · {a.mode === "virtual" ? d.adventures.modes.virtual : d.adventures.places[a.place]}</span>
      </div>
      <h1 className="display text-[2.4rem] leading-tight" data-testid="adventure-title">{a.title}</h1>
      {a.description ? <p className="mt-3 max-w-prose leading-relaxed text-sand">{a.description}</p> : null}
      {bucketTitle ? <p className="mt-2 text-sm text-lilac">{fmt(d.plan.linkBucket, { title: bucketTitle })}</p> : null}

      {/* The plan-together flow */}
      <section className="mt-8 rounded-[var(--radius-xl)] border border-lavender/30 bg-panel/60 p-5" aria-live="polite" data-testid="plan-flow">
        {["saved", "declined", "cancelled", "changes_requested"].includes(a.status) ? (
          <div className="space-y-3">
            {a.status === "changes_requested" ? <p className="font-semibold text-warn">{fmt(d.plan.changesRequested, { name: nameOf(a.responded_by) })}</p> : null}
            {app.partner ? (
              <>
                <p className="display text-[1.4rem]">{a.status === "saved" ? fmt(d.plan.propose, { name: partner }) : d.plan.proposeAgain}</p>
                <Say placeholder={d.plan.proposeNote} submitLabel={fmt(d.plan.propose, { name: partner })}
                  submit={async (note, clipId) => { await act(a.id, "propose", { note, voiceClipId: clipId }); refresh(); }} />
              </>
            ) : null}
            {a.created_by === app.userId && a.status !== "changes_requested" ? (
              <Button size="sm" variant="quiet" loading={busy === "delete"} onClick={() => {
                if (!confirm(d.common.confirmDelete)) return;
                void run("delete", async () => { const { error } = await supabaseBrowser().from("adventures").delete().eq("id", a.id); if (error) throw error; }, () => router.push("/world/adventures"));
              }}><IconTrash size={16} />{d.plan.delete}</Button>
            ) : null}
          </div>
        ) : a.status === "proposed" ? (
          iProposed ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sand">{fmt(d.plan.youProposed, { name: partner })}</p>
              <Button size="sm" variant="quiet" loading={busy === "cancel"} onClick={() => void run("cancel", () => act(a.id, "cancel"))}>{d.common.cancel}</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted">{fmt(d.plan.proposedBy, { name: nameOf(a.proposed_by) })}</p>
              <p className="display text-[1.5rem]">{d.plan.respondTitle}</p>
              <div className="flex flex-wrap gap-2">
                <Button loading={busy === "accept"} data-testid="accept-adventure" onClick={() => void run("accept", () => act(a.id, "accept"), () => celebrate(d.plan.agreedTitle))}>{d.plan.accept}</Button>
                <Button variant="secondary" onClick={() => setMode(mode === "changes" ? null : "changes")} aria-expanded={mode === "changes"}>{d.plan.suggestChanges}</Button>
                <Button variant="quiet" loading={busy === "decline"} onClick={() => void run("decline", () => act(a.id, "decline"))}>{d.plan.decline}</Button>
              </div>
              {mode === "changes" ? (
                <Say placeholder={d.plan.changesPlaceholder} submitLabel={d.plan.sendChanges} requireSomething
                  submit={async (note, clipId) => { await act(a.id, "request_changes", { note, voiceClipId: clipId }); setMode(null); refresh(); }} />
              ) : null}
            </div>
          )
        ) : a.status === "approved" ? (
          <div className="space-y-5">
            <p className="display flex items-center gap-2 text-[1.6rem]"><Sparkle size={14} hue="sky" twinkle />{d.plan.agreedTitle}</p>
            {live ? (
              <div className="space-y-3">
                <p className="text-cream">{fmt(d.plan.scheduled, { date: formatDateTime(event!.starts_at, tz, locale) })}</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/time/events/${a.invitation_id}`} className="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm text-cream hover:border-lavender/70">{d.plan.openEvent}</Link>
                  <Button size="sm" loading={busy === "complete"} data-testid="complete-adventure"
                    onClick={() => void run("complete", () => act(a.id, "complete"), () => celebrate(d.plan.celebrate))}>{d.plan.complete}</Button>
                </div>
                <p className="text-xs text-muted">{d.plan.rescheduleHint}</p>
              </div>
            ) : (
              <>
                <div><p className="font-semibold text-cream">{d.plan.pickDate}</p><p className="text-sm text-muted">{d.plan.pickDateHelp}</p></div>
                <DatePicker adventure={a} options={options} onChanged={refresh} />
                <Button size="sm" variant="secondary" loading={busy === "complete"} onClick={() => void run("complete", () => act(a.id, "complete"), () => celebrate(d.plan.celebrate))}>{d.plan.complete}</Button>
              </>
            )}
            <Button size="sm" variant="quiet" loading={busy === "cancel"} onClick={() => { if (confirm(d.plan.cancelConfirm)) void run("cancel", () => act(a.id, "cancel")); }}>{d.plan.cancel}</Button>
          </div>
        ) : a.status === "completed" ? (
          <div className="space-y-2">
            <p className="display text-[1.6rem]">{d.plan.celebrate}</p>
            {a.completed_at ? <p className="text-sm text-muted">{fmt(d.plan.completedOn, { date: formatDateTime(a.completed_at, tz, locale) })}</p> : null}
          </div>
        ) : null}
      </section>

      {a.steps.length ? (
        <Section className="mt-10" title={d.adventures.steps}>
          <ol className="space-y-2.5">
            {a.steps.map((s, i) => <li key={i} className="flex gap-3 leading-relaxed text-sand"><span className="tabular-nums text-lavender">{i + 1}.</span>{s}</li>)}
          </ol>
          {a.location_hint ? <p className="mt-4 text-sm text-muted"><span className="font-semibold text-cream">{d.adventures.location}: </span>{a.location_hint}</p> : null}
        </Section>
      ) : null}

      <Section className="mt-10" title={d.plan.checklist}>
        <Checklist adventureId={a.id} items={checklist} onChanged={refresh} readOnly={a.status === "completed"} />
      </Section>

      {a.status === "completed" ? (
        <Section className="mt-10" title={d.bucket.memories}>
          <MemoryList adventureId={a.id} />
          <div className="mt-4"><MemoryComposer adventureId={a.id} /></div>
        </Section>
      ) : null}

      <Section className="mt-10" title={d.plan.notes}>
        <Notes adventureId={a.id} notes={notes} onChanged={refresh} />
      </Section>
    </article>
  );
}
