"use client";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { Button, ButtonLink } from "@/components/ui";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { d } = useI18n();
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1 className="display text-4xl text-cream">{d.common.errorTitle}</h1>
      <p className="mt-3 text-muted">{d.errors.generic}</p>
      <div className="mt-8 flex gap-3">
        <Button onClick={() => reset()}>{d.common.retry}</Button>
        <ButtonLink href="/" variant="secondary">{d.errors.home}</ButtonLink>
      </div>
    </main>
  );
}
