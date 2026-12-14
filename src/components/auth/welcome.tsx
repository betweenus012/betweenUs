"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field } from "@/components/ui";
import { AuthFrame, SignOutButton } from "./frame";
import { errorMessage } from "@/lib/errors";

export function WelcomeView({ canFound, email }: { canFound: boolean; email: string }) {
  const { d, fmt } = useI18n();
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
    <AuthFrame>
      <h1 className="display text-5xl">{canFound ? d.welcome.title : d.welcome.waitingTitle}</h1>
      {canFound ? (
        <>
          <p className="mt-3 text-muted">{d.welcome.founderBody}</p>
          <form onSubmit={create} className="mt-10 space-y-5">
            <Field label={d.welcome.spaceName} htmlFor="space-name">
              <input id="space-name" className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
            <Button type="submit" block loading={busy} loadingText={d.welcome.creating}>{d.welcome.create}</Button>
          </form>
        </>
      ) : (
        <p className="mt-3 text-muted">{d.welcome.waitingBody}</p>
      )}
      <div className="mt-10 flex items-center justify-between border-t rule pt-4 text-sm text-muted">
        <span>{fmt(d.welcome.signedInAs, { email })}</span>
        <SignOutButton label={d.auth.signOut} />
      </div>
    </AuthFrame>
  );
}
