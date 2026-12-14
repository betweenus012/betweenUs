"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, ButtonLink, Field, Motif, Skeleton } from "@/components/ui";
import { AuthFrame, SignOutButton } from "./frame";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/time";
import { DEFAULT_TIMEZONE } from "@/lib/env";
import { setLocaleCookie } from "@/components/app/locale-sync";

interface Preview {
  space_name: string; inviter_name: string | null; email?: string; status: string; expires_at: string;
  account_exists?: boolean; space_full?: boolean; email_matches?: boolean;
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

export function InviteView({ token, signedInEmail }: { token: string; signedInEmail: string | null }) {
  const { d, fmt, locale } = useI18n();
  const signedIn = !!signedInEmail;
  // The friend is a member before onDone runs (the server adds them, then they sign in).
  // A full page load means the space renders from a fresh request carrying the new session.
  const enterSpace = () => window.location.replace("/");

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
          <Motif className="mb-8" />
          <p className="eyebrow">{d.invite.title}</p>
          <h1 className="display mt-3 text-5xl">{p.space_name}</h1>
          <p className="serif mt-5 text-xl italic text-sand">{fmt(d.invite.from, { name: p.inviter_name ?? "…", space: p.space_name })}</p>
          <p className="mt-2 text-sm text-muted">{fmt(d.invite.expires, { date: formatDate(p.expires_at, DEFAULT_TIMEZONE, locale, { year: "numeric" }) })}</p>
          <div className="mt-10">
            {signedIn ? (
              p.email_matches ? <AcceptExisting token={token} onDone={enterSpace} /> : (
                <div className="space-y-4">
                  <p className="text-muted">{fmt(d.invite.wrongAccount, { email: signedInEmail! })}</p>
                  <SignOutButton next={`/invite/${token}`} label={d.auth.signOut} />
                </div>
              )
            ) : p.account_exists ? (
              <div className="space-y-4">
                <p className="text-muted">{d.invite.existingAccount}</p>
                <ButtonLink href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>{d.invite.signInToAccept}</ButtonLink>
              </div>
            ) : (
              <CreateAccount token={token} email={p.email!} onDone={enterSpace} localeHint={locale} />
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

function AcceptExisting({ token, onDone }: { token: string; onDone: () => void }) {
  const { d } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <Button block loading={busy} loadingText={d.invite.accepting} onClick={async () => {
        setBusy(true);
        const { error } = await supabaseBrowser().rpc("accept_space_invite", { p_token: token });
        if (error) { setBusy(false); return setError(errorMessage(error, d)); }
        onDone();
      }}>{d.invite.accept}</Button>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}

function CreateAccount({ token, email, onDone, localeHint }: { token: string; email: string; onDone: () => void; localeHint: "en" | "ar" }) {
  const { d, fmt } = useI18n();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const nameError = touched && !name.trim() ? d.common.required : undefined;
  const pwError = touched && password.length < 8 ? d.auth.passwordRules : undefined;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!name.trim() || password.length < 8) return;
    setBusy(true);
    setError(null);
    const res = await invokeAcceptInvite({ action: "redeem", token, password, display_name: name.trim().slice(0, 60), locale: localeHint });
    if (res.error) {
      setBusy(false);
      const map: Record<string, string> = {
        account_exists: d.invite.existingAccount, invite_accepted: d.invite.used, invite_expired: d.invite.expired,
        invite_revoked: d.invite.revoked, space_full: d.invite.full, weak_password: d.auth.passwordRules,
        network: d.errors.network,
      };
      return setError(map[res.error] ?? d.errors.generic);
    }
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
    if (error) { setBusy(false); return setError(errorMessage(error, d)); }
    setLocaleCookie(localeHint);
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <h2 className="serif text-2xl">{d.invite.setupTitle}</h2>
      <p className="text-sm text-muted">{fmt(d.invite.forEmail, { email })}</p>
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <Field label={d.invite.displayName} htmlFor="display-name" error={nameError}>
        <input id="display-name" className="field" maxLength={60} autoComplete="nickname" value={name}
          aria-invalid={!!nameError} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={d.invite.choosePassword} htmlFor="new-password" error={pwError} help={d.auth.passwordRules}>
        <input id="new-password" type="password" className="field" autoComplete="new-password" minLength={8} maxLength={72}
          value={password} aria-invalid={!!pwError} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" block loading={busy} loadingText={d.invite.joining}>{d.invite.join}</Button>
    </form>
  );
}
