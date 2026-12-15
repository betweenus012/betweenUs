"use client";
// Scrapbook memories: words, photos and a voice memory, attached to a dream or an adventure.
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "@/components/app/context";
import { useNameOf } from "@/lib/queries";
import { supabaseBrowser } from "@/lib/supabase/client";
import { prepareImage, removeMedia } from "@/lib/media";
import { formatDay } from "@/lib/time";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast";
import { Button, Field, IconButton, Skeleton } from "@/components/ui";
import { IconImage, IconTrash, IconX } from "@/components/icons";
import { PrivateImage } from "@/components/media";
import { Sparkle } from "@/components/celestial";
import { VoiceCapture, UploadProgress, useClipUpload } from "@/components/voice/capture";
import { VoicePlayer } from "@/components/voice/player";
import { uploadWithProgress } from "@/components/voice/upload";
import type { RecordedVoice } from "@/components/voice/use-recorder";
import { riyadhToday, VOICE_SELECT, type Clip } from "./data";

export interface Memory {
  id: string; author_id: string | null; note: string | null; taken_on: string | null; created_at: string;
  bucket_item_id: string | null; adventure_id: string | null;
  voice: Clip | null; photos: { id: string; storage_path: string; position: number }[];
}
export const MEMORY_SELECT = `id, author_id, note, taken_on, created_at, bucket_item_id, adventure_id, voice:voice_clips(${VOICE_SELECT}), photos:memory_photos(id, storage_path, position)`;

export function useMemories(filter: { adventureId?: string; bucketItemId?: string; all?: boolean }) {
  const { spaceId } = useApp();
  return useQuery({
    queryKey: ["memories", filter.adventureId ?? filter.bucketItemId ?? "all"],
    queryFn: async () => {
      let q = supabaseBrowser().from("memories").select(MEMORY_SELECT).eq("space_id", spaceId);
      if (filter.adventureId) q = q.eq("adventure_id", filter.adventureId);
      if (filter.bucketItemId) q = q.eq("bucket_item_id", filter.bucketItemId);
      const { data, error } = await q.order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data as unknown as Memory[];
    },
  });
}

export function MemoryCard({ m }: { m: Memory }) {
  const { d, locale } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  return (
    <figure className="scrap rounded-[var(--radius-lg)] border border-line bg-[color-mix(in_oklab,var(--color-panel)_85%,var(--color-moon))] p-3.5" data-testid="memory">
      {m.photos.length ? (
        <div className="mb-3 grid grid-cols-2 gap-1.5">
          {[...m.photos].sort((a, b) => a.position - b.position).map((p) => <PrivateImage key={p.id} path={p.storage_path} alt="" className="aspect-square w-full rounded-sm" />)}
        </div>
      ) : null}
      {m.note ? <p className="hand text-[1.25rem] leading-snug text-cream">{m.note}</p> : null}
      {m.voice ? <VoicePlayer className="mt-2" path={m.voice.storage_path} durationMs={m.voice.duration_ms} peaks={m.voice.peaks} /> : null}
      <figcaption className="mt-2 flex items-center justify-between text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><Sparkle size={7} hue="sky" />{nameOf(m.author_id, d.common.you)}{m.taken_on ? ` · ${formatDay(m.taken_on, locale, { day: "numeric", month: "short", year: "numeric" })}` : ""}</span>
        {m.author_id === app.userId ? (
          <button type="button" aria-label={d.common.delete} className="hover:text-danger" onClick={async () => {
            if (!confirm(d.common.confirmDelete)) return;
            await supabaseBrowser().from("memories").delete().eq("id", m.id);
            await Promise.all(m.photos.map((p) => removeMedia("images", p.storage_path)));
            await qc.invalidateQueries({ queryKey: ["memories"] });
          }}><IconTrash size={14} /></button>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function MemoryList({ adventureId, bucketItemId }: { adventureId?: string; bucketItemId?: string }) {
  const { d } = useI18n();
  const q = useMemories({ adventureId, bucketItemId });
  if (q.isLoading) return <Skeleton lines={2} />;
  if (!q.data?.length) return <p className="text-sm text-muted">{d.bucket.noMemories}</p>;
  return <div className="grid gap-4 sm:grid-cols-2">{q.data.map((m) => <MemoryCard key={m.id} m={m} />)}</div>;
}

export function Thumbs({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  const { d } = useI18n();
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <div key={u} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt="" className="size-20 rounded-md object-cover" />
          <IconButton label={d.common.delete} onClick={() => onRemove(i)} className="absolute end-0.5 top-0.5 size-6 bg-ink/80"><IconX size={12} /></IconButton>
        </div>
      ))}
    </div>
  );
}

export function MemoryComposer({ adventureId, bucketItemId, onDone }: { adventureId?: string; bucketItemId?: string; onDone?: () => void }) {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [date, setDate] = useState(riyadhToday());
  const [files, setFiles] = useState<File[]>([]);
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [imgProgress, setImgProgress] = useState<number | null>(null);
  const clip = useClipUpload("memories");
  const empty = !note.trim() && !files.length && !voice;

  async function save() {
    setBusy(true);
    const sb = supabaseBrowser();
    const paths: string[] = [];
    let memoryId: string | null = null;
    try {
      const saved = voice ? await clip.upload(voice) : null;
      const { data, error } = await sb.from("memories").insert({
        space_id: app.spaceId, author_id: app.userId, note: note.trim() || null, taken_on: date || null,
        voice_clip_id: saved?.id ?? null, adventure_id: adventureId ?? null, bucket_item_id: bucketItemId ?? null,
      }).select("id").single();
      if (error) throw error;
      memoryId = data.id;
      for (let i = 0; i < files.length; i++) {
        setImgProgress(i / files.length);
        paths.push(await uploadWithProgress("images", app.spaceId, app.userId, "memories", await prepareImage(files[i]),
          { onProgress: (p) => setImgProgress((i + p) / files.length) }));
      }
      setImgProgress(null);
      if (paths.length) {
        const { error: pe } = await sb.from("memory_photos").insert(paths.map((storage_path, position) => ({ memory_id: data.id, space_id: app.spaceId, uploader_id: app.userId, storage_path, position })));
        if (pe) throw pe;
      }
      setNote(""); setFiles([]); setVoice(null);
      await Promise.all([qc.invalidateQueries({ queryKey: ["memories"] }), qc.invalidateQueries({ queryKey: ["game"] })]);
      onDone?.();
    } catch (err) {
      setImgProgress(null);
      if (memoryId) await sb.from("memories").delete().eq("id", memoryId);
      await Promise.all(paths.map((p) => removeMedia("images", p)));
      toast(errorMessage(err, d), "error");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3 rounded-[var(--radius-xl)] border border-line bg-panel/50 p-4" data-testid="memory-composer">
      <p className="display text-[1.3rem]">{d.bucket.addMemory}</p>
      <textarea className="field resize-y" rows={2} maxLength={2000} placeholder={d.bucket.memoryNote} aria-label={d.bucket.memoryNote} value={note} onChange={(e) => setNote(e.target.value)} />
      <Field label={d.bucket.memoryDate} htmlFor="mem-date" optional><input id="mem-date" type="date" className="field max-w-48" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      {files.length ? <Thumbs files={files} onRemove={(i) => setFiles((l) => l.filter((_, j) => j !== i))} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <VoiceCapture value={voice} onChange={setVoice} compact label={d.bucket.voiceMemory} />
        {files.length < 10 ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-lilac hover:border-lavender/60">
            <IconImage size={16} />{d.bucket.addPhotos}
            <input type="file" accept="image/*" multiple hidden onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ""; setFiles((l) => [...l, ...picked].slice(0, 10)); }} />
          </label>
        ) : null}
        <Button size="sm" className="ms-auto" loading={busy} disabled={empty} onClick={() => void save()}>{d.bucket.saveMemory}</Button>
      </div>
      <UploadProgress progress={clip.progress ?? imgProgress} waiting={clip.waiting} failed={clip.failed} />
    </div>
  );
}
