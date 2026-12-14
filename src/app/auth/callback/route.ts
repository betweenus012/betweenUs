import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

/**
 * Return address for Supabase Auth email links that use the PKCE flow (password recovery).
 * The browser that asked for the link holds the code verifier in a cookie, so the code is
 * exchanged here, on the server, and the session cookies are set before any page renders.
 * The only PKCE email this app sends is "reset my password", so the default next step is
 * choosing a new password.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/auth/set-password");
  const fail = () => NextResponse.redirect(new URL("/login?error=link", request.url), { status: 303 });
  if (!code || url.searchParams.get("error")) return fail();
  const sb = await supabaseServer();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return fail();
  return NextResponse.redirect(new URL(next, request.url), { status: 303 });
}
