import type { Metadata } from "next";
import { Chat } from "@/components/messages/chat";
import { dictionary } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dictionary(await requestLocale()).messages.title };
}

export default function MessagesPage() {
  return <Chat />;
}
