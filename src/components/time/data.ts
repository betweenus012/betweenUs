"use client";
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { AvailabilityEntry } from "@/lib/availability";

export interface AvailabilityRow extends AvailabilityEntry {
  id: string;
  label: string | null;
  created_at: string;
}

export interface Invitation {
  id: string; created_by: string | null; proposed_by: string | null; kind: "call" | "meetup"; title: string;
  details: string | null; location: string | null; starts_at: string; ends_at: string; timezone: string;
  status: "pending" | "accepted" | "declined" | "cancelled"; plan_id: string | null; responded_by: string | null;
  responded_at: string | null; response_note: string | null; reschedule_count: number; created_at: string; updated_at: string;
}

export const INVITATION_SELECT = "id, created_by, proposed_by, kind, title, details, location, starts_at, ends_at, timezone, status, plan_id, responded_by, responded_at, response_note, reschedule_count, created_at, updated_at";

export function useAvailability() {
  return useQuery({
    queryKey: ["availability"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("availability")
        .select("id, user_id, kind, recurrence, label, starts_at, ends_at, weekday, start_time, end_time, timezone, valid_from, valid_until, skip_dates, created_at")
        .order("created_at");
      if (error) throw error;
      return data as AvailabilityRow[];
    },
  });
}

/** Private notes: RLS returns only the current user's. */
export function useMyNotes() {
  return useQuery({
    queryKey: ["availability", "notes"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("availability_notes").select("availability_id, note");
      if (error) throw error;
      return new Map(data.map((n) => [n.availability_id, n.note]));
    },
  });
}

export function useInvitations() {
  return useQuery({
    queryKey: ["invitations"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("plan_invitations").select(INVITATION_SELECT)
        .order("starts_at").limit(300);
      if (error) throw error;
      return data as Invitation[];
    },
  });
}
