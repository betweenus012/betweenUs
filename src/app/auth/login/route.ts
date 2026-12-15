import { sameOrigin } from "@/lib/same-origin";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n";

/**
 * No-JavaScript fallback for the sign-in form (progressive enhancement). The
 * hydrated form signs in from the browser; if it is submitted before hydration
 * the browser POSTs here, so credentials never end up in a URL.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));
  const back = (error: string) => {
    const url = sameOrigin(request, "/login");
    url.searchParams.set("error", error);
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url, { status: 303 });
  };
  if (!email || !password || email.length > 320 || password.length > 200) return back("invalid");

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.user) return back("invalid");

  const res = NextResponse.redirect(sameOrigin(request, next), { status: 303 });
  const { data: profile } = await sb.from("profiles").select("locale").eq("id", data.user.id).maybeSingle();
  if (isLocale(profile?.locale)) {
    res.cookies.set(LOCALE_COOKIE, profile.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return res;
}
