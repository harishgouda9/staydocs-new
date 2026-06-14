"use client";

/**
 * Open OTA import conflicts (05-BACKEND-SCHEMA §4, sync_conflicts) for the
 * all-rooms timeline (C3). An overlapping imported booking can't be inserted (the
 * exclusion constraint), so it's captured here instead of dropped; the timeline
 * marks the clashing cell red and links to the resolve flow. Demo mode never
 * touches these tables (docs/05 §8), so it returns an empty list.
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import type { ConflictLike } from "@/lib/timeline";

export const syncConflictKeys = {
  open: ["sync_conflicts", "open"] as const,
};

async function fetchOpenConflicts(): Promise<ConflictLike[]> {
  if (isDemoMode()) return [];

  const supabase = getBrowserClient();
  const { data, error } = await supabase
    .from("sync_conflicts")
    .select("id,room_id,incoming_check_in,incoming_check_out")
    .eq("status", "open");

  if (error) throw error;
  return (data ?? []) as ConflictLike[];
}

export function useSyncConflicts() {
  return useQuery({ queryKey: syncConflictKeys.open, queryFn: fetchOpenConflicts });
}
