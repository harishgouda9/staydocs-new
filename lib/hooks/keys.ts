import type { BookingFilter } from "@/lib/bookings-list";

/** React Query keys for booking data — one cache the form and Today both read. */
export const bookingKeys = {
  /** Rooms + non-cancelled current bookings (real fetch or demo store). */
  active: ["bookings", "active"] as const,
  /** EVERY booking (all statuses/dates) — the B1 list + B2 detail source. */
  lists: ["bookings", "list"] as const,
  /** A specific filter+search slice (currently filtered client-side off `lists`). */
  list: (filter: BookingFilter, search: string) =>
    ["bookings", "list", filter, search] as const,
  /** One booking by id (B2 detail). */
  detail: (id: string) => ["bookings", "detail", id] as const,
};
