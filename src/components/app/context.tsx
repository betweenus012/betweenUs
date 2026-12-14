"use client";
import { createContext, useContext } from "react";
import type { Locale } from "@/lib/i18n";

export interface Profile {
  id: string;
  display_name: string;
  avatar_path: string | null;
  timezone: string;
  locale: Locale;
}

export interface AppState {
  userId: string;
  email: string;
  spaceId: string;
  spaceName: string;
  role: "founder" | "member";
  memberCount: number;
  me: Profile;
  partner: Profile | null;
}

const Ctx = createContext<AppState | null>(null);
export const AppStateProvider = Ctx.Provider;

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppStateProvider");
  return v;
}

/** The partner's display name, or a gentle fallback. */
export function usePartnerName(): string {
  const { partner } = useApp();
  return partner?.display_name ?? "…";
}
