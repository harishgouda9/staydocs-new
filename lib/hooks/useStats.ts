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
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { computeStats, type PropertyStats, type StatsBooking, type StatsRange } from "@/lib/stats";
import type { DayOverride, RoomRow } from "@/lib/bookings";

export const statsKeys = {
  all: ["stats"] as const,
  range: (propertyId: string | null, start: string, end: string) =>
    ["stats", propertyId, start, end] as const,
};

const STATS_COLUMNS = "room_id,check_in,check_out,total_amount,paid_amount,source,status";

async function getStats(propertyId: string, range: StatsRange): Promise<PropertyStats> {
  if (isDemoMode()) {
    const { rooms, bookings, overrides } = demoLoadStats();
    return computeStats(rooms, bookings, overrides, range);
  }

  const supabase = getBrowserClient();

  // Rooms first — they scope the numbers to the property in view, so a second
  // property's stays can never be counted into this property's occupancy/revenue.
  const { data: roomRows, error: roomsError } = await supabase
    .from("rooms")
    .select("id,name,capacity,default_price")
    .eq("property_id", propertyId)
    .order("name");
  if (roomsError) throw roomsError;

  const rooms = (roomRows ?? []) as RoomRow[];
  const roomIds = rooms.map((r) => r.id);
  if (roomIds.length === 0) return computeStats(rooms, [], [], range);

  const [bookingsRes, overridesRes] = await Promise.all([
    // Over-select: any non-cancelled stay that touches the range (check_in ≤ end
    // AND check_out ≥ start). computeStats re-derives each exact predicate.
    supabase
      .from("bookings")
      .select(STATS_COLUMNS)
      .in("room_id", roomIds)
      .neq("status", "cancelled")
      .lte("check_in", range.end)
      .gte("check_out", range.start),
    supabase
      .from("day_overrides")
      .select("room_id,date,is_blocked")
      .in("room_id", roomIds)
      .eq("is_blocked", true)
      .gte("date", range.start)
      .lte("date", range.end),
  ]);

  if (bookingsRes.error) throw bookingsRes.error;
  if (overridesRes.error) throw overridesRes.error;

  const bookings = (bookingsRes.data ?? []) as StatsBooking[];
  const overrides = (overridesRes.data ?? []) as Pick<DayOverride, "room_id" | "date" | "is_blocked">[];

  return computeStats(rooms, bookings, overrides, range);
}

/** Property stats for a resolved range. Re-fetches when the range or property changes. */
export function usePropertyStats(range: StatsRange) {
  const propertyId = useActivePropertyId();
  const query = useQuery({
    queryKey: statsKeys.range(propertyId, range.start, range.end),
    queryFn: () => getStats(propertyId as string, range),
    enabled: propertyId !== null,
  });
  return { ...query, isLoading: query.isLoading || propertyId === null };
}
