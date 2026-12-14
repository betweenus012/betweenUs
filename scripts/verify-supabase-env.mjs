#!/usr/bin/env node
// Guards against running the app/tests against the wrong Supabase project.
// Loads .env.local with priority over inherited shell variables, then checks
// that every Supabase setting targets the expected project ref.
import { readFileSync, existsSync } from "node:fs";

const EXPECTED_REF = "xanqvrgdsuqrkxhxauls";
const file = new URL("../.env.local", import.meta.url);
const local = {};
if (existsSync(file)) {
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) local[m[1]] = m[2];
  }
}
const get = (k) => (local[k] !== undefined && local[k] !== "" ? local[k] : process.env[k] ?? "");

const problems = [];
const url = get("NEXT_PUBLIC_SUPABASE_URL");
if (url !== `https://${EXPECTED_REF}.supabase.co`) problems.push(`NEXT_PUBLIC_SUPABASE_URL targets "${new URL(url || "http://unset").host}"`);
for (const k of Object.keys(process.env)) {
  if (/SUPABASE/.test(k) && local[k] && process.env[k] && process.env[k] !== local[k]) {
    problems.push(`${k} is set in the shell to a different value than .env.local (shell value will win in Next.js unless unset)`);
  }
}
const db = get("SUPABASE_DB_URL");
if (db && !db.includes(EXPECTED_REF)) problems.push("SUPABASE_DB_URL does not reference the expected project");
const secret = get("SUPABASE_SECRET_KEY") || get("SUPABASE_SERVICE_ROLE_KEY");
if (secret.startsWith("eyJ")) {
  const payload = JSON.parse(Buffer.from(secret.split(".")[1], "base64url").toString());
  if (payload.ref !== EXPECTED_REF) problems.push("server secret key belongs to a different project");
}
if (problems.length) {
  console.error(`✗ Supabase env does not match ${EXPECTED_REF}:\n  - ` + problems.join("\n  - "));
  process.exit(1);
}
console.log(`✓ Supabase env targets ${EXPECTED_REF}`);
