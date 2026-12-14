// push-keys — returns the VAPID application server key a browser needs to
// subscribe to Web Push. Members only. Generates the key pair on first use.
import { corsHeaders, callerId, errorResponse, json, serviceClient } from "../_shared/util.ts";
import { loadOrCreateVapid } from "../_shared/vapid.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("method_not_allowed", 405);

  const admin = serviceClient();
  const uid = await callerId(req, admin);
  if (!uid) return errorResponse("not_authenticated", 401);

  const member = await admin.from("friendship_members").select("user_id").eq("user_id", uid).maybeSingle();
  if (member.error) return errorResponse("server_error", 500);
  if (!member.data) return errorResponse("not_member", 403);

  try {
    const keys = await loadOrCreateVapid(admin);
    return json({ applicationServerKey: keys.applicationServerKey });
  } catch (e) {
    console.error("vapid failed", e instanceof Error ? e.message : "unknown");
    return errorResponse("server_error", 500);
  }
});
