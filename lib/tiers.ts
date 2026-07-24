/**
 * Plan tiers + limits (docs/08-PLANS-V2.md §2/§3 — FINAL, council-reviewed).
 *
 * PURE constants + predicates, safe to import from client and server. The tier
 * itself comes from the `current_user_tier()` SQL function (0006_channex.sql);
 * like currentUserIsPro, any error or absent function reads as 'free' so the
 * caps still protect COGS before billing is fully wired.
 *
 * CX3 uses `instantSyncProperties` (the Channex per-property COGS meter). CX6
 * routes the remaining enforcement points (property create, room create, iCal
 * channel count, OCR, bookings) through this same object — lib/pro.ts keeps its
 * exports as shims until then.
 */
import type { TypedSupabaseClient } from "./supabase";
import type { PlanTier } from "./database.types";

export interface TierLimits {
  /** Properties the account can manage. */
  properties: number;
  /** Properties that may have instant sync (Channex) connected — the COGS unit. */
  instantSyncProperties: number;
  /** Rooms per property. */
  roomsPerProperty: number;
  /** Rooms across all properties (binds before properties × roomsPerProperty on Max). */
  totalRooms: number;
  /** Calendar-link (iCal) channels. */
  icalChannels: number;
  bookingsPerMonth: number;
  ocrPerMonth: number;
}

/**
 * Per-property tier limits (docs/12 table — supersedes docs/08 §2 plan numbers).
 * Rooms are PER PROPERTY: free 5 · pro 25 · max 100. `instantSyncProperties` is the
 * Channex COGS unit. `properties`/`totalRooms` are legacy account-wide notions from
 * docs/08 that P1 does NOT enforce (multi-property lands in P2) — the account-wide
 * ceiling is MAX_PROPERTIES_PER_ACCOUNT below; rooms/bookings/OCR/iCal are enforced
 * per property via property_tier(). Kept on the interface only for continuity.
 */
export const TIER_LIMITS: Record<PlanTier, TierLimits> = {
  free: {
    properties: 1,
    instantSyncProperties: 0,
    roomsPerProperty: 5,
    totalRooms: 5,
    icalChannels: 1,
    bookingsPerMonth: 30,
    ocrPerMonth: 10,
  },
  pro: {
    properties: 2,
    instantSyncProperties: 1,
    roomsPerProperty: 25,
    totalRooms: 50,
    icalChannels: Infinity,
    bookingsPerMonth: Infinity,
    ocrPerMonth: Infinity,
  },
  max: {
    properties: 5,
    instantSyncProperties: 3,
    roomsPerProperty: 100,
    totalRooms: 100,
    icalChannels: Infinity,
    bookingsPerMonth: Infinity,
    ocrPerMonth: Infinity,
  },
};

/**
 * Ceiling on properties an account may hold (docs/12). Each is created on Free and
 * upgraded separately. Enforcement point is the P2 "add a property" flow; defined
 * here now so both P1 and P2 read one constant.
 */
export const MAX_PROPERTIES_PER_ACCOUNT = 10;

/**
 * The caller's active plan tier. Reads current_user_tier(); any error or absent
 * function ⇒ 'free' (mirrors currentUserIsPro — fail-closed on caps).
 */
export async function currentUserTier(supabase: TypedSupabaseClient): Promise<PlanTier> {
  try {
    const { data, error } = await supabase.rpc("current_user_tier");
    if (error) return "free";
    return data === "pro" || data === "max" ? data : "free";
  } catch {
    return "free";
  }
}

/**
 * PURE — would connecting one more instant-sync property exceed the tier's cap?
 * `activeCount` = the owner's channex_connections rows that are not disabled.
 */
export function instantSyncCapReached(activeCount: number, tier: PlanTier): boolean {
  return activeCount >= TIER_LIMITS[tier].instantSyncProperties;
}

// ── Per-property tier readers (mirror currentUserTier; fail-closed to 'free') ───

/**
 * A specific property's active tier. Reads the property_tier() SQL helper (0007);
 * any error or absent function ⇒ 'free', so caps protect COGS even before billing
 * is fully applied. Callers own the property (RLS gates the write that follows).
 */
export async function propertyTier(
  supabase: TypedSupabaseClient,
  propertyId: string,
): Promise<PlanTier> {
  try {
    const { data, error } = await supabase.rpc("property_tier", { p_property_id: propertyId });
    if (error) return "free";
    return data === "pro" || data === "max" ? data : "free";
  } catch {
    return "free";
  }
}

/** Is a specific property on a paid tier (pro or max)? Fail-closed to false. */
export async function propertyIsPaid(
  supabase: TypedSupabaseClient,
  propertyId: string,
): Promise<boolean> {
  return (await propertyTier(supabase, propertyId)) !== "free";
}

// ── PURE per-property cap predicates (tier-based; unit-testable, no DB) ─────────

/** Would adding `adding` rooms push this property past its tier's room cap? */
export function roomCapReached(existing: number, adding: number, tier: PlanTier): boolean {
  return existing + adding > TIER_LIMITS[tier].roomsPerProperty;
}

/** Has this property hit its tier's monthly booking cap? (Infinity ⇒ never.) */
export function bookingCapReached(monthCount: number, tier: PlanTier): boolean {
  return monthCount >= TIER_LIMITS[tier].bookingsPerMonth;
}

/** Would adding one more calendar-link (iCal) channel exceed the tier's cap? */
export function icalChannelCapReached(existing: number, tier: PlanTier): boolean {
  return existing >= TIER_LIMITS[tier].icalChannels;
}
