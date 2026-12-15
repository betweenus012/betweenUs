"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { formatDate } from "@/lib/time";
import { Badge, Button, Chip, cx, EmptyState, ErrorState, Field, IconButton, PageHeader, Segmented, Sheet, Skeleton, Tabs } from "@/components/ui";
import { IconLink, IconPin, IconPlus, IconTrash } from "@/components/icons";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { InvitationForm, type InvitationDraft } from "@/components/time/invitation-form";
import { useInvitations } from "@/components/time/data";
import { useRouter } from "next/navigation";
import { BackLink, Section } from "@/components/ui";
import { Sparkle, StarField } from "@/components/celestial";
import { MemoryComposer, MemoryList } from "@/components/world/memories";
import { saveDraft } from "@/components/world/data";

export const PLAN_CATEGORIES = ["restaurant", "cafe", "travel", "movie_series", "activity", "shopping", "random_idea", "personal_goal"] as const;
export const PLAN_STATUSES = ["idea", "want_to_do", "planned", "completed"] as const;
type Cat = (typeof PLAN_CATEGORIES)[number];
type Status = (typeof PLAN_STATUSES)[number];
interface Plan { id: string; created_by: string | null; title: string; description: string | null; category: Cat; status: Status; priority: number; link: string | null; location: string | null; scheduled_invitation_id: string | null; completed_at: string | null; created_at: string }

const MOOD_FOR: Record<Cat, "cozy" | "adventurous" | "creative" | "relaxing" | "spontaneous" | "nostalgic"> = {
  restaurant: "cozy", cafe: "relaxing", travel: "adventurous", movie_series: "cozy", activity: "adventurous", shopping: "spontaneous", random_idea: "spontaneous", personal_goal: "creative",
};

function Priority({ n }: { n: number }) {
  const { d } = useI18n();
  const label = d.bucket.priorities[String(n) as "1" | "2" | "3"];
  return <span className="inline-flex items-center gap-0.5" title={label} aria-label={label}>{Array.from({ length: 4 - n }).map((_, i) => <Sparkle key={i} size={9} hue={n === 1 ? "sky" : "lilac"} />)}</span>;
}

export function SomedayPage() {
  const { d } = useI18n();
  const [cat, setCat] = useState<Cat | "all">("all");
  const [status, setStatus] = useState<Status | "open" | "all">("open");
  const [editing, setEditing] = useState<Plan | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<InvitationDraft | null>(null);
  const [view, setView] = useState<"dreams" | "lived">("dreams");
  const q = useQuery({
    queryKey: ["plans"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("shared_plans")
        .select("id, created_by, title, description, category, status, priority, link, location, scheduled_invitation_id, completed_at, created_at")
        .order("priority").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Plan[];
    },
  });
  const list = (q.data ?? []).filter((p) => (cat === "all" || p.category === cat) && (status === "all" ? true : status === "open" ? p.status !== "completed" : p.status === status));
  const lived = (q.data ?? []).filter((p) => p.status === "completed").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));

  return (
    <div className="relative">
      <StarField seed={18} count={7} zone="corner" />
      <BackLink href="/world">{d.world.nav}</BackLink>
      <PageHeader title={<>{d.bucket.title.split(" ").slice(0, -1).join(" ")} <em>{d.bucket.title.split(" ").slice(-1)}</em></>} subtitle={d.bucket.intro}
        action={<Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><IconPlus size={18} />{d.someday.add}</Button>} />
      <Tabs className="mb-6" label={d.bucket.title} value={view} onChange={setView}
        options={[{ value: "dreams" as const, label: d.bucket.dreams }, { value: "lived" as const, label: d.bucket.lived, count: lived.length }]} />
      {view === "lived" ? <Scrapbook plans={lived} loading={q.isLoading} /> : <>
      <Tabs className="mb-5" label={d.someday.category} value={cat} onChange={setCat}
        options={[{ value: "all" as const, label: d.someday.all }, ...PLAN_CATEGORIES.map((c) => ({ value: c, label: d.someday.categories[c] }))]} />
      <div className="scroll-x -mx-5 mb-8 flex gap-2 px-5 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label={d.someday.status}>
        <Chip active={status === "open"} onClick={() => setStatus("open")}>{d.someday.open}</Chip>
        {PLAN_STATUSES.map((s) => <Chip key={s} active={status === s} onClick={() => setStatus(s)}>{d.someday.statuses[s]}</Chip>)}
        <Chip active={status === "all"} onClick={() => setStatus("all")}>{d.someday.everything}</Chip>
      </div>
      {q.isLoading ? <Skeleton lines={6} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !list.length ? (
        <EmptyState title={d.someday.emptyTitle} body={d.someday.empty} tone="rose" action={<Button variant="secondary" onClick={() => { setEditing(null); setOpen(true); }}>{d.someday.add}</Button>} />
      ) : (
        <ul className="divide-y divide-line-soft border-y rule-soft">
          {list.map((p) => <PlanItem key={p.id} p={p} onEdit={() => { setEditing(p); setOpen(true); }}
            onSchedule={() => setDraft({ planId: p.id, title: p.title, kind: "meetup", location: p.location ?? undefined })} />)}
        </ul>
      )}
      </>}
      <PlanForm open={open} onClose={() => setOpen(false)} editing={editing} />
      <InvitationForm open={!!draft} onClose={() => setDraft(null)} draft={draft ?? undefined} />
    </div>
  );
}

function Scrapbook({ plans, loading }: { plans: Plan[]; loading: boolean }) {
  const { d, locale } = useI18n();
  const app = useApp();
  if (loading) return <Skeleton lines={4} />;
  if (!plans.length) return <EmptyState body={d.bucket.scrapbookEmpty} tone="rose" />;
  return (
    <div className="space-y-12">
      {plans.map((p) => (
        <Section key={p.id} title={p.title} eyebrow={p.completed_at ? formatDate(p.completed_at, app.me.timezone, locale) : undefined}>
          {p.description ? <p className="mb-4 text-sand">{p.description}</p> : null}
          <MemoryList bucketItemId={p.id} />
          <div className="mt-4"><MemoryComposer bucketItemId={p.id} /></div>
        </Section>
      ))}
    </div>
  );
}

function PlanItem({ p, onEdit, onSchedule }: { p: Plan; onEdit: () => void; onSchedule: () => void }) {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const nameOf = useNameOf();
  const invitations = useInvitations();
  const scheduled = invitations.data?.find((i) => i.id === p.scheduled_invitation_id);
  const router = useRouter();
  const [adventure, setAdventure] = useState(false);
  async function planAdventure() {
    setAdventure(true);
    try {
      const id = await saveDraft(app.spaceId, app.userId, {
        key: p.id, origin: "own", title: p.title, description: p.description ?? "", steps: [], prepare: [], location: p.location,
        mood: MOOD_FOR[p.category], budget: "affordable", place: "out", mode: "in_person", setting: "outdoor", minutes: 180, cover: p.category === "travel" ? "road" : p.category === "cafe" ? "cafe" : p.category === "movie_series" ? "film" : "stars",
      }, { bucket_item_id: p.id });
      router.push(`/world/adventures/${id}`);
    } catch (e) { toast(errorMessage(e, d), "error"); setAdventure(false); }
  }
  const update = useMutation({
    mutationFn: async (status: Status) => {
      const { error } = await supabaseBrowser().from("shared_plans").update({ status }).eq("id", p.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["plans"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabaseBrowser().from("shared_plans").delete().eq("id", p.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["plans"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  return (
    <li className="fade py-5">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-start">
          <p className={cx("serif flex items-center gap-2 text-[1.3rem] leading-snug", p.status === "completed" && "text-muted")}>{p.title}<Priority n={p.priority} /></p>
          <p className="mt-0.5 text-sm text-muted">{d.someday.categories[p.category]} · {fmt(d.someday.addedBy, { name: nameOf(p.created_by, d.common.you) })}</p>
          {p.description ? <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p> : null}
        </button>
        <Badge tone={p.status === "completed" ? "positive" : p.status === "planned" ? "lavender" : "muted"}>{d.someday.statuses[p.status]}</Badge>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {p.location ? <span className="inline-flex items-center gap-1 text-muted"><IconPin size={14} />{p.location}</span> : null}
        {p.link ? <a href={p.link} target="_blank" rel="noopener noreferrer nofollow" className="link-quiet inline-flex items-center gap-1"><IconLink size={14} />{new URL(p.link).hostname}</a> : null}
        {scheduled && scheduled.status !== "cancelled" ? (
          <Link href={`/time/events/${scheduled.id}`} className="link-quiet">{fmt(d.someday.scheduled, { date: formatDate(scheduled.starts_at, app.me.timezone, locale) })}</Link>
        ) : null}
        <span className="flex-1" />
        {p.status !== "completed" && p.status !== "planned" ? <Button size="sm" variant="secondary" onClick={onSchedule}>{d.someday.schedule}</Button> : null}
        {p.status !== "completed" ? <Button size="sm" variant="ghost" loading={adventure} onClick={() => void planAdventure()}>{d.bucket.planIt}</Button> : null}
        {p.status !== "completed" ? <Button size="sm" variant="ghost" onClick={() => update.mutate("completed")}>{d.bucket.markLived}</Button> : null}
        {p.created_by === app.userId ? (
          <IconButton label={d.common.delete} className="size-8 hover:text-danger" onClick={() => { if (confirm(d.common.confirmDelete)) remove.mutate(); }}><IconTrash size={16} /></IconButton>
        ) : null}
      </div>
    </li>
  );
}

function PlanForm(props: Parameters<typeof PlanFormBody>[0]) {
  // Mounted only while open, so every opening starts from fresh form state.
  return props.open ? <PlanFormBody {...props} /> : null;
}

function PlanFormBody({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Plan | null }) {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const init = () => ({
    title: editing?.title ?? "", description: editing?.description ?? "", category: editing?.category ?? ("random_idea" as Cat),
    status: editing?.status ?? ("idea" as Status), link: editing?.link ?? "", location: editing?.location ?? "",
    priority: String(editing?.priority ?? 2) as "1" | "2" | "3",
  });
  const [f, setF] = useState(init);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = useMutation({
    mutationFn: async () => {
      if (!f.title.trim()) throw new Error(d.common.required);
      const link = f.link.trim();
      if (link && !/^https:\/\/[^\s]+$/i.test(link)) throw new Error(d.someday.linkInvalid);
      const values = { title: f.title.trim().slice(0, 120), description: f.description.trim().slice(0, 2000) || null, category: f.category,
        status: f.status, link: link || null, location: f.location.trim().slice(0, 200) || null, priority: Number(f.priority) };
      const sb = supabaseBrowser();
      const { error } = editing
        ? await sb.from("shared_plans").update(values).eq("id", editing.id)
        : await sb.from("shared_plans").insert({ ...values, space_id: app.spaceId, created_by: app.userId });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["plans"] }); onClose(); },
    onError: (e) => setError(e instanceof Error && !("code" in e) ? e.message : errorMessage(e, d)),
  });
  return (
    <Sheet open={open} onClose={onClose} title={editing ? d.someday.edit : d.someday.add}
      footer={<Button type="submit" form="plan-form" block loading={save.isPending}>{d.common.save}</Button>}>
      <form id="plan-form" className="space-y-5" onSubmit={(e) => { e.preventDefault(); setError(null); save.mutate(); }}>
        <Field label={d.someday.titleLabel} htmlFor="p-title">
          <input id="p-title" className="field" maxLength={120} placeholder={d.someday.titlePlaceholder} value={f.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={d.someday.category} htmlFor="p-cat">
            <select id="p-cat" className="field" value={f.category} onChange={(e) => set("category", e.target.value as Cat)}>
              {PLAN_CATEGORIES.map((c) => <option key={c} value={c}>{d.someday.categories[c]}</option>)}
            </select>
          </Field>
          <Field label={d.someday.status} htmlFor="p-status">
            <select id="p-status" className="field" value={f.status} onChange={(e) => set("status", e.target.value as Status)}>
              {PLAN_STATUSES.map((s) => <option key={s} value={s}>{d.someday.statuses[s]}</option>)}
            </select>
          </Field>
        </div>
        <Field label={d.bucket.priority} htmlFor="p-prio">
          <Segmented size="sm" label={d.bucket.priority} value={f.priority} onChange={(v) => set("priority", v)}
            options={(["1", "2", "3"] as const).map((n) => ({ value: n, label: d.bucket.priorities[n] }))} />
        </Field>
        <Field label={d.someday.description} htmlFor="p-desc" optional>
          <textarea id="p-desc" rows={3} maxLength={2000} className="field" value={f.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label={d.someday.location} htmlFor="p-loc" optional>
          <input id="p-loc" className="field" maxLength={200} value={f.location} onChange={(e) => set("location", e.target.value)} />
        </Field>
        <Field label={d.someday.link} htmlFor="p-link" optional>
          <input id="p-link" type="url" inputMode="url" className="field" placeholder="https://" value={f.link} onChange={(e) => set("link", e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </form>
    </Sheet>
  );
}
