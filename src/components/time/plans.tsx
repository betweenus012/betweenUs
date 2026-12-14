"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { dateInZone, formatDate, formatDateTime, formatDuration, formatTime, MINUTE, timeInZone, zonedToUtc } from "@/lib/time";
import { BackLink, Badge, Button, EmptyState, ErrorState, Field, PageHeader, Section, Sheet, Skeleton } from "@/components/ui";
import { IconPhone, IconPin, IconPlus } from "@/components/icons";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast";
import { INVITATION_SELECT, useInvitations, type Invitation } from "./data";
import { InvitationForm } from "./invitation-form";
import { useNow } from "@/lib/use-now";

const STATUS_TONE = { pending: "lavender", accepted: "positive", declined: "muted", cancelled: "muted" } as const;

export function EventRow({ e }: { e: Invitation }) {
  const { d, locale } = useI18n();
  const { me } = useApp();
  return (
    <li>
      <Link href={`/time/events/${e.id}`} className="row-link -mx-3 flex items-start gap-4 px-3 py-4">
        <span className="mt-1 grid size-9 shrink-0 place-items-center rounded-full border border-line text-lavender">{e.kind === "call" ? <IconPhone size={17} /> : <IconPin size={17} />}</span>
        <span className="min-w-0 flex-1">
          <span className="serif block truncate text-[1.2rem]">{e.title}</span>
          <span className="mt-0.5 block text-sm text-sand">{formatDateTime(e.starts_at, me.timezone, locale)} · {formatDuration((Date.parse(e.ends_at) - Date.parse(e.starts_at)) / MINUTE, locale)}</span>
        </span>
        <Badge tone={STATUS_TONE[e.status]}>{d.events[e.status]}</Badge>
      </Link>
    </li>
  );
}

export function PlansList() {
  const { d, fmt } = useI18n();
  const app = useApp();
  const q = useInvitations();
  const [open, setOpen] = useState(false);
  const now = useNow();
  const all = q.data ?? [];
  const incoming = all.filter((e) => e.status === "pending" && e.proposed_by !== app.userId && Date.parse(e.ends_at) > now);
  const outgoing = all.filter((e) => e.status === "pending" && e.proposed_by === app.userId && Date.parse(e.ends_at) > now);
  const upcoming = all.filter((e) => e.status === "accepted" && Date.parse(e.ends_at) > now);
  const past = all.filter((e) => !incoming.includes(e) && !outgoing.includes(e) && !upcoming.includes(e)).reverse().slice(0, 20);
  return (
    <div className="space-y-8">
      <Button onClick={() => setOpen(true)}><IconPlus size={18} />{d.events.newInvitation}</Button>
      {q.isLoading ? <Skeleton lines={5} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !all.length ? (
        <EmptyState title={d.events.emptyTitle} body={d.events.noEvents} action={<Button variant="secondary" onClick={() => setOpen(true)}>{d.events.newInvitation}</Button>} />
      ) : (
        <>
          {incoming.length ? <Section title={d.events.incoming}><ul className="divide-y divide-line-soft">{incoming.map((e) => <EventRow key={e.id} e={e} />)}</ul></Section> : null}
          {outgoing.length ? <Section title={fmt(d.events.outgoing, { name: app.partner?.display_name ?? d.common.friend })}><ul className="divide-y divide-line-soft">{outgoing.map((e) => <EventRow key={e.id} e={e} />)}</ul></Section> : null}
          <Section title={d.events.upcoming}>
            {upcoming.length ? <ul className="divide-y divide-line-soft">{upcoming.map((e) => <EventRow key={e.id} e={e} />)}</ul> : <p className="serif text-lg italic text-sand">{d.home.noNext}</p>}
          </Section>
          {past.length ? <Section title={d.events.past}><ul className="divide-y divide-line-soft opacity-80">{past.map((e) => <EventRow key={e.id} e={e} />)}</ul></Section> : null}
        </>
      )}
      <InvitationForm open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function icsEscape(s: string) {
  return s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
}
function icsDate(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function downloadIcs(e: Invitation) {
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Between Us//EN", "BEGIN:VEVENT",
    `UID:${e.id}@between-us`, `DTSTAMP:${icsDate(new Date().toISOString())}`, `DTSTART:${icsDate(e.starts_at)}`, `DTEND:${icsDate(e.ends_at)}`,
    `SUMMARY:${icsEscape(e.title)}`, e.location ? `LOCATION:${icsEscape(e.location)}` : "", e.details ? `DESCRIPTION:${icsEscape(e.details)}` : "",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "between-us.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EventDetail({ id }: { id: string }) {
  const now = useNow();
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const nameOf = useNameOf();
  const [note, setNote] = useState("");
  const [reschedule, setReschedule] = useState(false);
  const q = useQuery({
    queryKey: ["invitations", "one", id],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("plan_invitations").select(INVITATION_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Invitation | null;
    },
  });
  const plan = useQuery({
    queryKey: ["plans", "for-invitation", q.data?.plan_id],
    enabled: !!q.data?.plan_id,
    queryFn: async () => {
      const { data } = await supabaseBrowser().from("shared_plans").select("id, title").eq("id", q.data!.plan_id!).maybeSingle();
      return data;
    },
  });
  const respond = useMutation({
    mutationFn: async (vars: { action: "accept" | "decline" | "cancel" | "reschedule"; starts?: string; ends?: string }) => {
      const { error } = await supabaseBrowser().rpc("respond_to_plan_invitation", {
        p_invitation_id: id, p_action: vars.action, p_starts_at: vars.starts, p_ends_at: vars.ends, p_note: note.trim() || undefined,
      });
      if (error) throw error;
    },
    onSuccess: () => { setNote(""); setReschedule(false); void qc.invalidateQueries({ queryKey: ["invitations"] }); void qc.invalidateQueries({ queryKey: ["plans"] }); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  const back = <BackLink href="/time?tab=plans">{d.time.title}</BackLink>;
  if (q.isLoading) return <>{back}<Skeleton lines={6} /></>;
  if (q.isError) return <>{back}<ErrorState onRetry={() => q.refetch()} /></>;
  const e = q.data;
  if (!e) return <>{back}<EmptyState title={d.errors.notFound} body={d.errors.notFoundBody} /></>;
  const open = (e.status === "pending" || e.status === "accepted") && Date.parse(e.ends_at) > now;
  const canAnswer = e.status === "pending" && e.proposed_by !== app.userId;
  const minutes = (Date.parse(e.ends_at) - Date.parse(e.starts_at)) / MINUTE;
  const otherTz = e.timezone !== app.me.timezone;

  return (
    <>
      <PageHeader back={back} title={e.title}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[e.status]}>{d.events[e.status]}</Badge>
          <span>{e.kind === "call" ? d.events.call : d.events.meetup}</span>
          {e.reschedule_count ? <span>· {d.events.rescheduled}</span> : null}
        </span>} />
      <dl className="space-y-6 border-y rule-soft py-7">
        <div><dt className="eyebrow">{d.events.when}</dt>
          <dd className="display mt-2 text-[2rem]">{formatDate(e.starts_at, app.me.timezone, locale, { weekday: "long", day: "numeric", month: "long" })}</dd>
          <dd className="tabular mt-1 text-lg text-lilac">{formatTime(e.starts_at, app.me.timezone, locale)}–{formatTime(e.ends_at, app.me.timezone, locale)} · {formatDuration(minutes, locale)}</dd>
          {otherTz ? <dd className="text-sm text-muted">{e.timezone}: {formatTime(e.starts_at, e.timezone, locale)}</dd> : null}
        </div>
        {e.location ? <div><dt className="eyebrow">{d.events.location}</dt><dd className="mt-1">{e.location}</dd></div> : null}
        {e.details ? <div><dt className="eyebrow">{d.events.details}</dt><dd className="mt-1 whitespace-pre-wrap">{e.details}</dd></div> : null}
        {plan.data ? <div><dt className="eyebrow">{d.someday.title}</dt><dd className="mt-1"><Link className="link-quiet" href="/someday">{fmt(d.events.fromIdea, { title: plan.data.title })}</Link></dd></div> : null}
        <div><dd className="text-sm text-muted">{fmt(d.events.proposedBy, { name: nameOf(e.proposed_by, d.common.you) })}</dd></div>
        {e.response_note ? <div><dt className="eyebrow">{d.events.note}</dt><dd className="serif mt-2 text-xl italic text-cream">“{e.response_note}” <span className="not-italic text-base text-muted">— {nameOf(e.responded_by ?? e.proposed_by, d.common.you)}</span></dd></div> : null}
      </dl>

      {open ? (
        <div className="mt-8 space-y-5">
          <Field label={d.events.note} htmlFor="resp-note" optional>
            <input id="resp-note" className="field" maxLength={500} placeholder={d.events.notePlaceholder} value={note} onChange={(ev) => setNote(ev.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            {canAnswer ? <>
              <Button loading={respond.isPending && respond.variables?.action === "accept"} onClick={() => respond.mutate({ action: "accept" })}>{d.events.accept}</Button>
              <Button variant="secondary" loading={respond.isPending && respond.variables?.action === "decline"} onClick={() => respond.mutate({ action: "decline" })}>{d.events.decline}</Button>
            </> : null}
            <Button variant="secondary" onClick={() => setReschedule(true)}>{d.events.reschedule}</Button>
            <Button variant="danger" loading={respond.isPending && respond.variables?.action === "cancel"}
              onClick={() => { if (confirm(d.events.confirmCancel)) respond.mutate({ action: "cancel" }); }}>{d.events.cancel}</Button>
          </div>
          {e.status === "accepted" ? <Button variant="ghost" size="sm" onClick={() => downloadIcs(e)}>{d.events.addToCalendar}</Button> : null}
        </div>
      ) : null}
      <RescheduleSheet open={reschedule} onClose={() => setReschedule(false)} e={e} busy={respond.isPending}
        onSubmit={(starts, ends) => respond.mutate({ action: "reschedule", starts, ends })} />
    </>
  );
}

function RescheduleSheet(props: Parameters<typeof RescheduleSheetBody>[0]) {
  // Mounted only while open, so every opening starts from fresh form state.
  return props.open ? <RescheduleSheetBody {...props} /> : null;
}

function RescheduleSheetBody({ open, onClose, e, onSubmit, busy }: { open: boolean; onClose: () => void; e: Invitation; busy: boolean; onSubmit: (s: string, t: string) => void }) {
  const { d, locale } = useI18n();
  const { me } = useApp();
  const tz = me.timezone;
  const minutes = (Date.parse(e.ends_at) - Date.parse(e.starts_at)) / MINUTE;
  const [date, setDate] = useState(dateInZone(Date.parse(e.starts_at), tz));
  const [time, setTime] = useState(timeInZone(Date.parse(e.starts_at), tz));
  const [dur, setDur] = useState(minutes);
  const [today] = useState(() => dateInZone(Date.now(), tz));
  const options = [30, 45, 60, 90, 120, 180, 240].includes(dur) ? [30, 45, 60, 90, 120, 180, 240] : [dur, 30, 60, 120];
  return (
    <Sheet open={open} onClose={onClose} title={d.events.reschedule}
      footer={<Button block loading={busy} onClick={() => {
        const s = zonedToUtc(date, time, tz);
        onSubmit(new Date(s).toISOString(), new Date(s + dur * MINUTE).toISOString());
      }}>{d.events.send}</Button>}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label={d.events.date} htmlFor="rs-date"><input id="rs-date" type="date" className="field" min={today} value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
          <Field label={d.events.start} htmlFor="rs-time"><input id="rs-time" type="time" step={300} className="field" value={time} onChange={(ev) => setTime(ev.target.value)} /></Field>
        </div>
        <Field label={d.events.duration} htmlFor="rs-dur">
          <select id="rs-dur" className="field" value={dur} onChange={(ev) => setDur(Number(ev.target.value))}>
            {options.map((m) => <option key={m} value={m}>{formatDuration(m, locale)}</option>)}
          </select>
        </Field>
      </div>
    </Sheet>
  );
}
