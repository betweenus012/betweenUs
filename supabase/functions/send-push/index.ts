// send-push — called by the database (pg_net) after a notification row is
// inserted. Authenticated with the in-database secret (vault), never by users.
// Each notification is claimed once, so retries cannot double-send.
import { errorResponse, json, readJson, serviceClient } from "../_shared/util.ts";
import { applicationServer, webpush } from "../_shared/vapid.ts";
import { inQuietHours, pushText, type Claimed } from "./text.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return errorResponse("method_not_allowed", 405);
  const admin = serviceClient();

  const secret = req.headers.get("x-between-us-secret") ?? "";
  const verified = await admin.rpc("push_verify_secret", { p_secret: secret });
  if (verified.error) return errorResponse("server_error", 500);
  if (verified.data !== true) return errorResponse("forbidden", 403);

  const body = await readJson(req);
  const id = typeof body?.notification_id === "string" ? body.notification_id : "";
  if (!UUID_RE.test(id)) return errorResponse("invalid_notification", 400);

  const claimed = await admin.rpc("push_claim", { p_notification_id: id });
  if (claimed.error) return errorResponse("server_error", 500);
  const n = claimed.data as Claimed | null;
  if (!n) return json({ skipped: "not_claimable" });

  const prefs = n.preferences;
  if (!prefs?.push_enabled) return json({ skipped: "push_disabled" });
  if (n.subscriptions.length === 0) return json({ skipped: "no_subscriptions" });
  const urgent = n.type === "connection_status" && n.data?.status === "need_you";
  if (prefs.quiet_hours_enabled && !urgent &&
      inQuietHours(new Date(), prefs.quiet_start, prefs.quiet_end, prefs.timezone)) {
    return json({ skipped: "quiet_hours" });
  }

  const server = await applicationServer(admin);
  const payload = JSON.stringify({ ...pushText(n), url: n.url ?? "/", tag: `${n.type}:${n.id}`, id: n.id });

  let sent = 0;
  for (const sub of n.subscriptions) {
    try {
      const subscriber = server.subscribe({ endpoint: sub.endpoint, keys: { auth: sub.auth, p256dh: sub.p256dh } });
      await subscriber.pushTextMessage(payload, { urgency: urgent ? webpush.Urgency.High : webpush.Urgency.Normal, ttl: 60 * 60 * 24 });
      await admin.rpc("push_record_result", { p_subscription_id: sub.id, p_ok: true, p_gone: false });
      sent++;
    } catch (e) {
      const gone = e instanceof webpush.PushMessageError && e.isGone();
      const status = e instanceof webpush.PushMessageError ? e.response.status : 0;
      await admin.rpc("push_record_result", {
        p_subscription_id: sub.id, p_ok: false, p_gone: gone || status === 404,
      });
    }
  }
  return json({ sent, total: n.subscriptions.length });
});
