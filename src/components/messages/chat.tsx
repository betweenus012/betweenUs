"use client";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, queryOptions } from "@tanstack/react-query";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { dateInZone, formatDay, formatTime } from "@/lib/time";
import { MediaError, prepareImage, removeMedia, uploadMedia } from "@/lib/media";
import { Button, cx, EmptyState, ErrorState, IconButton, Skeleton } from "@/components/ui";
import { MemberAvatar } from "@/components/avatar";
import { IconBookmark, IconBookmarkFill, IconImage, IconMore, IconReply, IconSend, IconTrash, IconX } from "@/components/icons";
import { Lightbox, PrivateImage, VoicePlayer, VoiceRecorder } from "@/components/media";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { derived } from "@/lib/db";
import { PartnerStatusLine } from "@/components/status/status";

export const REACTIONS = ["❤️", "😂", "😮", "😢", "🙏", "👍"];
const PAGE = 50;

export interface Msg {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  kind: "text" | "image" | "voice";
  body: string | null;
  attachment_path: string | null;
  attachment_duration_ms: number | null;
  reply_to_id: string | null;
  client_id: string | null;
  created_at: string;
  deleted_at: string | null;
  reactions: { emoji: string; user_id: string }[];
  reply: { id: string; body: string | null; kind: string; sender_id: string | null; deleted_at: string | null } | null;
}

interface Pending { client_id: string; kind: Msg["kind"]; body: string | null; reply_to_id: string | null; status: "sending" | "failed"; retry: () => void; created_at: string }

const SELECT = "id, conversation_id, sender_id, kind, body, attachment_path, attachment_duration_ms, reply_to_id, client_id, created_at, deleted_at, reactions:message_reactions(emoji, user_id), reply:reply_to_id(id, body, kind, sender_id, deleted_at)";

const conversationQuery = queryOptions({
  queryKey: ["messages", "conversation"],
  staleTime: Infinity,
  queryFn: async () => {
    const { data, error } = await supabaseBrowser().from("conversations").select("id").single();
    if (error) throw error;
    return data.id;
  },
});

export function useConversation() {
  return useQuery(conversationQuery);
}

export function useSavedMessageIds() {
  const { userId } = useApp();
  return useQuery({
    queryKey: ["messages", "saved-ids"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("saved_messages").select("message_id").eq("user_id", userId);
      if (error) throw error;
      return new Set(data.map((r) => r.message_id));
    },
  });
}

export function Chat() {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const conv = useConversation();
  const saved = useSavedMessageIds();
  const [queued, setPending] = useState<Pending[]>([]);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  const list = useInfiniteQuery({
    queryKey: ["messages", "list", conv.data],
    enabled: !!conv.data,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let q = supabaseBrowser().from("messages").select(SELECT).eq("conversation_id", conv.data!)
        .order("created_at", { ascending: false }).limit(PAGE);
      if (pageParam) q = q.lt("created_at", pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as Msg[];
    },
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1].created_at : undefined),
  });

  const messages = useMemo(() => {
    const all = (list.data?.pages ?? []).flat();
    const seen = new Set<string>();
    return all.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true))).reverse();
  }, [list.data]);

  // Optimistic entries are hidden as soon as the server copy is in the list.
  const pending = useMemo(() => {
    const ids = new Set(messages.map((m) => m.client_id));
    return queued.filter((x) => !ids.has(x.client_id));
  }, [queued, messages]);

  // Read state is private: we record it, but never show the sender a "seen" receipt.
  const newest = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!conv.data || !newest) return;
    void supabaseBrowser().rpc("mark_conversation_read", { p_conversation_id: conv.data })
      .then(() => qc.invalidateQueries({ queryKey: ["unread"] }));
  }, [conv.data, newest, qc]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length]);

  async function send(kind: Msg["kind"], body: string | null, file?: Blob, durationMs?: number) {
    const client_id = crypto.randomUUID();
    const reply_to_id = replyTo?.id ?? null;
    setReplyTo(null);
    atBottom.current = true;
    const attempt = async () => {
      setPending((p) => [...p.filter((x) => x.client_id !== client_id),
        { client_id, kind, body, reply_to_id, status: "sending", retry: attempt, created_at: new Date().toISOString() }]);
      try {
        // A message typed before the conversation has loaded waits for it instead of being dropped.
        const conversation_id = conv.data ?? await qc.ensureQueryData(conversationQuery);
        let attachment_path: string | null = null;
        if (file) {
          attachment_path = await uploadMedia(kind === "image" ? "images" : "voice", app.spaceId, app.userId, "messages",
            kind === "image" ? await prepareImage(file as File) : file);
        }
        const { error } = await supabaseBrowser().from("messages").insert(derived("messages", {
          conversation_id, sender_id: app.userId, kind, body, attachment_path,
          attachment_duration_ms: durationMs ?? null, reply_to_id, client_id,
        }));
        if (error && error.code !== "23505") throw error; // 23505: already stored (retry after a lost response)
        await qc.invalidateQueries({ queryKey: ["messages", "list"] });
        setPending((p) => p.filter((x) => x.client_id !== client_id));
      } catch (err) {
        if (err instanceof MediaError) {
          toast(err.reason === "too_large" ? d.messages.tooLarge : d.messages.unsupported, "error");
          setPending((p) => p.filter((x) => x.client_id !== client_id));
          return;
        }
        setPending((p) => p.map((x) => (x.client_id === client_id ? { ...x, status: "failed" } : x)));
      }
    };
    await attempt();
  }

  if (conv.isError || list.isError) return <ErrorState onRetry={() => { void conv.refetch(); void list.refetch(); }} />;

  return (
    <div className="-mx-4 -mb-[calc(6rem+var(--safe-bottom))] -mt-4 flex h-[calc(100dvh-3.6rem-env(safe-area-inset-top))] flex-col md:-mx-8 md:-mb-16 md:-mt-10 md:h-dvh">
      <ChatHeader />
      <div ref={scroller} className="flex-1 overflow-y-auto px-4 py-4 md:px-8" aria-live="polite" aria-relevant="additions"
        onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {list.isLoading || conv.isLoading ? <Skeleton lines={6} /> : (
          <>
            {list.hasNextPage ? (
              <div className="mb-4 text-center">
                <Button variant="ghost" size="sm" loading={list.isFetchingNextPage}
                  onClick={() => { atBottom.current = false; void list.fetchNextPage(); }}>{d.messages.loadOlder}</Button>
              </div>
            ) : null}
            {messages.length === 0 && pending.length === 0 ? <EmptyState body={d.messages.empty} /> : null}
            <MessageList messages={messages} saved={saved.data ?? new Set()} onReply={setReplyTo} onOpenImage={setLightbox} />
            {pending.map((p) => <PendingBubble key={p.client_id} p={p} />)}
          </>
        )}
      </div>
      <Composer onSend={send} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} disabled={!conv.data} />
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} alt={d.messages.photo} />
    </div>
  );
}

function ChatHeader() {
  const { d } = useI18n();
  const { partner } = useApp();
  return (
    <div className="flex items-center gap-3 border-b rule px-4 py-3 md:px-8">
      <MemberAvatar id={partner?.id} size={38} />
      <div className="min-w-0 flex-1">
        <h1 className="display truncate text-2xl">{partner?.display_name ?? d.messages.title}</h1>
        <PartnerStatusLine compact />
      </div>
      <Link href="/messages/saved" className="text-sm text-muted hover:text-cream" aria-label={d.messages.saved}><IconBookmark /></Link>
    </div>
  );
}

function MessageList({ messages, saved, onReply, onOpenImage }: {
  messages: Msg[]; saved: Set<string>; onReply: (m: Msg) => void; onOpenImage: (url: string) => void;
}) {
  const { me } = useApp();
  const { locale } = useI18n();
  return (
    <ol className="space-y-1.5">
      {messages.map((m, i) => {
        const date = dateInZone(Date.parse(m.created_at), me.timezone);
        const prev = messages[i - 1];
        const showDate = !prev || date !== dateInZone(Date.parse(prev.created_at), me.timezone);
        const grouped = !showDate && prev && prev.sender_id === m.sender_id && Date.parse(m.created_at) - Date.parse(prev.created_at) < 5 * 60_000;
        return (
          <Fragment key={m.id}>
            {showDate ? (
              <li className="py-4 text-center" aria-hidden><span className="eyebrow">{formatDay(date, locale, { weekday: "long", day: "numeric", month: "long" })}</span></li>
            ) : null}
            <Bubble m={m} grouped={!!grouped} saved={saved.has(m.id)} onReply={onReply} onOpenImage={onOpenImage} />
          </Fragment>
        );
      })}
    </ol>
  );
}

function ReplyQuote({ reply }: { reply: NonNullable<Msg["reply"]> }) {
  const { d } = useI18n();
  const nameOf = useNameOf();
  const text = reply.deleted_at ? d.messages.deleted : reply.kind === "image" ? d.messages.photo : reply.kind === "voice" ? d.messages.voice : reply.body;
  return (
    <div data-testid="reply-quote" className="mb-1.5 border-s-2 border-lavender/60 ps-2 text-xs text-muted">
      <span className="font-semibold text-lilac">{nameOf(reply.sender_id)}</span>
      <p className="line-clamp-2">{text}</p>
    </div>
  );
}

function Bubble({ m, grouped, saved, onReply, onOpenImage }: {
  m: Msg; grouped: boolean; saved: boolean; onReply: (m: Msg) => void; onOpenImage: (url: string) => void;
}) {
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const mine = m.sender_id === app.userId;
  const [menu, setMenu] = useState(false);
  const counts = useMemo(() => {
    const map = new Map<string, { n: number; mine: boolean }>();
    for (const r of m.reactions) {
      const e = map.get(r.emoji) ?? { n: 0, mine: false };
      map.set(r.emoji, { n: e.n + 1, mine: e.mine || r.user_id === app.userId });
    }
    return [...map.entries()];
  }, [m.reactions, app.userId]);

  const react = useMutation({
    mutationFn: async (emoji: string) => {
      const sb = supabaseBrowser();
      const has = m.reactions.some((r) => r.emoji === emoji && r.user_id === app.userId);
      const { error } = has
        ? await sb.from("message_reactions").delete().match({ message_id: m.id, user_id: app.userId, emoji })
        : await sb.from("message_reactions").insert(derived("message_reactions", { message_id: m.id, user_id: app.userId, emoji }));
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["messages", "list"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const toggleSave = useMutation({
    mutationFn: async () => {
      const sb = supabaseBrowser();
      const { error } = saved
        ? await sb.from("saved_messages").delete().match({ user_id: app.userId, message_id: m.id })
        : await sb.from("saved_messages").insert({ user_id: app.userId, message_id: m.id });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["messages"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const sb = supabaseBrowser();
      const { data: path, error } = await sb.rpc("delete_message", { p_message_id: m.id });
      if (error) throw error;
      if (path) await removeMedia(m.kind === "image" ? "images" : "voice", path);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["messages"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  if (m.deleted_at) {
    return (
      <li className={cx("flex", mine ? "justify-end" : "justify-start", !grouped && "pt-2")}>
        <p className="rounded-md border border-dashed border-line px-3 py-1.5 text-sm italic text-muted">{d.messages.deleted}</p>
      </li>
    );
  }

  return (
    <li className={cx("group flex flex-col", mine ? "items-end" : "items-start", !grouped && "pt-2")}>
      <div className={cx("flex max-w-[85%] items-end gap-1", mine && "flex-row-reverse")}>
        <div className={cx("rounded-md px-3 py-2 text-[0.97rem] leading-relaxed",
          mine ? "bg-lavender/20 text-cream" : "bg-panel text-cream")}>
          {m.reply ? <ReplyQuote reply={m.reply} /> : null}
          {m.kind === "image" && m.attachment_path ? (
            <PrivateImage path={m.attachment_path} alt={d.messages.photo} className="max-h-72 w-auto max-w-full rounded-md" onOpen={onOpenImage} />
          ) : null}
          {m.kind === "voice" && m.attachment_path ? <VoicePlayer path={m.attachment_path} durationMs={m.attachment_duration_ms} /> : null}
          {m.body ? <p className={cx("whitespace-pre-wrap break-words", m.kind !== "text" && "mt-1.5")}>{m.body}</p> : null}
          <time dateTime={m.created_at} className="mt-0.5 block text-end text-[10px] text-muted">
            {formatTime(m.created_at, app.me.timezone, locale)}
          </time>
        </div>
        <IconButton label={d.messages.menu} aria-expanded={menu} onClick={() => setMenu((v) => !v)}
          className="size-8 opacity-60 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"><IconMore size={18} /></IconButton>
      </div>
      {counts.length ? (
        <div className={cx("mt-1 flex flex-wrap gap-1", mine ? "justify-end" : "justify-start")}>
          {counts.map(([emoji, c]) => (
            <button key={emoji} type="button" onClick={() => react.mutate(emoji)} aria-pressed={c.mine}
              className={cx("rounded-full border px-1.5 text-xs", c.mine ? "border-lavender/60 bg-lavender/10" : "border-line")}>
              {emoji}{c.n > 1 ? ` ${c.n}` : ""}
            </button>
          ))}
        </div>
      ) : null}
      {menu ? (
        <div role="menu" className="rise mt-1 flex flex-wrap items-center gap-1 rounded-md border border-line bg-ink-2 p-1">
          {REACTIONS.map((e) => (
            <button key={e} role="menuitem" type="button" aria-label={`${d.messages.react} ${e}`} className="rounded px-1.5 py-1 text-lg hover:bg-panel"
              onClick={() => { react.mutate(e); setMenu(false); }}>{e}</button>
          ))}
          <span className="mx-1 h-5 w-px bg-line" />
          <IconButton label={d.messages.reply} onClick={() => { onReply(m); setMenu(false); }}><IconReply size={18} /></IconButton>
          <IconButton label={saved ? d.messages.unsave : d.messages.save} onClick={() => { toggleSave.mutate(); setMenu(false); }}>
            {saved ? <IconBookmarkFill size={18} /> : <IconBookmark size={18} />}
          </IconButton>
          {mine ? (
            <IconButton label={d.messages.deleteForBoth} className="hover:text-danger"
              onClick={() => { if (confirm(d.common.confirmDelete)) remove.mutate(); setMenu(false); }}><IconTrash size={18} /></IconButton>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function PendingBubble({ p }: { p: Pending }) {
  const { d } = useI18n();
  return (
    <div className="flex flex-col items-end pt-2">
      <button type="button" disabled={p.status === "sending"} onClick={p.retry}
        className={cx("max-w-[85%] rounded-md bg-lavender/10 px-3 py-2 text-start text-[0.97rem]", p.status === "failed" && "border border-danger/50")}>
        <p className="whitespace-pre-wrap break-words opacity-70">
          {p.kind === "image" ? d.messages.photo : p.kind === "voice" ? d.messages.voice : p.body}
        </p>
        <span className={cx("block text-[10px]", p.status === "failed" ? "text-danger" : "text-muted")}>
          {p.status === "failed" ? d.messages.failed : d.common.sending}
        </span>
      </button>
    </div>
  );
}

function Composer({ onSend, replyTo, onCancelReply, disabled }: {
  onSend: (kind: Msg["kind"], body: string | null, file?: Blob, durationMs?: number) => Promise<void>;
  replyTo: Msg | null; onCancelReply: () => void; disabled: boolean;
}) {
  const { d, fmt } = useI18n();
  const nameOf = useNameOf();
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { if (replyTo) area.current?.focus(); }, [replyTo]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    void onSend("text", body.slice(0, 4000));
  };

  return (
    <div className="border-t rule bg-ink px-3 pb-[calc(0.6rem+var(--safe-bottom))] pt-2 md:px-6 md:pb-4">
      {replyTo ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-md bg-panel px-3 py-1.5 text-sm">
          <span className="truncate text-muted">
            {fmt(d.messages.replyingTo, { name: nameOf(replyTo.sender_id) })}: <span className="text-cream">{replyTo.body ?? (replyTo.kind === "image" ? d.messages.photo : d.messages.voice)}</span>
          </span>
          <IconButton label={d.common.cancel} onClick={onCancelReply} className="size-7"><IconX size={16} /></IconButton>
        </div>
      ) : null}
      <div className="flex items-end gap-1">
        <IconButton label={d.messages.attach} disabled={disabled} onClick={() => file.current?.click()}><IconImage /></IconButton>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void onSend("image", text.trim() ? text.trim().slice(0, 4000) : null, f);
          setText("");
        }} />
        {text ? null : <VoiceRecorder disabled={disabled} onSend={(blob, ms) => onSend("voice", null, blob, ms)} />}
        <label htmlFor="composer" className="sr-only">{d.messages.placeholder}</label>
        <textarea id="composer" ref={area} rows={1} value={text} maxLength={4000} placeholder={d.messages.placeholder}
          className="field max-h-40 min-h-10 flex-1 resize-none py-2"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        <IconButton label={d.common.send} disabled={disabled || !text.trim()} onClick={submit} className="text-cream"><IconSend /></IconButton>
      </div>
    </div>
  );
}
