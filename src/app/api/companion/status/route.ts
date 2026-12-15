import { companionConfig, currentMember } from "@/lib/companion/service";
import { supabaseServer } from "@/lib/supabase/server";
import { json } from "../_shared";

export const dynamic = "force-dynamic";

/** Whether personalised ideas are switched on (never which provider). */
export async function GET() {
  const sb = await supabaseServer();
  if (!(await currentMember(sb))) return json({ error: "unauthorized" }, 401);
  return json({ available: companionConfig() !== null });
}
