"use client";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ToastProvider } from "@/components/toast";
import { supabaseBrowser } from "@/lib/supabase/client";
import { AppStateProvider, type AppState } from "./context";
import { useI18n } from "@/lib/i18n/provider";
import { CelebrationProvider } from "@/components/world/celebrate";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: (n, err) => n < 2 && !/permission|JWT/i.test(String((err as Error)?.message)), refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  }));
  return <QueryClientProvider client={client}><ToastProvider>{children}</ToastProvider></QueryClientProvider>;
}

// Realtime table → query keys to refresh.
const TABLE_KEYS: Record<string, string[][]> = {
  messages: [["messages"], ["unread"], ["home"]],
  message_reactions: [["messages"]],
  connection_status: [["status"], ["home"]],
  notifications: [["notifications"], ["home"]],
  life_updates: [["updates"], ["home"]],
  update_comments: [["updates"], ["comments"]],
  update_reactions: [["updates"]],
  plan_invitations: [["invitations"], ["home"], ["plans"]],
  reminders: [["reminders"], ["home"]],
  shared_plans: [["plans"]],
  availability: [["availability"], ["home"]],
  friendship_members: [["members"]],
  adventures: [["adventures"], ["world"]],
  adventure_options: [["adventure"]],
  adventure_votes: [["adventure"]],
  adventure_checklist: [["adventure"]],
  adventure_notes: [["adventure"]],
  moments: [["moments"], ["world"], ["game"]],
  memories: [["memories"]],
  space_prompts: [["daily"], ["weekly"]],
  point_events: [["game"]],
  activity_days: [["game"]],
};

function RealtimeBridge({ spaceId, userId }: { spaceId: string; userId: string }) {
  const qc = useQueryClient();
  useEffect(() => {
    const sb = supabaseBrowser();
    const invalidate = (table: string) => {
      for (const key of TABLE_KEYS[table] ?? []) void qc.invalidateQueries({ queryKey: key });
    };
    let cancelled = false;
    let channel: ReturnType<typeof sb.channel> | null = null;
    let subscribedOnce = false;

    // Realtime must join with the user's token (not the anon key), otherwise RLS
    // hides every row change. The cookie session loads asynchronously, so wait for it.
    void (async () => {
      const { data } = await sb.auth.getSession();
      if (data.session) await sb.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      let ch = sb.channel(`space:${spaceId}`);
      for (const table of Object.keys(TABLE_KEYS)) {
        const filter = table === "notifications" ? `recipient_id=eq.${userId}` : `space_id=eq.${spaceId}`;
        ch = ch
          .on("postgres_changes", { event: "INSERT", schema: "public", table, filter }, () => invalidate(table))
          .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter }, () => invalidate(table))
          // Delete events cannot be filtered; they only carry primary keys.
          .on("postgres_changes", { event: "DELETE", schema: "public", table }, () => invalidate(table));
      }
      channel = ch.subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        // After a reconnect, refetch everything to catch up on missed changes.
        if (subscribedOnce) void qc.invalidateQueries();
        subscribedOnce = true;
      });
    })();

    const onAuth = sb.auth.onAuthStateChange((_e, session) => {
      if (session?.access_token) void sb.realtime.setAuth(session.access_token);
    });
    return () => {
      cancelled = true;
      if (channel) void sb.removeChannel(channel);
      onAuth.data.subscription.unsubscribe();
    };
  }, [qc, spaceId, userId]);
  return null;
}

function OnlineBanner() {
  const { d } = useI18n();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-40 bg-warn/90 px-4 py-1.5 text-center text-sm font-medium text-ink">
      {d.common.offline}
    </div>
  );
}

export function AppProviders({ state, children }: { state: AppState; children: React.ReactNode }) {
  return (
    <AppStateProvider value={state}>
      <RealtimeBridge spaceId={state.spaceId} userId={state.userId} />
      <OnlineBanner />
      <CelebrationProvider>{children}</CelebrationProvider>
    </AppStateProvider>
  );
}
