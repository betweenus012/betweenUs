import "server-only";
// The planning companion, server side. Every database read runs with the signed-in member's
// session (RLS applies); only the provider key is server-held, and it never reaches the client.
import { supabaseServer } from "@/lib/supabase/server";
import { addDays, dateInZone, startOfWeek } from "@/lib/time";
import { generateJson, readConfig, transcribe, type ProviderConfig } from "./provider";
import { dailyPrompt, plansPrompt, voicePlanPrompt, weeklyPrompt, type SharedContext } from "./prompts";
import { PlansResponse, PromptsResponse, type CompanionFilters, type CompanionPlan } from "./schema";

export type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export function companionConfig(): ProviderConfig | null {
  return readConfig(process.env);
}

export function riyadhToday(now = Date.now()) {
  return dateInZone(now, "Asia/Riyadh");
}

/** The signed-in member and their space, or null. */
export async function currentMember(sb: Sb) {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb.from("friendship_members").select("space_id").eq("user_id", user.id).maybeSingle();
  return data ? { userId: user.id, spaceId: data.space_id as string } : null;
}

export async function takeQuota(sb: Sb, kind: "plan" | "voice_plan" | "weekly" | "prompt" | "transcribe") {
  const { data, error } = await sb.rpc("consume_companion_quota", { p_kind: kind });
  return !error && data === true;
}

/** A compact, name-free summary of what they have planned and dreamed so far. */
export async function sharedContext(sb: Sb, spaceId: string): Promise<SharedContext> {
  const [adv, plans] = await Promise.all([
    sb.from("adventures").select("title, mood, status").eq("space_id", spaceId).order("updated_at", { ascending: false }).limit(25),
    sb.from("shared_plans").select("title, category, status").eq("space_id", spaceId).order("updated_at", { ascending: false }).limit(20),
  ]);
  const adventures = (adv.data ?? []).map((a) => ({ title: a.title, mood: a.mood, status: a.status }));
  const counts = new Map<string, number>();
  for (const a of adventures) counts.set(a.mood, (counts.get(a.mood) ?? 0) + 1);
  return {
    adventures,
    dreams: (plans.data ?? []).map((p) => ({ title: p.title, category: p.category, done: p.status === "completed" })),
    favouriteMoods: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m),
  };
}

async function askForPlans(cfg: ProviderConfig, prompt: { system: string; user: string }): Promise<CompanionPlan[]> {
  // One retry if the model returns something that does not fit the shape.
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generateJson(cfg, prompt.system, prompt.user, { temperature: attempt ? 0.7 : 0.95 });
    const parsed = PlansResponse.safeParse(raw);
    if (parsed.success) return parsed.data.plans;
  }
  throw new Error("unusable_response");
}

export async function generatePlans(cfg: ProviderConfig, ctx: SharedContext, filters: CompanionFilters, idea?: string) {
  return askForPlans(cfg, plansPrompt(filters, ctx, idea, 3));
}

export async function generateWeekly(cfg: ProviderConfig, ctx: SharedContext) {
  return askForPlans(cfg, weeklyPrompt(ctx));
}

export async function planFromVoice(cfg: ProviderConfig, sb: Sb, spaceId: string, clipId: string, filters: CompanionFilters) {
  const { data: clip } = await sb.from("voice_clips").select("storage_path, mime, owner_id, space_id").eq("id", clipId).maybeSingle();
  if (!clip || clip.space_id !== spaceId) return { error: "not_found" as const };
  const { data: file, error } = await sb.storage.from("voice").download(clip.storage_path);
  if (error || !file) return { error: "not_found" as const };
  const transcript = (await transcribe(cfg, file, clip.mime ?? file.type ?? "audio/webm")).slice(0, 2000);
  if (transcript.replace(/\W/g, "").length < 4) return { error: "unclear" as const };
  const ctx = await sharedContext(sb, spaceId);
  const plans = await askForPlans(cfg, voicePlanPrompt(transcript, filters, ctx));
  return { transcript, plans };
}

export type DailyKind = "question" | "daily_challenge" | "weekly_challenge";

/** Today's question and challenges, generated once for the two of them and cached in the database. */
export async function dailyPrompts(cfg: ProviderConfig | null, sb: Sb, spaceId: string) {
  const today = riyadhToday();
  const week = startOfWeek(today);
  const { data: rows } = await sb.from("space_prompts").select("kind, period_start, payload")
    .eq("space_id", spaceId).in("period_start", [today, week]);
  const stored: Partial<Record<DailyKind, { en: string; ar: string }>> = {};
  for (const r of rows ?? []) {
    const isWeekly = r.kind === "weekly_challenge";
    if ((isWeekly && r.period_start === week) || (!isWeekly && r.period_start === today && r.kind !== "weekly_ideas")) {
      stored[r.kind as DailyKind] = r.payload as { en: string; ar: string };
    }
  }
  const missing = !stored.question || !stored.daily_challenge || !stored.weekly_challenge;
  if (missing && cfg && (await takeQuota(sb, "prompt"))) {
    try {
      const ctx = await sharedContext(sb, spaceId);
      const p = dailyPrompt(ctx, today, !stored.weekly_challenge);
      const parsed = PromptsResponse.safeParse(await generateJson(cfg, p.system, p.user, { temperature: 1 }));
      if (parsed.success) {
        for (const kind of ["question", "daily_challenge", "weekly_challenge"] as const) {
          const value = parsed.data[kind];
          if (stored[kind] || !value) continue;
          const { data } = await sb.rpc("save_space_prompt", { p_kind: kind, p_payload: value });
          if (data) stored[kind] = data as { en: string; ar: string };
        }
      }
    } catch {
      // The library fills any gap below.
    }
  }
  return { today, week, stored };
}

export async function weeklyIdeas(cfg: ProviderConfig | null, sb: Sb, spaceId: string) {
  const week = startOfWeek(riyadhToday());
  const { data } = await sb.from("space_prompts").select("payload")
    .eq("space_id", spaceId).eq("kind", "weekly_ideas").eq("period_start", week).maybeSingle();
  if (data) return { week, plans: (data.payload as { plans: CompanionPlan[] }).plans, fresh: false };
  if (!cfg) return { week, plans: null, reason: "not_configured" as const };
  if (!(await takeQuota(sb, "weekly"))) return { week, plans: null, reason: "quota" as const };
  const ctx = await sharedContext(sb, spaceId);
  const plans = await generateWeekly(cfg, ctx);
  const { data: saved } = await sb.rpc("save_space_prompt", { p_kind: "weekly_ideas", p_payload: { plans } });
  return { week, plans: ((saved as { plans: CompanionPlan[] } | null)?.plans ?? plans), fresh: true };
}

export { addDays };
