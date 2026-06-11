/**
 * The offline write queue (F8, 02-TRD §6B) — an IndexedDB-backed outbox. Booking
 * mutations made with no connection apply optimistically and land here; the
 * OfflineSyncProvider drains it on reconnect via lib/offline/replay.ts.
 *
 * Best-effort and guarded: where IndexedDB is unavailable (SSR / private mode)
 * every call is a safe no-op, so the app degrades to online-only rather than
 * crashing. A tiny pub/sub lets the UI badge the pending count without polling.
 */
import { cryptoId } from "@/lib/hooks/optimistic";
import { getOfflineDB, idbAvailable, OUTBOX_STORE } from "./db";
import type { OutboxItem, OutboxPayload, OutboxStatus } from "./types";

type Listener = (count: number) => void;
const listeners = new Set<Listener>();

function notify(count: number): void {
  listeners.forEach((l) => l(count));
}

/** Subscribe to the pending-item count (fires on every queue change). Returns an unsubscribe. */
export function subscribeOutbox(listener: Listener): () => void {
  listeners.add(listener);
  void countPending().then(listener);
  return () => listeners.delete(listener);
}

/** Add a mutation to the queue. Returns the stored item (or null if IDB is unavailable). */
export async function enqueue(clientId: string, payload: OutboxPayload): Promise<OutboxItem | null> {
  const item: OutboxItem = {
    id: cryptoId(),
    clientId,
    payload,
    status: "pending",
    attempts: 0,
    enqueuedAt: Date.now(),
  };
  const db = getOfflineDB();
  if (!db) return null;
  try {
    await (await db).put(OUTBOX_STORE, item);
    notify(await countPending());
    return item;
  } catch {
    return null;
  }
}

/** All queued items, oldest-first. Empty where IDB is unavailable. */
export async function allItems(): Promise<OutboxItem[]> {
  const db = getOfflineDB();
  if (!db) return [];
  try {
    const items = (await (await db).getAll(OUTBOX_STORE)) as OutboxItem[];
    return items.sort((a, b) => a.enqueuedAt - b.enqueuedAt);
  } catch {
    return [];
  }
}

/** Items still needing a reception owner's attention or replay (everything except resolved). */
export async function countPending(): Promise<number> {
  const items = await allItems();
  return items.filter((i) => i.status === "pending" || i.status === "syncing" || i.status === "failed").length;
}

/** Count of items parked in `conflict` (surface in the channels conflict UI). */
export async function countConflicts(): Promise<number> {
  const items = await allItems();
  return items.filter((i) => i.status === "conflict").length;
}

/** Patch an item's status/attempts/error in place. */
export async function updateItem(
  id: string,
  patch: Partial<Pick<OutboxItem, "status" | "attempts" | "lastError">>,
): Promise<void> {
  const db = getOfflineDB();
  if (!db) return;
  try {
    const conn = await db;
    const current = (await conn.get(OUTBOX_STORE, id)) as OutboxItem | undefined;
    if (!current) return;
    await conn.put(OUTBOX_STORE, { ...current, ...patch });
    notify(await countPending());
  } catch {
    // best-effort
  }
}

/** Mark an item failed-and-retryable, bumping its attempt count. */
export async function bumpAttempt(item: OutboxItem, status: OutboxStatus, error?: string): Promise<void> {
  await updateItem(item.id, { status, attempts: item.attempts + 1, lastError: error });
}

/** Remove a replayed (or resolved) item from the queue. */
export async function removeItem(id: string): Promise<void> {
  const db = getOfflineDB();
  if (!db) return;
  try {
    await (await db).delete(OUTBOX_STORE, id);
    notify(await countPending());
  } catch {
    // best-effort
  }
}

/** Clear the whole queue (used on sign-out / demo exit so a fresh owner starts clean). */
export async function clearOutbox(): Promise<void> {
  if (!idbAvailable()) return;
  const db = getOfflineDB();
  if (!db) return;
  try {
    await (await db).clear(OUTBOX_STORE);
    notify(0);
  } catch {
    // best-effort
  }
}
