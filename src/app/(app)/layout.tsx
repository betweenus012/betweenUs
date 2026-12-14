import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { AppProviders } from "@/components/app/providers";
import { AppShell } from "@/components/app/shell";
import { LocaleSync } from "@/components/app/locale-sync";
import type { AppState, Profile } from "@/components/app/context";
import { requestLocale } from "@/lib/i18n/server";

interface Status { space_id: string | null; role: "founder" | "member" | null; member_count: number | null; space_name: string | null; partner_id: string | null }

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: raw } = await sb.rpc("get_app_status");
  const status = raw as unknown as Status | null;
  if (!status?.space_id) redirect("/welcome");

  const { data: profiles } = await sb.from("profiles").select("id, display_name, avatar_path, timezone, locale");
  const me = profiles?.find((p) => p.id === user.id) as Profile | undefined;
  if (!me) redirect("/welcome");
  const partner = (profiles?.find((p) => p.id === status.partner_id) as Profile | undefined) ?? null;

  const state: AppState = {
    userId: user.id,
    email: user.email ?? "",
    spaceId: status.space_id,
    spaceName: status.space_name ?? "Between Us",
    role: status.role ?? "member",
    memberCount: status.member_count ?? 1,
    me,
    partner,
  };
  const cookieLocale = await requestLocale();

  return (
    <AppProviders state={state}>
      {cookieLocale !== me.locale ? <LocaleSync locale={me.locale} /> : null}
      <AppShell>{children}</AppShell>
    </AppProviders>
  );
}
