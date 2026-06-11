"use client";

import { useState } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createIDBPersister } from "@/lib/offline/persister";
import { isDemoMode } from "@/lib/demo-mode";

/**
 * TanStack Query provider (02-TRD §1, §6, §6B). One client per app instance with
 * the offline-first wiring of Phase 11:
 *
 *   - The cache is PERSISTED to IndexedDB so Today / Bookings / Calendar render
 *     instantly on a cold OFFLINE launch (only booking/channels/notifications
 *     queries are persisted; mutations are NOT — the outbox is the durable write
 *     queue). gcTime ≥ maxAge so a query survives long enough to be restored.
 *   - Mutations use networkMode "always" so an offline write still runs its
 *     handler (which enqueues to the outbox) instead of being paused.
 *   - refetchOnReconnect is OFF: the OfflineSyncProvider reconciles the cache
 *     AFTER replaying the queue, so reconnect doesn't refetch and strand the
 *     pending rows before they sync.
 */
const PERSIST_MAX_AGE = 24 * 60 * 60 * 1000; // 24h
const PERSIST_BUSTER = "staydocs-v1"; // bump to discard stale persisted caches
const PERSISTED_PREFIXES = ["bookings", "channels", "notifications"];

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: PERSIST_MAX_AGE,
            retry: 1,
            refetchOnWindowFocus: true,
            refetchOnReconnect: false,
          },
          mutations: { retry: 0, networkMode: "always" },
        },
      }),
  );
  const [persister] = useState(() => createIDBPersister());

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: PERSIST_MAX_AGE,
        buster: PERSIST_BUSTER,
        dehydrateOptions: {
          shouldDehydrateMutation: () => false,
          shouldDehydrateQuery: (query) => {
            // Never persist DEMO data to IndexedDB — it lives in sessionStorage and
            // must not leak into a real owner's cache after demo exit (docs/05 §8).
            if (isDemoMode()) return false;
            const root = query.queryKey?.[0];
            return (
              typeof root === "string" &&
              PERSISTED_PREFIXES.includes(root) &&
              query.state.status === "success"
            );
          },
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
