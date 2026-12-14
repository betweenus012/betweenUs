"use client";
// Shared query hooks. Every query runs as the signed-in user; RLS decides what is visible.
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "./supabase/client";
import { useApp } from "@/components/app/context";

export function useUnreadMessages() {
  return useQuery({
    queryKey: ["unread", "messages"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().rpc("unread_message_count");
      if (error) throw error;
      return data ?? 0;
    },
  });
}

export function useUnreadNotifications() {
  const { userId } = useApp();
  return useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: async () => {
      const { count, error } = await supabaseBrowser().from("notifications")
        .select("id", { count: "exact", head: true }).eq("recipient_id", userId).is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function useProfiles() {
  const app = useApp();
  return useQuery({
    queryKey: ["members", "profiles"],
    initialData: [app.me, ...(app.partner ? [app.partner] : [])],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("profiles").select("id, display_name, avatar_path, timezone, locale");
      if (error) throw error;
      return data as typeof app.me[];
    },
  });
}

/** Display name for a profile id ("You" for the current user). */
export function useNameOf() {
  const { userId } = useApp();
  const { data } = useProfiles();
  return (id: string | null | undefined, youLabel?: string) => {
    if (id && id === userId && youLabel) return youLabel;
    return data?.find((p) => p.id === id)?.display_name ?? "…";
  };
}
