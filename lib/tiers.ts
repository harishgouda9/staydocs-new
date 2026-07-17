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

/** docs/08 §3 — free 1/0/5/5/1/30/10 · pro 2/1/25/50/∞ · max 5/3/25/100/∞. */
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
    roomsPerProperty: 25,
    totalRooms: 100,
    icalChannels: Infinity,
    bookingsPerMonth: Infinity,
    ocrPerMonth: Infinity,
  },
};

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
