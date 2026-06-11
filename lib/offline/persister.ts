/**
 * IndexedDB persister for the TanStack Query cache (F8 offline reads, 02-TRD
 * §6B): "persist the cache to IndexedDB so the last-known bookings/calendar
 * render instantly on a cold offline launch." Implements the persist-client
 * Persister interface against our offline DB; guarded so SSR / private-mode is a
 * safe no-op (the app just starts cold instead of crashing).
 */
import type { PersistedClient, Persister } from "@tanstack/react-query-persist-client";
import { CACHE_STORE, getOfflineDB } from "./db";

const CACHE_KEY = "tanstack-query";

export function createIDBPersister(): Persister {
  return {
    async persistClient(client: PersistedClient) {
      const db = getOfflineDB();
      if (!db) return;
      try {
        await (await db).put(CACHE_STORE, client, CACHE_KEY);
      } catch {
        // best-effort — losing a persisted snapshot just means a cold start
      }
    },
    async restoreClient() {
      const db = getOfflineDB();
      if (!db) return undefined;
      try {
        return (await (await db).get(CACHE_STORE, CACHE_KEY)) as PersistedClient | undefined;
      } catch {
        return undefined;
      }
    },
    async removeClient() {
      const db = getOfflineDB();
      if (!db) return;
      try {
        await (await db).delete(CACHE_STORE, CACHE_KEY);
      } catch {
        // best-effort
      }
    },
  };
}
