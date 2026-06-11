"use server";

/**
 * Offline sync-conflict capture (F8, 02-TRD §6B). When a booking saved offline
 * is replayed on reconnect and the server (Layer 2/3) rejects it as a clash, the
 * entry is NEVER dropped — it's written to `sync_conflicts` and the owner is
 * alerted, reusing the exact F7 conflict-resolution surface (the channels screen
 * lists open conflicts). The owner decides which stay wins.
 *
 * `sync_conflicts` is server-insert only (docs/05 §8 — no INSERT grant for the
 * `authenticated` role), so the row is written with the service-role client. We
 * first confirm the room belongs to the caller through the normal RLS-scoped
 * client, so the privileged write can't be used to plant a conflict in someone
 * else's property. Never throws across the boundary — returns a serializable
 * result, like the booking/override actions.
 */
import { getCurrentUser, getServerClient, getServiceRoleClient } from "@/lib/supabase";
import { createNotification } from "@/lib/notifications";
import type { AppErrorKind } from "@/lib/errors";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The offline booking that lost a race at sync time. */
export interface OfflineConflictInput {
  /** The booking's client_id — used as the conflict's incoming_uid (dedupe key). */
  clientId: string;
  roomId: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  /** The existing booking that blocked it, if the server named one. */
  conflictingBookingId?: string;
}

export type OfflineConflictResult =
  | { ok: true; created: boolean }
  | { ok: false; kind: AppErrorKind; friendly: string };

function fail(kind: AppErrorKind, friendly: string): OfflineConflictResult {
  return { ok: false, kind, friendly };
}

export async function reportOfflineConflict(
  input: OfflineConflictInput,
): Promise<OfflineConflictResult> {
  const user = await getCurrentUser();
  if (!user) return fail("AuthError", "Your session expired. Please sign in again.");

  if (!input.roomId || !DATE_RE.test(input.checkIn) || !DATE_RE.test(input.checkOut)) {
    return fail("ServerError", "We couldn't record that sync conflict.");
  }

  const supabase = await getServerClient();

  // Confirm ownership (RLS scopes rooms to the owner) and resolve the property.
  const { data: room } = await supabase
    .from("rooms")
    .select("id,property_id")
    .eq("id", input.roomId)
    .maybeSingle();
  if (!room) return fail("ServerError", "That room no longer exists.");

  // Dedupe: one open conflict per offline booking (its client_id). RLS lets the
  // owner read their own sync_conflicts, so this check runs on the user client.
  const { data: existing } = await supabase
    .from("sync_conflicts")
    .select("id")
    .eq("incoming_uid", input.clientId)
    .eq("status", "open")
    .maybeSingle();
  if (existing) return { ok: true, created: false };

  // Service-role insert (authenticated has no INSERT grant on sync_conflicts).
  const service = getServiceRoleClient();
  const { error } = await service.from("sync_conflicts").insert({
    property_id: room.property_id,
    channel_id: null, // offline entry, not from an OTA feed
    room_id: input.roomId,
    incoming_uid: input.clientId,
    incoming_guest: input.guestName,
    incoming_check_in: input.checkIn,
    incoming_check_out: input.checkOut,
    conflicting_booking_id: input.conflictingBookingId ?? null,
    status: "open",
    raw_event: { source: "offline_sync" },
  });
  if (error) return fail("ServerError", "We couldn't record that sync conflict.");

  // Alert the owner (server-insert, dedup within 24h). Outcome-word copy only.
  await createNotification(service, {
    ownerId: user.id,
    type: "sync_error",
    title: "Sync conflict — resolve",
    body: "A booking you saved offline clashes with another booking. Choose which one stays.",
    relatedEntityId: input.clientId,
    relatedEntityType: "channel",
  });

  return { ok: true, created: true };
}
