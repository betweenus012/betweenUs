// accept-invite — what a signed-out visitor holding an invitation link may see.
//
// POST { action: "preview", token }
//   -> { space_name, inviter_name, email, status, expires_at, account_exists, space_full }
// POST { action: "redeem" } -> 410 signup_required (retired: it created accounts without
//   email verification; the friend now signs up and confirms their email like anyone else).
import { corsHeaders, errorResponse, json, readJson, serviceClient } from "../_shared/util.ts";

const TOKEN_RE = /^[0-9a-f]{64}$/;

interface Preview {
  space_name: string;
  inviter_name: string | null;
  email: string | null;
  open: boolean;
  status: string;
  expires_at: string;
  account_exists: boolean;
  space_full: boolean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("method_not_allowed", 405);

  const body = await readJson(req);
  const token = typeof body?.token === "string" ? body.token.trim().toLowerCase() : "";
  if (!TOKEN_RE.test(token)) return errorResponse("invite_not_found", 404);

  const admin = serviceClient();
  const { data, error } = await admin.rpc("invite_redeem_preview", { p_token: token });
  if (error) {
    console.error("preview failed", error.code);
    return errorResponse("server_error", 500);
  }
  const preview = data as Preview | null;
  if (!preview) return errorResponse("invite_not_found", 404);

  if (body?.action === "preview") return json(preview);
  // Accounts are no longer created here: the invited friend signs up normally and confirms
  // their email, then accepts with the token (accept_space_invite checks the confirmed email).
  if (body?.action === "redeem") return errorResponse("signup_required", 410);
  return errorResponse("invalid_action", 400);
});
