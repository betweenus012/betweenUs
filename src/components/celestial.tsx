// The little universe of Between Us: sparkles, a moon, and two stars joined by a line.
// Every piece here is decoration — always aria-hidden, never carries meaning on its own,
// and stays far quieter than the text around it. Motion is slow and stops for
// prefers-reduced-motion (see .twinkle / .drift in globals.css).
import type { CSSProperties } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** A four-pointed sparkle ✦ with softly curved sides. */
export const SPARKLE_PATH = "M12 0 Q13.3 10.7 24 12 Q13.3 13.3 12 24 Q10.7 13.3 0 12 Q10.7 10.7 12 0Z";

type Hue = "lilac" | "sky" | "cream" | "lavender" | "rose";
const HUE: Record<Hue, string> = {
  lilac: "var(--color-lilac)", sky: "var(--color-sky)", cream: "var(--color-moon)",
  lavender: "var(--color-lavender)", rose: "var(--color-rose)",
};

export function Sparkle({ size = 12, hue, className, twinkle, delay = 0, duration, style }: {
  size?: number; hue?: Hue; className?: string; twinkle?: boolean; delay?: number; duration?: number; style?: CSSProperties;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false"
      className={cx("inline-block shrink-0", twinkle && "twinkle", className)}
      style={{ ...(twinkle ? { animationDelay: `${delay}s`, ["--tw" as string]: `${duration ?? 4.6}s` } : null), ...style }}>
      <path d={SPARKLE_PATH} fill={hue ? HUE[hue] : "currentColor"} />
    </svg>
  );
}

/** Deterministic pseudo-random numbers, so a star field looks the same on server and client. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A scatter of sparkles and points of light over its (relatively positioned) parent.
 * `count` stays small: atmosphere, not confetti.
 */
export function StarField({ seed = 7, count = 9, className, zone = "full" }: {
  seed?: number; count?: number; className?: string; zone?: "full" | "top" | "edges" | "corner";
}) {
  const r = rng(seed);
  const hues: Hue[] = ["lilac", "sky", "cream", "sky", "lilac"];
  const stars = Array.from({ length: count }, (_, i) => {
    let x = r() * 100;
    let y = r() * 100;
    if (zone === "top") y = y * 0.45;
    if (zone === "edges") x = x < 50 ? x * 0.36 : 64 + (x - 50) * 0.72;
    if (zone === "corner") { x = 74 + x * 0.24; y = y * 0.5; }
    const big = r() > 0.62;
    return {
      i, x, y, big,
      size: big ? 7 + r() * 6 : 2 + r() * 2,
      hue: hues[Math.floor(r() * hues.length)],
      opacity: big ? 0.55 + r() * 0.35 : 0.35 + r() * 0.4,
      delay: r() * 5,
      duration: 3.8 + r() * 3.4,
    };
  });
  return (
    <div aria-hidden className={cx("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {stars.map((s) => (
        <span key={s.i} className="absolute" style={{ insetInlineStart: `${s.x}%`, top: `${s.y}%`, opacity: s.opacity }}>
          {s.big
            ? <Sparkle size={s.size} hue={s.hue} twinkle delay={s.delay} duration={s.duration} />
            : <span className="twinkle block rounded-full"
                style={{ width: s.size, height: s.size, background: HUE[s.hue], animationDelay: `${s.delay}s`, ["--tw" as string]: `${s.duration}s` }} />}
        </span>
      ))}
    </div>
  );
}

/** A slim crescent moon, with an optional soft halo. */
export function Moon({ size = 40, className, glow = true }: { size?: number; className?: string; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden focusable="false" className={cx("shrink-0", className)}>
      {glow ? <circle cx="20" cy="20" r="19" fill="var(--color-moon)" opacity=".06" /> : null}
      <path d="M26 6.5 A14 14 0 1 0 26 33.5 A11.2 11.2 0 1 1 26 6.5Z" fill="var(--color-moon)" opacity=".92" />
    </svg>
  );
}

/** A small line-drawn heart, for the quietest moments of warmth. */
export function TinyHeart({ size = 12, className, filled }: { size?: number; className?: string; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false" className={cx("inline-block shrink-0", className)}>
      <path d="M12 20.5 C6 16.2 3 13 3 9.3 3 6.6 5.1 4.5 7.7 4.5 9.6 4.5 11 5.6 12 7.2 13 5.6 14.4 4.5 16.3 4.5 18.9 4.5 21 6.6 21 9.3 21 13 18 16.2 12 20.5Z"
        fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The signature illustration. "us": two stars joined by a fine line — the two of you.
 * "moon": a crescent keeping company with a few stars. "cluster": a small bright cluster.
 */
export function Constellation({ variant = "us", className }: { variant?: "us" | "moon" | "cluster"; className?: string }) {
  return (
    <svg viewBox="0 0 180 110" aria-hidden focusable="false" className={cx("h-auto w-40", className)}>
      {variant === "us" ? (
        <>
          <path d="M44 70 Q90 40 136 52" fill="none" stroke="var(--color-lilac)" strokeOpacity=".45" strokeWidth="1" strokeDasharray="1.5 4.5" strokeLinecap="round" />
          <circle cx="44" cy="70" r="16" fill="var(--color-lavender)" opacity=".1" />
          <circle cx="136" cy="52" r="16" fill="var(--color-sky)" opacity=".1" />
          <g transform="translate(32 58)"><path d={SPARKLE_PATH} fill="var(--color-lilac)" className="twinkle" style={{ ["--tw" as string]: "5.2s" }} /></g>
          <g transform="translate(124 40)"><path d={SPARKLE_PATH} fill="var(--color-sky)" className="twinkle" style={{ animationDelay: "1.8s", ["--tw" as string]: "5.8s" }} /></g>
          <g transform="translate(86 34) scale(.32)"><path d={SPARKLE_PATH} fill="var(--color-moon)" className="twinkle" style={{ animationDelay: ".9s" }} /></g>
          <circle cx="20" cy="30" r="1.3" fill="var(--color-sky)" opacity=".7" />
          <circle cx="160" cy="88" r="1.1" fill="var(--color-lilac)" opacity=".7" />
          <circle cx="104" cy="92" r="1" fill="var(--color-moon)" opacity=".5" />
          <g transform="translate(152 16) scale(.4)"><path d={SPARKLE_PATH} fill="var(--color-lilac)" opacity=".7" className="twinkle" style={{ animationDelay: "2.6s" }} /></g>
        </>
      ) : variant === "moon" ? (
        <>
          <circle cx="78" cy="55" r="34" fill="var(--color-moon)" opacity=".05" />
          <path d="M88 26 A30 30 0 1 0 88 84 A24 24 0 1 1 88 26Z" fill="var(--color-moon)" opacity=".9" />
          <g transform="translate(118 22) scale(.62)"><path d={SPARKLE_PATH} fill="var(--color-lilac)" className="twinkle" /></g>
          <g transform="translate(132 66) scale(.36)"><path d={SPARKLE_PATH} fill="var(--color-sky)" className="twinkle" style={{ animationDelay: "1.4s" }} /></g>
          <circle cx="36" cy="24" r="1.3" fill="var(--color-sky)" opacity=".8" />
          <circle cx="150" cy="44" r="1.1" fill="var(--color-moon)" opacity=".6" />
          <circle cx="40" cy="92" r="1" fill="var(--color-lilac)" opacity=".6" />
        </>
      ) : (
        <>
          <g transform="translate(74 36)"><path d={SPARKLE_PATH} fill="var(--color-moon)" opacity=".95" className="twinkle" style={{ ["--tw" as string]: "6s" }} /></g>
          <g transform="translate(52 24) scale(.5)"><path d={SPARKLE_PATH} fill="var(--color-sky)" className="twinkle" style={{ animationDelay: "1s" }} /></g>
          <g transform="translate(108 30) scale(.42)"><path d={SPARKLE_PATH} fill="var(--color-lilac)" className="twinkle" style={{ animationDelay: "2.1s" }} /></g>
          <g transform="translate(98 70) scale(.34)"><path d={SPARKLE_PATH} fill="var(--color-sky)" className="twinkle" style={{ animationDelay: "3s" }} /></g>
          <g transform="translate(58 66) scale(.28)"><path d={SPARKLE_PATH} fill="var(--color-lilac)" className="twinkle" style={{ animationDelay: ".5s" }} /></g>
          <circle cx="40" cy="50" r="1.2" fill="var(--color-moon)" opacity=".6" />
          <circle cx="136" cy="56" r="1.2" fill="var(--color-sky)" opacity=".7" />
          <circle cx="86" cy="96" r="1" fill="var(--color-lilac)" opacity=".6" />
        </>
      )}
    </svg>
  );
}

/** A hairline with a sparkle in the middle — for dates and quiet breaks. */
export function StarRule({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center gap-3 text-muted", className)}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-line rtl:bg-gradient-to-l" aria-hidden />
      <Sparkle size={8} hue="sky" className="opacity-70" />
      {children}
      {children ? <Sparkle size={8} hue="lilac" className="opacity-70" /> : null}
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-line rtl:bg-gradient-to-r" aria-hidden />
    </div>
  );
}
