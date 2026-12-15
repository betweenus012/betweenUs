import { companionConfig, currentMember, planFromVoice, takeQuota } from "@/lib/companion/service";
import { VoicePlanRequest } from "@/lib/companion/schema";
import { supabaseServer } from "@/lib/supabase/server";
import { json, sameOriginJson, unavailable } from "../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** A voice note in, an organised plan out. The recording is read with the member's own access. */
export async function POST(req: Request) {
  if (!sameOriginJson(req)) return json({ error: "forbidden" }, 403);
  const sb = await supabaseServer();
  const me = await currentMember(sb);
  if (!me) return json({ error: "unauthorized" }, 401);
  const body = VoicePlanRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return json({ error: "invalid_request" }, 400);
  const cfg = companionConfig();
  if (!cfg) return unavailable("not_configured");
  if (!(await takeQuota(sb, "voice_plan"))) return unavailable("quota");
  try {
    const out = await planFromVoice(cfg, sb, me.spaceId, body.data.clipId, body.data.filters);
    if ("error" in out) return out.error === "unclear" ? unavailable("unclear") : json({ error: "not_found" }, 404);
    return json({ available: true, ...out });
  } catch {
    return unavailable("unavailable");
  }
}
