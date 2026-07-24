/**
 * Offline queue replay — the reconnect side of F8 (02-TRD §6B). On `online`, the
 * outbox replays oldest-first against the SAME conflict-checked server actions a
 * live write uses, so Layer 2/3 re-run and a sync-time double-booking is caught
 * (never entered silently). The decision logic here is PURE and injected with
 * runners + sinks, so the airplane-mode flow is unit-tested with no browser:
 *
 *   - id remap: an offline-created booking's local id IS its client_id; once the
 *     create syncs, the server returns the real DB id. A later op in the same
 *     batch (edit/cancel/mark-paid) that referenced the local id is remapped to
 *     the real id before it replays. Idempotent replay (same client_id) means a
 *     create that already landed is returned, not duplicated.
 *   - outcomes: synced · conflict (→ sync_conflicts, never dropped) · blocked
 *     (quota — won't succeed on retry) · auth (session gone — stop the batch) ·
 *     retry (network/server — keep, back off, try next reconnect).
 */
import type { AppErrorKind } from "@/lib/errors";
import type {
  ActiveBooking,
  BookingActionResult,
  ConflictDetails,
  OverrideResult,
} from "@/lib/bookings";
import { MAX_REPLAY_ATTEMPTS, targetLocalId, type OutboxItem, type OutboxPayload } from "./types";

// ── PURE: id remap ────────────────────────────────────────────────────────────

/** Map a local (client) id to the real server id once known, else pass it through. */
export function resolveId(localId: string, idMap: Readonly<Record<string, string>>): string {
  return idMap[localId] ?? localId;
}

/** Re-target a queued op's booking id through the remap (create/block unchanged). */
export function remapPayload(
  payload: OutboxPayload,
  idMap: Readonly<Record<string, string>>,
): OutboxPayload {
  switch (payload.kind) {
    case "update":
      return { kind: "update", input: { ...payload.input, id: resolveId(payload.input.id, idMap) } };
    case "cancel":
      return { kind: "cancel", id: resolveId(payload.id, idMap), propertyId: payload.propertyId };
    case "markPaid":
      return { kind: "markPaid", id: resolveId(payload.id, idMap), propertyId: payload.propertyId };
    case "create":
    case "block":
      return payload;
  }
}

// ── PURE: result classification ───────────────────────────────────────────────

export type ReplayOutcome = "synced" | "conflict" | "blocked" | "auth" | "retry";

/** Classify a server result into a replay outcome (drives what the orchestrator does). */
export function classifyResult(result: { ok: boolean; kind?: AppErrorKind }): ReplayOutcome {
  if (result.ok) return "synced";
  switch (result.kind) {
    case "ConflictError":
      return "conflict";
    case "QuotaExceeded":
      return "blocked";
    case "AuthError":
      return "auth";
    default:
      return "retry"; // ServerError / NetworkError — transient, retry next reconnect
  }
}

/** Exponential backoff (capped) for a retryable item by attempt count. */
export function backoffMs(attempts: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(0, attempts));
}

/** Whether a retryable item still has attempts left before it's parked as failed. */
export function canRetry(item: OutboxItem): boolean {
  return item.attempts < MAX_REPLAY_ATTEMPTS;
}

// ── Orchestrator (effects injected — testable without idb/React/network) ───────

export interface ReplayRunners {
  create(input: Extract<OutboxPayload, { kind: "create" }>["input"]): Promise<BookingActionResult>;
  update(input: Extract<OutboxPayload, { kind: "update" }>["input"]): Promise<BookingActionResult>;
  cancel(propertyId: string, id: string): Promise<BookingActionResult>;
  markPaid(propertyId: string, id: string): Promise<BookingActionResult>;
  block(input: Extract<OutboxPayload, { kind: "block" }>["input"]): Promise<OverrideResult>;
}

export interface ReplaySinks {
  /** Item replayed cleanly. `serverBooking` present for create/update/cancel/mark-paid. */
  onSynced(item: OutboxItem, serverBooking?: ActiveBooking): void | Promise<void>;
  /** Sync-time double-booking — capture to sync_conflicts; never drop the entry. */
  onConflict(item: OutboxItem, conflict?: ConflictDetails): void | Promise<void>;
  /** Quota hit (free cap) — won't succeed on retry; park and tell the owner. */
  onBlocked(item: OutboxItem, friendly: string): void | Promise<void>;
  /** Transient failure — keep in queue for the next reconnect. */
  onRetry(item: OutboxItem, error: string): void | Promise<void>;
  /** Session expired mid-batch — stop replaying; the owner must sign in again. */
  onAuthStop(item: OutboxItem): void | Promise<void>;
}

export interface ReplaySummary {
  attempted: number;
  synced: number;
  conflicts: number;
  blocked: number;
  retry: number;
  stopped: boolean; // true if an AuthError halted the batch
}

async function runItem(item: OutboxItem, runners: ReplayRunners) {
  const p = item.payload;
  switch (p.kind) {
    case "create":
      return runners.create(p.input);
    case "update":
      return runners.update(p.input);
    case "cancel":
      return runners.cancel(p.propertyId, p.id);
    case "markPaid":
      return runners.markPaid(p.propertyId, p.id);
    case "block":
      return runners.block(p.input);
  }
}

/**
 * Replay the queue oldest-first. Items already in `conflict` status are skipped
 * (already captured to sync_conflicts). Maintains the local→server id remap so a
 * create that lands re-targets the edits/cancels that follow it. Pure ordering +
 * classification; all I/O is the injected runners/sinks.
 */
export async function replayOutbox(
  items: readonly OutboxItem[],
  runners: ReplayRunners,
  sinks: ReplaySinks,
): Promise<ReplaySummary> {
  const ordered = [...items]
    .filter((i) => i.status !== "conflict")
    .sort((a, b) => a.enqueuedAt - b.enqueuedAt);

  const idMap: Record<string, string> = {};
  const summary: ReplaySummary = {
    attempted: 0,
    synced: 0,
    conflicts: 0,
    blocked: 0,
    retry: 0,
    stopped: false,
  };

  for (const original of ordered) {
    const item: OutboxItem = { ...original, payload: remapPayload(original.payload, idMap) };
    summary.attempted += 1;

    let result: BookingActionResult | OverrideResult;
    try {
      result = await runItem(item, runners);
    } catch {
      // A thrown (network) error is transient — keep and retry next reconnect.
      summary.retry += 1;
      await sinks.onRetry(item, "We couldn't reach the server.");
      continue;
    }

    const outcome = classifyResult(result);
    switch (outcome) {
      case "synced": {
        const serverBooking =
          "booking" in result && result.ok ? result.booking : undefined;
        // Record the local→server id so following ops in this batch re-target.
        const local = targetLocalId(original);
        if (item.payload.kind === "create" && local && serverBooking) {
          idMap[local] = serverBooking.id;
        }
        summary.synced += 1;
        await sinks.onSynced(item, serverBooking);
        break;
      }
      case "conflict": {
        summary.conflicts += 1;
        const conflict = !result.ok && "conflict" in result ? result.conflict : undefined;
        await sinks.onConflict(item, conflict);
        break;
      }
      case "blocked": {
        summary.blocked += 1;
        const friendly = !result.ok && "friendly" in result ? result.friendly : "Limit reached.";
        await sinks.onBlocked(item, friendly);
        break;
      }
      case "auth": {
        summary.stopped = true;
        await sinks.onAuthStop(item);
        return summary; // can't replay anything else without a session
      }
      case "retry": {
        summary.retry += 1;
        const friendly = !result.ok && "friendly" in result ? result.friendly : "Sync failed.";
        await sinks.onRetry(item, friendly);
        break;
      }
    }
  }

  return summary;
}
