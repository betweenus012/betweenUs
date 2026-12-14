"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { addDays, dateInZone, formatDuration, MINUTE, timeInZone, zonedToUtc } from "@/lib/time";
import { Button, Field, Segmented, Sheet } from "@/components/ui";
import { errorMessage } from "@/lib/errors";

export interface InvitationDraft { start?: number; minutes?: number; kind?: "call" | "meetup"; title?: string; planId?: string; location?: string }
const DURATIONS = [30, 45, 60, 90, 120, 180, 240];

export function InvitationForm(props: Parameters<typeof InvitationFormBody>[0]) {
  // Mounted only while open, so every opening starts from fresh form state.
  return props.open ? <InvitationFormBody {...props} /> : null;
}

function InvitationFormBody({ open, onClose, draft }: { open: boolean; onClose: () => void; draft?: InvitationDraft }) {
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const router = useRouter();
  const tz = app.me.timezone;
  const init = () => {
    const start = draft?.start ?? Math.ceil((Date.now() + 60 * MINUTE) / (30 * MINUTE)) * 30 * MINUTE;
    return {
      kind: draft?.kind ?? ("call" as "call" | "meetup"), title: draft?.title ?? "", date: dateInZone(start, tz), time: timeInZone(start, tz),
      minutes: draft?.minutes ? Math.min(240, Math.max(30, draft.minutes)) : 60, location: draft?.location ?? "", details: "",
    };
  };
  const [f, setF] = useState(init);
  const [today] = useState(() => dateInZone(Date.now(), tz));
  const [error, setError] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: async () => {
      if (!f.title.trim()) throw new Error("title");
      const starts = zonedToUtc(f.date, f.time, tz);
      const { data, error } = await supabaseBrowser().rpc("create_plan_invitation", {
        p_kind: f.kind, p_title: f.title.trim().slice(0, 120), p_starts_at: new Date(starts).toISOString(),
        p_ends_at: new Date(starts + f.minutes * MINUTE).toISOString(), p_details: f.details.trim() || undefined,
        p_location: f.location.trim() || undefined, p_timezone: tz, p_plan_id: draft?.planId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => {
      void qc.invalidateQueries({ queryKey: ["invitations"] });
      void qc.invalidateQueries({ queryKey: ["plans"] });
      onClose();
      if (id) router.push(`/time/events/${id}`);
    },
    onError: (e) => setError((e as Error).message === "title" ? d.common.required : errorMessage(e, d)),
  });

  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));
  const durations = DURATIONS.includes(f.minutes) ? DURATIONS : [...DURATIONS, f.minutes].sort((a, b) => a - b);

  return (
    <Sheet open={open} onClose={onClose} title={d.events.newInvitation}
      footer={<Button type="submit" form="inv-form" block loading={send.isPending} loadingText={d.events.sending}>{d.events.send}</Button>}>
      <form id="inv-form" className="space-y-5" onSubmit={(e) => { e.preventDefault(); setError(null); send.mutate(); }}>
        <Segmented label={d.events.kind} value={f.kind} onChange={(v) => set("kind", v)}
          options={[{ value: "call", label: d.events.call }, { value: "meetup", label: d.events.meetup }]} />
        <Field label={d.events.title} htmlFor="inv-title">
          <input id="inv-title" className="field" maxLength={120} value={f.title} onChange={(e) => set("title", e.target.value)}
            placeholder={f.kind === "call" ? d.events.titlePlaceholderCall : d.events.titlePlaceholderMeetup} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={d.events.date} htmlFor="inv-date">
            <input id="inv-date" type="date" className="field" min={today} max={addDays(today, 365)}
              value={f.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          <Field label={d.events.start} htmlFor="inv-time">
            <input id="inv-time" type="time" step={300} className="field" value={f.time} onChange={(e) => set("time", e.target.value)} />
          </Field>
        </div>
        <Field label={d.events.duration} htmlFor="inv-dur">
          <select id="inv-dur" className="field" value={f.minutes} onChange={(e) => set("minutes", Number(e.target.value))}>
            {durations.map((m) => <option key={m} value={m}>{formatDuration(m, locale)}</option>)}
          </select>
        </Field>
        {f.kind === "meetup" ? (
          <Field label={d.events.location} htmlFor="inv-loc" optional>
            <input id="inv-loc" className="field" maxLength={200} value={f.location} onChange={(e) => set("location", e.target.value)} />
          </Field>
        ) : null}
        <Field label={d.events.details} htmlFor="inv-details" optional>
          <textarea id="inv-details" rows={2} maxLength={1000} className="field" value={f.details} onChange={(e) => set("details", e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </form>
    </Sheet>
  );
}
