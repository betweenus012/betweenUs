import type { Metadata } from "next";
import { dictionary } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";
import { LoginForm } from "@/components/auth/login-form";
import { safeNext } from "@/lib/safe-next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dictionary(await requestLocale()).auth.signIn };
}

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  return <LoginForm key={typeof sp.error === "string" ? sp.error : ""} next={next} initialError={sp.error === "invalid" || sp.error === "link" || sp.error === "confirmed" ? sp.error : undefined} />;
}
