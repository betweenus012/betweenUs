"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field } from "@/components/ui";
import { Sparkle } from "@/components/celestial";
import { AuthFrame } from "./frame";
import { errorMessage } from "@/lib/errors";
import { setLocaleCookie } from "@/components/app/locale-sync";
import { isLocale } from "@/lib/i18n";
import { siteUrl } from "@/lib/site-url";
import { IconLock } from "@/components/icons";

type InitialError = "invalid" | "link" | "confirmed";

export function LoginForm({ next, initialError }: { next: string; initialError?: InitialError }) {
  const { d } = useI18n();
  const [mode, setMode] = useState<"signin" | "reset">("signin");
  return (
    <AuthFrame>
      {mode === "signin"
        ? <SignIn next={next} initialError={initialError} onForgot={() => setMode("reset")} />
        : <ResetRequest onBack={() => setMode("signin")} />}
      <p className="mt-10 flex items-start gap-2.5 text-sm leading-relaxed text-muted"><IconLock size={16} className="mt-0.5 shrink-0" />{d.auth.privateNote}</p>
    </AuthFrame>
  );
}

function SignIn({ next, initialError, onForgot }: { next: string; initialError?: InitialError; onForgot: () => void }) {
  const { d } = useI18n();
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [resent, setResent] = useState<"idle" | "busy" | "done">("idle");
  const router = useRouter();
  const [error, setError] = useState<string | null>(
    initialError === "invalid" ? d.auth.invalidCredentials : initialError === "link" ? d.auth.linkInvalid : null);
  const confirmed = initialError === "confirmed";
  const schema = z.object({
    email: z.string().trim().email(d.common.invalid),
    password: z.string().min(1, d.common.required),
  });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    const sb = supabaseBrowser();
    setUnconfirmed(null);
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === "email_not_confirmed") setUnconfirmed(email.trim());
      return setError(errorMessage(error, d));
    }
    const { data: profile } = await sb.from("profiles").select("locale").eq("id", data.user.id).maybeSingle();
    if (isLocale(profile?.locale)) setLocaleCookie(profile.locale);
    router.replace(next);
    router.refresh();
  });

  return (
    <>
      <p className="eyebrow mb-4 flex items-center gap-2"><Sparkle size={10} hue="sky" />{d.auth.signInEyebrow}</p>
      <h1 className="display text-[3rem]">{d.auth.signInTitle}</h1>
      <p className="mt-3 leading-relaxed text-sand">{d.auth.signInBody}</p>
      {confirmed ? (
        <p role="status" className="mt-6 flex items-start gap-2.5 border-s-2 border-lavender ps-3 text-sm text-cream">
          <Sparkle size={12} hue="lilac" className="mt-1" />{d.auth.confirmedSignIn}
        </p>
      ) : null}
      <form onSubmit={onSubmit} method="post" action="/auth/login" noValidate className="mt-10 space-y-5">
        <input type="hidden" name="next" value={next} />
        <Field label={d.auth.email} htmlFor="email" error={errors.email?.message}>
          <input id="email" type="email" autoComplete="email" inputMode="email" className="field" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label={d.auth.password} htmlFor="password" error={errors.password?.message}>
          <input id="password" type="password" autoComplete="current-password" className="field" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
        {error ? (
          <div role="alert" className="border-s-2 border-danger/70 ps-3 text-sm text-danger">
            <p>{error}</p>
            {unconfirmed ? (
              <button type="button" className="link-quiet mt-1.5 text-lilac" disabled={resent !== "idle"} onClick={async () => {
                setResent("busy");
                await supabaseBrowser().auth.resend({ type: "signup", email: unconfirmed,
                  options: { emailRedirectTo: `${siteUrl()}/auth/callback?type=signup&next=${encodeURIComponent(next)}` } });
                setResent("done");
              }}>{resent === "done" ? d.auth.resent : d.auth.resendConfirm}</button>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" block size="lg" loading={isSubmitting} loadingText={d.auth.signingIn}>{d.auth.signIn}</Button>
      </form>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
        <button type="button" onClick={onForgot} className="link-quiet">{d.auth.forgot}</button>
      </div>
      <p className="mt-10 border-t rule-soft pt-6 text-sm text-muted">
        {d.auth.newHere} <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="link-quiet text-lilac" data-testid="to-signup">{d.auth.createOne}</Link>
      </p>
    </>
  );
}

function ResetRequest({ onBack }: { onBack: () => void }) {
  const { d } = useI18n();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(d.common.invalid);
    setError(null);
    setState("busy");
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${siteUrl()}/auth/callback?next=/auth/set-password`,
    });
    // Same answer whether or not the address has an account.
    if (error && error.status !== 400 && error.status !== 422) { setState("idle"); return setError(errorMessage(error, d)); }
    setState("sent");
  }
  return (
    <>
      <h1 className="display text-[2.6rem]">{d.auth.resetTitle}</h1>
      {state === "sent" ? (
        <div role="status" className="mt-6 border-s-2 border-lavender ps-4">
          <p className="serif text-xl">{d.auth.resetSent}</p>
          <p className="mt-2 text-sm leading-relaxed text-sand">{d.auth.resetSentBody}</p>
        </div>
      ) : (
        <>
          <p className="mt-3 leading-relaxed text-sand">{d.auth.resetBody}</p>
          <form onSubmit={submit} noValidate className="mt-10 space-y-5">
            <Field label={d.auth.email} htmlFor="reset-email" error={error ?? undefined}>
              <input id="reset-email" type="email" autoComplete="email" inputMode="email" className="field" value={email}
                aria-invalid={!!error} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Button type="submit" block size="lg" loading={state === "busy"}>{d.auth.resetSend}</Button>
          </form>
        </>
      )}
      <button type="button" onClick={onBack} className="link-quiet mt-6 text-sm">{d.auth.backToSignIn}</button>
    </>
  );
}
