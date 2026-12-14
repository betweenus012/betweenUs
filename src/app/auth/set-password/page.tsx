import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { dictionary } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";
import { SetPasswordForm } from "@/components/auth/set-password";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dictionary(await requestLocale()).auth.setPasswordTitle };
}

// Reached after an invitation or recovery link from Supabase Auth: the session exists,
// but the account has no password the person knows yet.
export default async function SetPasswordPage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login?error=link");
  const { data: profile } = await sb.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  return <SetPasswordForm userId={user.id} email={user.email ?? ""} name={profile?.display_name ?? ""} />;
}
