"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { formatRelative } from "@/lib/time";
import { Button, cx, EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui";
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
    onSettled: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const open = async (n: Note) => {
    if (!n.read_at) {
      await supabaseBrowser().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    }
    if (n.url) router.push(n.url);
  };
  const unread = q.data?.some((n) => !n.read_at);
  return (
    <>
      <PageHeader title={d.notifications.title}
        action={unread ? <Button size="sm" variant="secondary" loading={markAll.isPending} onClick={() => markAll.mutate()}>{d.notifications.markAll}</Button> : null} />
      {q.isLoading ? <Skeleton lines={6} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? <EmptyState body={d.notifications.empty} /> : (
        <ul className="divide-y divide-line border-y rule">
          {q.data.map((n) => {
            const { title, body } = notificationText(n, d, fmt, nameOf(n.actor_id));
            return (
              <li key={n.id}>
                <button type="button" onClick={() => open(n)} className="flex w-full items-start gap-3 py-3.5 text-start hover:bg-panel/40">
                  <span aria-hidden className={cx("mt-2 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-lavender")} />
                  <span className="min-w-0 flex-1">
                    <span className={cx("block", !n.read_at && "font-semibold")}>{title}</span>
                    {body ? <span className="block truncate text-sm text-muted">{body}</span> : null}
                    <span className="block text-xs text-muted">{formatRelative(n.created_at, now, locale)}</span>
                  </span>
                  {!n.read_at ? <span className="sr-only">({d.home.unread})</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
