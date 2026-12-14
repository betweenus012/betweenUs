import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { WelcomeView, type PendingInvite } from "@/components/auth/welcome";

// Signed in, but not (yet) part of the space. Say exactly why, and offer the one next step that exists.
export default async function WelcomePage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await sb.rpc("get_app_status");
  const status = data as { space_id: string | null; can_found: boolean; space_exists: boolean } | null;
  if (status?.space_id) redirect("/");
  const { data: invite } = status?.can_found ? { data: null } : await sb.rpc("get_my_pending_invite");
  return (
    <WelcomeView canFound={!!status?.can_found} spaceExists={!!status?.space_exists} email={user.email ?? ""}
      invite={(invite as PendingInvite | null) ?? null} />
  );
}
