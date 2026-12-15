"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { useApp } from "@/components/app/context";
import { BackLink, Button, cx, PageHeader, Section } from "@/components/ui";
import { Moon, Sparkle, StarField, TinyHeart } from "@/components/celestial";
import { SURPRISES } from "@/lib/world/catalog";
import { MomentComposer, MomentView } from "./moments";
import { riyadhToday, useMoments } from "./data";

const OPENS_PER_DAY = 3;

function Envelope({ open, onOpen, label }: { open: boolean; onOpen: () => void; label: string }) {
  return (
    <button type="button" onClick={onOpen} disabled={open} aria-label={label} data-testid="envelope"
      className={cx("group relative mx-auto block h-44 w-72 [perspective:800px]", open && "envelope-open")}>
      <span className="absolute inset-0 rounded-[var(--radius-lg)] border border-rose/40 bg-[linear-gradient(160deg,#5a2a7a,#2f1f63)] shadow-[0_20px_50px_rgba(155,107,255,.35)]" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 rounded-b-[var(--radius-lg)] bg-[linear-gradient(20deg,#3e2370,#5b2d80)] [clip-path:polygon(0_0,50%_55%,100%_0,100%_100%,0_100%)]" />
      <span aria-hidden className="envelope-flap absolute inset-x-0 top-0 h-1/2 rounded-t-[var(--radius-lg)] bg-[linear-gradient(180deg,#8a3f9e,#5e2f8a)] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
      <span aria-hidden className={cx("absolute left-1/2 top-[44%] grid size-11 -translate-x-1/2 place-items-center rounded-full bg-[radial-gradient(circle,var(--color-lilac),var(--color-lavender))] shadow-lg transition-opacity", open && "opacity-0")}>
        <TinyHeart size={16} className="text-ink" filled />
      </span>
      <Sparkle size={12} hue="sky" twinkle className="absolute -end-3 -top-3" />
      <Sparkle size={8} hue="lilac" twinkle delay={1.2} className="absolute -start-2 bottom-4" />
    </button>
  );
}

const STORAGE_EVENT = "bu-surprise";
function subscribeStorage(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(STORAGE_EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(STORAGE_EVENT, cb); };
}
function readStorage(key: string) {
  try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; }
}

export function SurprisePage() {
  const { d, fmt, locale } = useI18n();
  const app = useApp();
  const today = riyadhToday();
  const moments = useMoments(today);
  const mineToday = useMemo(() => (moments.data ?? []).filter((m) => m.kind === "surprise" && m.day === today), [moments.data, today]);
  const storageKey = `bu_surprise_${app.userId}_${today}`;
  // Today's opened envelopes live on this device; the key changes at Riyadh midnight.
  const raw = useSyncExternalStore(subscribeStorage, () => readStorage(storageKey), () => "[]");
  const opened = useMemo(() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? (v as string[]) : []; } catch { return []; } }, [raw]);
  const [picked, setPicked] = useState<string | null>(null);
  const current = picked && opened.includes(picked) ? picked : opened[opened.length - 1] ?? null;
  const [accepted, setAccepted] = useState(false);

  const left = OPENS_PER_DAY - opened.length;
  const card = SURPRISES.find((s) => s.key === current) ?? null;
  const done = card ? mineToday.some((m) => m.author_id === app.userId && m.prompt_key === card.key) : false;

  function openOne() {
    if (left <= 0) return;
    const pool = SURPRISES.filter((s) => !opened.includes(s.key));
    const next = pool[Math.floor(Math.random() * pool.length)];
    const list = [...opened, next.key];
    setPicked(next.key);
    setAccepted(false);
    try { localStorage.setItem(storageKey, JSON.stringify(list)); } catch { /* ignore */ }
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }

  return (
    <div className="relative">
      <StarField seed={33} count={10} zone="top" />
      <BackLink href="/world">{d.world.nav}</BackLink>
      <PageHeader title={<em>{d.surprise.title}</em>} subtitle={d.surprise.intro} />

      <div className="relative py-6">
        <Moon size={34} className="drift absolute end-2 top-0" />
        <Envelope open={!!card} onOpen={openOne} label={d.surprise.open} />
        {card ? (
          <div className="card-rise relative mx-auto -mt-20 max-w-md rounded-[var(--radius-xl)] border border-lavender/40 bg-[color-mix(in_oklab,var(--color-panel)_88%,var(--color-moon))] p-6 text-center shadow-2xl" data-testid="surprise-card">
            <p className="eyebrow mb-3">{d.surprise.kinds[card.kind]}</p>
            <p className="display text-[1.65rem] leading-snug text-cream">{card[locale]}</p>
            {!accepted && !done ? <Button className="mt-5" onClick={() => setAccepted(true)}>{d.surprise.accept}</Button> : null}
          </div>
        ) : (
          <div className="mt-6 text-center"><Button onClick={openOne} disabled={left <= 0}>{d.surprise.open}</Button></div>
        )}
      </div>

      {card && (accepted || done) ? (
        <Section title={d.surprise.yourTake} eyebrow={done ? undefined : d.surprise.accepted}>
          {done ? null : <MomentComposer kind="surprise" promptKey={card.key} allowPhoto placeholder={d.surprise.yourTake} submitLabel={d.surprise.done} />}
        </Section>
      ) : null}

      <div className="mt-6 text-center">
        {card ? (left > 0
          ? <Button variant="secondary" onClick={openOne}>{d.surprise.another}</Button>
          : null) : null}
        <p className="mt-3 text-sm text-muted">{left > 0 ? fmt(d.surprise.opensLeft, { n: left }) : d.surprise.noneLeft}</p>
      </div>

      {mineToday.length ? (
        <Section className="mt-12" title={d.world.momentKinds.surprise}>
          <div className="space-y-3">{mineToday.map((m) => {
            const s = SURPRISES.find((x) => x.key === m.prompt_key);
            return <div key={m.id}>{s ? <p className="mb-1.5 text-sm text-lilac">{s[locale]}</p> : null}<MomentView m={m} compact /></div>;
          })}</div>
        </Section>
      ) : null}
    </div>
  );
}
