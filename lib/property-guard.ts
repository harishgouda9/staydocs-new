/**
 * Layer 2 of the multi-property scope guarantee (docs/12 P3).
 *
 * The DB exclusion constraint already makes cross-property double-bookings
 * impossible (rooms are property-scoped). The NEW risk multi-property introduces
 * is a WRONG-PROPERTY WRITE: a booking saved against property A that references a
 * room of property B, a channel mapped to another property's rooms, an override
 * written through a stale form after the owner switched properties.
 *
 * So every write action declares the property it intends to write to, and calls
 * `assertPropertyScope` BEFORE writing. The guard re-reads the referenced rows and
 * proves they chain up to that property. No action may infer the property from a
 * roomId alone — inference is exactly the bug this prevents.
 *
 * This guard sits AROUND the conflict engine, never inside it: it does not touch
 * lib/availability.ts or the no_double_booking constraint.
 *
 * Ownership: pass the USER's RLS-scoped client and the `properties` read below
 * doubles as the owner check (RLS hides other owners' rows). Trusted server paths
 * (the iCal executor, Channex ingest) pass a service-role client — RLS is bypassed
 * there, so the ownership half is vacuous and the CHAINING half is the point; those
 * callers establish ownership from the channel/connection row they started from.
 */
import type { TypedSupabaseClient } from "./supabase";

export interface PropertyScopeRefs {
  /** The property the caller intends to write to. Always required. */
  propertyId: string;
  /** A room that must belong to `propertyId`. */
  roomId?: string;
  /** Several rooms that must ALL belong to `propertyId` (channel mappings). */
  roomIds?: readonly string[];
  /** A booking whose room must belong to `propertyId`. */
  bookingId?: string;
  /** A channel that must belong to `propertyId`. */
  channelId?: string;
}

export type ScopeResult =
  | { ok: true }
  | { ok: false; kind: "ScopeError"; friendly: string };

const MISSING_PROPERTY = "We couldn't tell which property that was for. Reopen the form and try again.";
const UNKNOWN_PROPERTY = "We couldn't find that property on your account.";
const WRONG_ROOM = "That room belongs to a different property.";
const WRONG_BOOKING = "That booking belongs to a different property.";
const WRONG_CHANNEL = "That connection belongs to a different property.";

function fail(friendly: string): ScopeResult {
  return { ok: false, kind: "ScopeError", friendly };
}

/**
 * Verify every referenced row chains up to `propertyId`, and that `propertyId` is
 * one the caller can see. Returns a typed ScopeError instead of throwing, matching
 * the result-not-throw contract every server action uses.
 */
export async function assertPropertyScope(
  supabase: TypedSupabaseClient,
  refs: PropertyScopeRefs,
): Promise<ScopeResult> {
  const { propertyId, roomId, roomIds, bookingId, channelId } = refs;
  if (!propertyId) return fail(MISSING_PROPERTY);

  try {
    // 1. The property itself must be visible to this caller (RLS = owner-only).
    const { data: property } = await supabase
      .from("properties")
      .select("id")
      .eq("id", propertyId)
      .maybeSingle();
    if (!property) return fail(UNKNOWN_PROPERTY);

    // 2. Rooms — single and batch share one query.
    const wanted = [...(roomId ? [roomId] : []), ...(roomIds ?? [])];
    if (wanted.length > 0) {
      const unique = Array.from(new Set(wanted));
      const { data: rooms } = await supabase
        .from("rooms")
        .select("id,property_id")
        .in("id", unique);
      // A room we cannot see (another owner's, or deleted) is as much a scope
      // failure as one in the wrong property — fail closed either way.
      if (!rooms || rooms.length !== unique.length) return fail(WRONG_ROOM);
      if (rooms.some((r) => r.property_id !== propertyId)) return fail(WRONG_ROOM);
    }

    // 3. Booking → its room → the property.
    if (bookingId) {
      const { data: booking } = await supabase
        .from("bookings")
        .select("id,room_id")
        .eq("id", bookingId)
        .maybeSingle();
      if (!booking) return fail(WRONG_BOOKING);
      const { data: room } = await supabase
        .from("rooms")
        .select("property_id")
        .eq("id", booking.room_id)
        .maybeSingle();
      if (!room || room.property_id !== propertyId) return fail(WRONG_BOOKING);
    }

    // 4. Channel → the property it was connected for.
    if (channelId) {
      const { data: channel } = await supabase
        .from("channels")
        .select("id,property_id")
        .eq("id", channelId)
        .maybeSingle();
      if (!channel || channel.property_id !== propertyId) return fail(WRONG_CHANNEL);
    }

    return { ok: true };
  } catch {
    // A guard that cannot prove scope must not let the write through.
    return fail(UNKNOWN_PROPERTY);
  }
}

/**
 * PURE — do these rooms all belong to `propertyId`? The Layer 3 backstop for a
 * channel's room_mapping, reused at connect time and on every sync run so a
 * mapping can never drift into another property's rooms (docs/12 P3).
 */
export function roomsAllInProperty(
  rooms: readonly { id: string; property_id: string }[],
  roomIds: readonly string[],
  propertyId: string,
): boolean {
  if (roomIds.length === 0) return false;
  const byId = new Map(rooms.map((r) => [r.id, r.property_id]));
  return roomIds.every((id) => byId.get(id) === propertyId);
}
