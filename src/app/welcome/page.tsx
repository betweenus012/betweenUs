import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { WelcomeView } from "@/components/auth/welcome";

export default async function WelcomePage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await sb.rpc("get_app_status");
  const status = data as { space_id: string | null; can_found: boolean } | null;
  if (status?.space_id) redirect("/");
  return <WelcomeView canFound={!!status?.can_found} email={user.email ?? ""} />;
}
