/**
 * Bookings list (B1) — pure filter / sort / page math. No I/O, fully
 * unit-testable. The list and detail screens need EVERY status (incl. past and
 * cancelled), unlike `useBookingsData` which loads only current, non-cancelled
 * rows. This module decides what the filter chips + search + "load more" show
 * from the full set the data hook hands it.
 *
 * Date strings are zero-padded ISO ("yyyy-MM-dd"), so lexicographic string
 * comparison is chronological — same convention as lib/availability.ts.
 */
import type { ActiveBooking } from "./bookings";

/** The five filter chips on B1 (03-APP-FLOW B1). */
export type BookingFilter = "all" | "upcoming" | "today" | "past" | "cancelled";

/** Chip order + sentence-case labels (04-UIUX-BRIEF — no jargon, no emoji). */
export const BOOKING_FILTERS: { value: BookingFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "today", label: "Today" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
];

/** True when a booking matches the chosen filter for `today` (half-open dates). */
function matchesFilter(b: ActiveBooking, filter: BookingFilter, today: string): boolean {
  switch (filter) {
    case "all":
      return b.status !== "cancelled";
    case "upcoming":
      return b.status !== "cancelled" && b.check_in > today;
    case "today":
      return b.status !== "cancelled" && b.check_in <= today && b.check_out >= today;
    case "past":
      return b.status !== "cancelled" && b.check_out < today;
    case "cancelled":
      return b.status === "cancelled";
  }
}

/**
 * Filter + search + sort the full booking set for one chip. Search (when
 * non-empty) is a case-insensitive substring on guest name OR room name. Sort:
 * upcoming ascending by check-in (the next arrival first); every other filter
 * descending by check-in (newest first), tie-broken by id for a stable order.
 */
export function filterBookings(
  bookings: ActiveBooking[],
  filter: BookingFilter,
  today: string,
  search?: string,
): ActiveBooking[] {
  const q = search?.trim().toLowerCase() ?? "";
  const rows = bookings.filter((b) => {
    if (!matchesFilter(b, filter, today)) return false;
    if (!q) return true;
    return (
      b.guest_name.toLowerCase().includes(q) || b.room_name.toLowerCase().includes(q)
    );
  });

  const asc = filter === "upcoming";
  return rows.sort((a, b) => {
    const byDate = asc
      ? a.check_in.localeCompare(b.check_in)
      : b.check_in.localeCompare(a.check_in);
    return byDate !== 0 ? byDate : a.id.localeCompare(b.id);
  });
}

/**
 * Cumulative "load more" reveal: returns every row up to `(page + 1) * pageSize`
 * (page 0 shows the first `pageSize`), plus the next page index or null when the
 * end is reached. The list keeps all rows mounted and reveals more on scroll —
 * cheap at this scale; `contentVisibility` windows the off-screen rows.
 */
export function pageBookings(
  items: ActiveBooking[],
  page: number,
  pageSize = 20,
): { rows: ActiveBooking[]; nextPage: number | null } {
  const end = (page + 1) * pageSize;
  return {
    rows: items.slice(0, end),
    nextPage: end < items.length ? page + 1 : null,
  };
}
