import type { Metadata } from "next";
import { dictionary } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";
import { RetryButton } from "./retry";

export const metadata: Metadata = { title: "Offline" };

export default async function OfflinePage() {
  const d = dictionary(await requestLocale());
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <p className="eyebrow mb-3">{d.app.name}</p>
      <h1 className="display text-4xl text-cream">{d.offline.title}</h1>
      <p className="mt-3 text-muted">{d.offline.body}</p>
      <div className="mt-8"><RetryButton label={d.common.retry} /></div>
    </main>
  );
}
