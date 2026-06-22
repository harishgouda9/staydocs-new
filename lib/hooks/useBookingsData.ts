"use client";

/**
 * Loads rooms + current non-cancelled bookings — the single cache the Today
 * screen renders and the Quick Add conflict engine reads (Layer 1). Real data
 * (RLS-scoped to the owner) when signed in; the demo store in demo mode.
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { demoLoad } from "@/lib/demo-store";
import { todayIST } from "@/lib/utils";
import type { ActiveBooking, BookingsData, DayOverride, RoomRow } from "@/lib/bookings";
import type { BookingSource, BookingStatus } from "@/lib/database.types";
import { bookingKeys } from "./keys";

interface RawBookingRow {
  id: string;
  client_id: string | null;
  room_id: string;
  guest_name: string;
  guest_phone: string | null;
  total_guests: number | null;
  check_in: string;
  check_out: string;
  total_amount: number | null;
  paid_amount: number | null;
  source: BookingSource;
  status: BookingStatus;
  notes: string | null;
}

async function fetchBookingsData(): Promise<BookingsData> {
  if (isDemoMode()) return demoLoad();

  const supabase = getBrowserClient();
  const today = todayIST();

  const [roomsRes, bookingsRes, overridesRes] = await Promise.all([
    supabase.from("rooms").select("id,name,capacity,default_price").order("name"),
    supabase
      .from("bookings")
      .select(
        "id,client_id,room_id,guest_name,guest_phone,total_guests,check_in,check_out,total_amount,paid_amount,source,status,notes",
      )
      .neq("status", "cancelled")
      .gte("check_out", today)
      .order("check_in"),
    supabase
      .from("day_overrides")
      .select("id,room_id,date,price_override,is_blocked")
      .gte("date", today),
  ]);

  if (roomsRes.error) throw roomsRes.error;
  if (bookingsRes.error) throw bookingsRes.error;
  if (overridesRes.error) throw overridesRes.error;

  const rooms = (roomsRes.data ?? []) as RoomRow[];
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const bookings: ActiveBooking[] = ((bookingsRes.data ?? []) as RawBookingRow[]).map((row) => ({
    ...row,
    room_name: roomName.get(row.room_id) ?? "",
  }));
  const overrides = (overridesRes.data ?? []) as DayOverride[];

  return { rooms, bookings, overrides };
}

export function useBookingsData() {
  return useQuery({
    queryKey: bookingKeys.active,
    queryFn: fetchBookingsData,
  });
}
