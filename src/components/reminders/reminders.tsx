"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { dateInZone, formatDay, formatTime } from "@/lib/time";
import { Badge, Button, cx, EmptyState, ErrorState, Field, IconButton, PageHeader, Section, Segmented, Sheet, Skeleton, Toggle } from "@/components/ui";
import { IconCheck, IconPlus, IconTrash } from "@/components/icons";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

export const CATEGORIES = ["important", "birthday", "appointment", "errand", "bill", "health", "other"] as const;
type Category = (typeof CATEGORIES)[number];
const BEFORE = [0, 15, 60, 180, 1440];

export interface Reminder {
  id: string; created_by: string | null; assignee_id: string | null; title: string; description: string | null;
  category: Category; due_date: string; due_time: string | null; timezone: string; due_at: string; notify: boolean;
  notify_minutes_before: number; completed_at: string | null; acknowledged_at: string | null; acknowledged_by: string | null;
  rescheduled_count: number;
}

const SELECT = "id, created_by, assignee_id, title, description, category, due_date, due_time, timezone, due_at, notify, notify_minutes_before, completed_at, acknowledged_at, acknowledged_by, rescheduled_count";

export function useReminders() {
  return useQuery({
    queryKey: ["reminders"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("reminders").select(SELECT).order("due_at").limit(300);
      if (error) throw error;
      return data as Reminder[];
    },
  });
}

export function ReminderWhen({ r }: { r: Reminder }) {
  const now = useNow();
  const { d, locale } = useI18n();
  const { me } = useApp();
  const today = dateInZone(now, me.timezone);
  const day = r.due_time ? dateInZone(Date.parse(r.due_at), me.timezone) : r.due_date;
  const label = day === today ? d.common.today : formatDay(day, locale, { weekday: "short", day: "numeric", month: "short" });
  return <>{label}{r.due_time ? ` · ${formatTime(r.due_at, me.timezone, locale)}` : ""}</>;
}

function ReminderItem({ r, onEdit }: { r: Reminder; onEdit: (r: Reminder) => void }) {
  const { d, fmt } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const nameOf = useNameOf();
  const done = !!r.completed_at;
  const mutate = useMutation({
    mutationFn: async (patch: { completed_at?: string | null; acknowledged_at?: string }) => {
      const { error } = await supabaseBrowser().from("reminders").update(patch).eq("id", r.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["reminders"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabaseBrowser().from("reminders").delete().eq("id", r.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["reminders"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const forWhom = r.assignee_id ? (r.assignee_id === app.userId ? d.reminders.forMe : nameOf(r.assignee_id)) : d.reminders.forBoth;
  const needsAck = !done && r.created_by !== app.userId && !r.acknowledged_at;

  return (
    <li className="flex items-start gap-4 py-4">
      <button type="button" role="checkbox" aria-checked={done} aria-label={done ? d.reminders.reopen : d.reminders.complete}
        onClick={() => mutate.mutate({ completed_at: done ? null : new Date().toISOString() })}
        className={cx("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] transition-all duration-300",
          done ? "pop border-positive bg-positive text-ink" : "border-sand/50 hover:border-lavender hover:bg-lavender/10")}>
        {done ? <IconCheck size={15} /> : null}
      </button>
      <button type="button" className="min-w-0 flex-1 text-start" onClick={() => onEdit(r)}>
        <p className={cx("serif text-[1.15rem] leading-snug transition-colors", done && "text-muted line-through decoration-muted/50")}>{r.title}</p>
        <p className="mt-0.5 text-sm text-muted">
          <ReminderWhen r={r} /> · {d.reminders.categories[r.category]} · {forWhom}
          {r.rescheduled_count ? ` · ${fmt(d.reminders.rescheduled, { n: r.rescheduled_count })}` : ""}
        </p>
        {r.description ? <p className="mt-1 line-clamp-2 text-sm text-muted">{r.description}</p> : null}
        <p className="mt-1 text-xs text-muted">
          {r.created_by !== app.userId ? fmt(d.reminders.addedBy, { name: nameOf(r.created_by) }) : null}
          {r.created_by === app.userId && r.acknowledged_at ? fmt(d.reminders.acknowledged, { name: nameOf(r.acknowledged_by) }) : null}
        </p>
      </button>
      {needsAck ? <Button size="sm" variant="secondary" onClick={() => mutate.mutate({ acknowledged_at: new Date().toISOString() })}>{d.reminders.acknowledge}</Button> : null}
      {r.created_by === app.userId ? (
        <IconButton label={d.common.delete} className="size-8 hover:text-danger" onClick={() => { if (confirm(d.common.confirmDelete)) remove.mutate(); }}>
          <IconTrash size={16} />
        </IconButton>
      ) : null}
    </li>
  );
}

export function ReminderForm(props: Parameters<typeof ReminderFormBody>[0]) {
  // Mounted only while open, so every opening starts from fresh form state.
  return props.open ? <ReminderFormBody {...props} /> : null;
}

function ReminderFormBody({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Reminder | null }) {
  const { d, fmt } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const tz = app.me.timezone;
  const blank = () => ({
    title: "", description: "", category: "other" as Category, due_date: dateInZone(Date.now(), tz), due_time: "",
    assignee: "both" as "me" | "them" | "both", notify: true, before: 0,
  });
  const [f, setF] = useState(() => editing ? {
    title: editing.title, description: editing.description ?? "", category: editing.category, due_date: editing.due_date,
    due_time: editing.due_time?.slice(0, 5) ?? "",
    assignee: (editing.assignee_id ? (editing.assignee_id === app.userId ? "me" : "them") : "both") as "me" | "them" | "both",
    notify: editing.notify, before: editing.notify_minutes_before,
  } : blank());
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      if (!f.title.trim()) throw new Error("title");
      const values = {
        title: f.title.trim().slice(0, 120), description: f.description.trim().slice(0, 2000) || null, category: f.category,
        due_date: f.due_date, due_time: f.due_time || null, timezone: tz,
        assignee_id: f.assignee === "me" ? app.userId : f.assignee === "them" ? app.partner?.id ?? null : null,
        notify: f.notify, notify_minutes_before: f.before,
      };
      const sb = supabaseBrowser();
      const { error } = editing
        ? await sb.from("reminders").update(values).eq("id", editing.id)
        : await sb.from("reminders").insert({ ...values, space_id: app.spaceId, created_by: app.userId });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["reminders"] }); onClose(); },
    onError: (e) => setError((e as Error).message === "title" ? d.common.required : errorMessage(e, d)),
  });

  const set = <K extends keyof ReturnType<typeof blank>>(k: K, v: ReturnType<typeof blank>[K]) => setF((x) => ({ ...x, [k]: v }));
  const beforeLabel = (n: number) => n === 0 ? d.reminders.atTime : n === 1440 ? d.reminders.dayBefore : n >= 60 ? fmt(d.reminders.hoursBefore, { n: n / 60 }) : fmt(d.reminders.minutesBefore, { n });

  return (
    <Sheet open={open} onClose={onClose} title={editing ? d.reminders.edit : d.reminders.add}
      footer={<Button type="submit" form="reminder-form" block loading={save.isPending}>{d.common.save}</Button>}>
      <form id="reminder-form" className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={d.reminders.titleLabel} htmlFor="r-title">
          <input id="r-title" className="field" maxLength={120} placeholder={d.reminders.titlePlaceholder} value={f.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={d.reminders.date} htmlFor="r-date">
            <input id="r-date" type="date" required className="field" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} />
          </Field>
          <Field label={d.reminders.time} htmlFor="r-time" optional>
            <input id="r-time" type="time" className="field" value={f.due_time} onChange={(e) => set("due_time", e.target.value)} />
          </Field>
        </div>
        <Field label={d.reminders.category} htmlFor="r-cat">
          <select id="r-cat" className="field" value={f.category} onChange={(e) => set("category", e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{d.reminders.categories[c]}</option>)}
          </select>
        </Field>
        <div>
          <p className="mb-2 text-sm font-medium text-sand">{d.reminders.for}</p>
          <Segmented label={d.reminders.for} value={f.assignee} onChange={(v) => set("assignee", v)} options={[
            { value: "both", label: d.reminders.forBoth }, { value: "me", label: d.reminders.forMe },
            ...(app.partner ? [{ value: "them" as const, label: fmt(d.reminders.forThem, { name: app.partner.display_name }) }] : []),
          ]} />
        </div>
        <Field label={d.reminders.description} htmlFor="r-desc" optional>
          <textarea id="r-desc" rows={2} maxLength={2000} className="field" value={f.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="border-t rule-soft">
          <Toggle label={d.reminders.notify} checked={f.notify} onChange={(v) => set("notify", v)} />
          {f.notify ? (
            <Field label={d.reminders.notifyBefore} htmlFor="r-before">
              <select id="r-before" className="field" value={f.before} onChange={(e) => set("before", Number(e.target.value))}>
                {BEFORE.map((n) => <option key={n} value={n}>{beforeLabel(n)}</option>)}
              </select>
            </Field>
          ) : null}
        </div>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </form>
    </Sheet>
  );
}

export function RemindersPage() {
  const { d } = useI18n();
  const params = useSearchParams();
  const { me } = useApp();
  const q = useReminders();
  const [open, setOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Reminder | null>(null);
  const now = useNow();
  const items = q.data ?? [];
  const pending = items.filter((r) => !r.completed_at);
  const upcoming = pending.filter((r) => Date.parse(r.due_at) >= now || (!r.due_time && r.due_date >= dateInZone(now, me.timezone)));
  const earlier = pending.filter((r) => !upcoming.includes(r));
  const done = items.filter((r) => r.completed_at).sort((a, b) => Date.parse(b.completed_at!) - Date.parse(a.completed_at!)).slice(0, 20);
  const edit = (r: Reminder) => { setEditing(r); setOpen(true); };

  return (
    <>
      <PageHeader title={d.reminders.title}
        subtitle={d.reminders.intro}
        action={<Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><IconPlus size={18} />{d.reminders.add}</Button>} />
      {q.isLoading ? <Skeleton lines={6} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !items.length ? (
        <EmptyState title={d.reminders.emptyTitle} body={d.reminders.empty} tone="sage" action={<Button variant="secondary" onClick={() => setOpen(true)}>{d.reminders.add}</Button>} />
      ) : (
        <div className="space-y-12">
          {earlier.length ? <Section title={<>{d.reminders.overdue} <Badge tone="warn">{earlier.length}</Badge></>}><ul className="divide-y divide-line-soft">{earlier.map((r) => <ReminderItem key={r.id} r={r} onEdit={edit} />)}</ul></Section> : null}
          <Section title={d.reminders.upcoming}>
            {upcoming.length ? <ul className="divide-y divide-line-soft">{upcoming.map((r) => <ReminderItem key={r.id} r={r} onEdit={edit} />)}</ul> : <p className="serif text-lg italic text-sand">{d.home.noReminders}</p>}
          </Section>
          {done.length ? <Section title={d.reminders.done}><ul className="divide-y divide-line-soft">{done.map((r) => <ReminderItem key={r.id} r={r} onEdit={edit} />)}</ul></Section> : null}
        </div>
      )}
      <ReminderForm open={open} onClose={() => { setOpen(false); setEditing(null); }} editing={editing} />
    </>
  );
}

/** Compact list for Home. */
export function UpcomingReminders({ limit = 3 }: { limit?: number }) {
  const { d } = useI18n();
  const q = useReminders();
  if (q.isLoading) return <Skeleton lines={2} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  const list = (q.data ?? []).filter((r) => !r.completed_at).slice(0, limit);
  if (!list.length) return <p className="serif text-lg italic text-sand">{d.home.noReminders}</p>;
  return (
    <ul className="divide-y divide-line-soft border-y rule-soft">
      {list.map((r) => (
        <li key={r.id}>
          <Link href="/reminders" className="row-link -mx-3 flex items-center gap-4 px-3 py-3.5">
            <span aria-hidden className="size-5 shrink-0 rounded-full border-[1.5px] border-sand/50" />
            <span className="serif min-w-0 flex-1 truncate text-lg">{r.title}</span>
            <span className="shrink-0 text-sm text-sand"><ReminderWhen r={r} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

