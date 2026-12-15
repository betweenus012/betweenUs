"use client";
import { Constellation } from "@/components/celestial";
// Core UI primitives — "a private universe for two": type and space carry the hierarchy,
// lit panels hold things, and colour (lavender → pink → electric blue) marks what you can do.
import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { IconRefresh, IconX } from "./icons";
import { useI18n } from "@/lib/i18n/provider";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "quiet";
const VARIANTS: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "border border-line bg-panel/70 text-cream hover:border-lavender/60 hover:bg-panel",
  ghost: "text-lilac hover:bg-panel/70",
  danger: "border border-danger/40 text-danger hover:bg-danger/10",
  quiet: "text-muted hover:text-cream",
};
const SIZES = { sm: "h-9 px-4 text-sm", md: "h-11 px-5 text-[0.95rem]", lg: "h-13 px-7 text-base" } as const;
const BASE = "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[background-color,border-color,color,transform,box-shadow] duration-200 active:scale-[.98] select-none";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: keyof typeof SIZES;
  loading?: boolean;
  loadingText?: string;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, loadingText, block, className, children, disabled, type = "button", ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx(BASE, "disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100", SIZES[size], block && "w-full", VARIANTS[variant], className)} {...rest}>
      {loading ? <Spinner /> : null}
      {loading && loadingText ? loadingText : children}
    </button>
  );
});

export function ButtonLink({ href, variant = "primary", size = "md", className, children }: {
  href: string; variant?: Variant; size?: keyof typeof SIZES; className?: string; children: ReactNode;
}) {
  return <Link href={href} className={cx(BASE, SIZES[size], VARIANTS[variant], className)}>{children}</Link>;
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cx("inline-grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-panel/70 hover:text-cream disabled:opacity-40", className)}
      {...rest}>
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent", className)} />;
}

/** The mark: two circles that overlap. What is between them is lit. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" aria-hidden className={className}>
      <defs>
        <clipPath id={`${id}l`}><circle cx="14" cy="14" r="11" /></clipPath>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff9cc6" /><stop offset="1" stopColor="#ff6f9f" /></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#b89bff" /><stop offset="1" stopColor="#7048d0" /></linearGradient>
      </defs>
      <circle cx="14" cy="14" r="11" fill={`url(#${id}a)`} />
      <circle cx="26" cy="14" r="11" fill={`url(#${id}b)`} opacity=".92" />
      <circle cx="26" cy="14" r="11" fill="#9a2f9b" clipPath={`url(#${id}l)`} />
      {/* the star between us */}
      <path d="M20 8.6 Q20.55 13.45 25.4 14 Q20.55 14.55 20 19.4 Q19.45 14.55 14.6 14 Q19.45 13.45 20 8.6Z" fill="#ffd25e" stroke="#fff" strokeWidth=".6" />
    </svg>
  );
}

/** Illustration for quiet moments: the little universe (two stars, the moon, a cluster). */
export function Motif({ className, tone = "lavender" }: { className?: string; tone?: "lavender" | "rose" | "sage" }) {
  return <Constellation variant={tone === "rose" ? "moon" : tone === "sage" ? "cluster" : "us"} className={className} />;
}

export function Field({ label, error, help, children, htmlFor, optional }: {
  label: string; error?: string; help?: string; children: ReactNode; htmlFor?: string; optional?: boolean;
}) {
  const { d } = useI18n();
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-sand">
        {label}{optional ? <span className="font-normal text-muted"> · {d.common.optional}</span> : null}
      </label>
      {children}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : help ? <p className="text-sm text-muted">{help}</p> : null}
    </div>
  );
}

/** Radio-group styled as a segmented control (forms). */
export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: "sm" | "md";
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-full border border-line bg-ink-2/60 p-1">
      {options.map((o) => (
        <label key={o.value} className={cx(
          "cursor-pointer rounded-full font-medium transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-lilac",
          size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm",
          value === o.value ? "bg-lavender text-ink" : "text-muted hover:text-cream")}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Page-level switch: words with an underline, not pills. Keyboard: arrows move between options. */
export function Tabs<T extends string>({ value, onChange, options, label, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; count?: number }[]; label: string; className?: string;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx("scroll-x -mx-5 flex gap-6 border-b rule-soft px-5 md:mx-0 md:px-0", className)}>
      {options.map((o) => (
        <label key={o.value} className={cx(
          "relative -mb-px cursor-pointer whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[0.95rem] transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-lilac",
          value === o.value ? "border-lavender text-cream" : "border-transparent text-muted hover:text-cream")}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
          {o.count ? <span className="ms-1.5 text-xs text-lavender">{o.count}</span> : null}
        </label>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cx("shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-200",
        active ? "border-lavender/80 bg-lavender/15 text-cream" : "border-line text-muted hover:border-lavender/40 hover:text-cream", className)}>
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-[0.97rem]">{label}</span>
        {description ? <span className="mt-0.5 block text-sm text-muted">{description}</span> : null}
      </label>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx("relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-300 disabled:opacity-50",
          checked ? "border-lavender bg-lavender" : "border-line bg-ink-2")}>
        <span className={cx("absolute top-[3px] size-5 rounded-full shadow transition-all duration-300 [transition-timing-function:var(--ease-out)]",
          checked ? "start-[23px] bg-ink" : "start-[3px] bg-muted")} />
      </button>
    </div>
  );
}

/** A titled passage of a page. Serif title, optional eyebrow and action. */
export function Section({ title, eyebrow, action, children, className, id }: {
  title: ReactNode; eyebrow?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string;
}) {
  return (
    <section id={id} className={cx("scroll-mt-24", className)}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
          <h2 className="display text-[1.6rem] leading-tight text-cream">{title}</h2>
        </div>
        {action ? <div className="shrink-0 pb-1">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Small "see all" style link used as a Section action. */
export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-sm text-muted transition-colors hover:text-lilac">{children} <span aria-hidden className="inline-block rtl:-scale-x-100">→</span></Link>;
}

export function PageHeader({ title, subtitle, action, back, eyebrow }: {
  title: ReactNode; subtitle?: ReactNode; action?: ReactNode; back?: ReactNode; eyebrow?: ReactNode;
}) {
  return (
    <header className="rise mb-8 pt-3 md:mb-10 md:pt-4">
      {back}
      {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="display text-[2.6rem] sm:text-[3.4rem]">{title}</h1>
          <span aria-hidden className="mt-2 block h-1.5 w-16 rounded-full bg-[linear-gradient(90deg,var(--color-pink),var(--color-sun),var(--color-mint))]" />
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2 pb-1.5">{action}</div> : null}
      </div>
      {subtitle ? <p className="mt-3 max-w-prose text-[1.02rem] leading-relaxed text-sand">{subtitle}</p> : null}
    </header>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-cream">
      <span aria-hidden className="inline-block rtl:-scale-x-100">←</span>{children}
    </Link>
  );
}

export function EmptyState({ title, body, action, tone, compact }: {
  title?: string; body: string; action?: ReactNode; tone?: "lavender" | "rose" | "sage"; compact?: boolean;
}) {
  return (
    <div className={cx("fade flex flex-col items-center text-center", compact ? "py-6" : "py-12")}>
      {compact ? null : <Motif tone={tone} className="mb-6" />}
      {title ? <p className="display mb-2 text-[1.7rem] text-cream"><em>{title}</em></p> : null}
      <p className="mx-auto max-w-xs leading-relaxed text-sand">{body}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const { d } = useI18n();
  return (
    <div role="alert" className="border-s-2 border-danger/60 py-3 ps-4">
      <p className="font-semibold text-cream">{d.common.errorTitle}</p>
      <p className="mt-1 text-sm text-muted">{message ?? d.common.errorBody}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}><IconRefresh size={16} />{d.common.retry}</Button>
      ) : null}
    </div>
  );
}

export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  const { d } = useI18n();
  return (
    <div className={cx("space-y-3", className)} role="status" aria-label={d.common.loading}>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-4" style={{ width: `${92 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

/** Accessible modal on <dialog>: a sheet from the bottom on phones, a centred panel on wider screens. */
export function Sheet({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { d } = useI18n();
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby={titleId}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 text-cream sm:m-auto sm:max-w-lg">
      {open ? (
        <div className="sheet-up flex max-h-[92dvh] flex-col rounded-t-[var(--radius-xl)] border border-b-0 border-line bg-panel shadow-[0_-20px_60px_rgba(0,0,0,.5)] sm:rounded-[var(--radius-xl)] sm:border-b">
          <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line sm:hidden" />
          <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-3 sm:pt-5">
            <h2 id={titleId} className="display text-[1.75rem]">{title}</h2>
            <IconButton label={d.common.close} onClick={onClose}><IconX /></IconButton>
          </div>
          <div className="overflow-y-auto px-6 pb-6 pt-3">{children}</div>
          {footer ? <div className="border-t rule-soft px-6 py-4 pb-[calc(1rem+var(--safe-bottom))]">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

// Each person gets their own little sky, chosen from their name so it never changes.
const AVATAR_SKIES = [
  "linear-gradient(135deg, #ff6fb5, #a33a8a)", "linear-gradient(135deg, #9b6bff, #4b2fa8)",
  "linear-gradient(135deg, #4d8dff, #23408f)", "linear-gradient(135deg, #e07a4a, #8f3a5a)", "linear-gradient(135deg, #2fb88a, #1d5a6f)",
];
function hashName(n: string) { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

export function Avatar({ name, url, size = 36, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "·";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} className={cx("shrink-0 rounded-full object-cover ring-2 ring-ink", className)} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={cx("serif inline-grid shrink-0 place-items-center rounded-full font-semibold text-white ring-2 ring-ink shadow-[var(--shadow-soft)]", className)}
      style={{ width: size, height: size, fontSize: size * 0.42, background: AVATAR_SKIES[hashName(name) % AVATAR_SKIES.length] }}>{initials}</span>
  );
}

export function Badge({ children, tone = "lavender" }: { children: ReactNode; tone?: "lavender" | "positive" | "muted" | "warn" | "danger" | "rose" }) {
  const tones = {
    lavender: "text-lilac border-lavender/40", positive: "text-positive border-positive/40", muted: "text-muted border-line",
    warn: "text-warn border-warn/40", danger: "text-danger border-danger/40", rose: "text-rose border-rose/40",
  };
  return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide", tones[tone])}>{children}</span>;
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cx("rule-soft my-6", className)} />;
}
