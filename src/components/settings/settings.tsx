"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { siteUrl } from "@/lib/site-url";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp, type Profile } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useProfiles } from "@/lib/queries";
import { formatDate, isValidTimeZone } from "@/lib/time";
import { prepareImage, removeMedia, uploadMedia, MediaError } from "@/lib/media";
import { ProfileAvatar } from "@/components/avatar";
import { currentPushState, disablePush, enablePush, type PushState } from "@/lib/push";
import { Badge, Button, Field, PageHeader, Section, Segmented, Skeleton, Toggle } from "@/components/ui";
import { SignOutButton } from "@/components/auth/frame";
import { setLocaleCookie } from "@/components/app/locale-sync";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/lib/errors";
import { IconLock } from "@/components/icons";


function timeZones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["Asia/Riyadh", "Asia/Dubai", "Europe/London", "America/New_York"];
  }
}

export function SettingsPage() {
  const { d } = useI18n();
  return (
    <>
      <PageHeader title={d.settings.title} subtitle={d.settings.intro} />
      <div className="space-y-16">
        <ProfileSection />
        <InviteSection />
        <SpaceSection />
        <NotificationSection />
        <AccountSection />
        <Section title={d.settings.privacy}>
          <p className="serif flex gap-3 text-lg italic leading-relaxed text-sand"><IconLock size={18} className="mt-1.5 shrink-0 text-lavender" />{d.settings.privacyBody}</p>
        </Section>
      </div>
    </>
  );
}

function ProfileSection() {
  const { d, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const me = useProfiles().data?.find((p) => p.id === app.userId) ?? app.me;
  const [name, setName] = useState(me.display_name);
  const [tz, setTz] = useState(me.timezone);
  const zones = useMemo(() => timeZones(), []);
  const file = useRef<HTMLInputElement>(null);

  const save = useMutation({
    mutationFn: async (patch: Partial<Pick<Profile, "display_name" | "timezone" | "locale" | "avatar_path">>) => {
      const { error } = await supabaseBrowser().from("profiles").update(patch).eq("id", app.userId);
      if (error) throw error;
      return patch;
    },
    onSuccess: (patch) => {
      void qc.invalidateQueries({ queryKey: ["members"] });
      if (patch.locale) setLocaleCookie(patch.locale);
      toast(d.common.saved, "success");
      router.refresh();
    },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  const uploadAvatar = async (f: File) => {
    try {
      const old = me.avatar_path;
      const path = await uploadMedia("images", app.spaceId, app.userId, "avatar", await prepareImage(f, 512));
      await save.mutateAsync({ avatar_path: path });
      await removeMedia("images", old);
    } catch (e) {
      toast(e instanceof MediaError ? (e.reason === "too_large" ? d.messages.tooLarge : d.messages.unsupported) : errorMessage(e, d), "error");
    }
  };

  return (
    <Section title={d.settings.profile}>
      <div className="space-y-5">
        <div className="flex items-center gap-5">
          <ProfileAvatar profile={me} size={76} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>{d.settings.changePhoto}</Button>
            {me.avatar_path ? <Button size="sm" variant="ghost" onClick={async () => { const old = me.avatar_path; await save.mutateAsync({ avatar_path: null }); await removeMedia("images", old); }}>{d.settings.removePhoto}</Button> : null}
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadAvatar(f); }} />
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate({ display_name: name.trim().slice(0, 60) }); }}>
          <div className="flex-1"><Field label={d.settings.displayName} htmlFor="s-name">
            <input id="s-name" className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </Field></div>
          <Button type="submit" variant="secondary" className="self-end" disabled={!name.trim() || name.trim() === me.display_name}>{d.common.save}</Button>
        </form>
        <div>
          <p className="mb-2 text-sm font-medium text-sand">{d.settings.language}</p>
          <Segmented label={d.settings.language} value={locale} onChange={(l) => save.mutate({ locale: l })}
            options={[{ value: "en", label: d.settings.english }, { value: "ar", label: d.settings.arabic }]} />
        </div>
        <Field label={d.settings.timezone} htmlFor="s-tz" help={d.settings.timezoneHelp}>
          <select id="s-tz" className="field" value={tz} onChange={(e) => { setTz(e.target.value); if (isValidTimeZone(e.target.value)) save.mutate({ timezone: e.target.value }); }}>
            {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
          </select>
        </Field>
      </div>
    </Section>
  );
}

function InviteSection() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<{ url: string; email: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const members = useQuery({
    queryKey: ["members", "count"],
    queryFn: async () => {
      const { count, error } = await supabaseBrowser().from("friendship_members").select("user_id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 1;
    },
  });
  const invites = useQuery({
    queryKey: ["members", "invites"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("space_invites").select("id, email, status, expires_at").eq("status", "pending");
      if (error) throw error;
      return data.filter((i) => Date.parse(i.expires_at) > Date.now());
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabaseBrowser().rpc("create_space_invite", { p_email: email.trim() });
      if (error) throw error;
      return { url: `${siteUrl()}/invite/${data[0].token}`, email: email.trim().toLowerCase() };
    },
    onSuccess: (r) => { setLink(r); setEmail(""); void qc.invalidateQueries({ queryKey: ["members"] }); },
    onError: (e) => toast(/cannot_invite_self/.test((e as Error).message) ? d.common.invalid : errorMessage(e, d), "error"),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabaseBrowser().rpc("revoke_space_invite", { p_invite_id: id }); if (error) throw error; },
    onSuccess: () => { setLink(null); void qc.invalidateQueries({ queryKey: ["members"] }); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });

  useEffect(() => { if (window.location.hash === "#invite") document.getElementById("invite")?.scrollIntoView(); }, []);
  if (members.isLoading) return <Skeleton lines={2} />;
  const full = (members.data ?? 1) >= 2;

  return (
    <div id="invite">
      <Section title={d.invite.inviteFriend}>
        {full ? <p className="text-muted">{d.invite.complete}</p> : (
          <div className="space-y-4">
            <p className="text-sm text-muted">{d.invite.inviteBody}</p>
            {link ? (
              <div className="rise space-y-4 border-s-2 border-lavender py-1 ps-5">
                <p className="eyebrow">{d.invite.linkReady}</p>
                <p className="break-all rounded-[var(--radius-md)] bg-ink-2 px-3 py-2.5 font-mono text-[13px] text-cream" data-testid="invite-link">{link.url}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={async () => { await navigator.clipboard.writeText(link.url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
                    {copied ? d.common.copied : d.common.copy}
                  </Button>
                  {typeof navigator !== "undefined" && "share" in navigator ? (
                    <Button size="sm" variant="secondary" onClick={() => navigator.share({ title: d.app.name, url: link.url }).catch(() => {})}>{d.common.share}</Button>
                  ) : null}
                </div>
                <p className="text-xs text-muted">{fmt(d.invite.linkWarning, { email: link.email })}</p>
              </div>
            ) : null}
            {invites.data?.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 border-y rule-soft py-3 text-sm">
                <span>{fmt(d.invite.pending, { email: i.email })} · <span className="text-muted">{fmt(d.invite.expires, { date: formatDate(i.expires_at, app.me.timezone, locale) })}</span></span>
                <Button size="sm" variant="ghost" loading={revoke.isPending} onClick={() => revoke.mutate(i.id)}>{d.invite.revoke}</Button>
              </div>
            ))}
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (email.trim()) create.mutate(); }}>
              <div className="min-w-56 flex-1"><Field label={d.invite.friendEmail} htmlFor="inv-email">
                <input id="inv-email" type="email" autoComplete="off" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field></div>
              <Button type="submit" className="self-end" loading={create.isPending} loadingText={d.invite.creatingLink} disabled={!email.trim()}>
                {invites.data?.length ? d.invite.newLink : d.invite.createLink}
              </Button>
            </form>
          </div>
        )}
      </Section>
    </div>
  );
}

function SpaceSection() {
  const { d } = useI18n();
  const app = useApp();
  const router = useRouter();
  const toast = useToast();
  const profiles = useProfiles().data ?? [];
  const [name, setName] = useState(app.spaceName);
  const members = useQuery({
    queryKey: ["members", "list"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("friendship_members").select("user_id, role, joined_at");
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabaseBrowser().from("friendship_spaces").update({ name: name.trim().slice(0, 80) }).eq("id", app.spaceId);
      if (error) throw error;
    },
    onSuccess: () => { toast(d.common.saved, "success"); router.refresh(); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  return (
    <Section title={d.settings.space}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate(); }}>
        <div className="flex-1"><Field label={d.settings.spaceName} htmlFor="s-space">
          <input id="s-space" className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </Field></div>
        <Button type="submit" variant="secondary" className="self-end" disabled={!name.trim() || name.trim() === app.spaceName} loading={save.isPending}>{d.common.save}</Button>
      </form>
      <p className="eyebrow mb-2 mt-6">{d.settings.members}</p>
      <ul className="space-y-3">
        {(members.data ?? []).map((m) => {
          const p = profiles.find((x) => x.id === m.user_id);
          return (
            <li key={m.user_id} className="flex items-center gap-3">
              <ProfileAvatar profile={p} size={32} />
              <span className="flex-1">{p?.display_name ?? "…"}{m.user_id === app.userId ? ` (${d.common.you})` : ""}</span>
              <Badge tone="muted">{m.role === "founder" ? d.settings.founder : d.settings.member}</Badge>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

type Prefs = {
  messages: boolean; life_updates: boolean; comments: boolean; reminders: boolean; plan_invitations: boolean; weekly_catchups: boolean;
  little_world: boolean; play: boolean; connection_status: boolean; push_enabled: boolean; quiet_hours_enabled: boolean; quiet_start: string; quiet_end: string; timezone: string;
};

function NotificationSection() {
  const { d } = useI18n();
  const app = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [push, setPush] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => { void currentPushState().then(setPush); }, []);
  const q = useQuery({
    queryKey: ["prefs"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("notification_preferences")
        .select("messages, life_updates, comments, reminders, plan_invitations, weekly_catchups, little_world, play, connection_status, push_enabled, quiet_hours_enabled, quiet_start, quiet_end, timezone")
        .eq("user_id", app.userId).single();
      if (error) throw error;
      return data as Prefs;
    },
  });
  const save = useMutation({
    mutationFn: async (patch: Partial<Prefs>) => {
      const { error } = await supabaseBrowser().from("notification_preferences").update(patch).eq("user_id", app.userId);
      if (error) throw error;
    },
    onMutate: (patch) => { qc.setQueryData<Prefs>(["prefs"], (old) => (old ? { ...old, ...patch } : old)); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["prefs"] }),
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  const p = q.data;
  const toggles: [keyof Prefs, string][] = [
    ["messages", d.settings.nMessages], ["life_updates", d.settings.nLifeUpdates], ["comments", d.settings.nComments],
    ["reminders", d.settings.nReminders], ["plan_invitations", d.settings.nPlans], ["weekly_catchups", d.settings.nCatchups],
    ["little_world", d.settings.nLittleWorld], ["play", d.settings.nPlay], ["connection_status", d.settings.nStatus],
  ];
  return (
    <Section title={d.settings.notifications}>
      {q.isLoading || !p ? <Skeleton lines={4} /> : (
        <div>
          <div className="mb-6 border-s-2 border-lavender/60 py-1 ps-4">
            <p className="serif text-lg">{d.settings.push}</p>
            {push === "unsupported" ? <p className="mt-1 text-sm text-muted">{d.settings.pushUnsupported} {d.settings.installHelp}</p>
              : push === "denied" ? <p className="mt-1 text-sm text-muted">{d.settings.pushDenied}</p>
              : push ? (
                <div className="mt-2 flex items-center gap-3">
                  <Badge tone={push === "on" ? "positive" : "muted"}>{push === "on" ? d.settings.pushOn : d.settings.pushOff}</Badge>
                  <Button size="sm" variant={push === "on" ? "ghost" : "primary"} loading={pushBusy} onClick={async () => {
                    setPushBusy(true);
                    try { setPush(push === "on" ? await disablePush() : await enablePush()); }
                    catch (e) { toast(errorMessage(e, d), "error"); }
                    finally { setPushBusy(false); }
                  }}>{push === "on" ? d.settings.pushDisable : d.settings.pushEnable}</Button>
                </div>
              ) : null}
          </div>
          <Toggle label={d.settings.pushAllDevices} checked={p.push_enabled} onChange={(v) => save.mutate({ push_enabled: v })} />
          <p className="eyebrow mb-1 mt-4">{d.settings.notifyAbout}</p>
          <div className="divide-y divide-line-soft">
            {toggles.map(([k, label]) => <Toggle key={k} label={label} checked={p[k] as boolean} onChange={(v) => save.mutate({ [k]: v })} />)}
          </div>
          <div className="mt-4 border-t rule-soft">
            <Toggle label={d.settings.quietHours} description={d.settings.quietHelp} checked={p.quiet_hours_enabled}
              onChange={(v) => save.mutate({ quiet_hours_enabled: v, timezone: app.me.timezone })} />
            {p.quiet_hours_enabled ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label={d.settings.quietFrom} htmlFor="q-from">
                  <input id="q-from" type="time" className="field" value={p.quiet_start.slice(0, 5)} onChange={(e) => e.target.value && save.mutate({ quiet_start: e.target.value })} />
                </Field>
                <Field label={d.settings.quietTo} htmlFor="q-to">
                  <input id="q-to" type="time" className="field" value={p.quiet_end.slice(0, 5)} onChange={(e) => e.target.value && save.mutate({ quiet_end: e.target.value })} />
                </Field>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </Section>
  );
}

function AccountSection() {
  const { d } = useI18n();
  const app = useApp();
  const toast = useToast();
  const [pw, setPw] = useState("");
  const change = useMutation({
    mutationFn: async () => {
      const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
      if (error) throw error;
    },
    onSuccess: () => { setPw(""); toast(d.auth.passwordUpdated, "success"); },
    onError: (e) => toast(errorMessage(e, d), "error"),
  });
  return (
    <Section title={d.settings.account}>
      <p className="mb-6 text-sand">{app.email}</p>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (pw.length >= 8) change.mutate(); }}>
        <input type="email" autoComplete="username" value={app.email} readOnly hidden />
        <Field label={d.auth.newPassword} htmlFor="s-pw" help={d.auth.passwordRules}>
          <input id="s-pw" type="password" autoComplete="new-password" minLength={8} maxLength={72} className="field" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Button type="submit" variant="secondary" disabled={pw.length < 8} loading={change.isPending}>{d.auth.changePassword}</Button>
      </form>
      <div className="mt-8 border-t rule-soft pt-5"><SignOutButton label={d.auth.signOut} /></div>
    </Section>
  );
}
