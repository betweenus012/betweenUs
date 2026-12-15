"use client";
import { Sparkle } from "@/components/celestial";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { formatDateTime, formatRelative } from "@/lib/time";
import { derived } from "@/lib/db";
import { MediaError, prepareImage, removeMedia, uploadMedia } from "@/lib/media";
import { Badge, Button, cx, Field, IconButton, Segmented, Sheet } from "@/components/ui";
import { MemberAvatar } from "@/components/avatar";
import { IconBookmark, IconBookmarkFill, IconChat, IconImage, IconTrash, IconX } from "@/components/icons";
import { Lightbox, PrivateImage } from "@/components/media";
import { VoicePlayer } from "@/components/voice/player";
import { UploadProgress, VoiceCapture } from "@/components/voice/capture";
import { mediaPath, uploadWithProgress, UploadError } from "@/components/voice/upload";
import type { RecordedVoice } from "@/components/voice/use-recorder";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { REACTIONS } from "@/components/messages/chat";
import { useNow } from "@/lib/use-now";

export type UpdateKind = "text" | "photo" | "voice" | "mood" | "highlight";
export const MOODS = ["joyful", "calm", "grateful", "proud", "excited", "tired", "stressed", "sad", "anxious", "meh"] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_EMOJI: Record<Mood, string> = {
  joyful: "☀️", calm: "🌿", grateful: "🤍", proud: "✨", excited: "🎈", tired: "🌙", stressed: "🌀", sad: "🌧️", anxious: "🫧", meh: "〰️",
};

export interface UpdateRow {
  id: string;
  author_id: string | null;
  kind: UpdateKind;
  body: string | null;
  mood: Mood | null;
  created_at: string;
  updated_at: string;
  attachments: { id: string; kind: "image" | "audio"; storage_path: string; duration_ms: number | null; position: number; waveform: number[] | null }[];
  reactions: { emoji: string; user_id: string }[];
  comments: { count: number }[];
}

export const UPDATE_SELECT =
  "id, author_id, kind, body, mood, created_at, updated_at, attachments:update_attachments(id, kind, storage_path, duration_ms, position, waveform), reactions:update_reactions(emoji, user_id), comments:update_comments(count)";

export function useSavedUpdateIds() {
  const { userId } = useApp();
  return useQuery({
    queryKey: ["updates", "saved-ids"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("saved_updates").select("update_id").eq("user_id", userId);
      if (error) throw error;
      return new Set(data.map((r) => r.update_id));
    },
  });
}

export function UpdateCard({ u, saved, detail }: { u: UpdateRow; saved: boolean; detail?: boolean }) {
  const now = useNow();
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const nameOf = useNameOf();
  const [light, setLight] = useState<string | null>(null);
  const mine = u.author_id === app.userId;
  const images = u.attachments.filter((a) => a.kind === "image").sort((a, b) => a.position - b.position);
  const audio = u.attachments.find((a) => a.kind === "audio");
  const counts = useMemo(() => {
    const m = new Map<string, { n: number; mine: boolean }>();
    for (const r of u.reactions) {
      const e = m.get(r.emoji) ?? { n: 0, mine: false };
      m.set(r.emoji, { n: e.n + 1, mine: e.mine || r.user_id === app.userId });
    }
    return m;
  }, [u.reactions, app.userId]);

  const react = useMutation({
    mutationFn: async (emoji: string) => {
      const sb = supabaseBrowser();
      const { error } = counts.get(emoji)?.mine
        ? await sb.from("update_reactions").delete().match({ update_id: u.id, user_id: app.userId, emoji })
        : await sb.from("update_reactions").insert(derived("update_reactions", { update_id: u.id, user_id: app.userId, emoji }));
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["updates"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const toggleSave = useMutation({
    mutationFn: async () => {
      const sb = supabaseBrowser();
      const { error } = saved
        ? await sb.from("saved_updates").delete().match({ user_id: app.userId, update_id: u.id })
        : await sb.from("saved_updates").insert({ user_id: app.userId, update_id: u.id });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["updates"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const sb = supabaseBrowser();
      const { error } = await sb.from("life_updates").delete().eq("id", u.id);
      if (error) throw error;
      await Promise.all(u.attachments.map((a) => removeMedia(a.kind === "image" ? "images" : "voice", a.storage_path)));
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["updates"] }); if (detail) history.back(); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  const commentCount = u.comments[0]?.count ?? 0;
  const highlight = u.kind === "highlight";

  return (
    <article className={cx("fade", detail ? "py-8" : "card my-4 px-5 py-6 md:px-6", highlight && "relative", highlight && !detail && "tint-sun")} aria-labelledby={`u-${u.id}`}>
      <header className="mb-4 flex items-center gap-3">
        <MemberAvatar id={u.author_id} size={36} />
        <div className="min-w-0 flex-1">
          <p id={`u-${u.id}`} className="font-semibold">{nameOf(u.author_id, d.common.you)}</p>
          <p className="text-xs text-muted">
            <time dateTime={u.created_at} title={formatDateTime(u.created_at, app.me.timezone, locale)}>
              {formatRelative(u.created_at, now, locale)}
            </time>
            {u.updated_at !== u.created_at && Date.parse(u.updated_at) - Date.parse(u.created_at) > 60_000 ? ` · ${d.updates.edited}` : ""}
          </p>
        </div>
        {highlight ? <Badge><Sparkle size={9} hue="sky" twinkle className="me-1" />{d.updates.kinds.highlight}</Badge> : null}
      </header>

      {u.mood ? (
        <p className="display mb-3 text-[2rem]"><span aria-hidden className="me-2">{MOOD_EMOJI[u.mood]}</span><em>{d.updates.moods[u.mood]}</em></p>
      ) : null}
      {u.body ? (
        <p dir="auto" className={cx("whitespace-pre-wrap break-words", highlight ? "display border-s-2 border-lavender ps-5 text-[1.85rem] leading-[1.2]" : "serif text-[1.2rem] leading-relaxed text-cream")}>
          {detail || u.body.length < 600 ? u.body : <>{u.body.slice(0, 560)}… <Link className="link-quiet" href={`/updates/${u.id}`}>{d.updates.open}</Link></>}
        </p>
      ) : null}
      {images.length ? (
        <div className={cx("mt-4 grid gap-1.5 overflow-hidden rounded-[var(--radius-lg)]", images.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
          {images.map((a) => (
            <PrivateImage key={a.id} path={a.storage_path} alt={d.messages.photo} onOpen={setLight}
              className={cx("w-full object-cover", images.length === 1 ? "max-h-[30rem]" : "aspect-square")} />
          ))}
        </div>
      ) : null}
      {audio ? <div className="mt-3"><VoicePlayer path={audio.storage_path} durationMs={audio.duration_ms} peaks={audio.waveform} /></div> : null}

      <footer className="mt-5 flex flex-wrap items-center gap-1.5">
        {REACTIONS.slice(0, 4).map((e) => {
          const c = counts.get(e);
          return (
            <button key={e} type="button" aria-pressed={!!c?.mine} aria-label={`${d.messages.react} ${e}`}
              onClick={() => react.mutate(e)}
              className={cx("rounded-full border px-2.5 py-1 text-sm transition-all duration-200", c?.mine ? "pop border-lavender/70 bg-lavender/15" : "border-line-soft opacity-75 hover:border-line hover:opacity-100")}>
              {e}{c ? <span className="ms-1 text-xs text-muted">{c.n}</span> : null}
            </button>
          );
        })}
        <span className="flex-1" />
        {detail ? null : (
          <Link href={`/updates/${u.id}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted hover:text-cream">
            <IconChat size={18} />{commentCount ? commentCount : <span className="sr-only">{d.updates.comments}</span>}
          </Link>
        )}
        <IconButton label={saved ? d.updates.unsave : d.updates.save} onClick={() => toggleSave.mutate()}>
          {saved ? <IconBookmarkFill size={18} /> : <IconBookmark size={18} />}
        </IconButton>
        {mine ? (
          <IconButton label={d.common.delete} className="hover:text-danger" onClick={() => { if (confirm(d.common.confirmDelete)) remove.mutate(); }}>
            <IconTrash size={18} />
          </IconButton>
        ) : null}
      </footer>
      <Lightbox url={light} onClose={() => setLight(null)} alt={d.messages.photo} />
    </article>
  );
}

export function UpdateComposer({ open, onClose, initialKind = "text" }: { open: boolean; onClose: () => void; initialKind?: UpdateKind }) {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [kind, setKind] = useState<UpdateKind>(initialKind);
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<Mood | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  // Keeps the same storage path across "post" retries so a voice note is never stored twice.
  const voicePath = useRef<{ blob: Blob; path: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // One object URL per picked photo, released when the selection changes or the sheet closes.
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const reset = () => { setBody(""); setMood(null); setFiles([]); setError(null); setVoice(null); voicePath.current = null; setProgress(null); setKind(initialKind); };
  const close = () => { if (!busy) { reset(); onClose(); } };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const text = body.trim();
    if ((kind === "text" || kind === "highlight") && !text) return setError(d.common.required);
    if (kind === "mood" && !mood) return setError(d.updates.moodLabel);
    if (kind === "photo" && !files.length) return setError(d.updates.addPhotos);
    if (kind === "voice" && !voice) return setError(d.voice.needRecording);
    setBusy(true);
    const sb = supabaseBrowser();
    const uploaded: { bucket: "images" | "voice"; path: string }[] = [];
    let updateId: string | null = null;
    try {
      if (kind === "photo") {
        for (const f of files) uploaded.push({ bucket: "images", path: await uploadMedia("images", app.spaceId, app.userId, "updates", await prepareImage(f)) });
      }
      if (voice && kind !== "mood") {
        if (voicePath.current?.blob !== voice.blob) voicePath.current = { blob: voice.blob, path: mediaPath(app.spaceId, app.userId, "updates", voice.blob) };
        const path = await uploadWithProgress("voice", app.spaceId, app.userId, "updates", voice.blob, {
          path: voicePath.current.path, onProgress: setProgress, onWaiting: setWaiting,
        });
        setProgress(null);
        uploaded.push({ bucket: "voice", path });
      }
      const { data, error } = await sb.from("life_updates").insert({
        space_id: app.spaceId, author_id: app.userId, kind, body: text ? text.slice(0, 5000) : null, mood: kind === "mood" ? mood : null,
      }).select("id").single();
      if (error) throw error;
      updateId = data.id;
      if (uploaded.length) {
        const { error: aErr } = await sb.from("update_attachments").insert(uploaded.map((u, i) => derived("update_attachments", {
          update_id: data.id, uploader_id: app.userId, kind: u.bucket === "images" ? "image" : "audio",
          storage_path: u.path, position: i, duration_ms: u.bucket === "voice" ? Math.round(voice!.durationMs) : null,
          waveform: u.bucket === "voice" && voice!.peaks.length ? voice!.peaks : null,
        })));
        if (aErr) throw aErr;
      }
      await qc.invalidateQueries({ queryKey: ["updates"] });
      setBusy(false);
      reset();
      onClose();
    } catch (err) {
      if (updateId) await sb.from("life_updates").delete().eq("id", updateId);
      await Promise.all(uploaded.map((u) => removeMedia(u.bucket, u.path)));
      setBusy(false);
      setProgress(null);
      setWaiting(false);
      if (err instanceof UploadError) setError(err.kind === "offline" ? d.voice.waitingOnline : d.voice.uploadFailed);
      else if (err instanceof MediaError) setError(err.reason === "too_large" ? d.messages.tooLarge : d.messages.unsupported);
      else { setError(errorMessage(err, d)); toast(errorMessage(err, d), "error"); }
    }
  }

  const kinds: UpdateKind[] = ["text", "photo", "voice", "mood", "highlight"];
  return (
    <Sheet open={open} onClose={close} title={d.updates.share}
      footer={<Button type="submit" form="update-form" block loading={busy} loadingText={d.updates.posting}>{d.updates.post}</Button>}>
      <form id="update-form" onSubmit={submit} className="space-y-5">
        <Segmented label={d.updates.share} value={kind} onChange={(k) => { setKind(k); setError(null); }}
          options={kinds.map((k) => ({ value: k, label: d.updates.kinds[k] }))} size="sm" />
        {kind === "mood" ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-sand">{d.updates.moodLabel}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {MOODS.map((m) => (
                <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(m)}
                  className={cx("rounded-md border px-3 py-2 text-start text-sm", mood === m ? "border-lavender bg-lavender/15" : "border-line text-muted hover:text-cream")}>
                  <span aria-hidden>{MOOD_EMOJI[m]}</span> {d.updates.moods[m]}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        {kind === "photo" ? (
          <div>
            <div className="grid grid-cols-4 gap-2">
              {previews.map((src, i) => (
                <div key={src} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="aspect-square w-full rounded-md object-cover" />
                  <button type="button" aria-label={d.common.delete} onClick={() => setFiles((l) => l.filter((_, j) => j !== i))}
                    className="absolute end-1 top-1 grid size-6 place-items-center rounded-full bg-ink/80"><IconX size={14} /></button>
                </div>
              ))}
              {files.length < 10 ? (
                <button type="button" onClick={() => fileInput.current?.click()}
                  className="grid aspect-square place-items-center rounded-md border border-dashed border-line text-muted hover:text-cream" aria-label={d.updates.addPhotos}>
                  <IconImage />
                </button>
              ) : null}
            </div>
            <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              e.target.value = "";
              setFiles((l) => [...l, ...picked].slice(0, 10));
            }} />
          </div>
        ) : null}
        {kind !== "mood" ? (
          <div className="space-y-2">
            <VoiceCapture value={voice} onChange={setVoice} compact={kind !== "voice"}
              label={kind === "voice" ? d.voice.record : d.voice.addVoice} />
            <UploadProgress progress={progress} waiting={waiting} />
          </div>
        ) : null}
        <Field label={kind === "highlight" ? d.updates.kinds.highlight : d.updates.kinds.text} htmlFor="update-body"
          optional={kind === "photo" || kind === "voice" || kind === "mood"}>
          <textarea id="update-body" rows={kind === "text" ? 5 : 3} maxLength={5000} className="field resize-y"
            placeholder={kind === "highlight" ? d.updates.highlightPlaceholder : d.updates.bodyPlaceholder}
            value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </form>
    </Sheet>
  );
}
