"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDate } from "@/lib/time";
import { DEFAULT_TIMEZONE } from "@/lib/env";
import { Button, Field, Motif } from "@/components/ui";
import { AuthFrame, SignOutButton } from "./frame";
import { ShareLink } from "./share-link";
import { Sparkle, StarField } from "@/components/celestial";
import { siteUrl } from "@/lib/site-url";
import { errorMessage } from "@/lib/errors";

export interface PendingInvite { invite_id: string; space_name: string; inviter_name: string | null; expires_at: string }

export function WelcomeView({ canFound, email, invite }: {
  canFound: boolean; email: string; invite: PendingInvite | null;
}) {
  const { d, fmt } = useI18n();
  return (
    <AuthFrame>
      {invite ? <Accept invite={invite} /> : canFound ? <Found /> : (
        <div data-testid="welcome-waiting">
          <Motif className="mb-8" />
          <h1 className="display text-[2.7rem]">{d.welcome.waitingTitle}</h1>
          <p className="mt-4 leading-relaxed text-sand">{d.welcome.waitingBody}</p>
        </div>
      )}
      <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t rule-soft pt-5 text-sm text-muted">
        <span className="min-w-0 truncate">{fmt(d.welcome.signedInAs, { email })}</span>
        <SignOutButton label={d.welcome.otherAccount} />
      </div>
    </AuthFrame>
  );
}

/** Create the space, then immediately make the one-time link to send to the friend. */
function Found() {
  const { d, fmt } = useI18n();
  const [name, setName] = useState(d.welcome.spaceNameDefault);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [space, setSpace] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  async function makeLink() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabaseBrowser().rpc("create_space_invite", {});
    setBusy(false);
    if (error || !data?.[0]) return setError(d.welcome.linkFailed);
    setUrl(`${siteUrl()}/invite/${data[0].token}`);
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const chosen = name.trim().slice(0, 80) || d.welcome.spaceNameDefault;
    const { error } = await supabaseBrowser().rpc("create_space", { p_name: chosen });
    if (error) { setBusy(false); return setError(errorMessage(error, d)); }
    setSpace(chosen);
    await makeLink();
  }

  if (space) {
    return (
      <div data-testid="space-ready">
        <div className="relative -mx-2 mb-6 h-24">
          <StarField seed={41} count={9} />
          <Motif className="relative mx-2 w-40" />
        </div>
        <p className="eyebrow mb-3 flex items-center gap-2"><Sparkle size={10} hue="sky" twinkle />{d.welcome.readyEyebrow}</p>
        <h1 className="display text-[2.6rem]">{d.welcome.readyTitle}</h1>
        <p className="mt-4 leading-relaxed text-sand">{fmt(d.welcome.readyBody, { space })}</p>
        <div className="mt-8">
          {url ? <ShareLink url={url} note={d.invite.linkOpen} /> : (
            <div className="space-y-3">
              {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
              <Button loading={busy} onClick={makeLink}>{d.welcome.retryLink}</Button>
            </div>
          )}
        </div>
        <Button className="mt-8" block size="lg" variant={url ? "primary" : "secondary"} onClick={() => window.location.replace("/")}>{d.welcome.enterSpace}</Button>
        <p className="mt-3 text-center text-xs text-muted">{d.welcome.linkLater}</p>
      </div>
    );
  }

  return (
    <>
      <p className="eyebrow mb-4 flex items-center gap-2"><Sparkle size={10} hue="sky" twinkle />{d.welcome.founderEyebrow}</p>
      <h1 className="display text-[2.9rem]">{d.welcome.title}</h1>
      <p className="mt-4 leading-relaxed text-sand">{d.welcome.founderBody}</p>
      <form onSubmit={create} className="mt-10 space-y-6">
        <Field label={d.welcome.spaceName} htmlFor="space-name" help={d.welcome.spaceNameHelp}>
          <input id="space-name" className="field serif text-lg" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" block size="lg" loading={busy} loadingText={d.welcome.creating}>{d.welcome.create}</Button>
      </form>
      <p className="mt-6 text-sm leading-relaxed text-muted">{d.welcome.haveLink}</p>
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
