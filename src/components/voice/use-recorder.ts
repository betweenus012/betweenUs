"use client";
// One recorder for every place a voice can be used: tap to record, pause and resume,
// a live waveform while speaking, and a preview before anything is sent.
import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "requesting" | "recording" | "paused" | "ready" | "denied" | "no_mic" | "unsupported" | "error";

export interface RecordedVoice {
  blob: Blob;
  durationMs: number;
  peaks: number[];
  url: string;
}

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
export const MIN_MS = 800;

/** Reduces level samples (0–1) to `count` bars, 0–100. */
export function toPeaks(samples: number[], count = 64): number[] {
  if (!samples.length) return [];
  const out: number[] = [];
  const size = samples.length / count;
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * size);
    const to = Math.max(from + 1, Math.floor((i + 1) * size));
    let max = 0;
    for (let j = from; j < to && j < samples.length; j++) max = Math.max(max, samples[j]);
    out.push(Math.round(Math.min(1, max) * 100));
  }
  // Normalise so quiet voices still draw a visible shape.
  const top = Math.max(...out, 1);
  return out.map((v) => Math.max(4, Math.round((v / top) * 100)));
}

export function useVoiceRecorder({ maxSeconds = 300 }: { maxSeconds?: number } = {}) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [result, setResult] = useState<RecordedVoice | null>(null);

  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const samples = useRef<number[]>([]);
  const chunks = useRef<Blob[]>([]);
  const acc = useRef(0); // ms recorded before the current run
  const runStart = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const discard = useRef(false);

  const cleanupStream = useCallback(() => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => {});
    ctx.current = null;
    analyser.current = null;
  }, []);

  useEffect(() => () => {
    discard.current = true;
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
    cleanupStream();
  }, [cleanupStream]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const now = () => acc.current + (rec.current?.state === "recording" ? Date.now() - runStart.current : 0);

  const stop = useCallback(() => {
    const r = rec.current;
    if (!r || r.state === "inactive") return;
    acc.current = now();
    r.stop();
  }, []);

  const start = useCallback(async () => {
    if (typeof window === "undefined" || typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      setState("unsupported");
      return;
    }
    setResult(null);
    setState("requesting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(s, mimeType ? { mimeType } : undefined);
      chunks.current = [];
      samples.current = [];
      acc.current = 0;
      discard.current = false;
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        const durationMs = Math.round(acc.current);
        const type = (r.mimeType || "audio/webm").split(";")[0];
        cleanupStream();
        if (discard.current || durationMs < MIN_MS) {
          setState("idle");
          setLevels([]);
          return;
        }
        const blob = new Blob(chunks.current, { type });
        setResult({ blob, durationMs, peaks: toPeaks(samples.current), url: URL.createObjectURL(blob) });
        setState("ready");
      };
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const c = new AC();
        const a = c.createAnalyser();
        a.fftSize = 512;
        c.createMediaStreamSource(s).connect(a);
        ctx.current = c;
        analyser.current = a;
      } catch {
        // The waveform is a nicety: recording works without it.
      }
      rec.current = r;
      r.start(250);
      runStart.current = Date.now();
      setElapsed(0);
      setLevels([]);
      setState("recording");
      const buf = new Uint8Array(512);
      tick.current = setInterval(() => {
        const ms = now();
        setElapsed(ms);
        if (rec.current?.state === "recording" && analyser.current) {
          analyser.current.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
          const level = Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
          samples.current.push(level);
          setLevels((l) => [...l.slice(-47), level]);
        } else if (rec.current?.state === "recording") {
          samples.current.push(0.3);
        }
        if (ms >= maxSeconds * 1000) stop();
      }, 100);
    } catch (err) {
      cleanupStream();
      const name = (err as DOMException)?.name;
      setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" || name === "OverconstrainedError" ? "no_mic" : "error");
    }
  }, [cleanupStream, maxSeconds, stop]);

  const pause = useCallback(() => {
    const r = rec.current;
    if (r?.state !== "recording" || typeof r.pause !== "function") return;
    acc.current = now();
    r.pause();
    setState("paused");
  }, []);

  const resume = useCallback(() => {
    const r = rec.current;
    if (r?.state !== "paused") return;
    runStart.current = Date.now();
    r.resume();
    setState("recording");
  }, []);

  /** Stops and throws the recording away (nothing is kept or uploaded). */
  const cancel = useCallback(() => {
    discard.current = true;
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
    else cleanupStream();
    setResult(null);
    setElapsed(0);
    setLevels([]);
    setState("idle");
  }, [cleanupStream]);

  const reset = cancel;

  return { state, elapsed, levels, result, start, pause, resume, stop, cancel, reset, canPause: typeof MediaRecorder !== "undefined" && "pause" in MediaRecorder.prototype };
}

export function fmtClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
