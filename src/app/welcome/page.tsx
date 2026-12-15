import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { WelcomeView, type PendingInvite } from "@/components/auth/welcome";

// Signed in, but not (yet) in a space: accept an invitation addressed to them, or create a space.
export default async function WelcomePage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await sb.rpc("get_app_status");
  const status = data as { space_id: string | null; can_found: boolean } | null;
  if (status?.space_id) redirect("/");
  // An invitation addressed to this email comes first; otherwise they can start their own space.
  const { data: invite } = await sb.rpc("get_my_pending_invite");
  return (
    <WelcomeView canFound={!!status?.can_found} email={user.email ?? ""}
      invite={(invite as PendingInvite | null) ?? null} />
  );
}
