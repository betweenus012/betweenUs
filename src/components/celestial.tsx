// The little universe of Between Us: sparkles, a moon, and two stars joined by a line.
// Every piece here is decoration — always aria-hidden, never carries meaning on its own,
// and stays far quieter than the text around it. Motion is slow and stops for
// prefers-reduced-motion (see .twinkle / .drift in globals.css).
import { useId, type CSSProperties } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** A four-pointed sparkle ✦ with softly curved sides. */
export const SPARKLE_PATH = "M12 0 Q13.3 10.7 24 12 Q13.3 13.3 12 24 Q10.7 13.3 0 12 Q10.7 10.7 12 0Z";

type Hue = "lilac" | "sky" | "cream" | "lavender" | "rose" | "pink" | "sun" | "mint" | "peach" | "bloom";
const HUE: Record<Hue, string> = {
  lilac: "var(--color-bloom)", sky: "#6aa8ff", cream: "var(--color-sun)",
  lavender: "var(--color-lavender)", rose: "var(--color-pink)", pink: "var(--color-pink)",
  sun: "var(--color-sun)", mint: "var(--color-mint)", peach: "var(--color-peach)", bloom: "var(--color-bloom)",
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
 * `count` stays small: a sprinkle of colour, never in the way of the text.
 */
export function StarField({ seed = 7, count = 9, className, zone = "full" }: {
  seed?: number; count?: number; className?: string; zone?: "full" | "top" | "edges" | "corner";
}) {
  const r = rng(seed);
  const hues: Hue[] = ["pink", "sky", "sun", "mint", "bloom", "peach"];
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

/**
 * The signature illustration: a little round world with the two of you standing on top,
 * holding hands, a tiny house with a heart in the window, a moon on its orbit and a
 * sprinkle of colourful sparkles and hearts. Purely decorative.
 */
export function LittleWorld({ className }: { className?: string }) {
  // Unique gradient ids: the same illustration can be on the page twice (one copy hidden).
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (n: string) => `lw-${n}-${uid}`;
  const heart = "M0 2.2C-1.6.6-4 1.3-4 3.4-4 5.6-1.4 7.4 0 8.6 1.4 7.4 4 5.6 4 3.4 4 1.3 1.6.6 0 2.2Z";
  return (
    <svg viewBox="0 0 260 220" aria-hidden focusable="false" className={cx("h-auto w-64", className)}>
      <defs>
        <radialGradient id={id("planet")} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#a8f0d8" /><stop offset=".5" stopColor="#4fb8d8" /><stop offset="1" stopColor="#4b3fb8" />
        </radialGradient>
        <radialGradient id={id("glow")} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#9b6bff" stopOpacity=".45" /><stop offset="1" stopColor="#9b6bff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id("roof")} x1="0" x2="1"><stop offset="0" stopColor="#ff7eb3" /><stop offset="1" stopColor="#c42f66" /></linearGradient>
      </defs>
      <circle cx="130" cy="140" r="96" fill={`url(#${id("glow")})`} />
      {/* orbit with a little moon */}
      <g className="orbit" style={{ transformOrigin: "130px 142px" }}>
        <ellipse cx="130" cy="142" rx="104" ry="30" fill="none" stroke="#b89bff" strokeWidth="1.4" strokeDasharray="2 6" strokeLinecap="round" opacity=".8" />
        <path d="M232 136a9 9 0 1 0 2 12 7 7 0 0 1-2-12z" fill="#ffbe3d" />
      </g>
      {/* the planet */}
      <circle cx="130" cy="150" r="62" fill={`url(#${id("planet")})`} />
      <path d="M86 168c14 6 30 4 44-2s30-6 42 2" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
      <circle cx="104" cy="182" r="5" fill="#fff" opacity=".35" /><circle cx="160" cy="176" r="3.5" fill="#fff" opacity=".35" />
      {/* flowers */}
      <g fill="#ff7eb3"><circle cx="98" cy="96" r="3" /><circle cx="168" cy="99" r="3" /></g>
      <g fill="#ffd25e"><circle cx="98" cy="96" r="1.2" /><circle cx="168" cy="99" r="1.2" /></g>
      {/* the little house */}
      <rect x="138" y="72" width="26" height="22" rx="2" fill="#ffe9f3" stroke="#3b2a6a" strokeWidth="1.2" />
      <path d="M134 74l17-15 17 15z" fill={`url(#${id("roof")})`} stroke="#3b2a6a" strokeWidth="1.2" strokeLinejoin="round" />
      <path d={heart} transform="translate(151 77) scale(1.05)" fill="#c42f66" />
      {/* the two of you, holding hands */}
      <g className="float" style={{ animationDuration: "7s" }}>
        <path d="M108 78 Q116 84 124 78" fill="none" stroke="#f6f1ff" strokeWidth="2" strokeLinecap="round" />
        <path d="M96 92 q6-22 12-22 q6 0 12 22z" fill="#ff6fb5" />
        <circle cx="108" cy="62" r="8" fill="#ffd9c2" stroke="#2a1736" strokeWidth="1.2" />
        <path d="M100 60 q8-12 16 0 q-8-4-16 0z" fill="#ff8fc4" />
        <path d="M112 92 q6-22 12-22 q6 0 12 22z" fill="#9b6bff" />
        <circle cx="124" cy="62" r="8" fill="#f0c3a0" stroke="#2a1736" strokeWidth="1.2" />
        <path d="M116 59 q8-10 16 1 q-3-6-16-1z" fill="#b7a3ff" />
        <circle cx="105.5" cy="63" r=".9" fill="#2a1736" /><circle cx="110.5" cy="63" r=".9" fill="#2a1736" />
        <circle cx="121.5" cy="63" r=".9" fill="#2a1736" /><circle cx="126.5" cy="63" r=".9" fill="#2a1736" />
      </g>
      {/* floating hearts and sparkles */}
      <path d={heart} transform="translate(116 34) scale(1.4)" fill="#ff7eb3" className="float" />
      <path d={heart} transform="translate(196 52) scale(.9)" fill="#c42f66" className="float" style={{ animationDelay: "1.5s" }} />
      <g transform="translate(40 40) scale(.9)"><path d={SPARKLE_PATH} fill="#ffd25e" className="twinkle" /></g>
      <g transform="translate(206 18) scale(.6)"><path d={SPARKLE_PATH} fill="#b89bff" className="twinkle" style={{ animationDelay: "1.2s" }} /></g>
      <g transform="translate(22 120) scale(.5)"><path d={SPARKLE_PATH} fill="#6aa8ff" className="twinkle" style={{ animationDelay: "2s" }} /></g>
      <g transform="translate(226 96) scale(.55)"><path d={SPARKLE_PATH} fill="#5fd3a8" className="twinkle" style={{ animationDelay: ".6s" }} /></g>
      <circle cx="70" cy="22" r="2.2" fill="#ff7eb3" /><circle cx="180" cy="30" r="1.8" fill="#6aa8ff" /><circle cx="238" cy="150" r="2" fill="#ffd25e" />
      <circle cx="16" cy="76" r="1.8" fill="#5fd3a8" /><circle cx="62" cy="196" r="2" fill="#b89bff" />
    </svg>
  );
}
