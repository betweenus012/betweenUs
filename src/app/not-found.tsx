import { dictionary } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";
import { ButtonLink, Motif } from "@/components/ui";

export default async function NotFound() {
  const d = dictionary(await requestLocale());
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <Motif tone="rose" className="mb-10" />
      <p className="eyebrow mb-3">404</p>
      <h1 className="display text-4xl text-cream">{d.errors.notFound}</h1>
      <p className="mt-3 leading-relaxed text-sand">{d.errors.notFoundBody}</p>
      <div className="mt-8"><ButtonLink href="/">{d.errors.home}</ButtonLink></div>
    </main>
  );
}
