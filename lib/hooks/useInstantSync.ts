"use client";

/**
 * Instant sync state (CX3) — the settings screen's view of Channex connections,
 * room groups, tier allowance, and the CHANNEX_ENABLED flag, fetched in one
 * server-action round trip (getInstantSyncState — RLS-scoped, flag read
 * server-side where the env var lives).
 *
 * Demo mode returns a seeded, realistic state with ZERO network — matching the
 * demo store's rooms (Sea View / Garden) so the whole demo app tells one story.
 */
import { useQuery } from "@tanstack/react-query";
import { getInstantSyncState, type InstantSyncState } from "@/lib/actions/channex";
import { isDemoMode } from "@/lib/demo-mode";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { instantSyncKeys } from "./keys";

export { instantSyncKeys } from "./keys";

/** Demo fixture: Booking.com already on instant sync; Airbnb on a calendar link. */
export function demoInstantSyncState(): InstantSyncState {
  return {
    ok: true,
    enabled: true,
    tier: "pro",
    limit: 1,
    used: 1,
    properties: [
      {
        id: "demo-property",
        name: "Seaview Homestay",
        connection: {
          status: "active",
          activeOtas: ["booking"],
          lastFullSyncAt: new Date(Date.now() - 90_000).toISOString(),
          syncError: null,
        },
        roomTypes: [
          {
            id: "demo-room-type",
            name: "Deluxe room",
            roomIds: ["demo-room-sea", "demo-room-garden"],
            occupancy: 2,
            baseRate: 1800,
            live: true,
          },
        ],
      },
    ],
  };
}

async function fetchInstantSync(): Promise<InstantSyncState> {
  if (isDemoMode()) return demoInstantSyncState();
  return getInstantSyncState();
}

export function useInstantSync() {
  const propertyId = useActivePropertyId();
  return useQuery({
    queryKey: instantSyncKeys.forProperty(propertyId),
    queryFn: fetchInstantSync,
  });
}
