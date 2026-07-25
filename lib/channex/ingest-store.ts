/**
 * The real IngestStore — lib/channex/ingest.ts's I/O boundary implemented over
 * the SERVICE-ROLE client (docs/07 §3.2; webhook processing has no user
 * session, mirroring lib/ical/sync.ts). Every query is scoped by property/room
 * explicitly because the service key ignores RLS.
 *
 * The only error classification here is the deliberate one: `exclusion` is set
 * from isExclusionViolation (Postgres SQLSTATE 23P01 — the no_double_booking
 * constraint) and NOTHING else; other failures surface to the orchestrator as
 * plain errors so they are recorded as outcome 'error', never mislabeled as a
 * calendar conflict.
 */
import { getServiceRoleClient, type TypedSupabaseClient } from "@/lib/supabase";
import { isExclusionViolation, isUniqueViolation } from "@/lib/availability";
import { createNotification, type CreateNotificationInput } from "@/lib/notifications";
import { enqueueAri, processOutbox } from "@/lib/channex/outbox";
import { roomsAllInProperty } from "@/lib/property-guard";
import type {
  BeginRevisionRow,
  ConflictRow,
  IngestOutcome,
  IngestStore,
  InsertBookingRow,
  MoveBookingPatch,
  RoomTypeRef,
  StoredBooking,
  WriteResult,
} from "@/lib/channex/ingest";
import type { BookingSource } from "@/lib/database.types";

const STORED_COLS = "id,room_id,check_in,check_out,status,source,channel_reservation_id";

async function propertyRoomIds(
  client: TypedSupabaseClient,
  propertyId: string,
): Promise<string[]> {
  const { data, error } = await client.from("rooms").select("id").eq("property_id", propertyId);
  if (error) throw error;
  return (data ?? []).map((r) => r.id);
}

export function supabaseIngestStore(
  client: TypedSupabaseClient = getServiceRoleClient(),
): IngestStore {
  return {
    async connectionProperty(channexPropertyId: string): Promise<string | null> {
      const { data, error } = await client
        .from("channex_connections")
        .select("property_id,status")
        .eq("channex_property_id", channexPropertyId)
        .maybeSingle();
      if (error) throw error;
      return data && data.status !== "disabled" ? data.property_id : null;
    },

    async beginRevision(row: BeginRevisionRow): Promise<"inserted" | "duplicate"> {
      const { error } = await client.from("channex_booking_revisions").insert({
        revision_id: row.revisionId,
        channex_booking_id: row.channexBookingId,
        property_id: row.propertyId,
        kind: row.kind,
        outcome: "received",
        raw: (row.raw ?? null) as Record<string, unknown> | null,
      });
      if (!error) return "inserted";
      if (isUniqueViolation(error)) return "duplicate"; // the PK replay no-op
      throw error;
    },

    async finishRevision(
      revisionId: string,
      outcome: IngestOutcome,
      bookingId: string | null,
    ): Promise<void> {
      const { error } = await client
        .from("channex_booking_revisions")
        .update({ outcome, staydocs_booking_id: bookingId })
        .eq("revision_id", revisionId);
      if (error) throw error;
    },

    async roomTypes(propertyId: string): Promise<RoomTypeRef[]> {
      const { data, error } = await client
        .from("channex_room_types")
        .select("channex_room_type_id,room_ids")
        .eq("property_id", propertyId);
      if (error) throw error;
      const withType = (data ?? []).filter((t) => t.channex_room_type_id !== null);
      if (withType.length === 0) return [];

      // LAYER 3 (docs/12 P3): re-verify EVERY group's rooms still belong to this
      // property on every ingest run — mirrors lib/ical/sync.ts re-checking a
      // channel's room_mapping on every sync. createRoomTypeGroup validates this
      // at creation and a DB trigger (0010) backstops it, but a group that still
      // drifted (a hand-edited row, a restored backup) must be dropped here
      // rather than trusted: `applyStays` then treats it exactly like an
      // unmapped category — parked + flagged — never a wrong-property write.
      const allRoomIds = Array.from(new Set(withType.flatMap((t) => t.room_ids)));
      const { data: rooms, error: roomsError } = await client
        .from("rooms")
        .select("id,property_id")
        .in("id", allRoomIds);
      if (roomsError) throw roomsError;

      return withType
        .filter((t) => roomsAllInProperty(rooms ?? [], t.room_ids, propertyId))
        .map((t) => ({
          channexRoomTypeId: t.channex_room_type_id as string,
          roomIds: t.room_ids,
        }));
    },

    async bookingsInRooms(roomIds: readonly string[]): Promise<StoredBooking[]> {
      if (roomIds.length === 0) return [];
      const { data, error } = await client
        .from("bookings")
        .select(STORED_COLS)
        .in("room_id", [...roomIds])
        .neq("status", "cancelled");
      if (error) throw error;
      return (data ?? []) as StoredBooking[];
    },

    async bookingsByKeyPrefix(propertyId: string, prefix: string): Promise<StoredBooking[]> {
      const roomIds = await propertyRoomIds(client, propertyId);
      if (roomIds.length === 0) return [];
      const { data, error } = await client
        .from("bookings")
        .select(STORED_COLS)
        .in("room_id", roomIds)
        .neq("status", "cancelled")
        .like("channel_reservation_id", `${prefix}%`);
      if (error) throw error;
      return (data ?? []) as StoredBooking[];
    },

    async adoptionCandidates(
      propertyId: string,
      source: BookingSource,
      checkIn: string,
      checkOut: string,
    ): Promise<StoredBooking[]> {
      const roomIds = await propertyRoomIds(client, propertyId);
      if (roomIds.length === 0) return [];
      const { data, error } = await client
        .from("bookings")
        .select(STORED_COLS)
        .in("room_id", roomIds)
        .neq("status", "cancelled")
        .eq("source", source)
        .eq("check_in", checkIn)
        .eq("check_out", checkOut)
        .like("channel_reservation_id", `${source}:%`);
      if (error) throw error;
      return (data ?? []) as StoredBooking[];
    },

    async adoptBooking(id: string, newKey: string): Promise<boolean> {
      const { error } = await client
        .from("bookings")
        .update({ channel_reservation_id: newKey })
        .eq("id", id);
      return !error;
    },

    async insertBooking(row: InsertBookingRow): Promise<WriteResult<string>> {
      const { data, error } = await client
        .from("bookings")
        .insert({
          room_id: row.roomId,
          guest_name: row.guestName,
          guest_phone: row.guestPhone,
          total_guests: row.totalGuests,
          check_in: row.checkIn,
          check_out: row.checkOut,
          total_amount: row.totalAmount,
          source: row.source,
          channel_reservation_id: row.channelReservationId,
          status: "confirmed",
        })
        .select("id")
        .single();
      if (error || !data) return { ok: false, exclusion: isExclusionViolation(error) };
      return { ok: true, id: data.id };
    },

    async moveBooking(id: string, patch: MoveBookingPatch): Promise<WriteResult> {
      const { error } = await client
        .from("bookings")
        .update({
          room_id: patch.roomId,
          check_in: patch.checkIn,
          check_out: patch.checkOut,
          guest_name: patch.guestName,
          guest_phone: patch.guestPhone,
          total_guests: patch.totalGuests,
          ...(patch.totalAmount !== undefined ? { total_amount: patch.totalAmount } : {}),
        })
        .eq("id", id);
      if (error) return { ok: false, exclusion: isExclusionViolation(error) };
      return { ok: true };
    },

    async cancelBooking(id: string): Promise<boolean> {
      const { data, error } = await client
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("id", id)
        .neq("status", "cancelled")
        .select("id");
      if (error) return false;
      return (data ?? []).length > 0;
    },

    async hasOpenConflict(propertyId: string, uid: string): Promise<boolean> {
      // channel_id is null for instant-sync conflicts, so the iCal engine's
      // (channel, uid) unique index can't dedupe — key on (property, uid) here.
      const { data, error } = await client
        .from("sync_conflicts")
        .select("id")
        .eq("property_id", propertyId)
        .eq("incoming_uid", uid)
        .eq("status", "open")
        .limit(1);
      if (error) throw error;
      return (data ?? []).length > 0;
    },

    async insertConflict(row: ConflictRow): Promise<void> {
      const { error } = await client.from("sync_conflicts").insert({
        property_id: row.propertyId,
        channel_id: null,
        room_id: row.roomId,
        incoming_uid: row.incomingUid,
        incoming_guest: row.incomingGuest,
        incoming_check_in: row.checkIn,
        incoming_check_out: row.checkOut,
        conflicting_booking_id: row.conflictingBookingId,
        status: "open",
        raw_event: row.raw,
      });
      if (error) throw error;
    },

    async ownerId(propertyId: string): Promise<string | null> {
      const { data } = await client
        .from("properties")
        .select("owner_id")
        .eq("id", propertyId)
        .maybeSingle();
      return data?.owner_id ?? null;
    },

    async notify(input: CreateNotificationInput): Promise<void> {
      await createNotification(client, input); // best-effort + 24h dedupe inside
    },

    async enqueueAvailability(
      propertyId: string,
      dateFrom: string,
      dateTo: string,
      channexRoomTypeId: string | null,
    ): Promise<void> {
      await enqueueAri(
        { propertyId, kind: "availability", dateFrom, dateTo, channexRoomTypeId },
        client,
      );
    },

    async kickOutbox(propertyId: string): Promise<void> {
      try {
        await processOutbox(propertyId, client);
      } catch {
        // The pg_cron sweeper retries pending rows — ingest must never fail on push.
      }
    },
  };
}
