"use client";
// Audio bubble: a lavender/sky waveform that fills as it plays, tap or drag to seek,
// and a speed toggle (1×, 1.5×, 2×). Audio comes from a short-lived signed URL.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSignedUrl } from "@/lib/media";
import { useI18n } from "@/lib/i18n/provider";
import { cx } from "@/components/ui";
import { IconPause, IconPlay, IconRefresh } from "@/components/icons";
import { fmtClock } from "./use-recorder";

const SPEEDS = [1, 1.5, 2] as const;

/** A gentle stand-in shape for older voice notes that have no stored waveform. */
function placeholderPeaks(seed: string, n = 48) {
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return Array.from({ length: n }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0;
    const env = Math.sin((i / n) * Math.PI) * 0.6 + 0.4;
    return Math.round((25 + (h % 70)) * env);
  });
}

export function Waveform({ peaks, progress = 0, bars = 48, className, live }: { peaks: number[]; progress?: number; bars?: number; className?: string; live?: boolean }) {
  const shaped = useMemo(() => {
    if (!peaks.length) return [];
    if (peaks.length === bars || live) return peaks;
    return Array.from({ length: bars }, (_, i) => peaks[Math.floor((i / bars) * peaks.length)] ?? 0);
  }, [peaks, bars, live]);
  return (
    <div aria-hidden className={cx("flex h-8 min-w-0 items-center gap-[2px]", className)}>
      {shaped.map((v, i) => {
        const played = (i + 0.5) / shaped.length <= progress;
        return (
          <span key={i}
            className={cx("min-w-px max-w-[3px] flex-1 rounded-full transition-colors duration-150", live && "wave-live",
              played ? "bg-[linear-gradient(180deg,var(--color-sky),var(--color-lavender))]" : "bg-lilac/35")}
            style={{ height: `${Math.max(10, Math.min(100, v))}%` }} />
        );
      })}
    </div>
  );
}

export function VoicePlayer({ path, durationMs, peaks, bucket = "voice", tone = "panel", className }: {
  path: string; durationMs?: number | null; peaks?: number[] | null; bucket?: "voice"; tone?: "panel" | "mine" | "plain"; className?: string;
}) {
  const { d, fmt } = useI18n();
  const { data: url, isError, refetch, isFetching } = useSignedUrl(bucket, path);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [total, setTotal] = useState((durationMs ?? 0) / 1000);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [failed, setFailed] = useState(false);
  const shape = useMemo(() => (peaks?.length ? peaks : placeholderPeaks(path)), [peaks, path]);

  useEffect(() => { if (audio.current) audio.current.playbackRate = speed; }, [speed, url]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => setFailed(true));
    else a.pause();
  };
  const seekTo = (fraction: number) => {
    const a = audio.current;
    if (!a || !total) return;
    a.currentTime = Math.max(0, Math.min(total, fraction * total));
    setPos(a.currentTime);
  };

  if (isError || failed) {
    return (
      <div className={cx("flex items-center gap-2 text-sm text-muted", className)}>
        <span>{d.voice.loadFailed}</span>
        <button type="button" className="inline-flex items-center gap-1 text-lilac" onClick={() => { setFailed(false); void refetch(); }}>
          <IconRefresh size={14} />{d.voice.retry}
        </button>
      </div>
    );
  }

  const progress = total ? pos / total : 0;
  return (
    <div className={cx("flex min-w-52 items-center gap-2.5", className)} data-testid="voice-player">
      <button type="button" disabled={!url || isFetching} onClick={toggle} aria-label={playing ? d.voice.pausePlayback : d.voice.play}
        className={cx("grid size-10 shrink-0 place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-40",
          tone === "mine" ? "bg-ink text-lilac" : "bg-[linear-gradient(135deg,var(--color-lilac),var(--color-sky))] text-ink")}>
        {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
      </button>
      <div className="min-w-0 flex-1">
        <div role="slider" tabIndex={0} aria-label={d.voice.seek} aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(pos)}
          aria-valuetext={fmtClock(pos * 1000)}
          className="cursor-pointer touch-none rounded-sm focus-visible:outline-2 focus-visible:outline-lilac"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
            const x = (e.clientX - r.left) / r.width;
            seekTo(rtl ? 1 - x : x);
          }}
          onKeyDown={(e) => {
            const step = 5 / Math.max(1, total);
            if (e.key === "ArrowRight") seekTo(progress + (document.dir === "rtl" ? -step : step));
            if (e.key === "ArrowLeft") seekTo(progress - (document.dir === "rtl" ? -step : step));
            if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); }
          }}>
          <Waveform peaks={shape} progress={progress} />
        </div>
        <div className={cx("mt-0.5 flex items-center justify-between text-[11px] tabular-nums", tone === "mine" ? "text-lilac" : "text-muted")}>
          <span>{fmtClock((playing || pos ? pos : total) * 1000)}</span>
        </div>
      </div>
      <button type="button" onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])}
        aria-label={fmt(d.voice.speed, { x: `${speed}×` })}
        className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold tabular-nums text-lilac hover:border-lavender/60">
        {speed}×
      </button>
      {url ? (
        <audio ref={audio} src={url} preload="metadata"
          onLoadedMetadata={(e) => { const t = e.currentTarget.duration; if (Number.isFinite(t) && t > 0) setTotal(t); }}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setPos(0); }}
          onError={() => setFailed(true)}
          onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} />
      ) : null}
    </div>
  );
}

/** Plays a clip that has not been uploaded yet (local preview). */
export function LocalPreview({ url, durationMs, peaks }: { url: string; durationMs: number; peaks: number[] }) {
  const { d } = useI18n();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const total = durationMs / 1000;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <button type="button" aria-label={playing ? d.voice.pausePlayback : d.voice.preview}
        onClick={() => { const a = audio.current; if (!a) return; if (a.paused) void a.play(); else a.pause(); }}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,var(--color-lilac),var(--color-sky))] text-ink">
        {playing ? <IconPause size={15} /> : <IconPlay size={15} />}
      </button>
      <Waveform peaks={peaks} progress={total ? pos / total : 0} className="min-w-0 flex-1 overflow-hidden" bars={40} />
      <span className="shrink-0 text-xs tabular-nums text-muted">{fmtClock((playing || pos ? pos : total) * 1000)}</span>
      <audio ref={audio} src={url} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setPos(0); }} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} />
    </div>
  );
}
