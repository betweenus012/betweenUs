import "server-only";
import { NextResponse } from "next/server";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export const unavailable = (reason: "not_configured" | "quota" | "unavailable" | "unclear", status = 200) =>
  json({ available: false, reason }, status);

/** Same-origin JSON only: these endpoints are for the app itself. */
export function sameOriginJson(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return false;
  return true;
}
