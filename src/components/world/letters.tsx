"use client";
import { useNow } from "@/lib/use-now";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/provider";
import { useApp, usePartnerName } from "@/components/app/context";
import { supabaseBrowser } from "@/lib/supabase/client";
import { addDays, dateInZone, formatDateTime, zonedToUtc } from "@/lib/time";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast";
import { BackLink, Badge, Button, cx, EmptyState, ErrorState, Field, PageHeader, Section, Segmented, Sheet, Skeleton } from "@/components/ui";
import { IconLock } from "@/components/icons";
import { Sparkle, StarField, TinyHeart } from "@/components/celestial";
import { VoiceCapture, UploadProgress, useClipUpload } from "@/components/voice/capture";
import { VoicePlayer } from "@/components/voice/player";
import type { RecordedVoice } from "@/components/voice/use-recorder";
import { useCelebrate } from "./celebrate";
import { VOICE_SELECT, type Clip } from "./data";

interface Letter { id: string; author_id: string; recipient: "partner" | "both"; title: string; body: string | null; unlock_at: string; opened_at: string | null; created_at: string; voice: Clip | null }
interface Sealed { id: string; author_id: string; recipient: "partner" | "both"; unlock_at: string; created_at: string }

function useLetters() {
  const { spaceId } = useApp();
  return useQuery({
    queryKey: ["letters"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const sb = supabaseBrowser();
      const [l, s] = await Promise.all([
        sb.from("letters").select(`id, author_id, recipient, title, body, unlock_at, opened_at, created_at, voice:voice_clips(${VOICE_SELECT})`).eq("space_id", spaceId).order("unlock_at"),
        sb.rpc("get_sealed_letters"),
      ]);
      if (l.error) throw l.error;
      if (s.error) throw s.error;
      return { letters: l.data as unknown as Letter[], sealed: (s.data ?? []) as Sealed[] };
    },
  });
}

type Preset = "month" | "sixMonths" | "year" | "custom";

function WriteLetter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { d, fmt } = useI18n();
  const app = useApp();
  const partner = usePartnerName();
  const qc = useQueryClient();
  const toast = useToast();
  const tz = app.me.timezone;
  const [recipient, setRecipient] = useState<"partner" | "both">("partner");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const [preset, setPreset] = useState<Preset>("year");
  const now = useNow();
  const [customDate, setCustomDate] = useState(() => addDays(dateInZone(Date.now(), tz), 30));
  const [customTime, setCustomTime] = useState("09:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clip = useClipUpload("letters");

  const unlockAt = () => {
    const today = dateInZone(Date.now(), tz);
    if (preset === "custom") return zonedToUtc(customDate, customTime, tz);
    const days = preset === "month" ? 30 : preset === "sixMonths" ? 182 : 365;
    return zonedToUtc(addDays(today, days), "09:00", tz);
  };

  async function seal() {
    setError(null);
    if (!title.trim()) return setError(d.common.required);
    if (!body.trim() && !voice) return setError(d.common.required);
    const at = unlockAt();
    if (!Number.isFinite(at) || at <= Date.now() + 60_000) return setError(d.letters.inFuture);
    setBusy(true);
    try {
      const saved = voice ? await clip.upload(voice) : null;
      const { error: err } = await supabaseBrowser().from("letters").insert({
        space_id: app.spaceId, author_id: app.userId, recipient, title: title.trim().slice(0, 120),
        body: body.trim() ? body.trim().slice(0, 8000) : null, voice_clip_id: saved?.id ?? null, unlock_at: new Date(at).toISOString(),
      });
      if (err) throw err;
      setTitle(""); setBody(""); setVoice(null);
      await qc.invalidateQueries({ queryKey: ["letters"] });
      onClose();
    } catch (err) {
      const msg = /unlock_date_invalid/.test((err as Error)?.message ?? "") ? d.letters.inFuture : errorMessage(err, d);
      setError(msg); toast(msg, "error");
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={() => { if (!busy) onClose(); }} title={d.letters.write}
      footer={<Button block loading={busy} onClick={() => void seal()} data-testid="seal-letter"><IconLock size={16} />{d.letters.seal}</Button>}>
      <div className="space-y-5">
        <Field label={d.letters.to} htmlFor="l-to">
          <Segmented label={d.letters.to} value={recipient} onChange={setRecipient}
            options={[{ value: "partner" as const, label: fmt(d.letters.toPartner, { name: partner }) }, { value: "both" as const, label: d.letters.toBoth }]} />
        </Field>
        <Field label={d.letters.titleLabel} htmlFor="l-title"><input id="l-title" className="field" maxLength={120} placeholder={d.letters.titlePlaceholder} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={d.letters.bodyLabel} htmlFor="l-body"><textarea id="l-body" className="field hand min-h-40 resize-y text-[1.2rem]" rows={7} maxLength={8000} placeholder={d.letters.bodyPlaceholder} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div className="space-y-2"><p className="text-sm font-medium text-sand">{d.letters.voiceLetter}</p><VoiceCapture value={voice} onChange={setVoice} label={d.voice.record} maxSeconds={600} /></div>
        <Field label={d.letters.unlock} htmlFor="l-when" help={fmt(d.letters.unlockHelp, { name: partner })}>
          <Segmented size="sm" label={d.letters.unlock} value={preset} onChange={setPreset}
            options={(["month", "sixMonths", "year", "custom"] as Preset[]).map((p) => ({ value: p, label: d.letters.presets[p] }))} />
        </Field>
        {preset === "custom" ? (
          <div className="flex flex-wrap gap-3">
            <input type="date" aria-label={d.plan.dateLabel} className="field max-w-48" value={customDate} min={dateInZone(now, tz)} onChange={(e) => setCustomDate(e.target.value)} />
            <input type="time" aria-label={d.plan.startLabel} className="field max-w-32" value={customTime} onChange={(e) => setCustomTime(e.target.value)} />
          </div>
        ) : null}
        <UploadProgress progress={clip.progress} waiting={clip.waiting} failed={clip.failed} />
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </div>
    </Sheet>
  );
}

function LetterCard({ l, now }: { l: Letter; now: number }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const partner = usePartnerName();
  const qc = useQueryClient();
  const celebrate = useCelebrate();
  const tz = app.me.timezone;
  const mine = l.author_id === app.userId;
  const unlocked = Date.parse(l.unlock_at) <= now;
  const [reading, setReading] = useState(false);
  const readable = mine || unlocked;
  const show = mine ? reading : reading || !!l.opened_at;
  return (
    <article id={l.id} className={cx("scrap rounded-[var(--radius-lg)] border p-4", unlocked && !mine && !l.opened_at ? "border-lavender/60" : "border-line", "bg-[color-mix(in_oklab,var(--color-panel)_95%,var(--color-moon))]")} data-testid="letter">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sand">{mine ? d.letters.fromYou : fmt(d.letters.fromThem, { name: partner })} · {l.recipient === "both" ? d.letters.toBoth : (mine ? partner : d.common.you)}</p>
        {unlocked ? <Badge tone={l.opened_at || mine ? "muted" : "lavender"}>{l.opened_at || mine ? d.letters.opened : d.letters.readyToOpen}</Badge>
          : <Badge tone="muted"><IconLock size={11} />&nbsp;{fmt(d.letters.sealed, { date: formatDateTime(l.unlock_at, tz, locale) })}</Badge>}
      </div>
      <h3 className="display mt-2 text-[1.45rem] leading-tight text-cream">{l.title}</h3>
      {show && readable ? (
        <div className="fade mt-3 space-y-3">
          {l.body ? <p dir="auto" className="hand whitespace-pre-wrap text-[1.25rem] leading-snug text-cream">{l.body}</p> : null}
          {l.voice ? <VoicePlayer path={l.voice.storage_path} durationMs={l.voice.duration_ms} peaks={l.voice.peaks} /> : null}
        </div>
      ) : null}
      <div className="mt-3 flex gap-2">
        {readable && !show ? (
          <Button size="sm" onClick={async () => {
            setReading(true);
            if (!mine && !l.opened_at) {
              await supabaseBrowser().rpc("open_letter", { p_letter_id: l.id });
              celebrate(d.letters.readyToOpen);
              void qc.invalidateQueries({ queryKey: ["letters"] });
            }
          }}>{d.letters.open}</Button>
        ) : null}
        {mine && !unlocked ? (
          <Button size="sm" variant="quiet" onClick={async () => {
            if (!confirm(d.common.confirmDelete)) return;
            await supabaseBrowser().from("letters").delete().eq("id", l.id);
            void qc.invalidateQueries({ queryKey: ["letters"] });
          }}>{d.letters.withdraw}</Button>
        ) : null}
      </div>
    </article>
  );
}

export function LettersPage() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const partner = usePartnerName();
  const q = useLetters();
  const [writing, setWriting] = useState(false);
  const now = useNow(30_000);
  const tz = app.me.timezone;
  const letters = q.data?.letters ?? [];
  const forMe = letters.filter((l) => l.author_id !== app.userId || l.recipient === "both").filter((l) => Date.parse(l.unlock_at) <= now);
  const fromMe = letters.filter((l) => l.author_id === app.userId);

  return (
    <div className="relative">
      <StarField seed={44} count={8} zone="corner" />
      <BackLink href="/world">{d.world.nav}</BackLink>
      <PageHeader title={<>{d.letters.title.split(" ").slice(0, -1).join(" ")} <em>{d.letters.title.split(" ").slice(-1)}</em></>} subtitle={d.letters.intro}
        action={app.partner ? <Button onClick={() => setWriting(true)} data-testid="write-letter">{d.letters.write}</Button> : null} />
      {q.isLoading ? <Skeleton lines={4} /> : q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : (
        <div className="space-y-12">
          {q.data!.sealed.length ? (
            <Section title={d.letters.waiting}>
              <ul className="grid gap-3 sm:grid-cols-2">
                {q.data!.sealed.map((s) => (
                  <li key={s.id} className="relative flex items-center gap-4 overflow-hidden rounded-[var(--radius-lg)] border border-lavender/30 bg-panel/60 p-4" data-testid="sealed-letter">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle,var(--color-lilac),var(--color-lavender))] text-ink"><TinyHeart size={18} filled /></span>
                    <div>
                      <p className="font-semibold text-cream">{fmt(d.letters.fromThem, { name: partner })}</p>
                      <p className="text-sm text-muted">{fmt(d.letters.opensIn, { date: formatDateTime(s.unlock_at, tz, locale) })}</p>
                    </div>
                    <Sparkle size={9} hue="sky" twinkle className="absolute end-3 top-3" />
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {forMe.filter((l) => l.author_id !== app.userId).length ? (
            <Section title={d.letters.readyToOpen}>
              <div className="grid gap-4">{forMe.filter((l) => l.author_id !== app.userId).map((l) => <LetterCard key={l.id} l={l} now={now} />)}</div>
            </Section>
          ) : null}
          <Section title={d.letters.fromYou}>
            {fromMe.length ? <div className="grid gap-4">{fromMe.map((l) => <LetterCard key={l.id} l={l} now={now} />)}</div>
              : <EmptyState body={d.letters.noLetters} tone="rose" />}
          </Section>
        </div>
      )}
      <WriteLetter open={writing} onClose={() => setWriting(false)} />
    </div>
  );
}
