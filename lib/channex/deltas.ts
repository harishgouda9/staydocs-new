/**
 * Channex delta detection — CX5 (docs/07 §3.1 step 1, docs/09 CX5).
 *
 * Every availability-changing write (booking create/edit/cancel, block/unblock,
 * price override, a room write inside a synced category, iCal imports) calls
 * these helpers to translate "what was just saved" into channex_outbox rows.
 * Pure span math + an injectable DeltaStore keep the logic unit-testable; the
 * real store runs on the SERVICE-ROLE client because channex_outbox is
 * service-role-insert-only (0006 RLS).
 *
 * Transactionality: each conflict-checked write is a single-statement Postgres
 * transaction (PostgREST), and the delta is enqueued only AFTER that statement
 * commits — so a rejected or rolled-back write never enqueues anything. The
 * reverse gap (write committed, enqueue lost) is healed by the nightly full
 * sync (docs/07 §3.5). Pushes are idempotent projections — the outbox
 * recomputes availability from the DB at send time — so a spare enqueue is
 * never wrong, only a spare call.
 */
import { getServiceRoleClient } from "@/lib/supabase";
import { enqueueAri, processOutbox, type EnqueueAriInput } from "@/lib/channex/outbox";
import { fullSyncSpan } from "@/lib/channex/sync";
import { addDays } from "@/lib/utils";

/** One saved change: the room it touched and its half-open [checkIn, checkOut). */
export interface BookingDelta {
  roomId: string;
  checkIn: string;
  checkOut: string;
}

/** PURE — the inclusive ARI night span of a stay: [check_in .. check_out − 1]. */
export function nightSpan(checkIn: string, checkOut: string): { dateFrom: string; dateTo: string } {
  const lastNight = addDays(checkOut, -1);
  return { dateFrom: checkIn, dateTo: lastNight < checkIn ? checkIn : lastNight };
}

/**
 * PURE — the deltas a booking edit produces: the OLD span (those nights free up)
 * AND the NEW span (docs/09 CX5: "old AND new spans on edits"). A details-only
 * patch (guest name, phone, amount) changes no availability → no deltas.
 */
export function bookingEditDeltas(before: BookingDelta, after: BookingDelta): BookingDelta[] {
  const moved = before.roomId !== after.roomId;
  const datesChanged = before.checkIn !== after.checkIn || before.checkOut !== after.checkOut;
  if (!moved && !datesChanged) return [];
  return [before, after];
}

/** What a write path needs to know about a room before enqueueing. */
export interface RoomAriContext {
  propertyId: string;
  /** True when the property has a live (non-disabled) channex_connections row. */
  connected: boolean;
  /** The LIVE synced category containing the room; null → Channex never sees it. */
  channexRoomTypeId: string | null;
}

/** The I/O boundary — injectable so the delta logic tests without Supabase. */
export interface DeltaStore {
  roomContext(roomId: string): Promise<RoomAriContext | null>;
  enqueue(input: EnqueueAriInput): Promise<void>;
}

/**
 * Enqueue one availability row per delta whose room is in a live synced category
 * on a connected property; anything else is skipped because the availability
 * Channex sees cannot have changed. Returns the property ids that received rows
 * (callers kick the outbox once per property — N deltas still coalesce into one
 * availability call, docs/07 §3.1 step 4).
 */
export async function pushBookingDeltas(
  store: DeltaStore,
  deltas: readonly BookingDelta[],
): Promise<string[]> {
  const contexts = new Map<string, RoomAriContext | null>();
  const seen = new Set<string>();
  const touched = new Set<string>();

  for (const delta of deltas) {
    let ctx = contexts.get(delta.roomId);
    if (ctx === undefined) {
      ctx = await store.roomContext(delta.roomId);
      contexts.set(delta.roomId, ctx);
    }
    if (!ctx || !ctx.connected || !ctx.channexRoomTypeId) continue;

    const span = nightSpan(delta.checkIn, delta.checkOut);
    const key = `${ctx.propertyId}|${ctx.channexRoomTypeId}|${span.dateFrom}|${span.dateTo}`;
    if (seen.has(key)) continue; // an unchanged-span edit would enqueue twice
    seen.add(key);

    await store.enqueue({
      propertyId: ctx.propertyId,
      kind: "availability",
      dateFrom: span.dateFrom,
      dateTo: span.dateTo,
      channexRoomTypeId: ctx.channexRoomTypeId,
    });
    touched.add(ctx.propertyId);
  }
  return [...touched];
}

export interface OverrideChange {
  /** input.isBlocked was provided — blocked nights change availability. */
  blockChanged: boolean;
  /** input.priceOverride was provided — prices ride the restrictions endpoint. */
  priceChanged: boolean;
}

/**
 * Day-override deltas (docs/09 CX5: price override → 'restrictions', block/
 * unblock → 'availability'; one save can be both). `dates` are inclusive night
 * dates already, so the span is simply min..max.
 */
export async function pushOverrideDeltas(
  store: DeltaStore,
  roomId: string,
  dates: readonly string[],
  change: OverrideChange,
): Promise<string[]> {
  if (dates.length === 0 || (!change.blockChanged && !change.priceChanged)) return [];
  const ctx = await store.roomContext(roomId);
  if (!ctx || !ctx.connected || !ctx.channexRoomTypeId) return [];

  const sorted = [...dates].sort();
  const base = {
    propertyId: ctx.propertyId,
    dateFrom: sorted[0],
    dateTo: sorted[sorted.length - 1],
    channexRoomTypeId: ctx.channexRoomTypeId,
  };
  if (change.blockChanged) await store.enqueue({ ...base, kind: "availability" });
  if (change.priceChanged) await store.enqueue({ ...base, kind: "restrictions" });
  return [ctx.propertyId];
}

/**
 * A room write inside a synced category re-projects that category across the
 * full 500-day horizon (docs/09 CX5: "room membership change in a synced
 * category"). Membership itself is edited via room groups (lib/actions/channex
 * createRoomTypeGroup → immediate fullSync); this covers the rooms.ts side and
 * doubles as a cheap drift-heal — rooms are edited rarely.
 */
export async function pushRoomDelta(
  store: DeltaStore,
  roomId: string,
  today: string,
): Promise<string[]> {
  const ctx = await store.roomContext(roomId);
  if (!ctx || !ctx.connected || !ctx.channexRoomTypeId) return [];
  const span = fullSyncSpan(today);
  await store.enqueue({
    propertyId: ctx.propertyId,
    kind: "availability",
    dateFrom: span.dateFrom,
    dateTo: span.dateTo,
    channexRoomTypeId: ctx.channexRoomTypeId,
  });
  return [ctx.propertyId];
}

// ── The real store ───────────────────────────────────────────────────────────

type ServiceClient = ReturnType<typeof getServiceRoleClient>;

export function supabaseDeltaStore(client: ServiceClient = getServiceRoleClient()): DeltaStore {
  return {
    async roomContext(roomId: string): Promise<RoomAriContext | null> {
      const { data: room } = await client
        .from("rooms")
        .select("property_id")
        .eq("id", roomId)
        .maybeSingle();
      if (!room) return null;

      const { data: conn } = await client
        .from("channex_connections")
        .select("status")
        .eq("property_id", room.property_id)
        .maybeSingle();
      if (!conn || conn.status === "disabled") {
        return { propertyId: room.property_id, connected: false, channexRoomTypeId: null };
      }

      const { data: group } = await client
        .from("channex_room_types")
        .select("channex_room_type_id")
        .eq("property_id", room.property_id)
        .contains("room_ids", [roomId])
        .not("channex_room_type_id", "is", null)
        .limit(1)
        .maybeSingle();
      return {
        propertyId: room.property_id,
        connected: true,
        channexRoomTypeId: group?.channex_room_type_id ?? null,
      };
    },

    async enqueue(input: EnqueueAriInput): Promise<void> {
      await enqueueAri(input, client);
    },
  };
}

/**
 * The iCal executor's cross-engine hook (docs/09 CX5 step 2): an MMT booking
 * that arrived by calendar link must reach Airbnb via Channex in seconds. No-op
 * when the flag is off; enqueues + kicks inline (the caller is already a
 * long-running sync, not a user tap); NEVER throws — an iCal sync must not fail
 * on its Channex projection, and the pg_cron sweeper retries pending rows.
 */
export async function pushDeltasAndKick(deltas: readonly BookingDelta[]): Promise<void> {
  if (process.env.CHANNEX_ENABLED !== "true" || deltas.length === 0) return;
  try {
    const client = getServiceRoleClient();
    const propertyIds = await pushBookingDeltas(supabaseDeltaStore(client), deltas);
    for (const propertyId of propertyIds) {
      try {
        await processOutbox(propertyId, client);
      } catch {
        // Rows stay pending — the sweeper (process-outbox cron) retries them.
      }
    }
  } catch {
    // Missing service key / transient DB error: the nightly full sync heals it.
  }
}
