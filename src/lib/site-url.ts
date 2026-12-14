// The app's public origin, used for links people share (invitation links).
// Production sets NEXT_PUBLIC_SITE_URL=https://between-us-olive-six.vercel.app.
// Loopback values (localhost, 127.0.0.1, ::1) are never baked into links: local
// development always uses the browser's own origin, and a stray localhost value can
// never leak into a deployed build's invitation links.
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

export function normalizeSiteUrl(value: string | undefined): string | null {
  const v = (value ?? "").trim().replace(/\/+$/, "");
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (LOOPBACK.has(u.hostname)) return null;
    return u.origin;
  } catch {
    return null;
  }
}

const CONFIGURED = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export function siteUrl(): string {
  if (CONFIGURED) return CONFIGURED;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:3000";
}
