"use client";

/**
 * Statistics (14B) data hook. Fetches the owner's rooms + bookings (over-selecting
 * any stay that touches the range) + blocked day_overrides, then hands them to the
 * pure `computeStats`. Real data is RLS-scoped to the owner; the demo store backs
 * demo mode — both feed the same math, so the two modes render identically.
 *
 * Only the stats columns are selected — no guest name/phone/email leaves Postgres
 * for this screen (02-TRD §8 keeps guest PII out of anything analytics-adjacent).
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { demoLoadStats } from "@/lib/demo-store";
import { computeStats, type PropertyStats, type StatsBooking, type StatsRange } from "@/lib/stats";
import type { DayOverride, RoomRow } from "@/lib/bookings";

export const statsKeys = {
  all: ["stats"] as const,
  range: (start: string, end: string) => ["stats", start, end] as const,
};

const STATS_COLUMNS = "room_id,check_in,check_out,total_amount,paid_amount,source,status";

async function getStats(range: StatsRange): Promise<PropertyStats> {
  if (isDemoMode()) {
    const { rooms, bookings, overrides } = demoLoadStats();
    return computeStats(rooms, bookings, overrides, range);
  }

  const supabase = getBrowserClient();
  const [roomsRes, bookingsRes, overridesRes] = await Promise.all([
    supabase.from("rooms").select("id,name,capacity,default_price").order("name"),
    // Over-select: any non-cancelled stay that touches the range (check_in ≤ end
    // AND check_out ≥ start). computeStats re-derives each exact predicate.
    supabase
      .from("bookings")
      .select(STATS_COLUMNS)
      .neq("status", "cancelled")
      .lte("check_in", range.end)
      .gte("check_out", range.start),
    supabase
      .from("day_overrides")
      .select("room_id,date,is_blocked")
      .eq("is_blocked", true)
      .gte("date", range.start)
      .lte("date", range.end),
  ]);

  if (roomsRes.error) throw roomsRes.error;
  if (bookingsRes.error) throw bookingsRes.error;
  if (overridesRes.error) throw overridesRes.error;

  const rooms = (roomsRes.data ?? []) as RoomRow[];
  const bookings = (bookingsRes.data ?? []) as StatsBooking[];
  const overrides = (overridesRes.data ?? []) as Pick<DayOverride, "room_id" | "date" | "is_blocked">[];

  return computeStats(rooms, bookings, overrides, range);
}

/** Property stats for a resolved range. Re-fetches when the range (key) changes. */
export function usePropertyStats(range: StatsRange) {
  return useQuery({
    queryKey: statsKeys.range(range.start, range.end),
    queryFn: () => getStats(range),
  });
}
