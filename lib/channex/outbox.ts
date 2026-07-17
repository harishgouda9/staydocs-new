/**
 * Channex outbox — the SERVER-SIDE ARI delta queue (docs/07 §3.1, §3.3).
 *
 * This is a NEW Postgres queue (the `channex_outbox` table). It is NOT the
 * lib/offline/* IndexedDB queue — that one is the client offline-replay queue;
 * Channex certification inspects a server-side queue. We borrow its patterns
 * (status enum, drain loop, backoff), not its module.
 *
 * enqueueAri() inserts a delta in the same transaction as the write that caused
 * it (wired into the server actions in CX5). processOutbox() drains due rows,
 * coalescing each property's pending deltas into ONE availability call + ONE
 * restrictions call, with per-property backoff on 429/5xx.
 */
import { getServiceRoleClient } from "@/lib/supabase";
import {
  channex,
  ChannexError,
  type AvailabilityValue,
  type ChannexTaskResponse,
  type RestrictionValue,
} from "@/lib/channex/client";
import {
  computeTypeAvailability,
  type AvailBlock,
  type AvailBooking,
} from "@/lib/channex/availability";

type ServiceClient = ReturnType<typeof getServiceRoleClient>;

export type OutboxKind = "availability" | "restrictions";

// ── Backoff (pure) ───────────────────────────────────────────────────────────

/** Exponential backoff between retries (docs/07 §3.1 step 3): 60s, 2m, 4m, 8m, 15m. */
export const BACKOFF_SCHEDULE_SECONDS = [60, 120, 240, 480, 900] as const;
export const MAX_OUTBOX_ATTEMPTS = BACKOFF_SCHEDULE_SECONDS.length; // 5

/**
 * Seconds to wait before the next attempt, given how many attempts have already
 * failed (0 on the first failure). Returns null once all attempts are exhausted —
 * the row is marked `failed` and the owner notified.
 */
export function nextAttemptDelaySeconds(attemptsSoFar: number): number | null {
  if (attemptsSoFar < 0) return BACKOFF_SCHEDULE_SECONDS[0];
  if (attemptsSoFar >= BACKOFF_SCHEDULE_SECONDS.length) return null;
  return BACKOFF_SCHEDULE_SECONDS[attemptsSoFar];
}

// ── Coalescing (pure) ────────────────────────────────────────────────────────

export interface OutboxRow {
  id: number;
  property_id: string;
  kind: OutboxKind;
  date_from: string;
  date_to: string;
  channex_room_type_id: string | null;
  status: string;
  attempts: number;
  next_attempt_at: string;
}

export interface CoalescedSpan {
  dateFrom: string;
  dateTo: string;
  /** A `null` entry means "all room types" (a full-sync marker subsumes specifics). */
  roomTypeIds: (string | null)[];
  rowIds: number[];
}

export interface CoalescedPlan {
  availability: CoalescedSpan | null;
  restrictions: CoalescedSpan | null;
  /** Number of HTTP calls this plan implies — always ≤ 2 (docs/07 §3.1 step 4). */
  callCount: number;
}

/**
 * Collapse one property's pending rows into at most one availability span and one
 * restrictions span (min date_from … max date_to, union of room types). This is
 * what guarantees N queued deltas become ≤ 2 Channex calls.
 */
export function coalesceOutbox(rows: readonly OutboxRow[]): CoalescedPlan {
  const build = (kind: OutboxKind): CoalescedSpan | null => {
    const subset = rows.filter((r) => r.kind === kind);
    if (subset.length === 0) return null;
    let dateFrom = subset[0].date_from;
    let dateTo = subset[0].date_to;
    const types = new Set<string>();
    let anyAllMarker = false;
    const rowIds: number[] = [];
    for (const r of subset) {
      if (r.date_from < dateFrom) dateFrom = r.date_from;
      if (r.date_to > dateTo) dateTo = r.date_to;
      if (r.channex_room_type_id === null) anyAllMarker = true;
      else types.add(r.channex_room_type_id);
      rowIds.push(r.id);
    }
    const roomTypeIds: (string | null)[] = anyAllMarker ? [null] : [...types];
    return { dateFrom, dateTo, roomTypeIds, rowIds };
  };

  const availability = build("availability");
  const restrictions = build("restrictions");
  return {
    availability,
    restrictions,
    callCount: (availability ? 1 : 0) + (restrictions ? 1 : 0),
  };
}

// ── Enqueue ──────────────────────────────────────────────────────────────────

export interface EnqueueAriInput {
  propertyId: string;
  kind: OutboxKind;
  dateFrom: string;
  dateTo: string;
  /** null = full-sync marker (all room types). */
  channexRoomTypeId?: string | null;
}

/**
 * Insert one ARI delta. In CX5 this is called inside the same transaction as the
 * conflict-checked write, so a rolled-back booking never pushes. Here it is the
 * queue primitive.
 */
export async function enqueueAri(
  input: EnqueueAriInput,
  client: ServiceClient = getServiceRoleClient(),
): Promise<void> {
  const { error } = await client.from("channex_outbox").insert({
    property_id: input.propertyId,
    kind: input.kind,
    date_from: input.dateFrom,
    date_to: input.dateTo,
    channex_room_type_id: input.channexRoomTypeId ?? null,
    status: "pending",
  });
  if (error) throw error;
}

// ── Process ──────────────────────────────────────────────────────────────────

export interface ProcessOutboxResult {
  claimed: number;
  sent: number;
  failed: number;
  properties: number;
}

/**
 * Drain due pending rows. Groups by property, coalesces to ≤ 2 calls, pushes, and
 * on 429/5xx/network schedules a backoff retry; after MAX_OUTBOX_ATTEMPTS a row is
 * marked failed and the owner notified. On success the rows are marked `sent`.
 */
export async function processOutbox(
  propertyId?: string,
  client: ServiceClient = getServiceRoleClient(),
): Promise<ProcessOutboxResult> {
  const nowIso = new Date().toISOString();

  let query = client
    .from("channex_outbox")
    .select("*")
    .eq("status", "pending")
    .lte("next_attempt_at", nowIso)
    .order("property_id", { ascending: true });
  if (propertyId) query = query.eq("property_id", propertyId);

  const { data, error } = await query;
  if (error) throw error;
  const pending = (data ?? []) as OutboxRow[];

  const byProperty = new Map<string, OutboxRow[]>();
  for (const r of pending) {
    const list = byProperty.get(r.property_id) ?? [];
    list.push(r);
    byProperty.set(r.property_id, list);
  }

  let sent = 0;
  let failed = 0;
  for (const [pid, propRows] of byProperty) {
    const plan = coalesceOutbox(propRows);
    const rowIds = propRows.map((r) => r.id);
    try {
      await pushPlan(client, pid, plan);
      await client.from("channex_outbox").update({ status: "sent" }).in("id", rowIds);
      sent += rowIds.length;
    } catch (cause) {
      failed += await scheduleRetry(client, pid, propRows, cause);
    }
  }

  return { claimed: pending.length, sent, failed, properties: byProperty.size };
}

export interface ConnectionRef {
  property_id: string;
  channex_property_id: string;
  status: string;
}

export async function loadConnection(
  client: ServiceClient,
  propertyId: string,
): Promise<ConnectionRef | null> {
  const { data } = await client
    .from("channex_connections")
    .select("property_id, channex_property_id, status")
    .eq("property_id", propertyId)
    .maybeSingle();
  return data ?? null;
}

async function pushPlan(
  client: ServiceClient,
  propertyId: string,
  plan: CoalescedPlan,
): Promise<void> {
  const conn = await loadConnection(client, propertyId);
  if (!conn) {
    throw new ChannexError(0, "not_connected", `No Channex connection for property ${propertyId}`);
  }

  if (plan.availability) {
    const values = await buildAvailabilityValues(client, conn, plan.availability);
    if (values.length > 0) assertNoBlockingWarnings(await channex.postAvailability(values));
  }
  if (plan.restrictions) {
    const values = await buildRestrictionValues(client, conn, plan.restrictions);
    if (values.length > 0) assertNoBlockingWarnings(await channex.postRestrictions(values));
  }
}

/** A 200 with warnings means values were rejected — do not treat it as delivered. */
export function assertNoBlockingWarnings(res: ChannexTaskResponse): void {
  const warnings = res?.meta?.warnings;
  if (Array.isArray(warnings) && warnings.length > 0) {
    throw new ChannexError(422, "validation_warning", "Channex rejected some ARI values", warnings);
  }
}

export async function buildAvailabilityValues(
  client: ServiceClient,
  conn: ConnectionRef,
  span: CoalescedSpan,
): Promise<AvailabilityValue[]> {
  const wantAll = span.roomTypeIds.includes(null);
  const { data: roomTypesRaw } = await client
    .from("channex_room_types")
    .select("channex_room_type_id, room_ids")
    .eq("property_id", conn.property_id);

  const roomTypes = (roomTypesRaw ?? []).filter(
    (rt) =>
      rt.channex_room_type_id !== null &&
      (wantAll || span.roomTypeIds.includes(rt.channex_room_type_id)),
  );
  if (roomTypes.length === 0) return [];

  const allRoomIds = [...new Set(roomTypes.flatMap((rt) => rt.room_ids))];

  const { data: bookingsRaw } = await client
    .from("bookings")
    .select("room_id, check_in, check_out, status")
    .in("room_id", allRoomIds)
    .lte("check_in", span.dateTo)
    .gt("check_out", span.dateFrom);

  const { data: overridesRaw } = await client
    .from("day_overrides")
    .select("room_id, date, is_blocked")
    .in("room_id", allRoomIds)
    .gte("date", span.dateFrom)
    .lte("date", span.dateTo);

  const bookings: AvailBooking[] = (bookingsRaw ?? []).map((b) => ({
    room_id: b.room_id,
    check_in: b.check_in,
    check_out: b.check_out,
    status: b.status,
  }));
  const blocks: AvailBlock[] = (overridesRaw ?? [])
    .filter((o) => o.is_blocked)
    .map((o) => ({ room_id: o.room_id, date: o.date }));

  const values: AvailabilityValue[] = [];
  for (const rt of roomTypes) {
    const counts = computeTypeAvailability(rt.room_ids, bookings, blocks, span.dateFrom, span.dateTo);
    for (const [date, availability] of Object.entries(counts)) {
      values.push({
        property_id: conn.channex_property_id,
        room_type_id: rt.channex_room_type_id as string,
        date,
        availability,
      });
    }
  }
  return values;
}

export async function buildRestrictionValues(
  client: ServiceClient,
  conn: ConnectionRef,
  span: CoalescedSpan,
): Promise<RestrictionValue[]> {
  const wantAll = span.roomTypeIds.includes(null);
  const { data: roomTypesRaw } = await client
    .from("channex_room_types")
    .select("channex_room_type_id, channex_rate_plan_id, base_rate")
    .eq("property_id", conn.property_id);

  const values: RestrictionValue[] = [];
  for (const rt of roomTypesRaw ?? []) {
    if (!rt.channex_rate_plan_id) continue;
    if (!wantAll && rt.channex_room_type_id !== null && !span.roomTypeIds.includes(rt.channex_room_type_id)) {
      continue;
    }
    values.push({
      property_id: conn.channex_property_id,
      rate_plan_id: rt.channex_rate_plan_id,
      date_from: span.dateFrom,
      date_to: span.dateTo,
      rate: Number(rt.base_rate).toFixed(2), // INR as a decimal string
    });
  }
  return values;
}

/** Back off (or fail) every row for a property after a push error. Returns fails. */
async function scheduleRetry(
  client: ServiceClient,
  propertyId: string,
  rows: readonly OutboxRow[],
  cause: unknown,
): Promise<number> {
  const retryable = cause instanceof ChannexError ? cause.retryable : true;
  let failedCount = 0;

  for (const row of rows) {
    const attempts = row.attempts + 1;
    const delay = retryable ? nextAttemptDelaySeconds(row.attempts) : null;
    if (delay === null) {
      await client.from("channex_outbox").update({ status: "failed", attempts }).eq("id", row.id);
      failedCount += 1;
    } else {
      const next = new Date(Date.now() + delay * 1000).toISOString();
      await client
        .from("channex_outbox")
        .update({ attempts, next_attempt_at: next })
        .eq("id", row.id);
    }
  }

  if (failedCount > 0) await notifyOwner(client, propertyId);
  return failedCount;
}

async function notifyOwner(client: ServiceClient, propertyId: string): Promise<void> {
  const { data: prop } = await client
    .from("properties")
    .select("owner_id")
    .eq("id", propertyId)
    .maybeSingle();
  if (!prop) return;
  await client.from("notifications").insert({
    owner_id: prop.owner_id,
    type: "sync_error",
    title: "Instant sync needs attention",
    body: "Some updates could not be sent. Open sync settings to review.",
  });
}
