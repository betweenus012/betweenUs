"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { destinationAfterLink, parseAuthFragment } from "@/lib/auth-link";
import { useI18n } from "@/lib/i18n/provider";

/**
 * Completes sign-in when someone arrives from a Supabase Auth email link (for example an
 * invitation sent from the Supabase Dashboard). The app's Supabase client uses the PKCE
 * flow and ignores the fragment those links carry, so it is handled here:
 * the tokens are removed from the address bar immediately, the session is set (Supabase
 * verifies the access token before accepting it), and the person continues to choose a
 * password or into the app. Failed or expired links go to sign-in with an explanation.
 *
 * Signed-out visitors are sent to /login by the proxy before this runs, so the page
 * underneath is covered until the destination has loaded: nobody should try to sign in
 * with a password they do not have while the link is still being completed.
 */
export function AuthLinkHandler() {
  const { d } = useI18n();
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    const result = parseAuthFragment(window.location.hash);
    if (!result) return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);

    void (async () => {
      setCompleting(true);
      let to = "/login?error=link";
      if (result.kind === "session") {
        const { error } = await supabaseBrowser().auth.setSession({
          access_token: result.accessToken,
          refresh_token: result.refreshToken,
        });
        if (!error) to = destinationAfterLink(result.type);
      }
      // A full page load, so the server renders the destination with the new session cookies.
      window.location.replace(to);
    })();
  }, []);

  if (!completing) return null;
  return (
    <div role="status" aria-live="polite"
      className="fixed inset-0 z-50 grid place-items-center bg-ink/95 px-6 text-center text-lilac">
      <p className="display text-2xl">{d.auth.completingSignIn}</p>
    </div>
  );
}
