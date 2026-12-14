"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, assertPublicEnv } from "@/lib/env";

export type DB = SupabaseClient<Database>;
let client: DB | undefined;

/** Browser client (publishable key + user session). All access is enforced by RLS. */
export function supabaseBrowser(): DB {
  if (!client) {
    assertPublicEnv();
    client = createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return client;
}
