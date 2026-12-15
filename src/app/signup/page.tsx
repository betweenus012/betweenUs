import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dictionary } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { SignUpForm } from "@/components/auth/signup-form";
import { AuthFrame } from "@/components/auth/frame";
import { safeNext } from "@/lib/safe-next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dictionary(await requestLocale()).auth.signUp };
}

export default async function SignUpPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  // Already signed in: nothing to create — carry on to where they were going.
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  if (user) redirect(next);
  return <AuthFrame><SignUpForm next={next} /></AuthFrame>;
}
