"use client";
import { useEffect } from "react";
import { SPARKLE_PATH } from "@/components/celestial";

const COLORS = ["#ff7eb3", "#ffd25e", "#5fd3a8", "#6aa8ff", "#b89bff", "#ffab7a"];

/**
 * A tiny burst of colourful sparkles from the main buttons when they are pressed.
 * Purely decorative: added to the page layer, aria-hidden, gone after a moment, and
 * skipped entirely for people who prefer reduced motion.
 */
export function SparkleClicks() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    function onDown(e: PointerEvent) {
      if (reduce.matches) return;
      const btn = (e.target as HTMLElement | null)?.closest?.(".btn-primary");
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      const layer = document.createElement("div");
      layer.setAttribute("aria-hidden", "true");
      layer.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:0;height:0;pointer-events:none;z-index:60`;
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
        const dist = 26 + Math.random() * 22;
        const size = 7 + Math.random() * 6;
        const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        s.setAttribute("viewBox", "0 0 24 24");
        s.setAttribute("width", String(size));
        s.setAttribute("height", String(size));
        s.setAttribute("class", "burst-star");
        s.style.cssText = `margin:${-size / 2}px 0 0 ${-size / 2}px;--bx:${Math.cos(a) * dist}px;--by:${Math.sin(a) * dist}px;--br:${Math.round(Math.random() * 180)}deg;animation-duration:.75s`;
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", SPARKLE_PATH);
        p.setAttribute("fill", COLORS[i % COLORS.length]);
        s.appendChild(p);
        layer.appendChild(s);
      }
      document.body.appendChild(layer);
      setTimeout(() => layer.remove(), 800);
    }
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
