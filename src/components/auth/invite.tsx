"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, ButtonLink, Motif, Skeleton } from "@/components/ui";
import { Sparkle, StarField } from "@/components/celestial";
import { SignUpForm } from "./signup-form";
import { AuthFrame, SignOutButton } from "./frame";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/time";
import { DEFAULT_TIMEZONE } from "@/lib/env";

interface Preview {
  space_name: string; inviter_name: string | null; email?: string; status: string; expires_at: string;
  account_exists?: boolean; space_full?: boolean; email_matches?: boolean; open?: boolean;
}

async function invokeAcceptInvite(body: Record<string, unknown>) {
  const { data, error } = await supabaseBrowser().functions.invoke("accept-invite", { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => ({}));
      return { error: (payload as { error?: string }).error ?? "server_error" };
    }
    return { error: "network" };
  }
  return { data };
}

export function InviteView({ token, signedInEmail, auto = false }: { token: string; signedInEmail: string | null; auto?: boolean }) {
  const { d, fmt, locale } = useI18n();
  const signedIn = !!signedInEmail;
  // The friend is a member before onDone runs (the server adds them, then they sign in).
  // A full page load means the space renders from a fresh request carrying the new session.
  const enterSpace = () => window.location.replace("/");
  // Where sign-up / sign-in bring them back: this invitation, accepting itself on arrival.
  const back = `/invite/${token}?auto=1`;

  const preview = useQuery({
    queryKey: ["invite", token, signedIn],
    retry: false,
    queryFn: async (): Promise<Preview | null> => {
      if (signedIn) {
        const { data, error } = await supabaseBrowser().rpc("get_invite_preview", { p_token: token });
        if (error) throw error;
        return (data?.[0] as Preview | undefined) ?? null;
      }
      const res = await invokeAcceptInvite({ action: "preview", token });
      if (res.error === "invite_not_found") return null;
      if (res.error) throw new Error(res.error);
      return res.data as Preview;
    },
  });

  const statusText = (s: string) =>
    s === "accepted" ? d.invite.used : s === "expired" ? d.invite.expired : s === "revoked" ? d.invite.revoked : null;

  const p = preview.data;
  return (
    <AuthFrame>
      {preview.isLoading ? <Skeleton lines={4} /> : preview.isError ? (
        <p role="alert" className="text-danger">{errorMessage(preview.error, d)}</p>
      ) : !p ? (
        <Notice title={d.invite.title} body={d.invite.notFound} />
      ) : statusText(p.status) ? (
        <Notice title={d.invite.title} body={statusText(p.status)!} />
      ) : p.space_full ? (
        <Notice title={d.invite.title} body={d.invite.full} />
      ) : (
        <>
          <div className="relative -mx-2 mb-6 h-28">
            <StarField seed={23} count={7} />
            <Motif className="relative mx-2 w-44" />
          </div>
          <p className="eyebrow">{d.invite.title}</p>
          <h1 className="display mt-3 text-5xl">{p.space_name}</h1>
          <p className="serif mt-5 text-xl italic text-sand">{fmt(d.invite.from, { name: p.inviter_name ?? "…", space: p.space_name })}</p>
          <p className="mt-2 text-sm text-muted">{fmt(d.invite.expires, { date: formatDate(p.expires_at, DEFAULT_TIMEZONE, locale, { year: "numeric" }) })}</p>
          <div className="mt-10">
            {signedIn ? (
              p.email_matches ? <AcceptExisting token={token} onDone={enterSpace} auto={auto} space={p.space_name} /> : (
                <div className="space-y-4">
                  <p className="text-muted">{fmt(d.invite.wrongAccount, { email: signedInEmail! })}</p>
                  <SignOutButton next={`/invite/${token}`} label={d.auth.signOut} />
                </div>
              )
            ) : p.account_exists ? (
              <div className="space-y-4">
                <p className="text-muted">{d.invite.existingAccount}</p>
                <ButtonLink href={`/login?next=${encodeURIComponent(back)}`}>{d.invite.signInToAccept}</ButtonLink>
              </div>
            ) : !p.email ? (
              <SignUpForm next={back} heading={
                <>
                  <h2 className="serif flex items-center gap-2 text-2xl"><Sparkle size={12} hue="sky" twinkle />{d.invite.setupTitle}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{d.invite.openSignUpBody}</p>
                </>
              } />
            ) : (
              <SignUpForm next={back} lockedEmail={p.email} heading={
                <>
                  <h2 className="serif flex items-center gap-2 text-2xl"><Sparkle size={12} hue="sky" twinkle />{d.invite.setupTitle}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{fmt(d.invite.forEmail, { email: p.email })}</p>
                </>
              } />
            )}
          </div>
        </>
      )}
    </AuthFrame>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  const { d } = useI18n();
  return (
    <div>
      <Motif tone="rose" className="mb-8" />
      <h1 className="display text-5xl">{title}</h1>
      <p className="mt-4 leading-relaxed text-sand">{body}</p>
      <Link href="/login" className="link-quiet mt-8 inline-block">{d.auth.signIn}</Link>
    </div>
  );
}

function AcceptExisting({ token, onDone, auto, space }: { token: string; onDone: () => void; auto: boolean; space: string }) {
  const { d, fmt } = useI18n();
  const [busy, setBusy] = useState(auto);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  async function accept() {
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().rpc("accept_space_invite", { p_token: token });
    if (error) { setBusy(false); return setError(errorMessage(error, d)); }
    onDone();
  }
  // Just signed up (and confirmed) or signed in for this invitation: accept on arrival.
  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    void accept();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  if (auto && busy && !error) {
    return (
      <p role="status" className="serif flex items-center gap-3 text-xl italic text-lilac" data-testid="joining">
        <Sparkle size={14} hue="sky" twinkle duration={2.4} />{fmt(d.invite.joiningSpace, { space })}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <Button block size="lg" loading={busy} loadingText={d.invite.accepting} onClick={accept}>{d.invite.accept}</Button>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
