"use client";
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { useI18n } from "@/lib/i18n/provider";
import { useNameOf } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { BackLink, EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { PrivateImage } from "@/components/media";
import { VoicePlayer } from "@/components/voice/player";

export function SavedMessages() {
  const { d, locale } = useI18n();
  const app = useApp();
  const nameOf = useNameOf();
  const q = useQuery({
    queryKey: ["messages", "saved"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("saved_messages")
        .select("created_at, message:messages(id, sender_id, kind, body, attachment_path, attachment_duration_ms, waveform, created_at, deleted_at)")
        .eq("user_id", app.userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  return (
    <>
      <PageHeader title={d.messages.saved}
        back={<BackLink href="/messages">{d.messages.title}</BackLink>} />
      {q.isLoading ? <Skeleton lines={5} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <EmptyState tone="rose" body={d.messages.noSaved} />
      ) : (
        <ul className="divide-y divide-line-soft border-y rule-soft">
          {q.data.map(({ message: m }) => m && (
            <li key={m.id} className="py-6">
              <p className="mb-2 text-xs text-muted">
                <span className="text-lilac">{nameOf(m.sender_id, d.common.you)}</span> · {formatDateTime(m.created_at, app.me.timezone, locale)}
              </p>
              {m.kind === "image" && m.attachment_path ? <PrivateImage path={m.attachment_path} alt={d.messages.photo} className="max-h-72 rounded-[var(--radius-lg)]" /> : null}
              {m.kind === "voice" && m.attachment_path ? <VoicePlayer path={m.attachment_path} durationMs={m.attachment_duration_ms} peaks={m.waveform} /> : null}
              {m.body ? <p dir="auto" className="serif whitespace-pre-wrap text-lg leading-relaxed">{m.body}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
