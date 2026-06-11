/**
 * IndexedDB handle for offline-first (F8). One database, two stores:
 *   - `outbox`      — queued mutations awaiting replay (keyPath "id").
 *   - `query-cache` — the persisted TanStack Query cache (single keyed blob).
 *
 * Guarded so it's a no-op under SSR / private-mode (no `indexedDB`) — callers
 * fall back to in-memory behaviour and never throw. `idb` is already a dep.
 */
import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "staydocs-offline";
const DB_VERSION = 1;
export const OUTBOX_STORE = "outbox";
export const CACHE_STORE = "query-cache";

let dbPromise: Promise<IDBPDatabase> | null = null;

/** True when IndexedDB exists in this environment (browser, not SSR/jsdom-bare). */
export function idbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

/** Open (once) the offline DB, or null where IndexedDB is unavailable. */
export function getOfflineDB(): Promise<IDBPDatabase> | null {
  if (!idbAvailable()) return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
          db.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.createObjectStore(CACHE_STORE);
        }
      },
    }).catch((err) => {
      // A blocked/failed open shouldn't crash the app — reset so a later call retries.
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}
