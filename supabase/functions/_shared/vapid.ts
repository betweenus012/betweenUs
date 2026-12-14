// VAPID key management. Keys are generated here on first use and stored in the
// database's private schema (service-role RPC). They never appear in source
// control or in any client.
import * as webpush from "jsr:@negrel/webpush@0.5.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";

export interface StoredVapid {
  applicationServerKey: string;
  publicKey: JsonWebKey;
  privateKey: JsonWebKey;
}

export async function loadOrCreateVapid(admin: SupabaseClient): Promise<StoredVapid> {
  const existing = await admin.rpc("push_vapid_keys", { p_candidate: null });
  if (existing.error) throw existing.error;
  if (existing.data) return existing.data as StoredVapid;

  const keys = await webpush.generateVapidKeys({ extractable: true });
  const exported = await webpush.exportVapidKeys(keys);
  const candidate: StoredVapid = {
    applicationServerKey: await webpush.exportApplicationServerKey(keys),
    publicKey: exported.publicKey,
    privateKey: exported.privateKey,
  };
  // Insert-if-absent: a concurrent first call may win; always use what is stored.
  const stored = await admin.rpc("push_vapid_keys", { p_candidate: candidate });
  if (stored.error) throw stored.error;
  return stored.data as StoredVapid;
}

export async function applicationServer(admin: SupabaseClient) {
  const stored = await loadOrCreateVapid(admin);
  const vapidKeys = await webpush.importVapidKeys(
    { publicKey: stored.publicKey, privateKey: stored.privateKey },
    { extractable: false },
  );
  const contact = Deno.env.get("PUSH_CONTACT") ?? Deno.env.get("SUPABASE_URL") ?? "mailto:admin@localhost";
  return webpush.ApplicationServer.new({ contactInformation: contact, vapidKeys });
}

export { webpush };
