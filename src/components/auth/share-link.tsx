"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui";
import { Sparkle } from "@/components/celestial";

/** The freshly made invitation link: shown once, with copy and (where available) share. */
export function ShareLink({ url, note }: { url: string; note: string }) {
  const { d } = useI18n();
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard can be blocked (permissions, insecure origin): select the text instead.
      const el = document.querySelector<HTMLElement>("[data-testid=invite-link]");
      if (el) window.getSelection()?.selectAllChildren(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }
  return (
    <div className="invite-card rise relative space-y-4 overflow-hidden rounded-[var(--radius-lg)] p-5">
      <Sparkle size={12} hue="sky" twinkle className="absolute end-4 top-4" />
      <p className="eyebrow">{d.invite.linkReady}</p>
      <p className="break-all rounded-[var(--radius-md)] bg-ink-2/80 px-3 py-2.5 font-mono text-[13px] text-cream" data-testid="invite-link" dir="ltr">{url}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={copy} data-testid="copy-invite">
          {copied ? d.common.copied : d.common.copy}
        </Button>
        {canShare ? (
          <Button size="sm" variant="secondary" onClick={() => navigator.share({ title: d.app.name, url }).catch(() => {})}>{d.common.share}</Button>
        ) : null}
        <span role="status" aria-live="polite" className="sr-only">{copied ? d.common.copied : ""}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted">{note}</p>
    </div>
  );
}
