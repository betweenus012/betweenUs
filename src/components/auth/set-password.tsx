"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field } from "@/components/ui";
import { AuthFrame } from "./frame";
import { errorMessage } from "@/lib/errors";

export function SetPasswordForm({ userId, email, name }: { userId: string; email: string; name: string }) {
  const { d, fmt } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({
    name: z.string().trim().min(1, d.common.required).max(60),
    password: z.string().min(8, d.auth.passwordRules).max(72),
    confirm: z.string(),
  }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: d.auth.passwordsDontMatch });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name, password: "", confirm: "" },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    const sb = supabaseBrowser();
    const { error: pwError } = await sb.auth.updateUser({ password: v.password });
    if (pwError) return setError(errorMessage(pwError, d));
    if (v.name.trim() !== name) {
      await sb.from("profiles").update({ display_name: v.name.trim() }).eq("id", userId);
    }
    // The app decides where to go: the space, founding it, or waiting for an invitation.
    window.location.replace("/");
  });

  return (
    <AuthFrame>
      <h1 className="display text-5xl">{d.auth.setPasswordTitle}</h1>
      <p className="mt-4 leading-relaxed text-sand">{d.auth.setPasswordBody}</p>
      <p className="mt-2 text-sm text-muted">{fmt(d.welcome.signedInAs, { email })}</p>
      <form onSubmit={onSubmit} noValidate className="mt-10 space-y-5">
        <Field label={d.invite.displayName} htmlFor="sp-name" error={errors.name?.message}>
          <input id="sp-name" autoComplete="name" className="field" maxLength={60} aria-invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label={d.auth.newPassword} htmlFor="sp-password" error={errors.password?.message} help={d.auth.passwordRules}>
          <input id="sp-password" type="password" autoComplete="new-password" className="field" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
        <Field label={d.auth.confirmPassword} htmlFor="sp-confirm" error={errors.confirm?.message}>
          <input id="sp-confirm" type="password" autoComplete="new-password" className="field" aria-invalid={!!errors.confirm} {...register("confirm")} />
        </Field>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" block loading={isSubmitting} loadingText={d.common.saving}>{d.auth.savePasswordContinue}</Button>
      </form>
    </AuthFrame>
  );
}
