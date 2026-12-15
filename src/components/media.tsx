"use client";
import { useSignedUrl } from "@/lib/media";
import { cx, Sheet } from "./ui";

export function PrivateImage({ path, alt, className, onOpen }: { path: string; alt: string; className?: string; onOpen?: (url: string) => void }) {
  const { data: url, isError } = useSignedUrl("images", path);
  if (isError) return <div className={cx("grid place-items-center bg-panel text-xs text-muted", className)}>—</div>;
  if (!url) return <div className={cx("skeleton", className)} />;
  const img = (
    // Signed, short-lived URLs from private storage; next/image would cache them publicly.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} loading="lazy" className={cx("object-cover", className)} />
  );
  return onOpen ? (
    <button type="button" onClick={() => onOpen(url)} className="block overflow-hidden rounded-md" aria-label={alt}>{img}</button>
  ) : img;
}

export function Lightbox({ url, onClose, alt }: { url: string | null; onClose: () => void; alt: string }) {
  return (
    <Sheet open={!!url} onClose={onClose} title={alt}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt={alt} className="mx-auto max-h-[70dvh] w-auto rounded-md" /> : null}
    </Sheet>
  );
}
