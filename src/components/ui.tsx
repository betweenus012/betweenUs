"use client";
// Core UI primitives. Editorial: hairlines over boxes, restrained radii, serif display type.
import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { IconRefresh, IconX } from "./icons";
import { useI18n } from "@/lib/i18n/provider";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-cream text-ink hover:bg-lilac",
  secondary: "border border-line text-cream hover:border-lavender",
  ghost: "text-lilac hover:bg-panel",
  danger: "border border-danger/50 text-danger hover:bg-danger/10",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
  loading?: boolean;
  loadingText?: string;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, loadingText, block, className, children, disabled, type = "button", ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors duration-150",
        "disabled:opacity-50 disabled:cursor-not-allowed select-none",
        size === "sm" ? "h-9 px-3 text-sm" : "h-11 px-5 text-[0.95rem]",
        block && "w-full", VARIANTS[variant], className,
      )} {...rest}>
      {loading ? <Spinner /> : null}
      {loading && loadingText ? loadingText : children}
    </button>
  );
});

export function ButtonLink({ href, variant = "primary", size = "md", className, children }: {
  href: string; variant?: Variant; size?: "sm" | "md"; className?: string; children: ReactNode;
}) {
  return (
    <Link href={href} className={cx(
      "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors duration-150",
      size === "sm" ? "h-9 px-3 text-sm" : "h-11 px-5 text-[0.95rem]", VARIANTS[variant], className)}>
      {children}
    </Link>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cx("inline-grid place-items-center size-10 rounded-md text-muted hover:text-cream hover:bg-panel transition-colors disabled:opacity-40", className)}
      {...rest}>
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block size-4 rounded-full border-2 border-current border-t-transparent animate-spin", className)} />;
}

export function Field({ label, error, help, children, htmlFor, optional }: {
  label: string; error?: string; help?: string; children: ReactNode; htmlFor?: string; optional?: boolean;
}) {
  const { d } = useI18n();
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-lilac">
        {label}{optional ? <span className="text-muted font-normal"> · {d.common.optional}</span> : null}
      </label>
      {children}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : help ? <p className="text-sm text-muted">{help}</p> : null}
    </div>
  );
}

/** Radio-group styled as a segmented control. */
export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: "sm" | "md";
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-md border border-line p-1">
      {options.map((o) => (
        <label key={o.value} className={cx(
          "cursor-pointer rounded-[4px] font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-lilac",
          size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
          value === o.value ? "bg-lavender text-ink" : "text-muted hover:text-cream")}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cx("shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
        active ? "border-lavender bg-lavender/15 text-cream" : "border-line text-muted hover:text-cream", className)}>
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-[0.95rem]">{label}</span>
        {description ? <span className="block text-sm text-muted">{description}</span> : null}
      </label>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx("relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50",
          checked ? "border-lavender bg-lavender" : "border-line bg-ink-2")}>
        <span className={cx("absolute top-0.5 size-[18px] rounded-full transition-all",
          checked ? "bg-ink start-[22px]" : "bg-muted start-0.5")} />
      </button>
    </div>
  );
}

export function Section({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("border-t rule pt-4", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, action, back }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-6 pt-2">
      {back}
      <div className="flex items-end justify-between gap-4">
        <h1 className="display text-[2.35rem] sm:text-5xl">{title}</h1>
        {action}
      </div>
      {subtitle ? <p className="mt-2 max-w-prose text-muted">{subtitle}</p> : null}
    </header>
  );
}

export function EmptyState({ title, body, action }: { title?: string; body: string; action?: ReactNode }) {
  return (
    <div className="py-10 text-center">
      {title ? <p className="display text-2xl text-lilac mb-2">{title}</p> : null}
      <p className="mx-auto max-w-xs text-muted">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const { d } = useI18n();
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-4 py-5 text-center">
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

/** Accessible modal built on <dialog>: bottom sheet on phones, centred panel on wider screens. */
export function Sheet({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { d } = useI18n();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby="sheet-title"
      className={cx(
        "m-0 mt-auto w-full max-w-none bg-transparent p-0 text-cream backdrop:bg-ink/75 backdrop:backdrop-blur-[2px]",
        "sm:m-auto sm:max-w-lg",
      )}>
      {open ? (
        <div className="rise flex max-h-[92dvh] flex-col rounded-t-lg border border-line bg-panel sm:rounded-lg">
          <div className="flex items-center justify-between gap-3 border-b rule px-5 py-3">
            <h2 id="sheet-title" className="display text-2xl">{title}</h2>
            <IconButton label={d.common.close} onClick={onClose}><IconX /></IconButton>
          </div>
          <div className="overflow-y-auto px-5 py-5">{children}</div>
          {footer ? <div className="border-t rule px-5 py-3 pb-[calc(0.75rem+var(--safe-bottom))]">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

export function Avatar({ name, url, size = 36, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "·";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} className={cx("rounded-full object-cover ring-1 ring-line", className)} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={cx("inline-grid place-items-center rounded-full bg-lavender/20 font-semibold text-lilac ring-1 ring-line", className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials}</span>
  );
}

export function Badge({ children, tone = "lavender" }: { children: ReactNode; tone?: "lavender" | "positive" | "muted" | "warn" | "danger" }) {
  const tones = {
    lavender: "bg-lavender/15 text-lilac", positive: "bg-positive/15 text-positive", muted: "bg-panel text-muted",
    warn: "bg-warn/15 text-warn", danger: "bg-danger/15 text-danger",
  };
  return <span className={cx("inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

export function Divider() {
  return <hr className="rule my-4" />;
}
