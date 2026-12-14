// accept-invite — lets the invited friend join without public sign-up.
//
// POST { action: "preview", token }
//   -> { space_name, inviter_name, email, status, expires_at, account_exists, space_full }
// POST { action: "redeem", token, password, display_name, locale? }
//   -> { ok: true, email }  (the client then signs in with email + password)
//
// The invite token (256-bit, single-use, 7 days, created by the founder and
// shared privately) authorises creating exactly one account: the invited email.
// Nothing here creates an account for any other address.
import { corsHeaders, errorResponse, json, readJson, serviceClient } from "../_shared/util.ts";

const TOKEN_RE = /^[0-9a-f]{64}$/;

interface Preview {
  space_name: string;
  inviter_name: string | null;
  email: string;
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
  if (body?.action !== "redeem") return errorResponse("invalid_action", 400);

  if (preview.status !== "pending") return errorResponse(`invite_${preview.status}`, 409);
  if (preview.space_full) return errorResponse("space_full", 409);
  if (preview.account_exists) return errorResponse("account_exists", 409);

  const password = typeof body.password === "string" ? body.password : "";
  const displayName = typeof body.display_name === "string" ? body.display_name.trim() : "";
  const locale = body.locale === "ar" ? "ar" : "en";
  if (password.length < 8 || password.length > 72) return errorResponse("weak_password", 422);
  if (displayName.length < 1 || displayName.length > 60) return errorResponse("invalid_display_name", 422);

  const created = await admin.auth.admin.createUser({
    email: preview.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName, locale },
  });
  if (created.error || !created.data.user) {
    const code = (created.error as { code?: string } | null)?.code;
    if (code === "email_exists" || code === "user_already_exists") return errorResponse("account_exists", 409);
    if (code === "weak_password") return errorResponse("weak_password", 422);
    console.error("create user failed", code);
    return errorResponse("server_error", 500);
  }

  const userId = created.data.user.id;
  const joined = await admin.rpc("invite_accept_for_user", { p_token: token, p_user_id: userId });
  if (joined.error) {
    // Do not leave an account behind that is not part of the space.
    await admin.auth.admin.deleteUser(userId);
    const msg = joined.error.message ?? "";
    const known = ["invite_not_pending", "invite_expired", "invite_not_found", "invite_email_mismatch", "already_member"]
      .find((k) => msg.includes(k));
    if (known) return errorResponse(known, 409);
    if (msg.includes("member_count")) return errorResponse("space_full", 409);
    console.error("join failed", joined.error.code);
    return errorResponse("server_error", 500);
  }

  if (locale === "ar") {
    await admin.from("profiles").update({ locale }).eq("id", userId);
  }
  return json({ ok: true, email: preview.email });
});
