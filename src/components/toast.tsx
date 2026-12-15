"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { cx } from "./ui";

type Tone = "info" | "error" | "success";
interface Toast { id: number; text: string; tone: Tone }
const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Tone = "info") => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+var(--safe-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((t) => (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"}
            className={cx("rise pointer-events-auto max-w-sm rounded-md border px-4 py-2.5 text-sm shadow-lg shadow-black/30",
              t.tone === "error" ? "border-danger/40 bg-[#fff0f2] text-cream shadow-[var(--shadow-soft)]" : t.tone === "success" ? "border-positive/40 bg-[#effaf4] text-cream shadow-[var(--shadow-soft)]" : "border-line bg-panel text-cream shadow-[var(--shadow-soft)]")}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
