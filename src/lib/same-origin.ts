import type { NextRequest } from "next/server";

/**
 * An absolute URL on the origin the browser actually used for this request. Session cookies
 * are host-only, so a redirect must stay on that exact host (route handlers' `request.url`
 * can report a different hostname for the same server, e.g. localhost vs 127.0.0.1).
 * The browser's own Host header is used: it is the host its cookies belong to.
 * `path` must already be a safe same-origin path (see safeNext).
 */
export function sameOrigin(request: NextRequest, path: string): URL {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  const target = new URL(path, `${proto}://${host}`);
  return new URL(`${target.pathname}${target.search}`, `${proto}://${host}`);
}
