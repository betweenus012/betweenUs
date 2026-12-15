import { sameOrigin } from "@/lib/same-origin";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

/**
 * Return address for Supabase Auth email links that use the PKCE flow (password recovery).
 * The browser that asked for the link holds the code verifier in a cookie, so the code is
 * exchanged here, on the server, and the session cookies are set before any page renders.
 * Two PKCE emails come back here: "confirm your email" after sign-up (type=signup, next =
 * where they were going) and "reset my password" (default next: choose a new password).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), url.searchParams.get("type") === "signup" ? "/" : "/auth/set-password");
  const signup = url.searchParams.get("type") === "signup";
  const fail = () => NextResponse.redirect(sameOrigin(request, "/login?error=link"), { status: 303 });
  if (!code || url.searchParams.get("error")) return fail();
  const sb = await supabaseServer();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) {
    // Supabase confirms the address before it sends the browser here. If the code cannot be
    // exchanged (the link was opened in another browser, which does not hold the PKCE
    // verifier), the email is still confirmed: ask them to sign in, keeping where they were going.
    if (!signup) return fail();
    const login = sameOrigin(request, "/login");
    login.searchParams.set("error", "confirmed");
    if (next !== "/") login.searchParams.set("next", next);
    return NextResponse.redirect(login, { status: 303 });
  }
  return NextResponse.redirect(sameOrigin(request, next), { status: 303 });
}
