import { sameOrigin } from "@/lib/same-origin";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  const next = request.nextUrl.searchParams.get("next");
  const target = next && next.startsWith("/invite/") ? next : "/login";
  return NextResponse.redirect(sameOrigin(request, target), { status: 303 });
}
