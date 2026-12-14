"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { addDays, dateInZone, formatDateTime, formatDay, timeInZone, timeToMinutes, zonedToUtc } from "@/lib/time";
import { Badge, Button, Chip, cx, EmptyState, ErrorState, Field, IconButton, Section, Segmented, Sheet, Skeleton } from "@/components/ui";
import { IconLock, IconPlus, IconTrash, IconX } from "@/components/icons";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { useAvailability, useMyNotes, type AvailabilityRow } from "./data";
import type { Kind } from "@/lib/availability";
import type { Insert } from "@/lib/db";
import { useNow } from "@/lib/use-now";

const KIND_STYLE: Record<Kind, string> = { free: "bg-positive", tentative: "bg-lavender", busy: "bg-muted" };

export function KindDot({ kind }: { kind: Kind }) {
  return <span aria-hidden className={cx("inline-block size-2 rounded-full", KIND_STYLE[kind])} />;
}

export function MyAvailability() {
  const now = useNow();
  const { d, fmt } = useI18n();
  const app = useApp();
  const q = useAvailability();
  const notes = useMyNotes();
  const [editing, setEditing] = useState<AvailabilityRow | null>(null);
  const [open, setOpen] = useState(false);
  const mine = (q.data ?? []).filter((e) => e.user_id === app.userId);
  const weekly = mine.filter((e) => e.recurrence === "weekly").sort((a, b) => (a.weekday! - b.weekday!) || a.start_time!.localeCompare(b.start_time!));
  const once = mine.filter((e) => e.recurrence === "once" && Date.parse(e.ends_at!) > now).sort((a, b) => a.starts_at!.localeCompare(b.starts_at!));
  const edit = (e: AvailabilityRow | null) => { setEditing(e); setOpen(true); };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{fmt(d.time.timezoneNote, { tz: app.me.timezone })}</p>
        <Button size="sm" onClick={() => edit(null)}><IconPlus size={18} />{d.time.addAvailability}</Button>
      </div>
      {q.isLoading ? <Skeleton lines={5} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !mine.length ? (
        <EmptyState title={d.time.noAvailability} body={d.time.noAvailabilityHelp}
          action={<Button variant="secondary" onClick={() => edit(null)}>{d.time.addAvailability}</Button>} />
      ) : (
        <>
          <Section title={d.time.weekly}>
            {weekly.length ? (
              <ul className="divide-y divide-line">
                {weekly.map((e) => <EntryRow key={e.id} e={e} note={notes.data?.get(e.id)} onEdit={() => edit(e)} />)}
              </ul>
            ) : <p className="text-sm text-muted">—</p>}
          </Section>
          <Section title={d.time.once}>
            <p className="mb-2 text-sm text-muted">{d.time.exceptionHelp}</p>
            {once.length ? (
              <ul className="divide-y divide-line">
                {once.map((e) => <EntryRow key={e.id} e={e} note={notes.data?.get(e.id)} onEdit={() => edit(e)} />)}
              </ul>
            ) : null}
          </Section>
        </>
      )}
      <AvailabilitySheet open={open} onClose={() => setOpen(false)} editing={editing} note={editing ? notes.data?.get(editing.id) : undefined} />
    </div>
  );
}

function EntryRow({ e, note, onEdit }: { e: AvailabilityRow; note?: string; onEdit: () => void }) {
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabaseBrowser().from("availability").delete().eq("id", e.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["availability"] }),
    onError: (err) => toast(errorMessage(err, d), "error"),
  });
  const crosses = e.recurrence === "weekly" && e.end_time!.slice(0, 5) <= e.start_time!.slice(0, 5);
  const otherTz = e.timezone !== app.me.timezone;
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="mt-2"><KindDot kind={e.kind} /></span>
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-start">
        <p>
          {e.recurrence === "weekly"
            ? <>{d.time.weekdaysLong[e.weekday!]} · {e.start_time!.slice(0, 5)}–{e.end_time!.slice(0, 5)}{crosses ? " (+1)" : ""}</>
            : <>{formatDateTime(e.starts_at!, app.me.timezone, locale)} – {timeInZone(Date.parse(e.ends_at!), app.me.timezone)}</>}
        </p>
        <p className="text-sm text-muted">
          {d.time[e.kind]}{e.label ? ` · ${e.label}` : ""}{otherTz ? ` · ${e.timezone}` : ""}
          {e.skip_dates?.length ? ` · ${d.time.skipped}: ${e.skip_dates.map((s) => formatDay(s, locale, { day: "numeric", month: "short" })).join(", ")}` : ""}
        </p>
        {note ? <p className="mt-1 flex items-center gap-1 text-sm text-lilac"><IconLock size={14} />{note}</p> : null}
      </button>
      <IconButton label={d.time.deleteEntry} className="size-8 hover:text-danger" onClick={() => { if (confirm(d.common.confirmDelete)) remove.mutate(); }}>
        <IconTrash size={16} />
      </IconButton>
    </li>
  );
}

export function AvailabilitySheet(props: Parameters<typeof AvailabilitySheetBody>[0]) {
  // Mounted only while open, so every opening starts from fresh form state.
  return props.open ? <AvailabilitySheetBody {...props} /> : null;
}

function AvailabilitySheetBody({ open, onClose, editing, note, presetDate }: {
  open: boolean; onClose: () => void; editing: AvailabilityRow | null; note?: string; presetDate?: string;
}) {
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const tz = app.me.timezone;
  const [today] = useState(() => dateInZone(Date.now(), tz));
  const init = () => editing ? {
    kind: editing.kind, recurrence: editing.recurrence, days: editing.weekday != null ? [editing.weekday] : [],
    date: editing.starts_at ? dateInZone(Date.parse(editing.starts_at), tz) : today,
    endDate: editing.ends_at ? dateInZone(Date.parse(editing.ends_at), tz) : today,
    start: editing.start_time?.slice(0, 5) ?? (editing.starts_at ? timeInZone(Date.parse(editing.starts_at), tz) : "18:00"),
    end: editing.end_time?.slice(0, 5) ?? (editing.ends_at ? timeInZone(Date.parse(editing.ends_at), tz) : "21:00"),
    label: editing.label ?? "", note: note ?? "", validFrom: editing.valid_from ?? "", validUntil: editing.valid_until ?? "",
    skip: editing.skip_dates ?? [], skipInput: "",
  } : {
    kind: "free" as Kind, recurrence: (presetDate ? "once" : "weekly") as "weekly" | "once", days: [] as number[],
    date: presetDate ?? today, endDate: presetDate ?? today, start: "18:00", end: "21:00", label: "", note: "", validFrom: "", validUntil: "",
    skip: [] as string[], skipInput: "",
  };
  const [f, setF] = useState(init);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      const sb = supabaseBrowser();
      const base = { kind: f.kind as Kind, label: f.label.trim().slice(0, 60) || null, timezone: tz };
      let rows: Omit<Insert<"availability">, "user_id" | "space_id">[];
      if (f.recurrence === "weekly") {
        if (!f.days.length) throw new Error(d.time.pickDay);
        if (f.start === f.end) throw new Error(d.time.invalidRange);
        if (f.validFrom && f.validUntil && f.validUntil < f.validFrom) throw new Error(d.time.invalidRange);
        rows = f.days.map((wd) => ({
          ...base, recurrence: "weekly" as const, weekday: wd, start_time: f.start, end_time: f.end,
          valid_from: f.validFrom || null, valid_until: f.validUntil || null, skip_dates: f.skip, starts_at: null, ends_at: null,
        }));
      } else {
        const s = zonedToUtc(f.date, f.start, tz);
        let e = zonedToUtc(f.endDate, f.end, tz);
        if (f.endDate === f.date && timeToMinutes(f.end) <= timeToMinutes(f.start)) e = zonedToUtc(addDays(f.date, 1), f.end, tz);
        if (e <= s) throw new Error(d.time.invalidRange);
        rows = [{ ...base, recurrence: "once" as const, starts_at: new Date(s).toISOString(), ends_at: new Date(e).toISOString(),
          weekday: null, start_time: null, end_time: null, valid_from: null, valid_until: null, skip_dates: [] }];
      }
      let ids: string[];
      if (editing) {
        const { error } = await sb.from("availability").update(rows[0]).eq("id", editing.id);
        if (error) throw error;
        ids = [editing.id];
        if (rows.length > 1) {
          const { data, error: e2 } = await sb.from("availability")
            .insert(rows.slice(1).map((r) => ({ ...r, user_id: app.userId, space_id: app.spaceId }))).select("id");
          if (e2) throw e2;
          ids.push(...data.map((x) => x.id));
        }
      } else {
        const { data, error } = await sb.from("availability")
          .insert(rows.map((r) => ({ ...r, user_id: app.userId, space_id: app.spaceId }))).select("id");
        if (error) throw error;
        ids = data.map((x) => x.id);
      }
      const text = f.note.trim().slice(0, 500);
      if (text) {
        const { error } = await sb.from("availability_notes").upsert(ids.map((id) => ({ availability_id: id, user_id: app.userId, note: text })));
        if (error) throw error;
      } else if (editing && note) {
        await sb.from("availability_notes").delete().eq("availability_id", editing.id);
      }
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["availability"] }); onClose(); },
    onError: (e) => setError(e instanceof Error && !("code" in e) ? e.message : errorMessage(e, d)),
  });

  const crosses = f.recurrence === "weekly" && f.end <= f.start && f.end !== f.start;
  return (
    <Sheet open={open} onClose={onClose} title={editing ? d.time.editAvailability : d.time.addAvailability}
      footer={<Button type="submit" form="avail-form" block loading={save.isPending}>{d.common.save}</Button>}>
      <form id="avail-form" className="space-y-5" onSubmit={(e) => { e.preventDefault(); setError(null); save.mutate(); }}>
        <div>
          <p className="mb-1.5 text-sm font-medium text-lilac">{d.time.kind}</p>
          <Segmented label={d.time.kind} value={f.kind} onChange={(v) => set("kind", v)} options={(["free", "tentative", "busy"] as Kind[]).map((k) => ({
            value: k, label: <span className="inline-flex items-center gap-1.5"><KindDot kind={k} />{d.time[k]}</span>,
          }))} />
        </div>
        {!editing ? (
          <div>
            <p className="mb-1.5 text-sm font-medium text-lilac">{d.time.repeat}</p>
            <Segmented label={d.time.repeat} value={f.recurrence} onChange={(v) => set("recurrence", v)}
              options={[{ value: "weekly", label: d.time.weekly }, { value: "once", label: d.time.once }]} />
          </div>
        ) : null}
        {f.recurrence === "weekly" ? (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-lilac">{d.time.days}</legend>
            <div className="flex flex-wrap gap-1.5">
              {d.time.weekdays.map((w, i) => (
                <Chip key={i} active={f.days.includes(i)} onClick={() => set("days", editing ? [i] : f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i])}>{w}</Chip>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label={d.time.date} htmlFor="av-date">
              <input id="av-date" type="date" className="field" value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value, endDate: x.endDate < e.target.value ? e.target.value : x.endDate }))} />
            </Field>
            <Field label={d.time.endDate} htmlFor="av-end-date">
              <input id="av-end-date" type="date" className="field" min={f.date} value={f.endDate} onChange={(e) => set("endDate", e.target.value)} />
            </Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={d.time.start} htmlFor="av-start">
            <input id="av-start" type="time" step={900} className="field" value={f.start} onChange={(e) => set("start", e.target.value)} />
          </Field>
          <Field label={d.time.end} htmlFor="av-end" help={crosses ? d.time.crossesMidnight : undefined}>
            <input id="av-end" type="time" step={900} className="field" value={f.end} onChange={(e) => set("end", e.target.value)} />
          </Field>
        </div>
        <Field label={d.time.label} htmlFor="av-label" optional>
          <input id="av-label" className="field" maxLength={60} placeholder={d.time.labelPlaceholder} value={f.label} onChange={(e) => set("label", e.target.value)} />
        </Field>
        {f.recurrence === "weekly" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label={d.time.validFrom} htmlFor="av-from" optional>
                <input id="av-from" type="date" className="field" value={f.validFrom} onChange={(e) => set("validFrom", e.target.value)} />
              </Field>
              <Field label={d.time.validUntil} htmlFor="av-until" optional>
                <input id="av-until" type="date" className="field" value={f.validUntil} onChange={(e) => set("validUntil", e.target.value)} />
              </Field>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-lilac">{d.time.skipDate}</p>
              <div className="flex gap-2">
                <label htmlFor="av-skip" className="sr-only">{d.time.skipDate}</label>
                <input id="av-skip" type="date" className="field" min={today} value={f.skipInput} onChange={(e) => set("skipInput", e.target.value)} />
                <Button variant="secondary" disabled={!f.skipInput || f.skip.includes(f.skipInput)}
                  onClick={() => setF((x) => ({ ...x, skip: [...x.skip, x.skipInput].sort(), skipInput: "" }))}>{d.common.add}</Button>
              </div>
              {f.skip.length ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {f.skip.map((s) => (
                    <li key={s}><Badge tone="muted">{formatDay(s, locale, { day: "numeric", month: "short" })}
                      <button type="button" aria-label={d.common.delete} className="ms-1" onClick={() => set("skip", f.skip.filter((x) => x !== s))}><IconX size={12} /></button>
                    </Badge></li>
                  ))}
                </ul>
              ) : null}
            </div>
          </>
        ) : null}
        <Field label={d.time.privateNote} htmlFor="av-note" optional help={d.time.privateNoteHelp}>
          <input id="av-note" className="field" maxLength={500} value={f.note} onChange={(e) => set("note", e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </form>
    </Sheet>
  );
}
