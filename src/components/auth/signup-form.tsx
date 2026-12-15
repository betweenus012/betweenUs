"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field } from "@/components/ui";
import { Sparkle } from "@/components/celestial";
import { errorMessage } from "@/lib/errors";
import { setLocaleCookie } from "@/components/app/locale-sync";
import { siteUrl } from "@/lib/site-url";

/**
 * Normal email + password sign-up. The address is always verified: Supabase sends a
 * confirmation link, and the link brings the person back through /auth/callback with a
 * session, straight to `next` (Home, onboarding, or the invitation they came from).
 * If the project confirms instantly, the session comes back here and we continue at once.
 */
export function SignUpForm({ next, lockedEmail, heading }: { next: string; lockedEmail?: string; heading?: React.ReactNode }) {
  const { d, locale } = useI18n();
  const [sent, setSent] = useState<string | null>(null);
  const [exists, setExists] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const schema = z.object({
    name: z.string().trim().min(1, d.common.required).max(60),
    email: z.string().trim().toLowerCase().email(d.common.invalid),
    password: z.string().min(8, d.auth.passwordRules).max(72),
    confirm: z.string(),
  }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: d.auth.passwordsDontMatch });
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: lockedEmail ?? "", password: "", confirm: "" },
  });
  const redirect = `${siteUrl()}/auth/callback?type=signup&next=${encodeURIComponent(next)}`;

  const onSubmit = handleSubmit(async ({ name, email, password }) => {
    setError(null);
    setExists(null);
    const { data, error } = await supabaseBrowser().auth.signUp({
      email, password,
      options: { data: { display_name: name.trim(), locale }, emailRedirectTo: redirect },
    });
    if (error) {
      if (error.code === "user_already_exists" || /already registered/i.test(error.message)) return setExists(email);
      return setError(signUpError(error, d));
    }
    if (data.session) {
      setLocaleCookie(locale);
      window.location.replace(next);
      return;
    }
    // Supabase does not reveal whether an address is taken: a confirmed account comes back
    // with no identities and no email is sent. Say so kindly, and offer sign-in.
    if (data.user && data.user.identities?.length === 0) return setExists(email);
    setSent(email);
  });

  if (sent) {
    return <CheckEmail email={sent} redirect={redirect} onRestart={lockedEmail ? undefined : () => { setSent(null); reset(); }} />;
  }

  const loginHref = `/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <>
      {heading ?? (
        <>
          <p className="eyebrow mb-4 flex items-center gap-2"><Sparkle size={10} className="text-lavender" />{d.auth.signUpEyebrow}</p>
          <h1 className="display text-[2.9rem]">{d.auth.signUpTitle}</h1>
          <p className="mt-3 leading-relaxed text-sand">{d.auth.signUpBody}</p>
        </>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-10 space-y-5" data-testid="signup-form">
        <Field label={d.auth.name} htmlFor="su-name" error={errors.name?.message}>
          <input id="su-name" autoComplete="name" maxLength={60} className="field" aria-invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label={d.auth.email} htmlFor="su-email" error={errors.email?.message} help={lockedEmail ? d.auth.emailLocked : undefined}>
          <input id="su-email" type="email" autoComplete="email" inputMode="email" className="field" readOnly={!!lockedEmail}
            aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label={d.auth.password} htmlFor="su-password" error={errors.password?.message} help={errors.password ? undefined : d.auth.passwordRules}>
          <input id="su-password" type="password" autoComplete="new-password" maxLength={72} className="field" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
        <Field label={d.auth.confirmPassword} htmlFor="su-confirm" error={errors.confirm?.message}>
          <input id="su-confirm" type="password" autoComplete="new-password" maxLength={72} className="field" aria-invalid={!!errors.confirm} {...register("confirm")} />
        </Field>
        {exists ? (
          <div role="alert" className="border-s-2 border-lavender ps-3 text-sm">
            <p className="text-cream">{d.auth.accountExists}</p>
            <Link href={loginHref} className="link-quiet mt-1 inline-block text-lilac">{d.auth.signInInstead}</Link>
          </div>
        ) : null}
        {error ? <p role="alert" className="border-s-2 border-danger/70 ps-3 text-sm text-danger">{error}</p> : null}
        <Button type="submit" block size="lg" loading={isSubmitting} loadingText={d.auth.creatingAccount}>{d.auth.signUp}</Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        {d.auth.haveAccount} <Link href={loginHref} className="link-quiet text-lilac">{d.auth.signIn}</Link>
      </p>
    </>
  );
}

function signUpError(error: { code?: string; message: string; status?: number }, d: ReturnType<typeof useI18n>["d"]) {
  if (error.code === "weak_password") return d.auth.weakPassword;
  if (error.code === "signup_disabled") return d.auth.signupClosed;
  if (error.code === "email_address_not_authorized" || /sending confirmation email|not authorized/i.test(error.message)) return d.auth.emailUndeliverable;
  if (error.code === "email_address_invalid") return d.common.invalid;
  return errorMessage(error, d);
}

/** "Check your email", with a gentle resend that waits between sends. */
export function CheckEmail({ email, redirect, onRestart }: { email: string; redirect: string; onRestart?: () => void }) {
  const { d, fmt } = useI18n();
  const [wait, setWait] = useState(45);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  async function resend() {
    setBusy(true);
    setNote(null);
    const { error } = await supabaseBrowser().auth.resend({ type: "signup", email, options: { emailRedirectTo: redirect } });
    setBusy(false);
    setNote(error ? signUpError(error, d) : d.auth.resent);
    setWait(45);
  }
  return (
    <div role="status" data-testid="check-email">
      <EnvelopeStar />
      <h1 className="display text-[2.7rem]">{d.auth.checkEmailTitle}</h1>
      <p className="mt-4 leading-relaxed text-sand">{fmt(d.auth.checkEmailBody, { email })}</p>
      <p className="hand mt-5 text-lg text-lilac">{d.auth.checkEmailNote}</p>
      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Button variant="secondary" loading={busy} disabled={wait > 0} onClick={resend}>
          {wait > 0 ? fmt(d.auth.resendIn, { s: String(wait) }) : d.auth.resend}
        </Button>
        {onRestart ? <button type="button" onClick={onRestart} className="link-quiet text-sm">{d.auth.differentEmail}</button> : null}
      </div>
      {note ? <p className="mt-4 text-sm text-sand">{note}</p> : null}
    </div>
  );
}

function EnvelopeStar() {
  return (
    <svg viewBox="0 0 120 80" className="mb-8 h-20 w-auto" aria-hidden>
      <rect x="14" y="20" width="78" height="52" rx="6" fill="none" stroke="var(--color-lavender)" strokeWidth="1.3" />
      <path d="M14 26 L53 52 L92 26" fill="none" stroke="var(--color-lavender)" strokeWidth="1.3" />
      <g className="twinkle" style={{ transformOrigin: "100px 16px" }}>
        <path d="M100 4 Q101.6 14.4 112 16 Q101.6 17.6 100 28 Q98.4 17.6 88 16 Q98.4 14.4 100 4Z" fill="var(--color-lilac)" />
      </g>
      <circle cx="114" cy="40" r="1.6" fill="var(--color-sky)" className="twinkle" style={{ animationDelay: "1.2s" }} />
    </svg>
  );
}
