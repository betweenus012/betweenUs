import { companionConfig, currentMember, weeklyIdeas } from "@/lib/companion/service";
import { supabaseServer } from "@/lib/supabase/server";
import { json, unavailable } from "../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const sb = await supabaseServer();
  const me = await currentMember(sb);
  if (!me) return json({ error: "unauthorized" }, 401);
  try {
    const out = await weeklyIdeas(companionConfig(), sb, me.spaceId);
    if (!out.plans) return unavailable(out.reason);
    return json({ available: true, week: out.week, plans: out.plans });
  } catch {
    return unavailable("unavailable");
  }
}
