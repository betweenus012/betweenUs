"use client";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { formatRelative } from "@/lib/time";
import { BackLink, Button, EmptyState, ErrorState, IconButton, Motif, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { MemberAvatar } from "@/components/avatar";
import { IconBookmark, IconPlus, IconTrash } from "@/components/icons";
import { UPDATE_SELECT, UpdateCard, UpdateComposer, useSavedUpdateIds, type UpdateKind, type UpdateRow } from "./shared";
import { derived } from "@/lib/db";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";
import { VoicePlayer } from "@/components/voice/player";
import { UploadProgress, useClipUpload, VoiceCapture } from "@/components/voice/capture";
import type { RecordedVoice } from "@/components/voice/use-recorder";

const PAGE = 15;

export function UpdatesFeed() {
  const { d } = useI18n();
  const params = useSearchParams();
  const [composer, setComposer] = useState(params.get("new") === "1");
  const [filter, setFilter] = useState<"all" | "highlight">("all");
  const saved = useSavedUpdateIds();
  const q = useInfiniteQuery({
    queryKey: ["updates", "feed", filter],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let query = supabaseBrowser().from("life_updates").select(UPDATE_SELECT).order("created_at", { ascending: false }).limit(PAGE);
      if (filter === "highlight") query = query.eq("kind", "highlight");
      if (pageParam) query = query.lt("created_at", pageParam);
      const { data, error } = await query;
      if (error) throw error;
      return data as unknown as UpdateRow[];
    },
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1].created_at : undefined),
  });
  const items = q.data?.pages.flat() ?? [];

  return (
    <>
      <PageHeader title={d.updates.title} subtitle={d.updates.intro}
        action={<Button size="sm" onClick={() => setComposer(true)}><IconPlus size={18} />{d.updates.share}</Button>} />
      <Link href="/updates/catch-up" className="group rise rise-1 mb-10 flex items-center gap-5 border-y rule-soft py-6">
        <Motif className="w-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="display text-[1.6rem]"><em>{d.updates.catchUp}</em></p>
          <p className="mt-1 text-sm leading-relaxed text-sand">{d.updates.catchUpBody}</p>
        </div>
        <span aria-hidden className="text-muted transition-transform group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1">→</span>
      </Link>
      <div className="mb-2 flex items-end gap-4">
        <Tabs className="flex-1" label={d.updates.title} value={filter} onChange={setFilter}
          options={[{ value: "all", label: d.updates.filterAll }, { value: "highlight", label: d.updates.filterHighlights }]} />
        <Link href="/updates/saved" className="inline-flex items-center gap-1.5 pb-2.5 text-sm text-muted hover:text-cream"><IconBookmark size={16} />{d.updates.saved}</Link>
      </div>
      {q.isLoading ? <Skeleton lines={6} className="mt-6" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !items.length ? (
        <EmptyState title={d.updates.emptyTitle} body={d.updates.empty} action={<Button variant="secondary" onClick={() => setComposer(true)}>{d.updates.share}</Button>} />
      ) : (
        <div className="divide-y divide-line-soft">
          {items.map((u) => <UpdateCard key={u.id} u={u} saved={saved.data?.has(u.id) ?? false} />)}
        </div>
      )}
      {q.hasNextPage ? <div className="mt-4 text-center"><Button variant="ghost" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{d.messages.loadOlder}</Button></div> : null}
      <UpdateComposer open={composer} onClose={() => setComposer(false)} initialKind={(params.get("kind") as UpdateKind) || "text"} />
    </>
  );
}

export function UpdateDetail({ id }: { id: string }) {
  const now = useNow();
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const nameOf = useNameOf();
  const saved = useSavedUpdateIds();
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const clip = useClipUpload("comments");
  const u = useQuery({
    queryKey: ["updates", "one", id],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("life_updates").select(UPDATE_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as unknown as UpdateRow | null;
    },
  });
  const comments = useQuery({
    queryKey: ["comments", id],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("update_comments").select("id, author_id, body, created_at, voice:voice_clips(id, storage_path, duration_ms, peaks)")
        .eq("update_id", id).order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const add = useMutation({
    mutationFn: async ({ body, rec }: { body: string | null; rec: RecordedVoice | null }) => {
      const saved = rec ? await clip.upload(rec) : null;
      const { error } = await supabaseBrowser().from("update_comments").insert(derived("update_comments", { update_id: id, author_id: app.userId, body, voice_clip_id: saved?.id ?? null }));
      if (error) throw error;
    },
    onSuccess: () => { setText(""); setVoice(null); void qc.invalidateQueries({ queryKey: ["comments", id] }); void qc.invalidateQueries({ queryKey: ["updates"] }); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const del = useMutation({
    mutationFn: async (cid: string) => {
      const { error } = await supabaseBrowser().from("update_comments").delete().eq("id", cid);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["comments", id] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  const back = <BackLink href="/updates">{d.updates.title}</BackLink>;
  if (u.isLoading) return <>{back}<Skeleton lines={6} /></>;
  if (u.isError) return <>{back}<ErrorState onRetry={() => u.refetch()} /></>;
  if (!u.data) return <>{back}<EmptyState title={d.errors.notFound} body={d.errors.notFoundBody} /></>;
  return (
    <>
      {back}
      <UpdateCard u={u.data} saved={saved.data?.has(id) ?? false} detail />
      <section className="border-t rule-soft pt-8" aria-labelledby="comments-h">
        <h2 id="comments-h" className="display mb-5 text-[1.6rem]">{d.updates.comments}</h2>
        {comments.isLoading ? <Skeleton lines={2} /> : !comments.data?.length ? <p className="text-sm text-muted">{d.updates.noComments}</p> : (
          <ul className="space-y-4">
            {comments.data.map((c) => (
              <li key={c.id} className="group flex gap-3">
                <MemberAvatar id={c.author_id} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted"><span className="font-semibold text-lilac">{nameOf(c.author_id, d.common.you)}</span> · {formatRelative(c.created_at, now, locale)}</p>
                  {c.body ? <p dir="auto" className="whitespace-pre-wrap break-words">{c.body}</p> : null}
                  {c.voice ? <VoicePlayer className="mt-1.5" path={c.voice.storage_path} durationMs={c.voice.duration_ms} peaks={c.voice.peaks} /> : null}
                </div>
                {c.author_id === app.userId ? (
                  <IconButton label={d.common.delete} className="size-8 md:opacity-0 md:group-hover:opacity-100" onClick={() => { if (confirm(d.common.confirmDelete)) del.mutate(c.id); }}>
                    <IconTrash size={16} />
                  </IconButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <form className="mt-5 space-y-2.5" onSubmit={(e) => { e.preventDefault(); if (text.trim() || voice) add.mutate({ body: text.trim() ? text.trim().slice(0, 2000) : null, rec: voice }); }}>
          <div className="flex gap-2">
            <label htmlFor="comment" className="sr-only">{d.updates.commentPlaceholder}</label>
            <input id="comment" className="field" maxLength={2000} placeholder={d.updates.commentPlaceholder} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" variant="secondary" loading={add.isPending} disabled={!text.trim() && !voice}>{d.updates.comment}</Button>
          </div>
          <VoiceCapture value={voice} onChange={setVoice} compact label={d.voice.addVoice} />
          <UploadProgress progress={clip.progress} waiting={clip.waiting} failed={clip.failed} />
        </form>
      </section>
    </>
  );
}

export function SavedUpdates() {
  const { d } = useI18n();
  const app = useApp();
  const q = useQuery({
    queryKey: ["updates", "saved"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("saved_updates").select(`created_at, update:life_updates(${UPDATE_SELECT})`)
        .eq("user_id", app.userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as { update: UpdateRow | null }[];
    },
  });
  return (
    <>
      <PageHeader title={d.updates.saved} back={<BackLink href="/updates">{d.updates.title}</BackLink>} />
      {q.isLoading ? <Skeleton lines={5} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? <EmptyState body={d.updates.noSaved} /> : (
        <div className="divide-y divide-line-soft">{q.data.map(({ update }) => update && <UpdateCard key={update.id} u={update} saved />)}</div>
      )}
    </>
  );
}

/** Compact list for Home. */
export function LatestUpdates({ limit = 2 }: { limit?: number }) {
  const now = useNow();
  const { d, locale } = useI18n();
  const app = useApp();
  const q = useQuery({
    queryKey: ["updates", "latest", limit],
    enabled: !!app.partner,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("life_updates").select("id, kind, body, mood, created_at")
        .eq("author_id", app.partner!.id).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return data;
    },
  });
  if (q.isLoading) return <Skeleton lines={2} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <p className="serif text-lg italic text-sand">{d.home.noUpdates}</p>;
  return (
    <ul className="space-y-6">
      {q.data.map((u) => (
        <li key={u.id}>
          <Link href={`/updates/${u.id}`} className="group block border-s-2 border-lavender/50 ps-5 transition-colors hover:border-lavender">
            <p className="serif line-clamp-4 text-[1.35rem] leading-snug text-cream">
              {u.body ?? (u.mood ? d.updates.moods[u.mood as keyof typeof d.updates.moods] : d.updates.kinds[u.kind])}
            </p>
            <p className="mt-3 text-sm text-muted">{d.updates.kinds[u.kind]} · {formatRelative(u.created_at, now, locale)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
