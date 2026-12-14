"use client";
import { useEffect, useRef, useState } from "react";
import { useSignedUrl, type Bucket } from "@/lib/media";
import { useI18n } from "@/lib/i18n/provider";
import { cx, IconButton, Sheet } from "./ui";
import { IconMic, IconPause, IconPlay, IconTrash, IconSend } from "./icons";

export function PrivateImage({ path, alt, className, onOpen }: { path: string; alt: string; className?: string; onOpen?: (url: string) => void }) {
  const { data: url, isError } = useSignedUrl("images", path);
  if (isError) return <div className={cx("grid place-items-center bg-panel text-xs text-muted", className)}>—</div>;
  if (!url) return <div className={cx("skeleton", className)} />;
  const img = (
    // Signed, short-lived URLs from private storage; next/image would cache them publicly.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} loading="lazy" className={cx("object-cover", className)} />
  );
  return onOpen ? (
    <button type="button" onClick={() => onOpen(url)} className="block overflow-hidden rounded-md" aria-label={alt}>{img}</button>
  ) : img;
}

export function Lightbox({ url, onClose, alt }: { url: string | null; onClose: () => void; alt: string }) {
  return (
    <Sheet open={!!url} onClose={onClose} title={alt}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt={alt} className="mx-auto max-h-[70dvh] w-auto rounded-md" /> : null}
    </Sheet>
  );
}

function fmtSecs(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

export function VoicePlayer({ path, durationMs, bucket = "voice" }: { path: string; durationMs?: number | null; bucket?: Bucket }) {
  const { d } = useI18n();
  const { data: url } = useSignedUrl(bucket, path);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const total = (durationMs ?? 0) / 1000;
  return (
    <div className="flex min-w-48 items-center gap-3">
      <button type="button" disabled={!url} aria-label={playing ? "Pause" : d.messages.voice}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-cream text-ink disabled:opacity-40"
        onClick={() => { const a = audio.current; if (!a) return; if (a.paused) void a.play(); else a.pause(); }}>
        {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
      </button>
      <div className="h-px flex-1 bg-line">
        <div className="h-px bg-lilac transition-[width]" style={{ width: total ? `${Math.min(100, (pos / total) * 100)}%` : "0%" }} />
      </div>
      <span className="tabular-nums text-xs text-muted">{fmtSecs(playing || pos ? pos : total)}</span>
      {url ? (
        <audio ref={audio} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setPos(0); }} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} />
      ) : null}
    </div>
  );
}

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function useRecorder(maxSeconds = 300) {
  const [state, setState] = useState<"idle" | "recording" | "ready" | "denied" | "unsupported">("idle");
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  async function start() {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return setState("unsupported");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setBlob(new Blob(chunks, { type: (r.mimeType || "audio/webm").split(";")[0] }));
        setState("ready");
      };
      rec.current = r;
      started.current = Date.now();
      setSeconds(0);
      r.start(250);
      setState("recording");
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - started.current) / 1000);
        setSeconds(s);
        if (s >= maxSeconds) stop();
      }, 250);
    } catch {
      setState("denied");
    }
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    setSeconds(Math.max(1, Math.round((Date.now() - started.current) / 1000)));
    if (rec.current?.state === "recording") rec.current.stop();
  }

  function reset() {
    setBlob(null);
    setSeconds(0);
    setState("idle");
  }

  return { state, seconds, blob, durationMs: seconds * 1000, start, stop, reset };
}

/** Compact recorder used in composers. Calls onSend(blob, durationMs). */
export function VoiceRecorder({ onSend, disabled }: { onSend: (blob: Blob, ms: number) => Promise<void> | void; disabled?: boolean }) {
  const { d, fmt } = useI18n();
  const r = useRecorder();
  const [sending, setSending] = useState(false);
  if (r.state === "recording") {
    return (
      <div className="flex flex-1 items-center gap-3">
        <span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden />
        <span className="flex-1 text-sm text-muted" role="status">{fmt(d.messages.recording, { s: r.seconds })}</span>
        <IconButton label={d.messages.stop} onClick={r.stop} className="text-cream"><IconPause /></IconButton>
      </div>
    );
  }
  if (r.state === "ready" && r.blob) {
    return (
      <div className="flex flex-1 items-center gap-2">
        <span className="flex-1 text-sm text-muted">{d.messages.voice} · {fmtSecs(r.seconds)}</span>
        <IconButton label={d.messages.discard} onClick={r.reset}><IconTrash /></IconButton>
        <IconButton label={d.messages.sendVoice} disabled={sending} className="text-cream"
          onClick={async () => { setSending(true); try { await onSend(r.blob!, r.durationMs); r.reset(); } finally { setSending(false); } }}>
          <IconSend />
        </IconButton>
      </div>
    );
  }
  return (
    <>
      <IconButton label={d.messages.record} disabled={disabled} onClick={r.start}><IconMic /></IconButton>
      {r.state === "denied" || r.state === "unsupported" ? <span role="alert" className="sr-only">{d.messages.micDenied}</span> : null}
    </>
  );
}

export function useRecorderStateMessage(state: string) {
  const { d } = useI18n();
  return state === "denied" || state === "unsupported" ? d.messages.micDenied : null;
}
