"use server";

import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { roomCapReached, TIER_LIMITS } from "@/lib/tiers";

export interface OnboardingRoom {
  name: string;
  capacity: number;
  defaultPrice: number;
}

export interface OnboardingInput {
  propertyName: string;
  location: string;
  rooms: OnboardingRoom[];
}

export type OnboardingResult = { ok: true } | { ok: false; error: string };

/**
 * Create the owner's first property and its rooms (03-APP-FLOW ON).
 * Validates ownership server-side; RLS also enforces owner_id = auth.uid().
 */
export async function createPropertyWithRooms(
  input: OnboardingInput,
): Promise<OnboardingResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session expired. Please sign in again." };

  const propertyName = input.propertyName.trim();
  if (!propertyName) return { ok: false, error: "Enter a property name." };

  const rooms = input.rooms
    .map((r) => ({
      name: r.name.trim(),
      capacity: Number(r.capacity),
      defaultPrice: Number(r.defaultPrice),
    }))
    .filter((r) => r.name.length > 0);
  if (rooms.length === 0) return { ok: false, error: "Add at least one room." };

  const supabase = await getServerClient();

  // Free-plan room cap (F9). A newly created property always starts on the free
  // plan (no subscription yet), so onboarding is gated against the free tier.
  // Settings → Rooms (createRoom in lib/actions/rooms.ts) enforces the same cap
  // against the property's current tier for rooms added later.
  if (roomCapReached(0, rooms.length, "free")) {
    return {
      ok: false,
      error: `A new property starts on the free plan with up to ${TIER_LIMITS.free.roomsPerProperty} rooms. You can add more after upgrading.`,
    };
  }

  const { data: property, error: propertyError } = await supabase
    .from("properties")
    .insert({
      owner_id: user.id,
      name: propertyName,
      location: input.location.trim() || null,
    })
    .select("id")
    .single();

  if (propertyError || !property) {
    return { ok: false, error: "We couldn't save your property. Please try again." };
  }

  const { error: roomsError } = await supabase.from("rooms").insert(
    rooms.map((r) => ({
      property_id: property.id,
      name: r.name,
      capacity: Number.isFinite(r.capacity) ? r.capacity : 2,
      default_price: Number.isFinite(r.defaultPrice) ? r.defaultPrice : 0,
    })),
  );

  if (roomsError) {
    // Roll back the orphaned property so onboarding can be retried cleanly.
    await supabase.from("properties").delete().eq("id", property.id);
    return { ok: false, error: "We couldn't save your rooms. Please try again." };
  }

  return { ok: true };
}
