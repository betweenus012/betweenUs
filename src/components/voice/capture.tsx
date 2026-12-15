"use client";
// Voice capture UI used everywhere: record → (pause/resume) → preview → use it.
// Uploading is separate (useClipUpload) so the recording survives a failed upload.
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "@/components/app/context";
import { MediaError } from "@/lib/media";
import { Button, cx, IconButton } from "@/components/ui";
import { IconMic, IconPause, IconPlay, IconSend, IconTrash, IconCheck, IconX } from "@/components/icons";
import { Sparkle } from "@/components/celestial";
import { fmtClock, useVoiceRecorder, type RecordedVoice, type RecorderState } from "./use-recorder";
import { LocalPreview, Waveform } from "./player";
import { mediaPath, saveVoiceClip, UploadError, type SavedClip } from "./upload";

export function recorderProblem(state: RecorderState, d: ReturnType<typeof useI18n>["d"]) {
  if (state === "denied") return d.voice.denied;
  if (state === "no_mic") return d.voice.noMic;
  if (state === "unsupported") return d.voice.unsupported;
  if (state === "error") return d.voice.error;
  return null;
}

function LiveBars({ levels }: { levels: number[] }) {
  const bars = [...Array(Math.max(0, 48 - levels.length)).fill(0.04), ...levels].map((l) => Math.round(Math.max(0.06, l) * 100));
  return <Waveform peaks={bars} progress={1} bars={48} live className="min-w-0 flex-1 overflow-hidden" />;
}

/**
 * A full recorder for forms. `value` is the finished recording (or null);
 * the parent decides when to upload it.
 */
export function VoiceCapture({ value, onChange, label, maxSeconds = 300, compact }: {
  value: RecordedVoice | null; onChange: (v: RecordedVoice | null) => void; label?: string; maxSeconds?: number; compact?: boolean;
}) {
  const { d } = useI18n();
  const r = useVoiceRecorder({ maxSeconds });
  const lastResult = useRef<RecordedVoice | null>(null);
  useEffect(() => {
    if (r.result && r.result !== lastResult.current) { lastResult.current = r.result; onChange(r.result); }
  }, [r.result, onChange]);
  const problem = recorderProblem(r.state, d);

  if (value) {
    return (
      <div className="flex w-full min-w-0 max-w-full items-center gap-2 rounded-[var(--radius-lg)] border border-lavender/30 bg-ink-2/70 p-2 ps-3" data-testid="voice-preview">
        <LocalPreview url={value.url} durationMs={value.durationMs} peaks={value.peaks} />
        <IconButton label={d.voice.delete} onClick={() => { onChange(null); r.reset(); }}><IconTrash size={18} /></IconButton>
      </div>
    );
  }
  if (r.state === "recording" || r.state === "paused" || r.state === "requesting") {
    return (
      <div className="w-full min-w-0 max-w-full rounded-[var(--radius-lg)] border border-lavender/40 bg-ink-2/80 p-2 ps-3" data-testid="voice-recording">
        <div className="flex items-center gap-2">
          <span className={cx("size-2 shrink-0 rounded-full", r.state === "recording" ? "animate-pulse bg-rose" : "bg-muted")} aria-hidden />
          <span role="status" aria-live="polite" className="w-12 shrink-0 text-sm tabular-nums text-cream">
            <span className="sr-only">{r.state === "paused" ? d.voice.paused : d.voice.recording} </span>{fmtClock(r.elapsed)}
          </span>
          <LiveBars levels={r.state === "paused" ? r.levels.map((l) => l * 0.4) : r.levels} />
          <IconButton label={d.voice.cancel} onClick={r.cancel}><IconX size={18} /></IconButton>
          {r.canPause ? (
            r.state === "paused"
              ? <IconButton label={d.voice.resume} onClick={r.resume}><IconMic size={18} /></IconButton>
              : <IconButton label={d.voice.pause} onClick={r.pause} disabled={r.state === "requesting"}><IconPause size={18} /></IconButton>
          ) : null}
          <IconButton label={d.voice.stop} onClick={r.stop} disabled={r.state === "requesting"} className="bg-lavender text-ink hover:bg-lilac hover:text-ink"><IconCheck size={18} /></IconButton>
        </div>
      </div>
    );
  }
  return (
    <div>
      <button type="button" onClick={() => void r.start()} data-testid="voice-start"
        className={cx("group inline-flex items-center gap-2.5 rounded-full border border-line text-sm text-lilac transition-colors hover:border-lavender/60 hover:text-cream",
          compact ? "px-3 py-1.5" : "px-4 py-2")}>
        <span className="relative grid size-7 place-items-center rounded-full bg-[linear-gradient(135deg,var(--color-lilac),var(--color-sky))] text-ink">
          <IconMic size={15} />
          <Sparkle size={7} hue="sky" className="twinkle absolute -end-1 -top-1" />
        </span>
        {label ?? d.voice.record}
      </button>
      {problem ? <p role="alert" className="mt-2 text-sm text-warn">{problem}</p> : null}
    </div>
  );
}

/** Uploads a recording as a voice clip with progress, retrying and waiting for the connection. */
export function useClipUpload(area: string) {
  const app = useApp();
  const [progress, setProgress] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);
  // Retrying the same recording reuses its path (and its saved clip), so nothing is stored twice.
  const last = useRef<{ blob: Blob; path: string; clip?: SavedClip } | null>(null);
  const upload = useCallback(async (voice: RecordedVoice): Promise<SavedClip> => {
    if (last.current?.blob !== voice.blob) last.current = { blob: voice.blob, path: mediaPath(app.spaceId, app.userId, area, voice.blob) };
    const entry = last.current;
    if (entry.clip) return entry.clip;
    setFailed(false);
    setProgress(0);
    try {
      const clip = await saveVoiceClip(app.spaceId, app.userId, area, voice, { onProgress: setProgress, onWaiting: setWaiting, path: entry.path });
      entry.clip = clip;
      setProgress(null);
      return clip;
    } catch (err) {
      setProgress(null);
      setWaiting(false);
      setFailed(true);
      throw err;
    }
  }, [app.spaceId, app.userId, area]);
  return { upload, progress, waiting, failed, reset: () => { setFailed(false); setProgress(null); } };
}

export function UploadProgress({ progress, waiting, failed, onRetry }: { progress: number | null; waiting?: boolean; failed?: boolean; onRetry?: () => void }) {
  const { d, fmt } = useI18n();
  if (failed) {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 text-sm text-warn">
        <span>{d.voice.uploadFailed}</span>
        {onRetry ? <Button size="sm" variant="secondary" onClick={onRetry}>{d.voice.retry}</Button> : null}
      </div>
    );
  }
  if (progress === null && !waiting) return null;
  const pct = Math.round((progress ?? 0) * 100);
  return (
    <div role="status" aria-live="polite" className="space-y-1.5">
      <div className="h-1 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-lavender),var(--color-sky))] transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-muted">{waiting ? d.voice.waitingOnline : fmt(d.voice.uploading, { p: pct })}</p>
    </div>
  );
}

export function uploadErrorMessage(err: unknown, d: ReturnType<typeof useI18n>["d"]) {
  if (err instanceof MediaError) return err.reason === "too_large" ? d.messages.tooLarge : d.messages.unsupported;
  if (err instanceof UploadError && err.kind === "offline") return d.voice.waitingOnline;
  return d.voice.uploadFailed;
}

/**
 * Chat composer variant: one tap starts recording; tap ✓ to preview, then send.
 * `onSend` receives the finished recording; sending (and retry) is up to the chat.
 */
export function ChatVoiceButton({ onSend, disabled, onActiveChange }: {
  onSend: (v: RecordedVoice) => void; disabled?: boolean; onActiveChange?: (active: boolean) => void;
}) {
  const { d } = useI18n();
  const r = useVoiceRecorder();
  const problem = recorderProblem(r.state, d);
  const active = r.state === "recording" || r.state === "paused" || r.state === "requesting" || r.state === "ready";
  useEffect(() => { onActiveChange?.(active); }, [active, onActiveChange]);

  if (r.state === "ready" && r.result) {
    const res = r.result;
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1 ps-1" data-testid="voice-preview">
        <LocalPreview url={res.url} durationMs={res.durationMs} peaks={res.peaks} />
        <IconButton label={d.voice.delete} onClick={r.reset}><IconTrash size={18} /></IconButton>
        <IconButton label={d.messages.sendVoice} className="bg-lavender text-ink hover:bg-lilac hover:text-ink"
          onClick={() => { onSend({ ...res, url: res.url }); r.reset(); }}><IconSend /></IconButton>
      </div>
    );
  }
  if (r.state === "recording" || r.state === "paused" || r.state === "requesting") {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1 ps-2" data-testid="voice-recording">
        <span className={cx("size-2 shrink-0 rounded-full", r.state === "recording" ? "animate-pulse bg-rose" : "bg-muted")} aria-hidden />
        <span role="status" className="w-11 shrink-0 text-sm tabular-nums">
          <span className="sr-only">{r.state === "paused" ? d.voice.paused : d.voice.recording} </span>{fmtClock(r.elapsed)}
        </span>
        <LiveBars levels={r.state === "paused" ? r.levels.map((l) => l * 0.4) : r.levels} />
        <IconButton label={d.voice.cancel} onClick={r.cancel}><IconX size={18} /></IconButton>
        {r.canPause ? (r.state === "paused"
          ? <IconButton label={d.voice.resume} onClick={r.resume}><IconPlay size={16} /></IconButton>
          : <IconButton label={d.voice.pause} onClick={r.pause}><IconPause size={16} /></IconButton>) : null}
        <IconButton label={d.voice.stop} onClick={r.stop} className="bg-lavender text-ink hover:bg-lilac hover:text-ink"><IconCheck size={18} /></IconButton>
      </div>
    );
  }
  return (
    <>
      <IconButton label={d.messages.record} disabled={disabled} onClick={() => void r.start()} data-testid="voice-start"><IconMic /></IconButton>
      {problem ? <span role="alert" className="sr-only">{problem}</span> : null}
      {problem ? <ProblemToast message={problem} /> : null}
    </>
  );
}

function ProblemToast({ message }: { message: string }) {
  const [shown, setShown] = useState(true);
  useEffect(() => { const t = setTimeout(() => setShown(false), 6000); return () => clearTimeout(t); }, [message]);
  if (!shown) return null;
  return (
    <div className="pop absolute inset-x-3 bottom-full mb-2 rounded-[var(--radius-lg)] border border-warn/40 bg-panel px-4 py-2.5 text-sm text-warn shadow-lg" aria-hidden>
      {message}
    </div>
  );
}
