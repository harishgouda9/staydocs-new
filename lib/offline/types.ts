/**
 * Offline write-queue contracts (F8, 02-TRD §6B). PURE types only — no idb, no
 * React, no Supabase — so the replay logic that depends on them is unit-testable
 * without a browser. The queue is the WRITE side of offline-first: a mutation
 * made with no connection applies optimistically, is enqueued here, and replays
 * in order on reconnect through the same conflict-checked server actions.
 *
 * Each item carries the booking's `client_id` so replay is idempotent (the server
 * never double-inserts the same client_id — lib/actions/bookings.ts) and so a
 * later op in the same batch can be remapped from the local id to the real DB id.
 */
import type { BookingInput, OverrideInput, UpdateBookingInput } from "@/lib/bookings";

/** The mutation kinds that can be queued offline (mirror the optimistic hooks). */
export type OutboxKind = "create" | "update" | "cancel" | "markPaid" | "block";

/**
 * Lifecycle of a queued item:
 *   pending  — waiting to replay (the default on enqueue)
 *   syncing  — currently replaying (transient)
 *   conflict — replay hit a sync-time double-booking; captured to sync_conflicts
 *   failed   — replay errored (network/server); retried with backoff next time
 */
export type OutboxStatus = "pending" | "syncing" | "conflict" | "failed";

/** Per-kind payload. The discriminated union keeps replay type-safe. */
export type OutboxPayload =
  | { kind: "create"; input: BookingInput }
  | { kind: "update"; input: UpdateBookingInput }
  // cancel/markPaid carry only an id, so they must carry the property explicitly:
  // a queued op replays LATER, possibly after the owner switched properties, and
  // the server guard needs the property the op was made on (docs/12 P3).
  | { kind: "cancel"; id: string; propertyId: string }
  | { kind: "markPaid"; id: string; propertyId: string }
  | { kind: "block"; input: OverrideInput };

/** One queued mutation. `id` is the outbox row id; `clientId` links to the optimistic booking row. */
export interface OutboxItem {
  id: string;
  /** The booking's client_id (= the optimistic row id) for booking ops; a synthetic key for blocks. */
  clientId: string;
  payload: OutboxPayload;
  status: OutboxStatus;
  attempts: number;
  enqueuedAt: number;
  lastError?: string;
}

/** Max replay attempts before an item is parked as `failed` (retries on the next reconnect). */
export const MAX_REPLAY_ATTEMPTS = 5;

/** The booking id a queued op targets — for ordering + local→server id remap on replay. */
export function targetLocalId(item: OutboxItem): string | null {
  switch (item.payload.kind) {
    case "create":
      return item.payload.input.clientId ?? item.clientId;
    case "update":
      return item.payload.input.id;
    case "cancel":
    case "markPaid":
      return item.payload.id;
    case "block":
      return null; // blocks key on (room, date) — no booking id to remap
  }
}
