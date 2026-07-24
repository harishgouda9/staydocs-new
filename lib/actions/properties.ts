"use server";

/**
 * Property list, the active-property pointer, and property creation (docs/12 P2).
 *
 * One shared creation path serves BOTH the auth onboarding screen (the owner's
 * first property) and the in-app "Add a property" flow — they differ only in where
 * the form is rendered, never in what it writes. Every new property starts on the
 * free plan (it has no subscription), so the free room cap applies to both.
 *
 * Never throws across the action boundary; returns serializable results.
 */
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { roomCapReached, TIER_LIMITS, MAX_PROPERTIES_PER_ACCOUNT } from "@/lib/tiers";
import type { PlanTier } from "@/lib/database.types";

export interface PropertySummary {
  id: string;
  name: string;
  location: string | null;
  /** This property's own plan (docs/12 P1) — free unless it has an active sub. */
  tier: PlanTier;
  roomCount: number;
}

export interface PropertiesResult {
  properties: PropertySummary[];
  /** The property the owner is on — persisted choice, else the first property. */
  activePropertyId: string | null;
  /** True when another property may still be added (MAX_PROPERTIES_PER_ACCOUNT). */
  canAddProperty: boolean;
}

const EMPTY: PropertiesResult = { properties: [], activePropertyId: null, canAddProperty: false };

/**
 * Every property the owner has, each with its OWN tier and room count, plus which
 * one is active. One round trip for the switcher sheet and the profile list. RLS
 * scopes all four reads to the owner. Any failure degrades to an empty list rather
 * than throwing — the shell still renders.
 */
export async function listProperties(): Promise<PropertiesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return EMPTY;

    const supabase = await getServerClient();
    const nowISO = new Date().toISOString();

    const [propsRes, roomsRes, subsRes, profileRes] = await Promise.all([
      supabase.from("properties").select("id,name,location").order("created_at", { ascending: true }),
      supabase.from("rooms").select("property_id"),
      supabase
        .from("subscriptions")
        .select("property_id,tier")
        .eq("status", "active")
        .gt("period_end", nowISO),
      supabase.from("profiles").select("active_property_id").eq("id", user.id).maybeSingle(),
    ]);

    const rows = propsRes.data ?? [];
    if (rows.length === 0) return EMPTY;

    const roomCounts = new Map<string, number>();
    for (const r of roomsRes.data ?? []) {
      roomCounts.set(r.property_id, (roomCounts.get(r.property_id) ?? 0) + 1);
    }

    const tiers = new Map<string, PlanTier>();
    for (const s of subsRes.data ?? []) {
      if (s.property_id && s.tier) tiers.set(s.property_id, s.tier);
    }

    const properties: PropertySummary[] = rows.map((p) => ({
      id: p.id,
      name: p.name,
      location: p.location,
      tier: tiers.get(p.id) ?? "free",
      roomCount: roomCounts.get(p.id) ?? 0,
    }));

    // A persisted pointer only counts if it still resolves to a property we can
    // see (it may have been deleted, or belong to nobody after a restore).
    const persisted = profileRes.data?.active_property_id ?? null;
    const activePropertyId =
      persisted && properties.some((p) => p.id === persisted) ? persisted : properties[0].id;

    return {
      properties,
      activePropertyId,
      canAddProperty: properties.length < MAX_PROPERTIES_PER_ACCOUNT,
    };
  } catch {
    return EMPTY;
  }
}

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Persist which property the owner is looking at. Validates ownership first — the
 * pointer is owner-writable (it is only a UI preference), but it should never be
 * possible to point it at a property that isn't yours.
 */
export async function setActiveProperty(propertyId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session expired. Please sign in again." };

  const supabase = await getServerClient();

  const { data: property } = await supabase
    .from("properties")
    .select("id")
    .eq("id", propertyId)
    .maybeSingle();
  if (!property) return { ok: false, error: "We couldn't find that property on your account." };

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, active_property_id: propertyId, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: "We couldn't switch properties. Please try again." };

  return { ok: true };
}

export interface PropertyRoomInput {
  name: string;
  capacity: number;
  defaultPrice: number;
}

export interface CreatePropertyInput {
  propertyName: string;
  location: string;
  rooms: PropertyRoomInput[];
}

export type CreatePropertyResult = { ok: true; propertyId: string } | { ok: false; error: string };

/**
 * Create a property and its rooms, then make it the active one. Shared by the auth
 * onboarding screen and the in-app "Add a property" screen (03-APP-FLOW ON,
 * docs/12 P2). Validates ownership server-side; RLS also enforces
 * owner_id = auth.uid().
 */
export async function createPropertyWithRooms(
  input: CreatePropertyInput,
): Promise<CreatePropertyResult> {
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

  // Account-wide ceiling on properties (docs/12). Counted server-side so the cap
  // holds even if the client lets the button through.
  const { count: propertyCount } = await supabase
    .from("properties")
    .select("id", { count: "exact", head: true });
  if ((propertyCount ?? 0) >= MAX_PROPERTIES_PER_ACCOUNT) {
    return {
      ok: false,
      error: `You can manage up to ${MAX_PROPERTIES_PER_ACCOUNT} properties on one account.`,
    };
  }

  // Free-plan room cap (F9). A newly created property always starts on the free
  // plan (no subscription yet), so creation is gated against the free tier.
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
    // Roll back the orphaned property so the flow can be retried cleanly.
    await supabase.from("properties").delete().eq("id", property.id);
    return { ok: false, error: "We couldn't save your rooms. Please try again." };
  }

  // Land the owner on what they just created. Best-effort: a failure here only
  // means the switcher still points at the previous property.
  await supabase
    .from("profiles")
    .upsert({ id: user.id, active_property_id: property.id, updated_at: new Date().toISOString() });

  return { ok: true, propertyId: property.id };
}
