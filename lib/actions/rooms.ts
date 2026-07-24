"use server";

/**
 * Room writes (Settings → Rooms). Create is the post-onboarding room-creation
 * chokepoint, so the free-plan cap (F9) is enforced here exactly as onboarding
 * enforces it: roomCapReached against FREE_ROOM_LIMIT, returning the same
 * QuotaExceeded shape bookings use — the shared UpgradeModal upsell opens.
 *
 * Errors are NEVER thrown across the action boundary (Next redacts them in
 * prod) — we return a serializable RoomActionResult. RLS scopes `properties`
 * and `rooms` to the signed-in owner.
 */
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { channexAfterRoomWrite } from "@/lib/channex/write-hooks";
import { propertyTier, roomCapReached, TIER_LIMITS } from "@/lib/tiers";
import {
  normalizeRoomInput,
  type RoomActionResult,
  type RoomInput,
  type RoomRow,
} from "@/lib/bookings";

const ROOM_COLUMNS = "id,name,capacity,default_price";

function authFailure(): RoomActionResult {
  return { ok: false, kind: "AuthError", friendly: "Your session expired. Please sign in again." };
}

function serverFailure(friendly = "We couldn't save that room. Please try again."): RoomActionResult {
  return { ok: false, kind: "ServerError", friendly };
}

/** Add a room to the owner's property. Free plan: up to FREE_ROOM_LIMIT rooms. */
export async function createRoom(input: RoomInput): Promise<RoomActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();

  const checked = normalizeRoomInput(input);
  if (!checked.ok) return { ok: false, kind: "ServerError", friendly: checked.friendly };

  const supabase = await getServerClient();

  // The owner's property (RLS returns only their own). Ordered by created_at
  // so an owner with more than one property deterministically gets the first.
  const { data: property } = await supabase
    .from("properties")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!property) return serverFailure("Finish setting up your property first.");

  // Per-property room cap (F9) — count this property's rooms, then gate the +1.
  const tier = await propertyTier(supabase, property.id);
  const { count } = await supabase
    .from("rooms")
    .select("id", { count: "exact", head: true })
    .eq("property_id", property.id);
  if (roomCapReached(count ?? 0, 1, tier)) {
    return {
      ok: false,
      kind: "QuotaExceeded",
      friendly: `This property includes up to ${TIER_LIMITS[tier].roomsPerProperty} rooms on the ${tier} plan. Upgrade to add more rooms.`,
    };
  }

  const { data, error } = await supabase
    .from("rooms")
    .insert({
      property_id: property.id,
      name: checked.value.name,
      capacity: checked.value.capacity,
      default_price: checked.value.defaultPrice,
    })
    .select(ROOM_COLUMNS)
    .single();

  if (error || !data) return serverFailure();
  return { ok: true, room: data as RoomRow };
}

/** Edit a room's name, capacity, or usual price. RLS restricts to the owner's rooms. */
export async function updateRoom(input: RoomInput & { id: string }): Promise<RoomActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();

  const checked = normalizeRoomInput(input);
  if (!checked.ok) return { ok: false, kind: "ServerError", friendly: checked.friendly };

  const supabase = await getServerClient();
  const { data, error } = await supabase
    .from("rooms")
    .update({
      name: checked.value.name,
      capacity: checked.value.capacity,
      default_price: checked.value.defaultPrice,
    })
    .eq("id", input.id)
    .select(ROOM_COLUMNS)
    .single();

  if (error || !data) return serverFailure("We couldn't update that room. Please try again.");

  // CX5: a room write inside a synced category re-projects its availability
  // (no-op when the room is in no room group — a brand-new room never is, so
  // createRoom needs no hook; membership itself changes via createRoomTypeGroup,
  // which full-syncs immediately).
  await channexAfterRoomWrite(input.id);

  return { ok: true, room: data as RoomRow };
}
