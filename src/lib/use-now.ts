"use client";
import { useEffect, useState } from "react";

/**
 * The current time as React state, refreshed on an interval. Components read
 * "now" from here instead of calling Date.now() during render, so renders stay
 * pure and relative times ("5 min ago") keep themselves up to date.
 */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, intervalMs);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [intervalMs]);
  return now;
}
