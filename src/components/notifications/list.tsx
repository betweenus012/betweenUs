"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { addDays, dateInZone, formatDay, formatRelative } from "@/lib/time";
import { cx, EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { MemberAvatar } from "@/components/avatar";
import { useEffect, useMemo } from "react";
import type { Dictionary } from "@/lib/i18n";
import { useNow } from "@/lib/use-now";

interface Note { id: string; actor_id: string | null; type: string; data: Record<string, unknown>; url: string | null; read_at: string | null; created_at: string }

export function notificationText(n: Note, d: Dictionary, fmt: (s: string, v: Record<string, string | number>) => string, name: string) {
  const t = d.notifications.types;
  const data = n.data ?? {};
  const str = (k: string) => (typeof data[k] === "string" ? (data[k] as string) : "");
  switch (n.type) {
    case "message": return { title: fmt(t.message, { name }), body: str("preview") || (str("kind") === "image" ? d.messages.photo : str("kind") === "voice" ? d.messages.voice : "") };
    case "life_update": return { title: fmt(t.life_update, { name }), body: str("preview") };
    case "comment": return { title: fmt(t.comment, { name }), body: str("preview") };
    case "reminder": return str("event") === "due" ? { title: fmt(t.reminderDue, { title: str("title") }), body: "" } : { title: t.reminder, body: str("title") };
    case "plan_invitation": return { title: fmt(str("event") === "rescheduled" ? t.plan_rescheduled : t.plan_invitation, { name }), body: str("title") };
    case "invitation_response": {
      const ev = str("event") as "accepted" | "declined" | "cancelled";
      return { title: fmt(t.invitation_response, { name }), body: `${d.events[ev] ?? ""} · ${str("title")}` };
    }
    case "weekly_catchup": return str("event") === "prompt" ? { title: t.weekly_prompt, body: d.updates.catchUpBody } : { title: fmt(t.weekly_catchup, { name }), body: "" };
    case "connection_status": {
      const s = str("status") as keyof typeof d.status;
      return { title: fmt(t.connection_status, { name, status: typeof d.status[s] === "string" ? (d.status[s] as string) : "" }), body: str("message") };
    }
    case "member_joined": return { title: fmt(t.member_joined, { name }), body: "" };
    case "adventure": {
      const ev = str("event") as keyof typeof t.adventureEvents;
      const verb = t.adventureEvents[ev] ?? t.adventureEvents.proposed;
      return { title: fmt(t.adventure, { name, title: verb }), body: ev === "note" ? `${str("title")} · ${str("preview")}` : str("title") };
    }
    case "letter": return { title: data.own ? t.letterBoth : t.letter, body: "" };
    case "moment": {
      const kind = str("kind");
      return { title: fmt(kind === "song" ? t.momentSong : kind === "photo" ? t.momentPhoto : t.moment, { name }), body: str("preview") };
    }
    case "celebration": return str("event") === "streak"
      ? { title: fmt(t.celebrationStreak, { n: typeof data.days === "number" ? data.days : 0 }), body: "" }
      : { title: fmt(t.celebrationAdventure, { title: str("title") }), body: "" };
    default: return { title: d.app.name, body: "" };
  }
}

export function NotificationsPage() {
  const now = useNow();
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const router = useRouter();
  const nameOf = useNameOf();
  const q = useQuery({
    queryKey: ["notifications", "list"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("notifications").select("id, actor_id, type, data, url, read_at, created_at")
        .eq("recipient_id", app.userId).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data as Note[];
    },
  });
  const markAll = useMutation({
    mutationFn: async () => { const { error } = await supabaseBrowser().rpc("mark_all_notifications_read"); if (error) throw error; },
    // Only the badge refreshes: what was new stays marked as new for this visit.
    onSettled: () => qc.invalidateQueries({ queryKey: ["notifications", "unread"] }),
  });
  const hasUnread = !!q.data?.some((n) => !n.read_at);
  // Seeing the list is reading it: clear the badge shortly after the page is shown.
  const { mutate: markAllRead } = markAll;
  useEffect(() => {
    if (!hasUnread) return;
    const t = setTimeout(() => markAllRead(), 1500);
    return () => clearTimeout(t);
  }, [hasUnread, markAllRead]);
  const open = (n: Note) => { if (n.url) router.push(n.url); };

  const groups = useMemo(() => {
    const today = dateInZone(now, app.me.timezone);
    const out: { key: string; label: string; items: Note[] }[] = [];
    for (const n of q.data ?? []) {
      const day = dateInZone(Date.parse(n.created_at), app.me.timezone);
      const label = day === today ? d.common.today : day === addDays(today, -1) ? d.common.yesterday
        : formatDay(day, locale, { weekday: "long", day: "numeric", month: "long" });
      const last = out[out.length - 1];
      if (last?.key === day) last.items.push(n); else out.push({ key: day, label, items: [n] });
    }
    return out;
  }, [q.data, now, app.me.timezone, d, locale]);

  return (
    <>
      <PageHeader title={d.notifications.title} subtitle={d.notifications.intro} />
      {q.isLoading ? <Skeleton lines={6} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <EmptyState title={d.notifications.emptyTitle} body={d.notifications.empty} />
      ) : (
        <div className="space-y-10">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h2 className="serif mb-2 text-sm italic text-sand">{g.label}</h2>
              <ul className="divide-y divide-line-soft border-y rule-soft">
                {g.items.map((n) => {
                  const { title, body } = notificationText(n, d, fmt, nameOf(n.actor_id));
                  const fresh = !n.read_at;
                  return (
                    <li key={n.id}>
                      <button type="button" onClick={() => open(n)} disabled={!n.url}
                        className="row-link -mx-3 flex w-[calc(100%+1.5rem)] items-start gap-4 px-3 py-4 text-start disabled:cursor-default">
                        <MemberAvatar id={n.actor_id} size={34} />
                        <span className="min-w-0 flex-1">
                          <span className={cx("block leading-snug", fresh ? "text-cream" : "text-sand")}>{title}</span>
                          {body ? <span className="serif mt-0.5 block truncate text-[1.02rem] italic text-muted">{body}</span> : null}
                          <span className="mt-1 block text-xs text-muted">{formatRelative(n.created_at, now, locale)}</span>
                        </span>
                        {fresh ? <span className="mt-2 size-2 shrink-0 rounded-full bg-rose"><span className="sr-only">{d.home.unread}</span></span> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
