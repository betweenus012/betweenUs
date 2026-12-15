import { supabaseServer } from "@/lib/supabase/server";
import { InviteView } from "@/components/auth/invite";

export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  const { token } = await props.params;
  const auto = (await props.searchParams).auto === "1";
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  return <InviteView token={token.toLowerCase()} signedInEmail={user?.email ?? null} auto={auto} />;
}
