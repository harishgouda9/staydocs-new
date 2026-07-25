/**
 * Shared booking contracts — used by BOTH the client (Quick Add form, React
 * Query mutations, demo store) and the server action. No server-only imports
 * here, so it is safe to import from Client Components.
 *
 * The server action never throws across the RPC boundary (Next redacts thrown
 * errors in production); instead it returns a serializable `BookingActionResult`
 * and the client reconstructs a typed `BookingConflictError` via
 * `unwrapBookingResult`. One conflict shape, rendered identically whether the
 * block came from the demo store, Layer 2, or Layer 3.
 */
import { z } from "zod";
import { AppError, ConflictError, type AppErrorKind } from "./errors";
import type { BookingLike } from "./availability";
import type { BookingSource, BookingStatus } from "./database.types";
import { formatDateIN } from "./utils";

export const BOOKING_SOURCES = [
  "walk_in",
  "call",
  "direct",
  "airbnb",
  "booking",
  "agoda",
  "mmt",
] as const satisfies readonly BookingSource[];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validated booking input — the form resolver AND the server re-parse the same
 * schema (never trust the client; 02-TRD §7). Only guest name + room + dates are
 * required (F1: add in under 30s); everything else is optional. `source` is kept
 * required (the form/demo always supply it) so the zod input and output types
 * line up for `zodResolver` — defaults live in the form's `defaultValues`.
 */
export const bookingInputSchema = z
  .object({
    clientId: z.string().uuid().optional(),
    // The property this write is FOR — captured when the form opened (docs/12 P3
    // Layer 1), so switching properties mid-flow cannot silently retarget the
    // save. The server re-proves the room belongs to it (Layer 2); it is never
    // inferred from roomId.
    propertyId: z.string().min(1, "Reopen the form and try again."),
    // A non-empty id, not strictly a UUID: the room dropdown supplies real room
    // UUIDs when signed in but the demo store's ids ("demo-room-…") in demo mode.
    // Room ownership/existence is the server's authority (FK + RLS), so a stricter
    // format check would only reject a value the form itself offered.
    roomId: z.string().min(1, "Pick a room."),
    guestName: z.string().trim().min(1, "Enter the guest's name."),
    checkIn: z.string().regex(DATE_RE, "Pick a check-in date."),
    checkOut: z.string().regex(DATE_RE, "Pick a check-out date."),
    guestPhone: z.string().trim().optional(),
    totalGuests: z.number().int().positive().optional(),
    totalAmount: z.number().nonnegative().optional(),
    paidAmount: z.number().nonnegative().optional(),
    source: z.enum(BOOKING_SOURCES),
    notes: z.string().trim().max(500, "Keep the note under 500 characters.").optional(),
    // Did the guest agree at check-in to a message after they leave? (docs/12 P5
    // Part C.) Consent is EXPLICIT: absent/undefined means no, and the feedback
    // cron only ever messages a booking with this set true.
    feedbackOptIn: z.boolean().optional(),
  })
  .refine((v) => v.checkOut > v.checkIn, {
    message: "Check-out has to be after check-in.",
    path: ["checkOut"],
  });

export type BookingInput = z.infer<typeof bookingInputSchema>;

/** Input for editing an existing booking — id plus all mutable fields. */
export type UpdateBookingInput = BookingInput & { id: string };

/** A room as loaded for the shell, dropdown, and availability math. */
export interface RoomRow {
  id: string;
  name: string;
  capacity: number;
  default_price: number;
}

/** Owner-editable room fields (Settings → Rooms). */
export interface RoomInput {
  name: string;
  capacity: number;
  defaultPrice: number;
}

/** Serializable outcome of a room create/update — safe to return from a server action. */
export type RoomActionResult =
  | { ok: true; room: RoomRow }
  | { ok: false; kind: AppErrorKind; friendly: string };

/**
 * Boundary validation for a room write — PURE, shared verbatim by the demo
 * store and the server action so both modes reject the same inputs with the
 * same copy.
 */
export function normalizeRoomInput(
  input: RoomInput,
): { ok: true; value: RoomInput } | { ok: false; friendly: string } {
  const name = input.name.trim();
  if (!name) return { ok: false, friendly: "Give the room a name." };
  if (name.length > 60) return { ok: false, friendly: "Keep the room name under 60 characters." };

  const capacity = Math.trunc(Number(input.capacity));
  if (!Number.isFinite(capacity) || capacity < 1 || capacity > 20) {
    return { ok: false, friendly: "Guests per room should be between 1 and 20." };
  }

  const defaultPrice = Number(input.defaultPrice);
  if (!Number.isFinite(defaultPrice) || defaultPrice < 0) {
    return { ok: false, friendly: "Enter a valid price." };
  }

  return { ok: true, value: { name, capacity, defaultPrice } };
}

/**
 * A non-cancelled booking as rendered on Today and fed to the conflict engine.
 * Structurally satisfies `BookingLike`. `_pending` marks an optimistic row not
 * yet confirmed by the server.
 */
export interface ActiveBooking {
  id: string;
  client_id: string | null;
  room_id: string;
  room_name: string;
  guest_name: string;
  guest_phone: string | null;
  total_guests: number | null;
  check_in: string;
  check_out: string;
  total_amount: number | null;
  paid_amount: number | null;
  source: BookingSource;
  status: BookingStatus;
  /** Free-text owner note about the guest/stay (bookings.notes). */
  notes?: string | null;
  /** Optimistic row not yet confirmed by the server (online save in flight). */
  _pending?: boolean;
  /** Saved offline and queued — syncs on reconnect (F8, 02-TRD §6B). */
  _pendingSync?: boolean;
  /** A queued change hit a sync-time conflict — needs the owner's attention. */
  _needsAttention?: boolean;
  /** Demo-only: a seeded sample booking (excluded from the demo→account import). */
  _demoSeed?: boolean;
}

/**
 * An owner day-override (05-BACKEND-SCHEMA §3). One row per (room, date): the
 * owner can block the night and/or set a price for it. A blocked date counts as
 * unavailable in the SAME availability math a booking does.
 */
export interface DayOverride {
  id: string;
  room_id: string;
  date: string;
  price_override: number | null;
  is_blocked: boolean | null;
  note: string | null;
}

/** Everything Today, the calendar, and the form need from one fetch (real or demo). */
export interface BookingsData {
  rooms: RoomRow[];
  bookings: ActiveBooking[];
  overrides: DayOverride[];
}

/**
 * Apply the same change to one or more dates of a room (block/unblock and/or set
 * a price). The calendar's ActionPanel sends the current selection here.
 */
export interface OverrideInput {
  /** Captured when the calendar panel opened (docs/12 P3 Layer 1). */
  propertyId: string;
  roomId: string;
  dates: string[];
  /** Block (true) / unblock (false) the nights, or leave unchanged (undefined). */
  isBlocked?: boolean;
  /** Per-night price, or null to clear it. Leave undefined to keep as-is. */
  priceOverride?: number | null;
  /** Optional independent note for each selected date. Empty string clears. */
  note?: string | null;
}

/** Serializable outcome of an override write — safe to return from a server action. */
export type OverrideResult =
  | { ok: true; overrides: DayOverride[] }
  | { ok: false; kind: AppErrorKind; friendly: string };

/** Blocked dates grouped by room id — feeds the availability/Quick Add filter. */
export function blockedDatesByRoom(overrides: readonly DayOverride[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const o of overrides) {
    if (!o.is_blocked) continue;
    const list = map.get(o.room_id);
    if (list) list.push(o.date);
    else map.set(o.room_id, [o.date]);
  }
  return map;
}

/** Details of the booking that blocked a save — drives the conflict banner. */
export interface ConflictDetails {
  bookingId: string;
  roomId: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
}

/** Serializable outcome of a create/update — safe to return from a server action. */
export type BookingActionResult =
  | { ok: true; booking: ActiveBooking }
  | { ok: false; kind: AppErrorKind; friendly: string; conflict?: ConflictDetails };

/** Friendly, sentence-case conflict copy (04-UIUX-BRIEF §3 — no exclamation). */
export function conflictCopy(guestName: string, checkIn: string, checkOut: string): string {
  return `That room is taken ${formatDateIN(checkIn)}–${formatDateIN(checkOut)} by ${guestName}.`;
}

/** Build the standard conflict failure from the blocking booking. */
export function conflictResult(blocker: BookingLike): BookingActionResult {
  return {
    ok: false,
    kind: "ConflictError",
    friendly: conflictCopy(blocker.guest_name, blocker.check_in, blocker.check_out),
    conflict: {
      bookingId: blocker.id,
      roomId: blocker.room_id,
      guestName: blocker.guest_name,
      checkIn: blocker.check_in,
      checkOut: blocker.check_out,
    },
  };
}

/** A ConflictError that also carries the blocking booking for the UI. */
export class BookingConflictError extends ConflictError {
  readonly conflict?: ConflictDetails;
  constructor(friendly: string, conflict?: ConflictDetails) {
    super(friendly);
    this.conflict = conflict;
  }
}

/**
 * Turn a server/demo result into the saved booking, or throw the matching typed
 * error so React Query's `onError` can roll back the optimistic row.
 */
export function unwrapBookingResult(result: BookingActionResult): ActiveBooking {
  if (result.ok) return result.booking;
  if (result.kind === "ConflictError") {
    throw new BookingConflictError(result.friendly, result.conflict);
  }
  throw new AppError(result.kind, result.friendly);
}

/** Turn a server/demo room result into the saved room, or throw the typed error. */
export function unwrapRoomResult(result: RoomActionResult): RoomRow {
  if (result.ok) return result.room;
  throw new AppError(result.kind, result.friendly);
}
