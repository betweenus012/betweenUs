"use client";
// Data for Our Little World. Reads run as the signed-in member; RLS decides what is visible.
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useApp } from "@/components/app/context";
import { dateInZone, startOfWeek } from "@/lib/time";
import type { Locale } from "@/lib/i18n";
import {
  dailyChallengeFor, questionFor, weeklyChallengeFor,
  type Budget, type Cover, type Filters, type Mode, type Mood, type Place, type PlanIdea, type Setting,
} from "@/lib/world/catalog";
import type { CompanionPlan } from "@/lib/companion/schema";

export const VOICE_SELECT = "id, storage_path, duration_ms, peaks";
export interface Clip { id: string; storage_path: string; duration_ms: number; peaks: number[] | null }

export function riyadhToday() {
  return dateInZone(Date.now(), "Asia/Riyadh");
}

/** A plan as shown and saved, in the reader's language. */
export interface DraftPlan {
  key: string;
  origin: "library" | "companion" | "own";
  catalogKey?: string;
  title: string;
  description: string;
  steps: string[];
  prepare: string[];
  location?: string | null;
  mood: Mood;
  budget: Budget;
  place: Place;
  mode: Mode;
  setting: Setting;
  minutes: number;
  cover: Cover | string;
}

export function fromLibrary(p: PlanIdea, locale: Locale): DraftPlan {
  return {
    key: `lib:${p.key}`, origin: "library", catalogKey: p.key, title: p.title[locale], description: p.description[locale],
    steps: p.steps[locale], prepare: p.prepare[locale], location: p.location?.[locale] ?? null,
    mood: p.mood, budget: p.budget, place: p.place, mode: p.mode, setting: p.setting, minutes: p.minutes, cover: p.cover,
  };
}

export function fromCompanion(p: CompanionPlan, locale: Locale, i: number): DraftPlan {
  const t = p[locale];
  return {
    key: `ai:${i}:${p.en.title}`, origin: "companion", title: t.title, description: t.description, steps: t.steps,
    prepare: t.prepare ?? [], location: t.location ?? null,
    mood: p.mood as Mood, budget: p.budget as Budget, place: p.place, mode: p.mode, setting: p.setting, minutes: p.minutes, cover: p.cover,
  };
}

export interface Adventure {
  id: string;
  created_by: string | null;
  catalog_key: string | null;
  origin: "library" | "companion" | "own";
  title: string;
  description: string | null;
  mood: Mood; budget: Budget; place: Place; mode: Mode; setting: Setting;
  duration_minutes: number;
  cover: string;
  steps: string[];
  location_hint: string | null;
  status: "saved" | "proposed" | "changes_requested" | "approved" | "completed" | "declined" | "cancelled";
  proposed_by: string | null; proposed_at: string | null;
  responded_by: string | null; responded_at: string | null;
  invitation_id: string | null;
  bucket_item_id: string | null;
  completed_at: string | null;
  created_at: string; updated_at: string;
  voice: Clip | null;
}

export const ADVENTURE_SELECT = `id, created_by, catalog_key, origin, title, description, mood, budget, place, mode, setting, duration_minutes, cover, steps, location_hint, status, proposed_by, proposed_at, responded_by, responded_at, invitation_id, bucket_item_id, completed_at, created_at, updated_at, voice:voice_clips(${VOICE_SELECT})`;

export function useAdventures() {
  const { spaceId } = useApp();
  return useQuery({
    queryKey: ["adventures", "list"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("adventures").select(ADVENTURE_SELECT).eq("space_id", spaceId).order("updated_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data as unknown as Adventure[];
    },
  });
}

export async function saveDraft(spaceId: string, userId: string, plan: DraftPlan, extra: { bucket_item_id?: string | null } = {}) {
  const sb = supabaseBrowser();
  const { data, error } = await sb.from("adventures").insert({
    space_id: spaceId, created_by: userId, catalog_key: plan.catalogKey ?? null, origin: plan.origin,
    title: plan.title.slice(0, 120), description: plan.description?.slice(0, 2000) || null,
    mood: plan.mood, budget: plan.budget, place: plan.place, mode: plan.mode, setting: plan.setting,
    duration_minutes: Math.min(4320, Math.max(15, Math.round(plan.minutes))), cover: String(plan.cover),
    steps: plan.steps.slice(0, 20).map((s) => s.slice(0, 300)), location_hint: plan.location?.slice(0, 200) || null,
    bucket_item_id: extra.bucket_item_id ?? null,
  }).select("id").single();
  if (error) throw error;
  if (plan.prepare.length) {
    await sb.from("adventure_checklist").insert(plan.prepare.slice(0, 20).map((text, i) => ({
      adventure_id: data.id, space_id: spaceId, created_by: userId, text: text.slice(0, 200), position: i,
    })));
  }
  return data.id as string;
}

// ---------------------------------------------------------------------------- companion

export type CompanionReason = "not_configured" | "quota" | "unavailable" | "unclear";
export type CompanionAnswer<T> = ({ available: true } & T) | { available: false; reason: CompanionReason };

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok && res.status !== 200) {
    if (res.status === 404) throw new Error("not_found");
    return { available: false, reason: "unavailable" } as T;
  }
  return res.json() as Promise<T>;
}

export function cleanFilters(f: Filters) {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Filters;
}

export function requestPlans(filters: Filters, idea?: string) {
  return post<CompanionAnswer<{ plans: CompanionPlan[] }>>("/api/companion/plans", { filters: cleanFilters(filters), idea: idea?.trim() || undefined });
}

export function requestVoicePlan(clipId: string, filters: Filters) {
  return post<CompanionAnswer<{ plans: CompanionPlan[]; transcript: string }>>("/api/companion/voice-plan", { clipId, filters: cleanFilters(filters) });
}

export function useCompanionStatus() {
  return useQuery({
    queryKey: ["companion", "status"],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const res = await fetch("/api/companion/status");
      if (!res.ok) return { available: false };
      return res.json() as Promise<{ available: boolean }>;
    },
  });
}

export function useWeeklyIdeas(enabled: boolean) {
  return useQuery({
    queryKey: ["weekly", startOfWeek(riyadhToday())],
    enabled,
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const res = await fetch("/api/companion/weekly");
      if (!res.ok) return { available: false as const, reason: "unavailable" as CompanionReason };
      return res.json() as Promise<CompanionAnswer<{ plans: CompanionPlan[] }>>;
    },
  });
}

export interface PromptText { key: string | null; en: string; ar: string }
export interface Daily { today: string; week: string; question: PromptText; daily: PromptText; weekly: PromptText }

/** Today's question and challenges: shared generated ones when available, otherwise the library's pick for the day. */
export function useDaily() {
  const today = riyadhToday();
  return useQuery({
    queryKey: ["daily", today],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Daily> => {
      const week = startOfWeek(today);
      const lib = { question: questionFor(today), daily: dailyChallengeFor(today), weekly: weeklyChallengeFor(week) };
      let stored: Partial<Record<"question" | "daily_challenge" | "weekly_challenge", { en: string; ar: string }>> = {};
      try {
        const res = await fetch("/api/companion/daily");
        if (res.ok) stored = (await res.json()).stored ?? {};
      } catch { /* offline: the library still works */ }
      const pickText = (s: { en: string; ar: string } | undefined, l: { key: string; en: string; ar: string }): PromptText =>
        s ? { key: null, en: s.en, ar: s.ar } : { key: l.key, en: l.en, ar: l.ar };
      return { today, week, question: pickText(stored.question, lib.question), daily: pickText(stored.daily_challenge, lib.daily), weekly: pickText(stored.weekly_challenge, lib.weekly) };
    },
  });
}

// ---------------------------------------------------------------------------- moments

export interface Moment {
  id: string; author_id: string;
  kind: "answer" | "song" | "photo" | "daily_challenge" | "weekly_challenge" | "surprise";
  prompt_key: string | null; prompt_text: string | null;
  day: string; week_start: string;
  body: string | null; link: string | null; image_path: string | null;
  created_at: string;
  voice: Clip | null;
}
export const MOMENT_SELECT = `id, author_id, kind, prompt_key, prompt_text, day, week_start, body, link, image_path, created_at, voice:voice_clips(${VOICE_SELECT})`;

export function useMoments(sinceDay: string) {
  const { spaceId } = useApp();
  return useQuery({
    queryKey: ["moments", sinceDay],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("moments").select(MOMENT_SELECT).eq("space_id", spaceId)
        .gte("day", sinceDay).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data as unknown as Moment[];
    },
  });
}

// ---------------------------------------------------------------------------- game

export interface GameState {
  today: string;
  week_start: string;
  streak: { current: number; longest: number; state: "active" | "waiting" | "new"; last_kept: string | null; me_today: boolean; partner_today: boolean; freezes_left: number; freezes_per_month: number; milestones: number[] };
  calendar: { day: string; me: boolean; partner: boolean; frozen: boolean }[];
  week: { user_id: string; points: number; actions: number }[];
  today_actions: Record<string, number>;
  history: { week_start: string; scores: { user_id: string; points: number }[]; winners: string[] }[];
  totals: Record<string, number>;
  achievements: { key: string; user_id: string | null }[];
  rules: { action: string; points: number; daily_cap: number; counts_for_streak: boolean }[];
}

export function useGameState() {
  return useQuery({
    queryKey: ["game", "state"],
    staleTime: 20_000,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().rpc("get_game_state");
      if (error) throw error;
      return data as unknown as GameState;
    },
  });
}
