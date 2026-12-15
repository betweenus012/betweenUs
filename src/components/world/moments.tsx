"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "@/components/app/context";
import { useNameOf } from "@/lib/queries";
import { supabaseBrowser } from "@/lib/supabase/client";
import { prepareImage, removeMedia } from "@/lib/media";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast";
import { Button, cx } from "@/components/ui";
import { IconImage, IconLink, IconTrash } from "@/components/icons";
import { PrivateImage } from "@/components/media";
import { Sparkle } from "@/components/celestial";
import { VoiceCapture, UploadProgress, useClipUpload, uploadErrorMessage } from "@/components/voice/capture";
import { VoicePlayer } from "@/components/voice/player";
import { uploadWithProgress } from "@/components/voice/upload";
import type { RecordedVoice } from "@/components/voice/use-recorder";
import type { Moment } from "./data";
import { Thumbs } from "./memories";

type Kind = Moment["kind"];

/**
 * Writes a moment (answer, challenge, surprise, song, photo) with optional text, photo and voice.
 * The day is set by the server in Riyadh time; points and streak follow from the database.
 */
export function MomentComposer({ kind, promptKey, promptText, placeholder, submitLabel, allowPhoto, onDone, requireLink }: {
  kind: Kind; promptKey?: string | null; promptText?: string | null; placeholder?: string; submitLabel?: string;
  allowPhoto?: boolean; requireLink?: boolean; onDone?: () => void;
}) {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgProgress, setImgProgress] = useState<number | null>(null);
  const clip = useClipUpload("moments");

  const valid = requireLink ? /^https:\/\/\S+$/i.test(link.trim()) : !!(body.trim() || voice || photo);

  async function submit() {
    setError(null);
    if (requireLink && !/^https:\/\/\S+$/i.test(link.trim())) return setError(d.world.linkInvalid);
    if (kind === "photo" && !photo) return setError(d.common.required);
    if (!valid) return setError(d.common.required);
    setBusy(true);
    let imagePath: string | null = null;
    try {
      const saved = voice ? await clip.upload(voice) : null;
      if (photo) {
        setImgProgress(0);
        imagePath = await uploadWithProgress("images", app.spaceId, app.userId, "moments", await prepareImage(photo), { onProgress: setImgProgress });
        setImgProgress(null);
      }
      const { error: err } = await supabaseBrowser().from("moments").insert({
        space_id: app.spaceId, author_id: app.userId, kind,
        prompt_key: promptKey ?? null, prompt_text: promptKey ? null : (promptText?.slice(0, 500) || null),
        body: body.trim() ? body.trim().slice(0, 2000) : null,
        link: link.trim() || null, image_path: imagePath, voice_clip_id: saved?.id ?? null,
      });
      if (err) throw err;
      setBody(""); setLink(""); setPhoto(null); setVoice(null);
      await Promise.all([qc.invalidateQueries({ queryKey: ["moments"] }), qc.invalidateQueries({ queryKey: ["game"] })]);
      onDone?.();
    } catch (err) {
      setImgProgress(null);
      if (imagePath) await removeMedia("images", imagePath);
      const e = err as { code?: string };
      const msg = e?.code === "23505" ? d.world.answered : clip.failed ? uploadErrorMessage(err, d) : errorMessage(err, d);
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" data-testid={`moment-${kind}`}>
      {requireLink ? (
        <label className="flex items-center gap-2 rounded-[var(--radius-lg)] border border-line bg-ink-2 px-3 focus-within:border-lavender/70">
          <IconLink size={18} className="text-muted" />
          <span className="sr-only">{d.world.songLink}</span>
          <input className="h-11 flex-1 bg-transparent text-cream placeholder:text-muted/80 focus:outline-none" inputMode="url" placeholder="https://"
            value={link} onChange={(e) => setLink(e.target.value)} maxLength={500} />
        </label>
      ) : null}
      <label className="sr-only" htmlFor={`m-${kind}`}>{placeholder ?? d.world.answerPlaceholder}</label>
      <textarea id={`m-${kind}`} rows={2} maxLength={2000} className="field resize-y" placeholder={placeholder ?? d.world.answerPlaceholder}
        value={body} onChange={(e) => setBody(e.target.value)} />
      {photo ? <Thumbs files={[photo]} onRemove={() => setPhoto(null)} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <VoiceCapture value={voice} onChange={setVoice} compact label={d.voice.addVoice} />
        {allowPhoto && !photo ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-lilac hover:border-lavender/60">
            <IconImage size={16} />{d.bucket.addPhotos}
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPhoto(f); }} />
          </label>
        ) : null}
        <Button size="sm" className="ms-auto" loading={busy} disabled={!valid} onClick={() => void submit()}>{submitLabel ?? d.world.share}</Button>
      </div>
      <UploadProgress progress={clip.progress ?? imgProgress} waiting={clip.waiting} failed={false} />
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}

/** One person's moment: words, photo, song link and voice. */
export function MomentView({ m, compact }: { m: Moment; compact?: boolean }) {
  const { d } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const mine = m.author_id === app.userId;
  return (
    <div className={cx("rounded-[var(--radius-lg)] border p-3.5", mine ? "border-lavender/25 bg-lavender/[.06]" : "border-line bg-panel/60")}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Sparkle size={8} hue={mine ? "lilac" : "sky"} />
          {mine ? d.common.you : nameOf(m.author_id)}
          {compact ? null : <> · {d.world.momentKinds[m.kind]}</>}
        </span>
        {mine ? (
          <button type="button" aria-label={d.common.delete} className="text-muted hover:text-danger"
            onClick={async () => {
              if (!confirm(d.common.confirmDelete)) return;
              await supabaseBrowser().from("moments").delete().eq("id", m.id);
              if (m.image_path) await removeMedia("images", m.image_path);
              await qc.invalidateQueries({ queryKey: ["moments"] });
            }}><IconTrash size={14} /></button>
        ) : null}
      </div>
      {m.body ? <p dir="auto" className="whitespace-pre-wrap leading-relaxed text-cream">{m.body}</p> : null}
      {m.link ? (
        <a href={m.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate text-sm text-lilac underline-offset-4 hover:underline">
          <IconLink size={14} /><span className="truncate">{m.link.replace(/^https:\/\//, "")}</span>
        </a>
      ) : null}
      {m.image_path ? <PrivateImage path={m.image_path} alt={d.world.momentKinds.photo} className="mt-2 max-h-64 w-auto rounded-md" /> : null}
      {m.voice ? <VoicePlayer className="mt-2" path={m.voice.storage_path} durationMs={m.voice.duration_ms} peaks={m.voice.peaks} /> : null}
    </div>
  );
}
