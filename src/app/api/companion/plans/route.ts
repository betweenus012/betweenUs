import { companionConfig, currentMember, generatePlans, sharedContext, takeQuota } from "@/lib/companion/service";
import { PlanRequest } from "@/lib/companion/schema";
import { supabaseServer } from "@/lib/supabase/server";
import { json, sameOriginJson, unavailable } from "../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!sameOriginJson(req)) return json({ error: "forbidden" }, 403);
  const sb = await supabaseServer();
  const me = await currentMember(sb);
  if (!me) return json({ error: "unauthorized" }, 401);
  const body = PlanRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return json({ error: "invalid_request" }, 400);
  const cfg = companionConfig();
  if (!cfg) return unavailable("not_configured");
  if (!(await takeQuota(sb, "plan"))) return unavailable("quota");
  try {
    const ctx = await sharedContext(sb, me.spaceId);
    const plans = await generatePlans(cfg, ctx, body.data.filters, body.data.idea);
    return json({ available: true, plans });
  } catch {
    return unavailable("unavailable");
  }
}
