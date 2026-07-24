/**
 * Channel sync orchestrator — SERVER ONLY (02-TRD §5B import, docs/05 §4).
 *
 * Fetches one channel's OTA feed, plans the import purely (import.ts), then
 * executes the plan with a SERVICE-ROLE client (no user session during cron):
 *   - insert/update imported bookings (tagged with the channel source, keyed on
 *     the OTA UID so re-syncs are idempotent);
 *   - on an overlap the DB exclusion constraint forbids — OR a planned conflict —
 *     write a sync_conflicts row + raise a 'sync_error' notification, never drop
 *     the booking and never crash;
 *   - stamp channels.last_synced_at and clear/record channels.sync_error.
 *
 * Both the per-channel route and the connect action call syncChannel; the cron
 * route calls syncAllChannels.
 */
import type { TypedSupabaseClient } from "@/lib/supabase";
import type { Database, BookingSource } from "@/lib/database.types";
import { isExclusionViolation } from "@/lib/availability";
import { roomsAllInProperty } from "@/lib/property-guard";
import { pushDeltasAndKick, type BookingDelta } from "@/lib/channex/deltas";
import { createNotification } from "@/lib/notifications";
import { parseRoomMapping, otaLabel } from "./channels";
import { fetchAndParseFeed } from "./parse";
import { planImport, type ExistingBooking, type ImportPlanItem } from "./import";

type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];

export interface SyncResult {
  channelId: string;
  ok: boolean;
  imported: number;
  updated: number;
  skipped: number;
  conflicts: number;
  /** Friendly error when the whole sync failed (bad link, network, no rooms). */
  error?: string;
}

const BOOKING_COLS = "id,room_id,check_in,check_out,status,channel_reservation_id";

/** Sync one channel. Never throws — a feed failure is recorded on the channel. */
export async function syncChannel(
  supabase: TypedSupabaseClient,
  channel: ChannelRow,
): Promise<SyncResult> {
  const base: SyncResult = { channelId: channel.id, ok: false, imported: 0, updated: 0, skipped: 0, conflicts: 0 };

  const mapping = parseRoomMapping(channel.room_mapping);
  if (!mapping || mapping.roomIds.length === 0) {
    await recordChannelError(supabase, channel.id, "This channel isn't mapped to a room yet.");
    return { ...base, error: "This channel isn't mapped to a room yet." };
  }

  // LAYER 3 (docs/12 P3): the mapping must STILL point only at rooms of this
  // channel's own property — re-checked on EVERY run, not just at connect. A
  // mapping that drifted (a hand-edited row, a restored backup) would otherwise
  // import one property's bookings into another's rooms. Reject and flag it on the
  // channel; never silently write to the wrong room.
  const { data: mappedRooms } = await supabase
    .from("rooms")
    .select("id,property_id")
    .in("id", mapping.roomIds);
  if (!roomsAllInProperty(mappedRooms ?? [], mapping.roomIds, channel.property_id)) {
    const msg = "This calendar is linked to rooms from another property. Reconnect it to fix the mapping.";
    await recordChannelError(supabase, channel.id, msg);
    return { ...base, error: msg };
  }

  // 1. Fetch + parse the OTA feed.
  let events;
  try {
    events = await fetchAndParseFeed(channel.ical_url);
  } catch (err) {
    const msg = friendlyFeedError(err);
    await recordChannelError(supabase, channel.id, msg);
    return { ...base, error: msg };
  }

  // 2. Current non-cancelled bookings in the mapped rooms (the planner's world).
  const { data: existingRows, error: readErr } = await supabase
    .from("bookings")
    .select(BOOKING_COLS)
    .in("room_id", mapping.roomIds)
    .neq("status", "cancelled");
  if (readErr) {
    await recordChannelError(supabase, channel.id, "We couldn't read your current bookings.");
    return { ...base, error: "We couldn't read your current bookings." };
  }
  const existing = (existingRows ?? []) as ExistingBooking[];

  // 3. Plan purely.
  const plan = planImport(events, existing, mapping, channel.channel_type);

  // 4. Execute. We need the owner for notifications.
  const ownerId = await fetchOwnerId(supabase, channel.property_id);
  let imported = 0;
  let updated = 0;
  const guestLabel = `${otaLabel(channel.channel_type)} booking`;
  // CX5 cross-engine push: applied iCal changes alter availability too, so a
  // Channex-connected property must project them to its instant-sync OTAs.
  const ariDeltas: BookingDelta[] = [];

  for (const item of plan.inserts) {
    const placed = await insertImported(supabase, item, channel.channel_type, guestLabel);
    if (placed.outcome === "ok") {
      imported++;
      if (item.roomId) {
        ariDeltas.push({ roomId: item.roomId, checkIn: item.checkIn, checkOut: item.checkOut });
      }
      // New OTA booking landed on the calendar — let the owner know (one per
      // booking, keyed on its id so dedupe never double-alerts on re-sync).
      if (ownerId && placed.bookingId) {
        await createNotification(supabase, {
          ownerId,
          propertyId: channel.property_id,
          type: "booking_new",
          title: "New booking added",
          body: `A ${otaLabel(channel.channel_type)} booking (${item.checkIn} to ${item.checkOut}) was added to your calendar.`,
          relatedEntityId: placed.bookingId,
          relatedEntityType: "booking",
        });
      }
    } else await captureConflict(supabase, channel, ownerId, item);
  }
  for (const item of plan.updates) {
    const ok = await updateImported(supabase, item);
    if (ok === "ok") {
      updated++;
      // Both spans: the OLD nights free up, the NEW nights are taken (same
      // room — updateImported moves dates only).
      const prev = existing.find((b) => b.id === item.existingBookingId);
      if (prev) {
        ariDeltas.push({ roomId: prev.room_id, checkIn: prev.check_in, checkOut: prev.check_out });
        ariDeltas.push({ roomId: prev.room_id, checkIn: item.checkIn, checkOut: item.checkOut });
      }
    } else await captureConflict(supabase, channel, ownerId, item);
  }
  for (const item of plan.conflicts) {
    await captureConflict(supabase, channel, ownerId, item);
  }

  // 5. Stamp success.
  await supabase
    .from("channels")
    .update({ last_synced_at: new Date().toISOString(), sync_error: null })
    .eq("id", channel.id);

  // 6. CX5 (docs/09 CX5 step 2): an MMT booking that arrived by calendar link
  // must reach Airbnb/Booking.com via Channex in seconds. No-op unless this
  // property has an active Channex connection; never throws.
  await pushDeltasAndKick(ariDeltas);

  return {
    channelId: channel.id,
    ok: true,
    imported,
    updated,
    skipped: plan.skips.length,
    conflicts: plan.conflicts.length,
  };
}

/** Sync every auto-sync channel (the cron path). Returns one result per channel. */
export async function syncAllChannels(supabase: TypedSupabaseClient): Promise<SyncResult[]> {
  const { data: channels } = await supabase
    .from("channels")
    .select("*")
    .eq("auto_sync_enabled", true);
  const results: SyncResult[] = [];
  for (const channel of (channels ?? []) as ChannelRow[]) {
    results.push(await syncChannel(supabase, channel));
  }
  return results;
}

// ── execution helpers ─────────────────────────────────────────────────────────

type ExecOutcome = "ok" | "conflict";

/** Insert outcome, carrying the new booking id on success (for the notification). */
type InsertOutcome = { outcome: "ok"; bookingId: string } | { outcome: "conflict"; bookingId?: undefined };

async function insertImported(
  supabase: TypedSupabaseClient,
  item: ImportPlanItem,
  source: BookingSource,
  guestLabel: string,
): Promise<InsertOutcome> {
  if (!item.roomId) return { outcome: "conflict" };
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      room_id: item.roomId,
      guest_name: guestLabel,
      check_in: item.checkIn,
      check_out: item.checkOut,
      source,
      channel_reservation_id: item.key,
      status: "confirmed",
    })
    .select("id")
    .single();
  if (!error && data) return { outcome: "ok", bookingId: data.id };
  // Layer 3 rejected an overlap the plan didn't see (a race) — capture it.
  // Anything else (transient) — also treat as a conflict capture so nothing is dropped.
  return { outcome: "conflict" };
}

async function updateImported(
  supabase: TypedSupabaseClient,
  item: ImportPlanItem,
): Promise<ExecOutcome> {
  if (!item.existingBookingId) return "conflict";
  const { error } = await supabase
    .from("bookings")
    .update({ check_in: item.checkIn, check_out: item.checkOut })
    .eq("id", item.existingBookingId);
  if (!error) return "ok";
  if (isExclusionViolation(error)) return "conflict";
  return "conflict";
}

/**
 * Record an unresolvable import as a sync_conflicts row + a 'sync_error'
 * notification — but only once per (channel, uid) while it stays open, so a daily
 * re-sync doesn't pile up duplicates or re-alert the owner.
 */
async function captureConflict(
  supabase: TypedSupabaseClient,
  channel: ChannelRow,
  ownerId: string | null,
  item: ImportPlanItem,
): Promise<void> {
  const { data: open } = await supabase
    .from("sync_conflicts")
    .select("id")
    .eq("channel_id", channel.id)
    .eq("incoming_uid", item.uid)
    .eq("status", "open")
    .maybeSingle();
  if (open) return; // already captured + already alerted

  const { error: insErr } = await supabase.from("sync_conflicts").insert({
    property_id: channel.property_id,
    channel_id: channel.id,
    room_id: item.roomId ?? null,
    incoming_uid: item.uid,
    incoming_guest: item.summary ?? null,
    incoming_check_in: item.checkIn,
    incoming_check_out: item.checkOut,
    conflicting_booking_id: item.conflictingBookingId ?? null,
    status: "open",
    raw_event: { uid: item.uid, checkIn: item.checkIn, checkOut: item.checkOut, summary: item.summary ?? null },
  });
  if (insErr) return; // a concurrent sync already recorded it — don't double-alert

  if (ownerId) {
    await createNotification(supabase, {
      ownerId,
      propertyId: channel.property_id,
      type: "sync_error",
      title: "Sync conflict — resolve",
      body: `A ${otaLabel(channel.channel_type)} booking (${item.checkIn} to ${item.checkOut}) clashes with an existing booking. Choose which one stays.`,
      relatedEntityId: channel.id,
      relatedEntityType: "channel",
    });
  }
}

async function recordChannelError(
  supabase: TypedSupabaseClient,
  channelId: string,
  message: string,
): Promise<void> {
  await supabase.from("channels").update({ sync_error: message }).eq("id", channelId);
}

async function fetchOwnerId(supabase: TypedSupabaseClient, propertyId: string): Promise<string | null> {
  const { data } = await supabase.from("properties").select("owner_id").eq("id", propertyId).maybeSingle();
  return data?.owner_id ?? null;
}

function friendlyFeedError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("isn't a calendar")) return "That link isn't a calendar feed. Check you copied the iCal/export link.";
  if (msg.includes("too large")) return "That calendar is unusually large — please check the link.";
  if (msg.includes("aborted") || msg.toLowerCase().includes("timeout")) return "The online site didn't respond. We'll try again on the next sync.";
  return "We couldn't reach that calendar link. Check it and try again.";
}
