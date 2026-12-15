"use client";
// Visual covers for adventures: a night-sky gradient, scattered stars and a hairline glyph.
import { useMemo } from "react";
import type { Cover } from "@/lib/world/catalog";
import { cx } from "@/components/ui";
import { Moon, SPARKLE_PATH } from "@/components/celestial";

const PALETTE: Record<Cover, [string, string]> = {
  stars: ["#1d2550", "#3b3470"], moon: ["#1a2347", "#4a4579"], picnic: ["#203a44", "#5b6e8f"], cafe: ["#2b2338", "#6d5470"],
  film: ["#1b1d3a", "#4b3a66"], books: ["#23253f", "#5c4e6b"], art: ["#2a2050", "#7a5c95"], music: ["#1f2152", "#5a4aa0"],
  city: ["#151d38", "#3a4a7a"], sea: ["#13294a", "#3f6c99"], desert: ["#2b2240", "#8a6a7d"], kitchen: ["#2a2338", "#735c74"],
  game: ["#1a2048", "#4d4f99"], letter: ["#25223d", "#6b5a84"], road: ["#17213d", "#4f5f88"], camera: ["#1d1f3f", "#565083"],
};

// 24×24 hairline glyphs.
const GLYPH: Record<Cover, string> = {
  stars: "M12 3l1.8 4.6L18.5 8l-3.6 3 1.1 4.8L12 13.3 8 15.8l1.1-4.8L5.5 8l4.7-.4z",
  moon: "M15.5 4.5a8 8 0 1 0 4 12 6.5 6.5 0 0 1-4-12z",
  picnic: "M3 19h18M5 19l3-9h8l3 9M8 10l4-5 4 5M10 14h4",
  cafe: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M11 3v3M14 3v3",
  film: "M4 6h16v12H4zM4 10h16M4 14h16M8 6v12M16 6v12",
  books: "M5 4.5h5v15H5zM10 4.5h5v15h-5zM15.5 5.5l4.2 1.1-3.6 13.2-4.2-1.1",
  art: "M12 4a8 8 0 1 0 0 16c1.2 0 1.5-.8 1.2-1.7-.4-1.1.3-2.3 1.6-2.3H17a3 3 0 0 0 3-3c0-5-3.6-9-8-9zM8 11h0M11 8h0M15 8.5h0",
  music: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  city: "M3 20h18M5 20V9h5v11M10 20V5h5v15M15 20v-8h4v8M7 12h1M7 15h1M12 8h1M12 11h1M12 14h1",
  sea: "M3 15c2 0 2-1.5 4.5-1.5S10 15 12 15s2-1.5 4.5-1.5S19 15 21 15M3 19c2 0 2-1.5 4.5-1.5S10 19 12 19s2-1.5 4.5-1.5S19 19 21 19M17 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  desert: "M3 18c3-4 6-6 9-6s6 2 9 6M7 7a2.5 2.5 0 1 0 0 .1M14 18c1-2 3-3 5-3",
  kitchen: "M6 10h12v7a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM4 10h16M9 6c0-1 1-1.5 1-2.5M13 6c0-1 1-1.5 1-2.5",
  game: "M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.3 1.9L14.5 14h-5l-1.2 1.9A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M15.5 12h0M17 13.5h0",
  letter: "M4 6.5h16v11H4zM4 7l8 6 8-6",
  road: "M8 20 11 4M16 20 13 4M12 7v2M12 12v2M12 17v2",
  camera: "M4 8h3.5L9 6h6l1.5 2H20v11H4zM12 10.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z",
};

function seeded(key: string) {
  let h = 9;
  for (let i = 0; i < key.length; i++) h = (h * 33 + key.charCodeAt(i)) >>> 0;
  return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function AdventureCover({ cover, seed, className, size = "md" }: { cover: string; seed: string; className?: string; size?: "sm" | "md" | "lg" }) {
  const key = (cover in PALETTE ? cover : "stars") as Cover;
  const [a, b] = PALETTE[key];
  const stars = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: size === "sm" ? 5 : 9 }, () => ({ x: r() * 100, y: r() * 70, s: 3 + r() * 6, o: 0.35 + r() * 0.6, sky: r() > 0.5, d: r() * 4 }));
  }, [seed, size]);
  return (
    <div aria-hidden className={cx("relative overflow-hidden", className)} style={{ background: `radial-gradient(120% 90% at 80% 0%, ${b}, ${a} 70%)` }}>
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100">
        {stars.map((s, i) => (
          <path key={i} d={SPARKLE_PATH} transform={`translate(${s.x} ${s.y}) scale(${s.s / 24})`}
            fill={s.sky ? "var(--color-sky)" : "var(--color-lilac)"} opacity={s.o}
            className="twinkle" style={{ ["--tw" as string]: `${3.5 + s.d}s`, animationDelay: `${s.d}s` }} />
        ))}
      </svg>
      {key === "moon" ? <Moon size={size === "lg" ? 56 : 32} className="absolute end-4 top-3 drift" /> : null}
      <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-moon)" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round"
        className={cx("absolute bottom-3 start-4 opacity-90", size === "lg" ? "size-14" : size === "sm" ? "size-7" : "size-10")}>
        <path d={GLYPH[key]} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/40 to-transparent" />
    </div>
  );
}
