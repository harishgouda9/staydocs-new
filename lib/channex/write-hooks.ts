/**
 * CX5 write-path hooks — the server actions call these right after a successful
 * conflict-checked write (docs/07 §3.1 steps 1–2). The enqueue happens
 * synchronously (the delta is durable before the action returns), the Channex
 * push runs in `after()` (Next's waitUntil) so the owner never waits on an
 * external HTTP call — "detects changes as they happen", certification test 13.
 *
 * Best-effort by contract: a booking/override/room save must NEVER fail because
 * of sync. Every failure here is swallowed; a lost delta is healed by the
 * nightly full sync (docs/07 §3.5).
 */
import { after } from "next/server";
import { processOutbox } from "@/lib/channex/outbox";
import {
  pushBookingDeltas,
  pushOverrideDeltas,
  pushRoomDelta,
  supabaseDeltaStore,
  type BookingDelta,
  type OverrideChange,
} from "@/lib/channex/deltas";
import { todayIST } from "@/lib/utils";

function channexEnabled(): boolean {
  return process.env.CHANNEX_ENABLED === "true";
}

/** Immediate dispatch after commit (docs/07 §3.1 step 2) — off the hot path. */
function kickAfterResponse(propertyIds: readonly string[]): void {
  for (const propertyId of propertyIds) {
    after(async () => {
      try {
        await processOutbox(propertyId);
      } catch {
        // Rows stay pending — the pg_cron sweeper retries with backoff.
      }
    });
  }
}

/** Booking create/edit/cancel — pass both spans on an edit (bookingEditDeltas). */
export async function channexAfterBookingWrite(deltas: readonly BookingDelta[]): Promise<void> {
  if (!channexEnabled() || deltas.length === 0) return;
  try {
    kickAfterResponse(await pushBookingDeltas(supabaseDeltaStore(), deltas));
  } catch {
    // Never fail the save — see module doc.
  }
}

/** Block/unblock and/or price override on a set of dates. */
export async function channexAfterOverrideWrite(
  roomId: string,
  dates: readonly string[],
  change: OverrideChange,
): Promise<void> {
  if (!channexEnabled()) return;
  try {
    kickAfterResponse(await pushOverrideDeltas(supabaseDeltaStore(), roomId, dates, change));
  } catch {
    // Never fail the save — see module doc.
  }
}

/** A room edit inside a synced category — re-projects the 500-day horizon. */
export async function channexAfterRoomWrite(roomId: string): Promise<void> {
  if (!channexEnabled()) return;
  try {
    kickAfterResponse(await pushRoomDelta(supabaseDeltaStore(), roomId, todayIST()));
  } catch {
    // Never fail the save — see module doc.
  }
}
