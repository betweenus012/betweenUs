"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { IconChevronBack } from "@/components/icons";
import { PrivateImage, VoicePlayer } from "@/components/media";

export function SavedMessages() {
  const { d, locale } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const q = useQuery({
    queryKey: ["messages", "saved"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("saved_messages")
        .select("created_at, message:messages(id, sender_id, kind, body, attachment_path, attachment_duration_ms, created_at, deleted_at)")
        .eq("user_id", app.userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  return (
    <>
      <PageHeader title={d.messages.saved}
        back={<Link href="/messages" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-cream"><IconChevronBack size={16} />{d.messages.title}</Link>} />
      {q.isLoading ? <Skeleton lines={5} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <EmptyState body={d.messages.noSaved} />
      ) : (
        <ul className="divide-y divide-line border-y rule">
          {q.data.map(({ message: m }) => m && (
            <li key={m.id} className="py-4">
              <p className="mb-1 text-xs text-muted">
                <span className="font-semibold text-lilac">{nameOf(m.sender_id, d.common.you)}</span> · {formatDateTime(m.created_at, app.me.timezone, locale)}
              </p>
              {m.kind === "image" && m.attachment_path ? <PrivateImage path={m.attachment_path} alt={d.messages.photo} className="max-h-60 rounded-md" /> : null}
              {m.kind === "voice" && m.attachment_path ? <VoicePlayer path={m.attachment_path} durationMs={m.attachment_duration_ms} /> : null}
              {m.body ? <p className="whitespace-pre-wrap">{m.body}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
