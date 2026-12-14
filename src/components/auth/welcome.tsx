"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDate } from "@/lib/time";
import { DEFAULT_TIMEZONE } from "@/lib/env";
import { Button, Field, Motif } from "@/components/ui";
import { AuthFrame, SignOutButton } from "./frame";
import { errorMessage } from "@/lib/errors";

export interface PendingInvite { invite_id: string; space_name: string; inviter_name: string | null; expires_at: string }

export function WelcomeView({ canFound, spaceExists, email, invite }: {
  canFound: boolean; spaceExists: boolean; email: string; invite: PendingInvite | null;
}) {
  const { d, fmt } = useI18n();
  return (
    <AuthFrame>
      {canFound ? <Found /> : invite ? <Accept invite={invite} /> : (
        <div data-testid="welcome-waiting">
          <Motif className="mb-8" />
          <h1 className="display text-[2.7rem]">{d.welcome.waitingTitle}</h1>
          <p className="mt-4 leading-relaxed text-sand">{spaceExists ? d.welcome.waitingSpaceExists : d.welcome.waitingNoSpace}</p>
          <ol className="mt-8 space-y-4 border-s border-line ps-5 text-[0.97rem] leading-relaxed">
            <li><span className="serif me-2 text-lavender">1</span>{fmt(spaceExists ? d.welcome.stepAskInvite : d.welcome.stepFounderFirst, { email })}</li>
            <li><span className="serif me-2 text-lavender">2</span>{d.welcome.stepOpenLink}</li>
            <li><span className="serif me-2 text-lavender">3</span>{d.welcome.stepComeBack}</li>
          </ol>
        </div>
      )}
      <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t rule-soft pt-5 text-sm text-muted">
        <span className="min-w-0 truncate">{fmt(d.welcome.signedInAs, { email })}</span>
        <SignOutButton label={d.welcome.otherAccount} />
      </div>
    </AuthFrame>
  );
}

function Found() {
  const { d } = useI18n();
  const router = useRouter();
  const [name, setName] = useState(d.welcome.spaceNameDefault);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().rpc("create_space", { p_name: name.trim().slice(0, 80) || d.welcome.spaceNameDefault });
    if (error) { setBusy(false); return setError(errorMessage(error, d)); }
    router.replace("/settings#invite");
    router.refresh();
  }
  return (
    <>
      <p className="eyebrow mb-4">{d.welcome.founderEyebrow}</p>
      <h1 className="display text-[2.9rem]">{d.welcome.title}</h1>
      <p className="mt-4 leading-relaxed text-sand">{d.welcome.founderBody}</p>
      <form onSubmit={create} className="mt-10 space-y-6">
        <Field label={d.welcome.spaceName} htmlFor="space-name" help={d.welcome.spaceNameHelp}>
          <input id="space-name" className="field serif text-lg" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" block size="lg" loading={busy} loadingText={d.welcome.creating}>{d.welcome.create}</Button>
      </form>
    </>
  );
}

function Accept({ invite }: { invite: PendingInvite }) {
  const { d, fmt, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function accept() {
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().rpc("accept_my_pending_invite", { p_invite_id: invite.invite_id });
    if (error) { setBusy(false); return setError(errorMessage(error, d)); }
    // Now a member: load the space from a fresh request.
    window.location.replace("/");
  }
  return (
    <div data-testid="welcome-invited">
      <Motif className="mb-8" />
      <p className="eyebrow mb-4">{d.invite.title}</p>
      <h1 className="display text-[2.9rem]"><em>{invite.space_name}</em></h1>
      <p className="mt-4 leading-relaxed text-sand">
        {fmt(d.invite.from, { name: invite.inviter_name ?? "…", space: invite.space_name })}
      </p>
      <p className="mt-1 text-sm text-muted">{fmt(d.invite.expires, { date: formatDate(invite.expires_at, DEFAULT_TIMEZONE, locale, { year: "numeric" }) })}</p>
      {error ? <p role="alert" className="mt-6 text-sm text-danger">{error}</p> : null}
      <Button className="mt-10" block size="lg" loading={busy} loadingText={d.invite.accepting} onClick={accept}>{d.invite.accept}</Button>
    </div>
  );
}
