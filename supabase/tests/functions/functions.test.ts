// End-to-end tests for the Edge Functions against the LOCAL Supabase stack.
//
//   LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, LOCAL_ANON_KEY   local stack (supabase status -o env)
//   FUNCTIONS_URL   default http://127.0.0.1:54321/functions/v1
//   DB_URL          default postgresql://postgres:postgres@127.0.0.1:54322/postgres
//
// Refuses to run against anything but localhost. Creates and removes its own users.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const API = Deno.env.get("LOCAL_API_URL") ?? "http://127.0.0.1:54321";
const FN = Deno.env.get("FUNCTIONS_URL") ?? `${API}/functions/v1`;
const DB = Deno.env.get("DB_URL") ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
for (const u of [API, FN, DB]) {
  const host = new URL(u.replace(/^postgresql:/, "http:")).hostname;
  if (!["127.0.0.1", "localhost"].includes(host)) throw new Error(`refusing non-local target ${host}`);
}
const SERVICE = Deno.env.get("LOCAL_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("LOCAL_ANON_KEY")!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(API, SERVICE, opts);

async function sql(query: string): Promise<string> {
  const out = await new Deno.Command("psql", { args: [DB, "-XqAt", "-v", "ON_ERROR_STOP=1", "-c", query] }).output();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
  return new TextDecoder().decode(out.stdout).trim();
}

async function call(name: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${FN}/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function signIn(email: string, password: string) {
  const c = createClient(API, ANON, opts);
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { client: c, token: data.session!.access_token, id: data.user!.id };
}

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
const concat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, len: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, len * 8));
}

/** A browser-side push subscription: key pair + auth secret. */
async function fakeSubscriber() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { pair, pub, auth, p256dh: b64u(pub), authB64: b64u(auth) };
}

/** RFC 8291 / RFC 8188 (aes128gcm) decryption, as a browser does it. */
async function decryptPush(sub: Awaited<ReturnType<typeof fakeSubscriber>>, body: Uint8Array<ArrayBuffer>): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPub = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, sub.pair.privateKey, 256));
  const ikm = await hkdf(sub.auth, ecdh, concat(enc("WebPush: info\0"), sub.pub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ciphertext));
  let end = plain.length - 1;
  while (end >= 0 && plain[end] === 0) end--;
  if (plain[end] !== 2) throw new Error("bad padding delimiter");
  return new TextDecoder().decode(plain.slice(0, end));
}

const FOUNDER = "fn-founder@example.test";
const FRIEND = "fn-friend@example.test";
const STRANGER = "fn-stranger@example.test";
const PW = "correct-horse-42";

async function cleanup() {
  await sql(`delete from public.friendship_spaces;
             delete from private.app_config where key = 'founder_email';
             delete from auth.users where email in ('${FOUNDER}', '${FRIEND}', '${STRANGER}');`);
}

Deno.test({
  name: "founder → invite → friend signs up and joins → push",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async (t) => {
    if ((await sql("select count(*) from public.friendship_spaces")) !== "0") {
      throw new Error("local database already has a space; run `supabase db reset` first");
    }
    await cleanup();
    try {
      // Founder account created by an administrator (as in the dashboard).
      const f = await admin.auth.admin.createUser({ email: FOUNDER, password: PW, email_confirm: true });
      assert(!f.error, f.error?.message);
      await admin.auth.admin.createUser({ email: STRANGER, password: PW, email_confirm: true });
      await sql(`insert into private.app_config (key, value) values ('founder_email', '${FOUNDER}')`);

      const founder = await signIn(FOUNDER, PW);
      let token = "";

      await t.step("founder creates the space and an invite", async () => {
        const s = await founder.client.rpc("create_space", { p_name: "Our place" });
        assert(!s.error, s.error?.message);
        const inv = await founder.client.rpc("create_space_invite", { p_email: FRIEND });
        assert(!inv.error, inv.error?.message);
        token = inv.data[0].token;
        assertEquals(token.length, 64);
      });

      await t.step("stranger cannot found or join", async () => {
        const stranger = await signIn(STRANGER, PW);
        const s = await stranger.client.rpc("create_space", { p_name: "x" });
        assert(s.error?.message.includes("space_exists"));
        const a = await stranger.client.rpc("accept_space_invite", { p_token: token });
        assert(a.error?.message.includes("invite_email_mismatch"));
      });

      await t.step("preview", async () => {
        const bad = await call("accept-invite", { action: "preview", token: "f".repeat(64) });
        assertEquals(bad.status, 404);
        const p = await call("accept-invite", { action: "preview", token });
        assertEquals(p.status, 200);
        assertEquals(p.body.email, FRIEND);
        assertEquals(p.body.status, "pending");
        assertEquals(p.body.account_exists, false);
        assertEquals(p.body.space_name, "Our place");
      });

      await t.step("redeem is retired: no account is created without email verification", async () => {
        const r = await call("accept-invite", { action: "redeem", token, password: PW, display_name: "Bea" });
        assertEquals(r.status, 410);
        assertEquals(r.body.error, "signup_required");
        assertEquals(await sql(`select count(*) from auth.users where email = '${FRIEND}'`), "0");
      });

      await t.step("a verified sign-up for the invited email joins with the token", async () => {
        // Stands in for sign-up + clicking the confirmation email.
        const c = await admin.auth.admin.createUser({ email: FRIEND, password: PW, email_confirm: true, user_metadata: { display_name: "Bea" } });
        assert(!c.error, c.error?.message);
        const p = await call("accept-invite", { action: "preview", token });
        assertEquals(p.body.account_exists, true);
        const friend = await signIn(FRIEND, PW);
        const a = await friend.client.rpc("accept_space_invite", { p_token: token });
        assert(!a.error, a.error?.message);
        const st = await friend.client.rpc("get_app_status");
        assertEquals(st.data.role, "member");
        assertEquals(st.data.member_count, 2);
      });

      await t.step("invite is single use", async () => {
        const p = await call("accept-invite", { action: "preview", token });
        assertEquals(p.body.status, "accepted");
        const stranger = await signIn(STRANGER, PW);
        const a = await stranger.client.rpc("accept_space_invite", { p_token: token });
        assert(a.error);
      });

      await t.step("push-keys requires a member", async () => {
        assertEquals((await call("push-keys", {})).status, 401);
        const stranger = await signIn(STRANGER, PW);
        assertEquals((await call("push-keys", {}, { Authorization: `Bearer ${stranger.token}` })).status, 403);
        const k1 = await call("push-keys", {}, { Authorization: `Bearer ${founder.token}` });
        assertEquals(k1.status, 200);
        assert(/^[A-Za-z0-9_-]{80,}$/.test(k1.body.applicationServerKey));
        const k2 = await call("push-keys", {}, { Authorization: `Bearer ${founder.token}` });
        assertEquals(k2.body.applicationServerKey, k1.body.applicationServerKey, "keys are stable");
        const rpc = await founder.client.rpc("get_push_public_key");
        assertEquals(rpc.data, k1.body.applicationServerKey);
      });

      await t.step("send-push authenticates the caller and claims once", async () => {
        const friend = await signIn(FRIEND, PW);
        const conv = await friend.client.from("conversations").select("id").single();
        await friend.client.from("messages").insert({
          conversation_id: conv.data!.id, sender_id: friend.id, kind: "text", body: "hi",
        });
        const nid = await sql(`select id from public.notifications where type = 'message' order by created_at desc limit 1`);
        assert(nid.length === 36);

        assertEquals((await call("send-push", { notification_id: nid })).status, 403);
        assertEquals((await call("send-push", { notification_id: nid }, { "x-between-us-secret": "nope" })).status, 403);

        const secret = await sql(`select decrypted_secret from vault.decrypted_secrets where name = 'between_us_push_secret'`);
        // Unreachable subscription: delivery fails, failure is recorded.
        await sql(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
                   select id, 'https://127.0.0.1:9/push', 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', 'tBHItJI5svbpez7KI4CCXg'
                     from auth.users where email = '${FOUNDER}'`);
        const first = await call("send-push", { notification_id: nid }, { "x-between-us-secret": secret });
        assertEquals(first.status, 200, JSON.stringify(first.body));
        assertEquals(first.body.total, 1);
        assertEquals(first.body.sent, 0);
        assertEquals(await sql(`select failure_count from public.push_subscriptions`), "1");
        const second = await call("send-push", { notification_id: nid }, { "x-between-us-secret": secret });
        assertEquals(second.body.skipped, "not_claimable");
      });

      if (Deno.env.get("FAKE_PUSH") === "1") {
        await t.step("push is delivered encrypted, and gone subscriptions are removed", async () => {
          await sql(`delete from public.push_subscriptions`);
          const founderSub = await fakeSubscriber();
          const reg = await founder.client.rpc("register_push_subscription", {
            p_endpoint: "https://push.example.test/ok/1", p_p256dh: founderSub.p256dh,
            p_auth: founderSub.authB64, p_user_agent: "test",
          });
          assert(!reg.error, reg.error?.message);
          const gone = await fakeSubscriber();
          await founder.client.rpc("register_push_subscription", {
            p_endpoint: "https://push.example.test/gone/2", p_p256dh: gone.p256dh,
            p_auth: gone.authB64, p_user_agent: "test",
          });
          await fetch(FN.replace(/\/functions\/v1$/, "/__push")).then((r) => r.json()); // drain

          const friend = await signIn(FRIEND, PW);
          const space = (await friend.client.rpc("get_app_status")).data.space_id;
          const st = await friend.client.from("connection_status")
            .insert({ user_id: friend.id, space_id: space, status: "need_you", message: "call me?" });
          assert(!st.error, st.error?.message);
          const nid = await sql(`select id from public.notifications where type = 'connection_status' order by created_at desc limit 1`);
          const secret = await sql(`select decrypted_secret from vault.decrypted_secrets where name = 'between_us_push_secret'`);
          const r = await call("send-push", { notification_id: nid }, { "x-between-us-secret": secret });
          assertEquals(r.body, { sent: 1, total: 2 });

          const recorded = await fetch(FN.replace(/\/functions\/v1$/, "/__push")).then((r) => r.json());
          const ok = recorded.find((p: { path: string }) => p.path === "/ok/1");
          assert(ok, "delivered to the live subscription");
          assertEquals(ok.headers["content-encoding"], "aes128gcm");
          assertEquals(ok.headers["urgency"], "high");
          assert(ok.headers["authorization"].startsWith("vapid t="), "VAPID signed");
          const payload = JSON.parse(await decryptPush(founderSub, unb64(ok.body)));
          assertEquals(payload.title, "Bea needs you");
          assertEquals(payload.body, "call me?");
          assertEquals(payload.url, "/");
          assertEquals(await sql(`select string_agg(endpoint, ',') from public.push_subscriptions`),
            "https://push.example.test/ok/1", "410 subscription removed");
        });
      }
    } finally {
      await cleanup();
    }
  },
});
