/**
 * Channex inbound ingest — the CONTRACT + pure protocol layer (docs/07 §3.2,
 * 09 CX4). This file has no I/O: the webhook envelope schema, the constant-time
 * shared-secret check, the cross-engine reservation-key namespace, the pure
 * revision normalizer, and the `IngestStore` contract the orchestrator
 * (ingest-run.ts) drives. The real store lives in ingest-store.ts over the
 * service-role client; the tests drive everything with in-memory fakes.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { BookingSource, BookingStatus } from "@/lib/database.types";
import type { ChannexBookingRevision, ChannexClient } from "@/lib/channex/client";
import type { CreateNotificationInput } from "@/lib/notifications";
import { otaLabel } from "@/lib/ical/channels";

// ── Webhook shape + shared-secret verification ───────────────────────────────

export const CHANNEX_SECRET_HEADER = "x-staydocs-channex-secret";

/**
 * Constant-time shared-secret check (docs/07 §2: Channex has no HMAC — a custom
 * header + HTTPS). Both sides are hashed first so `timingSafeEqual` always
 * compares equal-length buffers; a missing server secret never accepts.
 */
export function verifyWebhookSecret(
  provided: string | null,
  expected: string | undefined,
): boolean {
  if (!expected) return false;
  const a = createHash("sha256").update(provided ?? "").digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** The envelope Channex POSTs — only the fields we read; payload stays opaque. */
export const webhookEventSchema = z.object({
  event: z.string().min(1),
  property_id: z.string().nullish(),
  user_id: z.union([z.string(), z.number()]).nullish(),
  payload: z.record(z.string(), z.unknown()).nullish(),
});
export type WebhookEvent = z.infer<typeof webhookEventSchema>;

/** The revision id a booking-family event points at (spelling varies). */
export function revisionIdFromPayload(
  payload: Record<string, unknown> | null | undefined,
): string | null {
  if (!payload) return null;
  return str(payload.revision_id) ?? str(payload.booking_revision_id) ?? str(payload.id);
}

// ── Reservation keys — the cross-engine namespace ────────────────────────────

/**
 * Channex keys are prefixed `channex:` so they can NEVER collide with the iCal
 * engine's `channelType:uid` keys in the same channel_reservation_id column.
 * A multi-room OTA booking places one stay per room entry; extras get `:N`.
 */
export const CHANNEX_KEY_PREFIX = "channex:";

export function channexKey(channexBookingId: string, roomIndex = 0): string {
  const base = `${CHANNEX_KEY_PREFIX}${channexBookingId}`;
  return roomIndex === 0 ? base : `${base}:${roomIndex + 1}`;
}

// ── Revision normalization (pure) ────────────────────────────────────────────

type Rec = Record<string, unknown>;

export function rec(v: unknown): Rec | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null;
}
export function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}
function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function dateStr(v: unknown): string | null {
  const s = str(v);
  return s && DATE_RE.test(s) ? s : null;
}

/** Map a Channex `ota_name` ("Booking.com", "Airbnb"…) onto booking_source. */
export function mapOtaSource(otaName: string | null): BookingSource | null {
  const key = (otaName ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!key) return null;
  if (key.includes("airbnb")) return "airbnb";
  if (key.includes("booking")) return "booking";
  if (key.includes("agoda")) return "agoda";
  if (key === "mmt" || key.includes("makemytrip") || key.includes("goibibo") || key.includes("ingo")) {
    return "mmt";
  }
  return null;
}

/** One physical stay the revision asks for (one per room entry). */
export interface RevisionStay {
  key: string;
  channexRoomTypeId: string | null;
  checkIn: string;
  checkOut: string;
}

export interface NormalizedRevision {
  revisionId: string;
  channexBookingId: string;
  channexPropertyId: string | null;
  kind: "new" | "modified" | "cancelled";
  source: BookingSource;
  guestName: string;
  guestPhone: string | null;
  totalGuests: number | null;
  totalAmount: number | null;
  stays: RevisionStay[];
}

/**
 * PURE — flatten a pulled revision (JSON:API `attributes` or flat) into what the
 * ingest needs. Null when it can't be trusted (no ids, no usable dates). An
 * unknown status is treated as "modified" (upsert semantics cover both), and an
 * unknown OTA falls back to source 'direct' so the stay still lands visibly.
 */
export function normalizeRevision(
  raw: ChannexBookingRevision | null | undefined,
): NormalizedRevision | null {
  if (!raw) return null;
  const top = raw as Rec;
  const a = rec(top.attributes) ?? top;

  const revisionId = str(top.id) ?? str(a.id);
  const channexBookingId = str(a.booking_id);
  if (!revisionId || !channexBookingId) return null;

  const statusRaw = (str(a.status) ?? "").toLowerCase();
  const kind: NormalizedRevision["kind"] =
    statusRaw === "cancelled" ? "cancelled" : statusRaw === "new" ? "new" : "modified";

  const source = mapOtaSource(str(a.ota_name) ?? str(a.channel)) ?? "direct";
  const arrival = dateStr(a.arrival_date);
  const departure = dateStr(a.departure_date);

  const customer = rec(a.customer);
  const nameParts = [str(customer?.name), str(customer?.surname)].filter(Boolean);
  const guestName = nameParts.length > 0 ? nameParts.join(" ") : `${otaLabel(source)} booking`;

  const occ = rec(a.occupancy);
  const adults = num(occ?.adults);
  const children = num(occ?.children);
  const guests = (adults ?? 0) + (children ?? 0);

  const roomsArr = Array.isArray(a.rooms) ? a.rooms : [];
  const stays: RevisionStay[] = [];
  roomsArr.forEach((entry, i) => {
    const r = rec(entry);
    if (!r) return;
    const cin = dateStr(r.checkin_date) ?? arrival;
    const cout = dateStr(r.checkout_date) ?? departure;
    if (!cin || !cout || cout <= cin) return;
    stays.push({
      key: channexKey(channexBookingId, i),
      channexRoomTypeId: str(r.room_type_id),
      checkIn: cin,
      checkOut: cout,
    });
  });
  if (stays.length === 0 && arrival && departure && departure > arrival) {
    stays.push({
      key: channexKey(channexBookingId),
      channexRoomTypeId: null,
      checkIn: arrival,
      checkOut: departure,
    });
  }
  // A cancellation needs no stays (we cancel by key prefix); anything else does.
  if (stays.length === 0 && kind !== "cancelled") return null;

  return {
    revisionId,
    channexBookingId,
    channexPropertyId: str(a.property_id),
    kind,
    source,
    guestName,
    guestPhone: str(customer?.phone),
    totalGuests: guests > 0 ? guests : null,
    totalAmount: num(a.amount),
    stays,
  };
}

// ── The store contract (I/O boundary — implemented in ingest-store.ts) ───────

export type IngestOutcome = "applied" | "adopted" | "conflict" | "error" | "duplicate";

export interface StoredBooking {
  id: string;
  room_id: string;
  check_in: string;
  check_out: string;
  status: BookingStatus;
  source: BookingSource;
  channel_reservation_id: string | null;
}

export interface RoomTypeRef {
  channexRoomTypeId: string;
  roomIds: string[];
}

export interface BeginRevisionRow {
  revisionId: string;
  channexBookingId: string;
  propertyId: string | null;
  kind: string | null;
  raw: unknown;
}

export interface InsertBookingRow {
  roomId: string;
  guestName: string;
  guestPhone: string | null;
  totalGuests: number | null;
  checkIn: string;
  checkOut: string;
  totalAmount: number | null;
  source: BookingSource;
  channelReservationId: string;
}

export interface MoveBookingPatch {
  roomId: string;
  checkIn: string;
  checkOut: string;
  guestName: string;
  guestPhone: string | null;
  totalGuests: number | null;
  /** undefined = leave the stored amount untouched. */
  totalAmount?: number | null;
}

export interface ConflictRow {
  propertyId: string;
  roomId: string | null;
  incomingUid: string;
  incomingGuest: string;
  checkIn: string;
  checkOut: string;
  conflictingBookingId: string | null;
  raw: Record<string, unknown>;
}

/** Write result: `exclusion` marks SQLSTATE 23P01 specifically — nothing else. */
export type WriteResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true; id: T })
  | { ok: false; exclusion: boolean };

export interface IngestStore {
  /** Local property for a Channex property id; null when unknown or disabled. */
  connectionProperty(channexPropertyId: string): Promise<string | null>;
  /** Record the revision BEFORE processing; "duplicate" = replayed webhook. */
  beginRevision(row: BeginRevisionRow): Promise<"inserted" | "duplicate">;
  finishRevision(revisionId: string, outcome: IngestOutcome, bookingId: string | null): Promise<void>;
  roomTypes(propertyId: string): Promise<RoomTypeRef[]>;
  /** Non-cancelled bookings in the given rooms — the placement planner's world. */
  bookingsInRooms(roomIds: readonly string[]): Promise<StoredBooking[]>;
  /** Non-cancelled bookings of the property whose key starts with `prefix`. */
  bookingsByKeyPrefix(propertyId: string, prefix: string): Promise<StoredBooking[]>;
  /** Non-cancelled, same property + source + EXACT dates, iCal-keyed (adoption). */
  adoptionCandidates(
    propertyId: string,
    source: BookingSource,
    checkIn: string,
    checkOut: string,
  ): Promise<StoredBooking[]>;
  adoptBooking(id: string, newKey: string): Promise<boolean>;
  insertBooking(row: InsertBookingRow): Promise<WriteResult<string>>;
  moveBooking(id: string, patch: MoveBookingPatch): Promise<WriteResult>;
  /** Cancel = a status change, never a delete. False when already cancelled/gone. */
  cancelBooking(id: string): Promise<boolean>;
  hasOpenConflict(propertyId: string, uid: string): Promise<boolean>;
  insertConflict(row: ConflictRow): Promise<void>;
  ownerId(propertyId: string): Promise<string | null>;
  notify(input: CreateNotificationInput): Promise<void>;
  enqueueAvailability(
    propertyId: string,
    dateFrom: string,
    dateTo: string,
    channexRoomTypeId: string | null,
  ): Promise<void>;
  kickOutbox(propertyId: string): Promise<void>;
}

export interface IngestDeps {
  store: IngestStore;
  api: Pick<ChannexClient, "getBookingRevision" | "ackBookingRevision">;
  /** Operational alarm sink (the route wires Sentry). Ids only — never guest PII. */
  warn: (message: string, extra?: Record<string, unknown>) => void;
}

export interface IngestResult {
  outcome: IngestOutcome;
  bookingId: string | null;
}
