"use client";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { ErrorState } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { d } = useI18n();
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="py-16">
      <h1 className="sr-only">{d.common.errorTitle}</h1>
      <ErrorState onRetry={() => reset()} />
    </div>
  );
}
