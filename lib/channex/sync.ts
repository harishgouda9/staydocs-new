/**
 * Channex full sync (docs/07 §3.1 step 6, 09 CX3 step 3) — 500 days from today,
 * EXACTLY two HTTP calls: ONE availability post covering every live room type and
 * ONE restrictions post covering every rate plan (rate = the group's base_rate).
 *
 * The values are built by the same tested builders the outbox uses
 * (lib/channex/outbox.ts), reading the real bookings + day_overrides tables — so
 * the pushed pattern varies date by date exactly as the calendar does.
 * Certification reviews this data pattern; uniform placeholders would fail it.
 *
 * Runs on first connect, on the owner's "Resync" button (triggerFullSync action),
 * and nightly per property (pg_cron, wired in CX5). Within Channex's 1/24h
 * full-sync allowance. On success stamps channex_connections.last_full_sync_at.
 */
import { getServiceRoleClient } from "@/lib/supabase";
import { channex, ChannexError } from "@/lib/channex/client";
import {
  assertNoBlockingWarnings,
  buildAvailabilityValues,
  buildRestrictionValues,
  loadConnection,
  type CoalescedSpan,
} from "@/lib/channex/outbox";
import { addDays, todayIST } from "@/lib/utils";

type ServiceClient = ReturnType<typeof getServiceRoleClient>;

/** The full-sync horizon (docs/07 §3.1: "full sync = 500 days, 2 calls"). */
export const FULL_SYNC_DAYS = 500;

/**
 * PURE — the inclusive [dateFrom, dateTo] span covering exactly FULL_SYNC_DAYS
 * nights starting at `today` (IST date string, "yyyy-MM-dd").
 */
export function fullSyncSpan(today: string): { dateFrom: string; dateTo: string } {
  return { dateFrom: today, dateTo: addDays(today, FULL_SYNC_DAYS - 1) };
}

export interface FullSyncResult {
  /** Channex task ids acknowledged for the two posts (availability, restrictions). */
  taskIds: string[];
  availabilityValues: number;
  restrictionValues: number;
  dateFrom: string;
  dateTo: string;
}

/**
 * Push the property's complete 500-day state to Channex. Throws ChannexError on
 * any failure (callers map it to friendly copy); on success updates the
 * connection row (last_full_sync_at, status 'active', sync_error cleared).
 */
export async function fullSync(
  propertyId: string,
  client: ServiceClient = getServiceRoleClient(),
): Promise<FullSyncResult> {
  const conn = await loadConnection(client, propertyId);
  if (!conn || conn.status === "disabled") {
    throw new ChannexError(0, "not_connected", `No Channex connection for property ${propertyId}`);
  }

  const { dateFrom, dateTo } = fullSyncSpan(todayIST());
  // A full-sync span: the `null` room-type marker = every live room type / rate plan.
  const span: CoalescedSpan = { dateFrom, dateTo, roomTypeIds: [null], rowIds: [] };

  const availabilityValues = await buildAvailabilityValues(client, conn, span);
  const restrictionValues = await buildRestrictionValues(client, conn, span);
  if (availabilityValues.length === 0) {
    throw new ChannexError(
      0,
      "no_room_types",
      "No live room groups to sync — create a room group first.",
    );
  }

  // Exactly two calls (docs/07 §3.1): one availability, one restrictions.
  const taskIds: string[] = [];
  const availRes = await channex.postAvailability(availabilityValues);
  assertNoBlockingWarnings(availRes);
  taskIds.push(...availRes.data.map((t) => t.id));

  if (restrictionValues.length > 0) {
    const restrRes = await channex.postRestrictions(restrictionValues);
    assertNoBlockingWarnings(restrRes);
    taskIds.push(...restrRes.data.map((t) => t.id));
  }

  const { error } = await client
    .from("channex_connections")
    .update({ last_full_sync_at: new Date().toISOString(), status: "active", sync_error: null })
    .eq("property_id", propertyId);
  if (error) throw error;

  return {
    taskIds,
    availabilityValues: availabilityValues.length,
    restrictionValues: restrictionValues.length,
    dateFrom,
    dateTo,
  };
}
