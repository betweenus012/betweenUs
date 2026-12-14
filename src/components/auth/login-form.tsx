"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field } from "@/components/ui";
import { AuthFrame } from "./frame";
import { errorMessage } from "@/lib/errors";
import { setLocaleCookie } from "@/components/app/locale-sync";
import { isLocale } from "@/lib/i18n";
import { IconLock } from "@/components/icons";

export function LoginForm({ next, initialError }: { next: string; initialError?: "invalid" | "link" }) {
  const { d } = useI18n();
  const router = useRouter();
  const [error, setError] = useState<string | null>(
    initialError === "invalid" ? d.auth.invalidCredentials : initialError === "link" ? d.auth.linkInvalid : null);
  const schema = z.object({
    email: z.string().trim().email(d.common.invalid),
    password: z.string().min(1, d.common.required),
  });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    const sb = supabaseBrowser();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return setError(errorMessage(error, d));
    const { data: profile } = await sb.from("profiles").select("locale").eq("id", data.user.id).maybeSingle();
    if (isLocale(profile?.locale)) setLocaleCookie(profile.locale);
    router.replace(next);
    router.refresh();
  });

  return (
    <AuthFrame>
      <h1 className="display text-5xl">{d.auth.signInTitle}</h1>
      <p className="mt-3 text-muted">{d.auth.signInBody}</p>
      <form onSubmit={onSubmit} method="post" action="/auth/login" noValidate className="mt-10 space-y-5">
        <input type="hidden" name="next" value={next} />
        <Field label={d.auth.email} htmlFor="email" error={errors.email?.message}>
          <input id="email" type="email" autoComplete="email" inputMode="email" className="field" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label={d.auth.password} htmlFor="password" error={errors.password?.message}>
          <input id="password" type="password" autoComplete="current-password" className="field" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" block loading={isSubmitting} loadingText={d.auth.signingIn}>{d.auth.signIn}</Button>
      </form>
      <p className="mt-8 flex items-start gap-2 text-sm text-muted"><IconLock size={16} className="mt-0.5 shrink-0" />{d.auth.privateNote}</p>
    </AuthFrame>
  );
}
