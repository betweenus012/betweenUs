import { execFileSync } from "node:child_process";
import { FOUNDER, STRANGER, PASSWORD } from "./fixtures";

// Local-only: resets E2E data in the LOCAL database and creates the founder the way
// production does (an admin-created, already-confirmed account). Never touches a
// remote project: both URLs must be loopback.
const DB = process.env.LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const API = process.env.LOCAL_API_URL ?? "http://127.0.0.1:54321";

function assertLocal(url: string) {
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") throw new Error(`E2E refuses non-local target: ${host}`);
}

export default async function globalSetup() {
  assertLocal(DB);
  assertLocal(API);
  const key = process.env.LOCAL_SERVICE_ROLE_KEY;
  if (!key) throw new Error("LOCAL_SERVICE_ROLE_KEY (local stack) is required for E2E setup");

  execFileSync("psql", [DB, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-c", `
    delete from public.friendship_spaces;
    delete from auth.users where email like '%@e2e.test';
    delete from private.app_config where key = 'founder_email';
    insert into private.app_config (key, value) values ('founder_email', '${FOUNDER.email}');
  `], { stdio: "inherit" });

  for (const u of [FOUNDER, STRANGER]) {
    const res = await fetch(`${API}/auth/v1/admin/users`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: u.email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: u.name } }),
    });
    if (!res.ok) throw new Error(`creating ${u.email} failed: ${res.status} ${await res.text()}`);
  }
}
