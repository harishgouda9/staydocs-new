"use server";

/**
 * Conflict-checked booking writes (02-TRD §3, 03-APP-FLOW Flow B). Every
 * create/edit passes through here. Three layers guard a double-booking:
 *
 *   Layer 2 (this file) — re-read the room's non-cancelled bookings and reject
 *     an overlap with a friendly ConflictError before writing.
 *   Layer 3 (Postgres)  — the `no_double_booking` exclusion constraint makes an
 *     overlapping INSERT physically impossible even if two devices save the same
 *     instant. A single INSERT is its own transaction, so the constraint check
 *     is atomic — that is the real race guarantee; Layer 2 just produces nicer
 *     copy and the conflicting guest's details on the fast path.
 *
 * Errors are NEVER thrown across the action boundary (Next redacts them in prod)
 * — we return a serializable BookingActionResult. `client_id` makes replay
 * idempotent for the offline queue (F8): the same client_id never inserts twice.
 */
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import {
  bookingInputSchema,
  conflictResult,
  type ActiveBooking,
  type BookingActionResult,
  type BookingInput,
} from "@/lib/bookings";
import { isExclusionViolation, isUniqueViolation } from "@/lib/availability";
import type { BookingSource, BookingStatus } from "@/lib/database.types";

const BOOKING_COLUMNS =
  "id,client_id,room_id,guest_name,guest_phone,total_guests,check_in,check_out,total_amount,paid_amount,source,status";

interface BookingRow {
  id: string;
  client_id: string | null;
  room_id: string;
  guest_name: string;
  guest_phone: string | null;
  total_guests: number | null;
  check_in: string;
  check_out: string;
  total_amount: number | null;
  paid_amount: number | null;
  source: BookingSource;
  status: BookingStatus;
}

function authFailure(): BookingActionResult {
  return { ok: false, kind: "AuthError", friendly: "Your session expired. Please sign in again." };
}
function serverFailure(friendly = "We couldn't save that booking. Please try again."): BookingActionResult {
  return { ok: false, kind: "ServerError", friendly };
}

function toActiveBooking(row: BookingRow, roomName: string): ActiveBooking {
  return { ...row, room_name: roomName };
}

/**
 * Create a booking after a fresh availability re-check (Layer 2). Maps a Layer-3
 * exclusion violation (a lost race) to the same ConflictError, and replays the
 * same client_id idempotently.
 */
export async function createBooking(input: BookingInput): Promise<BookingActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();

  const parsed = bookingInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, kind: "ServerError", friendly: parsed.error.issues[0]?.message ?? "Check the booking details." };
  }
  const data = parsed.data;
  const supabase = await getServerClient();

  // Idempotent replay: a queued booking that already landed must not double-insert.
  if (data.clientId) {
    const { data: existing } = await supabase
      .from("bookings")
      .select(BOOKING_COLUMNS)
      .eq("client_id", data.clientId)
      .maybeSingle();
    if (existing) {
      const roomName = await fetchRoomName(supabase, existing.room_id);
      return { ok: true, booking: toActiveBooking(existing as BookingRow, roomName) };
    }
  }

  // Confirm the room exists and is the owner's (RLS also enforces this), and grab
  // its name for the returned row.
  const { data: room } = await supabase
    .from("rooms")
    .select("id,name")
    .eq("id", data.roomId)
    .maybeSingle();
  if (!room) return serverFailure("That room no longer exists.");

  // Layer 2 — re-check availability against the live, non-cancelled rows.
  const blocker = await findServerConflict(supabase, data.roomId, data.checkIn, data.checkOut);
  if (blocker) return conflictResult(blocker);

  const { data: inserted, error } = await supabase
    .from("bookings")
    .insert({
      client_id: data.clientId ?? null,
      room_id: data.roomId,
      guest_name: data.guestName,
      guest_phone: data.guestPhone || null,
      total_guests: data.totalGuests ?? null,
      check_in: data.checkIn,
      check_out: data.checkOut,
      total_amount: data.totalAmount ?? null,
      paid_amount: data.paidAmount ?? null,
      source: data.source,
      status: "confirmed",
    })
    .select(BOOKING_COLUMNS)
    .single();

  if (error) {
    // Layer 3 — the DB rejected an overlap (a race Layer 2 didn't see). Fetch the
    // blocker for friendly copy.
    if (isExclusionViolation(error)) {
      const raced = await findServerConflict(supabase, data.roomId, data.checkIn, data.checkOut);
      if (raced) return conflictResult(raced);
      return { ok: false, kind: "ConflictError", friendly: "That room was just booked for those dates." };
    }
    // A racing replay of the same client_id won — return that booking.
    if (isUniqueViolation(error) && data.clientId) {
      const { data: existing } = await supabase
        .from("bookings")
        .select(BOOKING_COLUMNS)
        .eq("client_id", data.clientId)
        .maybeSingle();
      if (existing) return { ok: true, booking: toActiveBooking(existing as BookingRow, room.name) };
    }
    return serverFailure();
  }

  return { ok: true, booking: toActiveBooking(inserted as BookingRow, room.name) };
}

export interface UpdateBookingInput extends BookingInput {
  id: string;
}

/** Edit a booking, re-checking availability while excluding the booking itself. */
export async function updateBooking(input: UpdateBookingInput): Promise<BookingActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();

  const parsed = bookingInputSchema.safeParse(input);
  if (!parsed.success || !input.id) {
    return { ok: false, kind: "ServerError", friendly: parsed.success ? "Missing booking." : parsed.error.issues[0]?.message ?? "Check the booking details." };
  }
  const data = parsed.data;
  const supabase = await getServerClient();

  const { data: room } = await supabase
    .from("rooms")
    .select("id,name")
    .eq("id", data.roomId)
    .maybeSingle();
  if (!room) return serverFailure("That room no longer exists.");

  const blocker = await findServerConflict(supabase, data.roomId, data.checkIn, data.checkOut, input.id);
  if (blocker) return conflictResult(blocker);

  const { data: updated, error } = await supabase
    .from("bookings")
    .update({
      room_id: data.roomId,
      guest_name: data.guestName,
      guest_phone: data.guestPhone || null,
      total_guests: data.totalGuests ?? null,
      check_in: data.checkIn,
      check_out: data.checkOut,
      total_amount: data.totalAmount ?? null,
      paid_amount: data.paidAmount ?? null,
      source: data.source,
    })
    .eq("id", input.id)
    .select(BOOKING_COLUMNS)
    .single();

  if (error) {
    if (isExclusionViolation(error)) {
      const raced = await findServerConflict(supabase, data.roomId, data.checkIn, data.checkOut, input.id);
      if (raced) return conflictResult(raced);
      return { ok: false, kind: "ConflictError", friendly: "That room was just booked for those dates." };
    }
    return serverFailure();
  }

  return { ok: true, booking: toActiveBooking(updated as BookingRow, room.name) };
}

/**
 * Mark a booking's balance fully paid (B2). Sets paid_amount = total_amount. A
 * null total means nothing is owed, so paid is left untouched. Mirrors
 * cancelBooking's shape — never throws, returns a serializable result.
 */
export async function markBalancePaid(id: string): Promise<BookingActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();
  if (!id) return serverFailure("Missing booking.");

  const supabase = await getServerClient();

  const { data: current } = await supabase
    .from("bookings")
    .select(BOOKING_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (!current) return serverFailure("That booking is gone.");

  const row = current as BookingRow;
  // Nothing owed (no total recorded) — return the row unchanged.
  if (row.total_amount == null) {
    const roomName = await fetchRoomName(supabase, row.room_id);
    return { ok: true, booking: toActiveBooking(row, roomName) };
  }

  const { data: updated, error } = await supabase
    .from("bookings")
    .update({ paid_amount: row.total_amount })
    .eq("id", id)
    .select(BOOKING_COLUMNS)
    .single();

  if (error || !updated) return serverFailure("We couldn't update that payment. Please try again.");
  const roomName = await fetchRoomName(supabase, updated.room_id);
  return { ok: true, booking: toActiveBooking(updated as BookingRow, roomName) };
}

/** Cancel a booking — a status change, never a delete (F1). */
export async function cancelBooking(id: string): Promise<BookingActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();
  if (!id) return serverFailure("Missing booking.");

  const supabase = await getServerClient();
  const { data: updated, error } = await supabase
    .from("bookings")
    .update({ status: "cancelled" })
    .eq("id", id)
    .select(BOOKING_COLUMNS)
    .single();

  if (error || !updated) return serverFailure("We couldn't cancel that booking. Please try again.");
  const roomName = await fetchRoomName(supabase, updated.room_id);
  return { ok: true, booking: toActiveBooking(updated as BookingRow, roomName) };
}

// ── helpers ───────────────────────────────────────────────────────────────────

type ServerClient = Awaited<ReturnType<typeof getServerClient>>;

/**
 * The first non-cancelled booking overlapping [checkIn, checkOut) in `roomId`,
 * using the half-open overlap predicate as SQL: existing.check_in < new.check_out
 * AND existing.check_out > new.check_in (02-TRD §3).
 */
async function findServerConflict(
  supabase: ServerClient,
  roomId: string,
  checkIn: string,
  checkOut: string,
  excludeId?: string,
) {
  let query = supabase
    .from("bookings")
    .select("id,room_id,guest_name,check_in,check_out,status")
    .eq("room_id", roomId)
    .neq("status", "cancelled")
    .lt("check_in", checkOut)
    .gt("check_out", checkIn)
    .limit(1);
  if (excludeId) query = query.neq("id", excludeId);
  const { data } = await query.maybeSingle();
  return data ?? null;
}

async function fetchRoomName(supabase: ServerClient, roomId: string): Promise<string> {
  const { data } = await supabase.from("rooms").select("name").eq("id", roomId).maybeSingle();
  return data?.name ?? "";
}
