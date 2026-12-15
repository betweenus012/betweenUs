"use client";
// A small celebration: a burst of lavender and sky stars around a message.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SPARKLE_PATH } from "@/components/celestial";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui";

const Ctx = createContext<(message: string) => void>(() => {});
export const useCelebrate = () => useContext(Ctx);

export function StarBurst({ count = 18 }: { count?: number }) {
  const stars = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
    const dist = 70 + ((i * 37) % 60);
    return { bx: Math.cos(angle) * dist, by: Math.sin(angle) * dist, br: (i % 2 ? 1 : -1) * (40 + i * 7), size: 8 + (i % 4) * 4, sky: i % 2 === 0, delay: (i % 5) * 40 };
  }), [count]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {stars.map((s, i) => (
        <svg key={i} width={s.size} height={s.size} viewBox="0 0 24 24" className="burst-star"
          style={{ ["--bx" as string]: `${s.bx}px`, ["--by" as string]: `${s.by}px`, ["--br" as string]: `${s.br}deg`, animationDelay: `${s.delay}ms`, marginLeft: -s.size / 2, marginTop: -s.size / 2 }}>
          <path d={SPARKLE_PATH} fill={s.sky ? "var(--color-sky)" : "var(--color-lilac)"} />
        </svg>
      ))}
    </div>
  );
}

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const { d } = useI18n();
  const [message, setMessage] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const celebrate = useCallback((m: string) => { setMessage(m); setN((x) => x + 1); }, []);
  const close = useRef<HTMLButtonElement>(null);
  // A celebration is a moment, not a wall: it fades by itself, and Escape or a tap closes it sooner.
  useEffect(() => {
    if (!message) return;
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const t = setTimeout(() => setMessage(null), 4000);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMessage(null); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); before?.focus?.(); };
  }, [message, n]);
  return (
    <Ctx.Provider value={celebrate}>
      {children}
      {message ? (
        <div role="status" aria-live="polite" className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-6 backdrop-blur-sm fade"
          onClick={() => setMessage(null)}>
          <div className="glow-in relative w-full max-w-sm rounded-[var(--radius-xl)] border border-lavender/40 bg-panel px-6 py-10 text-center shadow-2xl" key={n}>
            <StarBurst />
            <p className="display relative text-[2rem] leading-tight text-cream"><em>{message}</em></p>
            <Button ref={close} className="relative mt-6" onClick={() => setMessage(null)}>{d.celebrate.close}</Button>
          </div>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}
