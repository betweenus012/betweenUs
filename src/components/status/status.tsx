"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { formatRelative } from "@/lib/time";
import { Button, cx, Skeleton } from "@/components/ui";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

export type ConnState = "available" | "busy" | "thinking_of_you" | "lets_catch_up" | "need_you";
export const STATES: ConnState[] = ["available", "busy", "thinking_of_you", "lets_catch_up", "need_you"];
export const STATE_DOT: Record<ConnState, string> = {
  available: "bg-positive", busy: "bg-muted", thinking_of_you: "bg-lilac", lets_catch_up: "bg-lavender", need_you: "bg-warn",
};

interface Row { user_id: string; status: ConnState; message: string | null; updated_at: string }

export function useStatuses() {
  return useQuery({
    queryKey: ["status"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("connection_status").select("user_id, status, message, updated_at");
      if (error) throw error;
      return data as Row[];
    },
  });
}

export function PartnerStatusLine({ compact }: { compact?: boolean }) {
  const { d, fmt, locale } = useI18n();
  const { partner } = useApp();
  const { data } = useStatuses();
  const now = useNow();
  const row = data?.find((r) => r.user_id === partner?.id);
  if (!partner || !row) return compact ? <p className="text-xs text-muted">{d.status.none}</p> : null;
  return (
    <p className={cx("flex items-center gap-1.5 text-muted", compact ? "text-xs" : "text-sm")}>
      <span className={cx("size-1.5 rounded-full", STATE_DOT[row.status])} aria-hidden />
      <span className="text-lilac">{d.status[row.status]}</span>
      {row.message ? <span className="truncate">· {row.message}</span> : null}
      <span className="shrink-0">· {fmt(d.status.setAt, { time: formatRelative(row.updated_at, now, locale) })}</span>
    </p>
  );
}

/** Both people's statuses; you choose yours. Nothing is ever inferred. */
export function StatusPanel() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useStatuses();
  const now = useNow();
  const mine = data?.find((r) => r.user_id === app.userId);
  const theirs = data?.find((r) => r.user_id === app.partner?.id);
  const [message, setMessage] = useState(mine?.message ?? "");
  // Keep the draft in sync when my saved note changes (e.g. from another device).
  const [syncedMessage, setSyncedMessage] = useState(mine?.message);
  if (mine?.message !== syncedMessage) {
    setSyncedMessage(mine?.message);
    setMessage(mine?.message ?? "");
  }

  const set = useMutation({
    mutationFn: async (vars: { status: ConnState; message: string | null }) => {
      const sb = supabaseBrowser();
      const { error } = mine
        ? await sb.from("connection_status").update(vars).eq("user_id", app.userId)
        : await sb.from("connection_status").insert({ user_id: app.userId, space_id: app.spaceId, ...vars });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["status"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  if (isLoading) return <Skeleton lines={2} />;
  return (
    <div className="space-y-5">
      {app.partner ? (
        <div>
          <p className="eyebrow mb-1">{fmt(d.status.partnerTitle, { name: app.partner.display_name })}</p>
          {theirs ? (
            <div className={cx("rounded-md", theirs.status === "need_you" && "border border-warn/40 bg-warn/5 p-3")}>
              <p className="display flex items-center gap-2 text-3xl">
                <span className={cx("size-2.5 rounded-full", STATE_DOT[theirs.status])} aria-hidden />{d.status[theirs.status]}
              </p>
              {theirs.message ? <p className="mt-1 text-lilac">“{theirs.message}”</p> : null}
              <p className="mt-1 text-xs text-muted">{fmt(d.status.setAt, { time: formatRelative(theirs.updated_at, now, locale) })}</p>
            </div>
          ) : <p className="text-muted">{d.status.none}</p>}
        </div>
      ) : null}
      <div>
        <p className="eyebrow mb-2" id="my-status">{d.status.title}</p>
        <div role="radiogroup" aria-labelledby="my-status" className="flex flex-wrap gap-2">
          {STATES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={mine?.status === s} disabled={set.isPending}
              onClick={() => set.mutate({ status: s, message: message.trim() || null })}
              className={cx("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                mine?.status === s ? "border-lavender bg-lavender/15 text-cream" : "border-line text-muted hover:text-cream")}>
              <span className={cx("size-1.5 rounded-full", STATE_DOT[s])} aria-hidden />{d.status[s]}
            </button>
          ))}
        </div>
        {mine ? (
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); set.mutate({ status: mine.status, message: message.trim() || null }); }}>
            <label htmlFor="status-msg" className="sr-only">{d.status.messagePlaceholder}</label>
            <input id="status-msg" className="field py-2 text-sm" maxLength={140} placeholder={d.status.messagePlaceholder}
              value={message} onChange={(e) => setMessage(e.target.value)} />
            <Button type="submit" variant="secondary" size="sm" className="h-auto" loading={set.isPending}
              disabled={(mine.message ?? "") === message.trim()}>{d.status.update}</Button>
          </form>
        ) : null}
        <p className="mt-3 text-xs text-muted">{d.status.note}</p>
      </div>
    </div>
  );
}
