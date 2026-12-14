// Supabase Auth email links (an invitation sent from the Supabase Dashboard, a magic
// link, a password recovery) end at the project's Site URL with the result in the URL
// fragment, e.g. "#access_token=…&refresh_token=…&type=invite" or
// "#error=access_denied&error_code=otp_expired". The fragment never reaches a server.

export type AuthLinkResult =
  | { kind: "session"; accessToken: string; refreshToken: string; type: string }
  | { kind: "error"; code: string };

export function parseAuthFragment(hash: string): AuthLinkResult | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  const p = new URLSearchParams(raw);
  if (p.get("error") || p.get("error_code")) {
    return { kind: "error", code: p.get("error_code") || p.get("error") || "unknown" };
  }
  const accessToken = p.get("access_token");
  const refreshToken = p.get("refresh_token");
  if (!accessToken || !refreshToken) return null;
  return { kind: "session", accessToken, refreshToken, type: p.get("type") ?? "" };
}

/** Where a signed-in person goes next: invited or recovering accounts must choose a password first. */
export function destinationAfterLink(type: string): string {
  return type === "invite" || type === "recovery" ? "/auth/set-password" : "/";
}
