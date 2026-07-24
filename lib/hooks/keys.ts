/**
 * React Query keys for booking data — one cache the form and Today both read.
 *
 * Every key is scoped to a PROPERTY (docs/12 P2). That is what makes switching
 * properties safe: the new property is a different cache entry, so a screen shows
 * skeletons rather than the previous property's rows. The bare `activeAll` /
 * `listsAll` prefixes exist for invalidation only — React Query matches keys by
 * prefix, so invalidating a prefix refreshes every property's slice at once.
 * Exact-key reads/writes (optimistic updates) MUST use the property-scoped forms.
 */
import type { BookingFilter } from "@/lib/bookings-list";

export const bookingKeys = {
  /** Prefix — invalidate every property's active slice. */
  activeAll: ["bookings", "active"] as const,
  /** Prefix — invalidate every property's list slice. */
  listsAll: ["bookings", "list"] as const,

  /** Rooms + non-cancelled current bookings for ONE property (or the demo store). */
  active: (propertyId: string | null) => ["bookings", "active", propertyId] as const,
  /** EVERY booking for ONE property (all statuses/dates) — B1 list + B2 detail. */
  lists: (propertyId: string | null) => ["bookings", "list", propertyId] as const,

  /** A specific filter+search slice (currently filtered client-side off `lists`). */
  list: (propertyId: string | null, filter: BookingFilter, search: string) =>
    ["bookings", "list", propertyId, filter, search] as const,
  /** One booking by id (B2 detail). */
  detail: (id: string) => ["bookings", "detail", id] as const,
};
