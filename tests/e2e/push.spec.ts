import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { webcrypto, randomBytes, randomUUID } from "node:crypto";
import { FOUNDER, FRIEND, PASSWORD } from "./fixtures";

// Production-only check of the whole Web Push pipeline, run after between-us.spec.ts
// (it needs the space and both people). A headless browser cannot get a real push
// subscription, so the friend registers one with valid encryption keys and a dummy
// push-service endpoint. The test passes only if:
//   message insert -> notification -> pg_net -> send-push (vault secret check)
//   -> claim -> VAPID-signed Web Push request -> result recorded
// all ran. The push service rejects the dummy endpoint, and send-push records that
// as a failure or removes the subscription.
const URL_ = process.env.E2E_SUPABASE_URL ?? "";
const KEY = process.env.E2E_SUPABASE_PUBLISHABLE_KEY ?? "";

test.skip(!URL_ || !KEY, "production push check needs E2E_SUPABASE_URL and E2E_SUPABASE_PUBLISHABLE_KEY");

const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64url");

async function signedIn(email: string) {
  const sb = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return { sb, token: data.session!.access_token, userId: data.user.id };
}

test("a new message is pushed to the partner's subscribed device", async () => {
  const friend = await signedIn(FRIEND.email);
  const founder = await signedIn(FOUNDER.email);

  // push-keys hands members the VAPID application server key (65-byte P-256 point).
  const keys = await fetch(`${URL_}/functions/v1/push-keys`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${friend.token}` },
  });
  expect(keys.status).toBe(200);
  const { applicationServerKey } = await keys.json();
  expect(Buffer.from(applicationServerKey, "base64url").length).toBe(65);

  const pair = await webcrypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const p256dh = b64url(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey)));
  const endpoint = `https://fcm.googleapis.com/fcm/send/between-us-e2e-${randomUUID()}`;
  const reg = await friend.sb.rpc("register_push_subscription", {
    p_endpoint: endpoint, p_p256dh: p256dh, p_auth: b64url(randomBytes(16)), p_user_agent: "between-us e2e",
  });
  expect(reg.error).toBeNull();

  // Sent exactly as the app sends it (space_id is filled in by the database).
  const conv = await founder.sb.from("conversations").select("id").single();
  expect(conv.error).toBeNull();
  const sent = await founder.sb.from("messages").insert({
    conversation_id: conv.data!.id, sender_id: founder.userId, kind: "text", body: "Push check",
  });
  expect(sent.error).toBeNull();

  // The delivery attempt changes the subscription: the failure is counted, or the row
  // is removed as gone. (A success would set last_success_at.)
  await expect.poll(async () => {
    const { data } = await friend.sb.from("push_subscriptions").select("failure_count, last_success_at").eq("endpoint", endpoint);
    if (!data?.length) return "removed";
    const row = data[0];
    return row.last_success_at ? "delivered" : row.failure_count > 0 ? "failed-recorded" : "pending";
  }, { timeout: 60_000, intervals: [2_000] }).not.toBe("pending");

  await friend.sb.from("push_subscriptions").delete().eq("endpoint", endpoint);
});
