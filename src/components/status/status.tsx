"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { formatRelative } from "@/lib/time";
import { Button, cx, Sheet, Skeleton } from "@/components/ui";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

export type ConnState = "available" | "busy" | "thinking_of_you" | "lets_catch_up" | "need_you";
export const STATES: ConnState[] = ["available", "busy", "thinking_of_you", "lets_catch_up", "need_you"];
export const STATE_DOT: Record<ConnState, string> = {
  available: "bg-positive", busy: "bg-muted", thinking_of_you: "bg-lilac", lets_catch_up: "bg-lavender", need_you: "bg-rose",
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

/** One line: the friend's status (chat header). */
export function PartnerStatusLine({ compact }: { compact?: boolean }) {
  const { d, fmt, locale } = useI18n();
  const { partner } = useApp();
  const { data } = useStatuses();
  const now = useNow();
  const row = data?.find((r) => r.user_id === partner?.id);
  if (!partner || !row) return compact ? <p className="text-xs text-muted">{d.status.none}</p> : null;
  return (
    <p className={cx("flex min-w-0 items-center gap-1.5 text-muted", compact ? "text-xs" : "text-sm")}>
      <span className={cx("size-1.5 shrink-0 rounded-full", STATE_DOT[row.status])} aria-hidden />
      <span className="shrink-0 text-lilac">{d.status[row.status]}</span>
      {row.message ? <span className="truncate">· {row.message}</span> : null}
      <span className="shrink-0">· {fmt(d.status.setAt, { time: formatRelative(row.updated_at, now, locale) })}</span>
    </p>
  );
}

/** The friend's status as their own words, set large. */
export function PartnerStatusQuote() {
  const { d, fmt, locale } = useI18n();
  const { partner } = useApp();
  const { data, isLoading } = useStatuses();
  const now = useNow();
  if (!partner) return null;
  if (isLoading) return <Skeleton lines={2} />;
  const row = data?.find((r) => r.user_id === partner.id);
  if (!row) {
    return <p className="serif text-xl italic text-sand">{fmt(d.status.partnerNone, { name: partner.display_name })}</p>;
  }
  const urgent = row.status === "need_you";
  return (
    <figure className={cx("rise rise-2", urgent && "border-s-2 border-rose ps-4")}>
      <blockquote className={cx("display text-[2.1rem] leading-[1.1] sm:text-[2.6rem]", urgent ? "text-rose" : "text-cream")}>
        <span aria-hidden className="text-lavender">“</span><em className={urgent ? "!text-rose" : ""}>{d.status[row.status]}</em><span aria-hidden className="text-lavender">”</span>
      </blockquote>
      {row.message ? <p className="serif mt-3 text-lg leading-snug text-sand">{row.message}</p> : null}
      <figcaption className="mt-3 flex items-center gap-2 text-sm text-muted">
        <span className={cx("size-1.5 rounded-full", STATE_DOT[row.status])} aria-hidden />
        <span>{partner.display_name}, {formatRelative(row.updated_at, now, locale)}</span>
      </figcaption>
    </figure>
  );
}

/** Your own status: a sentence with a way to change it. Nothing is ever inferred. */
export function MyStatus() {
  const { d } = useI18n();
  const app = useApp();
  const { data, isLoading } = useStatuses();
  const [open, setOpen] = useState(false);
  const mine = data?.find((r) => r.user_id === app.userId);
  if (isLoading) return <Skeleton lines={1} />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="group flex w-full items-center justify-between gap-4 rounded-full border border-line py-2 pe-2 ps-5 text-start transition-colors hover:border-lavender/60">
        <span className="min-w-0">
          <span className="block text-xs text-muted">{d.status.yours}</span>
          <span className="flex items-center gap-2 truncate">
            {mine ? <span className={cx("size-2 shrink-0 rounded-full", STATE_DOT[mine.status])} aria-hidden /> : null}
            <span className="truncate">{mine ? d.status[mine.status] : d.status.setYours}</span>
            {mine?.message ? <span className="truncate text-muted">· {mine.message}</span> : null}
          </span>
        </span>
        <span className="rounded-full bg-panel px-4 py-2 text-sm text-lilac transition-colors group-hover:bg-panel-2">{d.status.change}</span>
      </button>
      <StatusSheet open={open} onClose={() => setOpen(false)} current={mine} />
    </>
  );
}

function StatusSheet(props: { open: boolean; onClose: () => void; current: Row | undefined }) {
  return props.open ? <StatusSheetBody {...props} /> : null;
}

function StatusSheetBody({ open, onClose, current }: { open: boolean; onClose: () => void; current: Row | undefined }) {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState<ConnState>(current?.status ?? "available");
  const [message, setMessage] = useState(current?.message ?? "");
  const save = useMutation({
    mutationFn: async () => {
      const vars = { status, message: message.trim().slice(0, 140) || null };
      const sb = supabaseBrowser();
      const { error } = current
        ? await sb.from("connection_status").update(vars).eq("user_id", app.userId)
        : await sb.from("connection_status").insert({ user_id: app.userId, space_id: app.spaceId, ...vars });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["status"] }); toast(d.status.shared, "success"); onClose(); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  return (
    <Sheet open={open} onClose={onClose} title={d.status.title}
      footer={<Button block loading={save.isPending} onClick={() => save.mutate()}>{d.status.share}</Button>}>
      <div role="radiogroup" aria-label={d.status.title} className="-mx-2 space-y-1">
        {STATES.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => setStatus(s)}
            className={cx("flex w-full items-center gap-4 rounded-[var(--radius-lg)] px-3 py-3 text-start transition-colors",
              status === s ? "bg-panel-2" : "hover:bg-panel-2/60")}>
            <span className={cx("grid size-5 shrink-0 place-items-center rounded-full border", status === s ? "border-lavender" : "border-line")}>
              {status === s ? <span className="size-2.5 rounded-full bg-lavender" /> : null}
            </span>
            <span className="flex-1">
              <span className="serif block text-lg">{d.status[s]}</span>
              <span className="block text-sm text-muted">{d.status.hints[s]}</span>
            </span>
            <span className={cx("size-2 rounded-full", STATE_DOT[s])} aria-hidden />
          </button>
        ))}
      </div>
      <div className="mt-5">
        <label htmlFor="status-msg" className="mb-2 block text-sm font-medium text-sand">{d.status.messageLabel}</label>
        <input id="status-msg" className="field" maxLength={140} placeholder={d.status.messagePlaceholder}
          value={message} onChange={(e) => setMessage(e.target.value)} />
        <p className="mt-3 text-xs text-muted">{d.status.note}</p>
      </div>
    </Sheet>
  );
}
