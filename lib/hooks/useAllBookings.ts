"use client";

/**
 * Loads EVERY booking (all statuses, all dates) + rooms — the source for the
 * Bookings list (B1) and detail (B2). Unlike `useBookingsData` (which loads only
 * current, non-cancelled rows for Today + the conflict engine), this is the
 * full history the list filters and pages client-side. Small scale (10–25 rooms,
 * a few hundred bookings) makes one fetch + client paging the simplest correct
 * choice. Real data is RLS-scoped to the owner; the demo store backs demo mode.
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { demoLoadAll } from "@/lib/demo-store";
import type { ActiveBooking, RoomRow } from "@/lib/bookings";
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

const ALL_COLUMNS =
  "id,client_id,room_id,guest_name,guest_phone,total_guests,check_in,check_out,total_amount,paid_amount,source,status,notes";

export interface AllBookingsData {
  rooms: RoomRow[];
  bookings: ActiveBooking[];
}

async function fetchAllBookings(): Promise<AllBookingsData> {
  if (isDemoMode()) return demoLoadAll();

  const supabase = getBrowserClient();
  const [roomsRes, bookingsRes] = await Promise.all([
    supabase.from("rooms").select("id,name,capacity,default_price").order("name"),
    supabase.from("bookings").select(ALL_COLUMNS).order("check_in", { ascending: false }),
  ]);

  if (roomsRes.error) throw roomsRes.error;
  if (bookingsRes.error) throw bookingsRes.error;

  const rooms = (roomsRes.data ?? []) as RoomRow[];
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const bookings: ActiveBooking[] = ((bookingsRes.data ?? []) as RawBookingRow[]).map((row) => ({
    ...row,
    room_name: roomName.get(row.room_id) ?? "",
  }));

  return { rooms, bookings };
}

/** Every booking + rooms for the B1 list (filter/search/page happen on top). */
export function useAllBookings() {
  return useQuery({
    queryKey: bookingKeys.lists,
    queryFn: fetchAllBookings,
  });
}
