/**
 * Pro gating (02-TRD §6, docs/05 §7). Free accounts are capped; Pro is unlimited.
 *
 * The cap predicates are PURE so they can be unit-tested with no DB. The Pro
 * check itself reads the `current_user_is_pro()` SQL helper (0003_billing.sql);
 * like the OCR route, a missing function / any error is treated as "free", so the
 * caps still protect cost and quotas even before billing is applied.
 */
import type { TypedSupabaseClient } from "./supabase";

/** Free plan ceilings (02-TRD §6). */
export const FREE_ROOM_LIMIT = 5;
export const FREE_BOOKING_LIMIT = 30;

/**
 * Is the current user on an active Pro plan? Reads current_user_is_pro(); any
 * error or absent function ⇒ false (mirrors /api/ocr/scan's isProUser).
 */
export async function currentUserIsPro(supabase: TypedSupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("current_user_is_pro");
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

/** PURE — a free user who has already added FREE_BOOKING_LIMIT bookings this month. */
export function bookingCapReached(monthCount: number, isPro: boolean): boolean {
  return !isPro && monthCount >= FREE_BOOKING_LIMIT;
}

/** PURE — would adding `adding` rooms push a free user over FREE_ROOM_LIMIT? */
export function roomCapReached(existingCount: number, adding: number, isPro: boolean): boolean {
  return !isPro && existingCount + adding > FREE_ROOM_LIMIT;
}
