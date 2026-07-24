/**
 * React Query keys — Layer 1 of the multi-property scope guarantee (docs/12 P3).
 *
 * EVERY key that reads property-scoped data carries the active propertyId. That is
 * what makes switching properties safe: another property's rows live under a
 * different key, so they can never be served from cache, and a screen shows
 * skeletons instead of the previous property's content.
 *
 * The bare `*All` prefixes exist for INVALIDATION only — React Query matches keys
 * by prefix, so invalidating a prefix refreshes every property's slice at once.
 * Exact-key reads/writes (optimistic updates) MUST use the property-scoped forms.
 *
 * `PROPERTY_SCOPED_KEYS` below is the registry the sweep test walks to prove no
 * key was left account-wide — add every new property-scoped key factory to it.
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
  /** One booking by id (B2 detail) — ids are unique, but keep it property-keyed. */
  detail: (propertyId: string | null, id: string) =>
    ["bookings", "detail", propertyId, id] as const,
};

export const channelKeys = {
  all: ["channels"] as const,
  forProperty: (propertyId: string | null) => ["channels", propertyId] as const,
};

export const statsKeys = {
  all: ["stats"] as const,
  range: (propertyId: string | null, start: string, end: string) =>
    ["stats", propertyId, start, end] as const,
};

export const notificationKeys = {
  all: ["notifications"] as const,
  unread: (propertyId: string | null) => ["notifications", "unread", propertyId] as const,
  list: (propertyId: string | null) => ["notifications", "list", propertyId] as const,
};

export const instantSyncKeys = {
  all: ["instant-sync"] as const,
  forProperty: (propertyId: string | null) => ["instant-sync", propertyId] as const,
};

export const whatsappKeys = {
  all: ["whatsapp"] as const,
  forProperty: (propertyId: string | null) => ["whatsapp", propertyId] as const,
};

/**
 * The sweep registry (docs/12 P3 test): every property-scoped key factory in the
 * app. The test calls each with two different property ids and asserts the keys
 * differ — proving no hook can serve one property's cache to another.
 */
export const PROPERTY_SCOPED_KEYS: Record<string, (propertyId: string | null) => readonly unknown[]> = {
  "bookings.active": (p) => bookingKeys.active(p),
  "bookings.lists": (p) => bookingKeys.lists(p),
  "bookings.list": (p) => bookingKeys.list(p, "all" as BookingFilter, ""),
  "bookings.detail": (p) => bookingKeys.detail(p, "b1"),
  "channels.forProperty": (p) => channelKeys.forProperty(p),
  "stats.range": (p) => statsKeys.range(p, "2026-07-01", "2026-07-31"),
  "notifications.unread": (p) => notificationKeys.unread(p),
  "notifications.list": (p) => notificationKeys.list(p),
  "instantSync.forProperty": (p) => instantSyncKeys.forProperty(p),
  "whatsapp.forProperty": (p) => whatsappKeys.forProperty(p),
};
