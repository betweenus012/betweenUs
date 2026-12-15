import { companionConfig, currentMember, dailyPrompts } from "@/lib/companion/service";
import { supabaseServer } from "@/lib/supabase/server";
import { json } from "../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Today's question and challenges for the two of them (generated or from the library). */
export async function GET() {
  const sb = await supabaseServer();
  const me = await currentMember(sb);
  if (!me) return json({ error: "unauthorized" }, 401);
  const out = await dailyPrompts(companionConfig(), sb, me.spaceId);
  return json(out);
}
