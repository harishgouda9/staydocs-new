/**
 * Channex inbound ingest — the ORCHESTRATOR (docs/07 §3.2/§3.5, 09 CX4).
 *
 * The webhook is a TRIGGER only: deliveries arrive out of order, so we always
 * pull `GET /booking_revisions/:id` for current truth and never apply payload
 * data. Every write goes through the SAME conflict discipline as the booking
 * actions (lib/actions/bookings.ts) — a fresh placement re-check against live
 * rows (Layer 2) and a SPECIFIC catch of the Postgres exclusion violation,
 * SQLSTATE 23P01 (Layer 3) — not the iCal engine's older blanket-catch inserts.
 * Worst case an OTA booking that cannot fit becomes a sync_conflicts row + a
 * loud notification; the calendar itself is never corrupted (docs/07 §3.5).
 *
 * Every revision is ALWAYS acked — success, adoption, conflict, or error after
 * the revision row is parked — so `non_acked_booking` never fires for handled
 * revisions. Idempotency: the `channex_booking_revisions` PK makes a replayed
 * webhook a no-op that just re-acks. The contract + pure protocol layer lives
 * in ingest.ts; the real store in ingest-store.ts.
 */
import { buildOccupancy, findFreeRoom, overlapIn, placeStay } from "@/lib/channex/placement";
import { otaLabel } from "@/lib/ical/channels";
import { addDays } from "@/lib/utils";
import {
  CHANNEX_KEY_PREFIX,
  channexKey,
  normalizeRevision,
  rec,
  revisionIdFromPayload,
  str,
  type IngestDeps,
  type IngestOutcome,
  type IngestResult,
  type IngestStore,
  type NormalizedRevision,
  type RevisionStay,
  type RoomTypeRef,
  type StoredBooking,
  type WebhookEvent,
} from "@/lib/channex/ingest";
import type { ChannexBookingRevision } from "@/lib/channex/client";

// ── The orchestrator ─────────────────────────────────────────────────────────

/** Pull → dedupe → place/adopt/move/cancel → park conflicts → record → ack. */
export async function ingestBookingRevision(
  revisionId: string,
  deps: IngestDeps,
): Promise<IngestResult> {
  const { store, api, warn } = deps;

  // 1. Pull current truth. A failed pull is NOT acked — Channex's retry +
  //    non_acked_booking safety net re-delivers, and nothing was recorded yet.
  let pulled: ChannexBookingRevision;
  try {
    pulled = (await api.getBookingRevision(revisionId)).data;
  } catch (cause) {
    warn("channex: could not pull booking revision", { revisionId, cause: String(cause) });
    return { outcome: "error", bookingId: null };
  }

  const norm = normalizeRevision(pulled);
  if (!norm) {
    // Unusable data will never improve — park the audit row, ack, alarm.
    warn("channex: unparseable booking revision", { revisionId });
    const began = await store.beginRevision({
      revisionId,
      channexBookingId:
        str((rec(rec(pulled)?.attributes) ?? rec(pulled) ?? {}).booking_id) ?? "unknown",
      propertyId: null,
      kind: null,
      raw: pulled,
    });
    if (began === "inserted") await safeFinish(store, revisionId, "error", null, warn);
    await safeAck(api, revisionId, warn);
    return { outcome: "error", bookingId: null };
  }

  // 2. Resolve the local property via the connection mapping.
  const propertyId = norm.channexPropertyId
    ? await store.connectionProperty(norm.channexPropertyId)
    : null;
  if (!propertyId) {
    warn("channex: revision for an unknown property", {
      revisionId,
      channexPropertyId: norm.channexPropertyId,
    });
    const began = await store.beginRevision({
      revisionId,
      channexBookingId: norm.channexBookingId,
      propertyId: null,
      kind: norm.kind,
      raw: pulled,
    });
    if (began === "inserted") await safeFinish(store, revisionId, "error", null, warn);
    await safeAck(api, revisionId, warn);
    return { outcome: "error", bookingId: null };
  }

  // 3. Idempotency — the PK insert is the critical section. A replay stops here.
  const began = await store.beginRevision({
    revisionId,
    channexBookingId: norm.channexBookingId,
    propertyId,
    kind: norm.kind,
    raw: pulled,
  });
  if (began === "duplicate") {
    await safeAck(api, revisionId, warn); // re-ack covers a previously lost ack
    return { outcome: "duplicate", bookingId: null };
  }

  // 4. Apply through the conflict-checked path.
  let outcome: IngestOutcome = "applied";
  let bookingId: string | null = null;
  try {
    const applied =
      norm.kind === "cancelled"
        ? await cancelStays(store, propertyId, norm)
        : await applyStays(store, propertyId, norm);
    outcome = applied.outcome;
    bookingId = applied.bookingId;
    if (applied.enqueued) await store.kickOutbox(propertyId);
  } catch (cause) {
    warn("channex: ingest failed", { revisionId, cause: String(cause) });
    outcome = "error";
  }

  // 5. Record the outcome, then ALWAYS ack — a conflict is parked, never lost.
  await safeFinish(store, revisionId, outcome, bookingId, warn);
  await safeAck(api, revisionId, warn);
  return { outcome, bookingId };
}

interface StaysResult {
  outcome: IngestOutcome;
  bookingId: string | null;
  enqueued: boolean;
}

/** Upsert every stay: adopt, place-and-insert, or move; park what cannot fit. */
async function applyStays(
  store: IngestStore,
  propertyId: string,
  norm: NormalizedRevision,
): Promise<StaysResult> {
  const groups = await store.roomTypes(propertyId);
  const keyPrefix = `${CHANNEX_KEY_PREFIX}${norm.channexBookingId}`;
  const existingRows = await store.bookingsByKeyPrefix(propertyId, keyPrefix);
  const byKey = new Map(existingRows.map((b) => [b.channel_reservation_id ?? "", b]));

  let anyConflict = false;
  let anyChange = false;
  let anyAdopt = false;
  let enqueued = false;
  let bookingId: string | null = null;

  for (const stay of norm.stays) {
    const existing = byKey.get(stay.key) ?? null;
    const group =
      groups.find((g) => g.channexRoomTypeId === stay.channexRoomTypeId) ??
      (existing ? groupForRoom(groups, existing.room_id) : null);

    if (!group) {
      // No room group maps this category — the docs/07 §3.5 "unmapped" case.
      anyConflict = true;
      await parkConflict(store, propertyId, norm, stay, {
        roomId: null,
        conflictingBookingId: null,
        copy: "unmapped",
      });
      continue;
    }

    if (existing) {
      const moved = await moveStay(store, propertyId, group, existing, stay, norm);
      if (moved.conflict) anyConflict = true;
      if (moved.changed) anyChange = true;
      if (moved.enqueued) enqueued = true;
      bookingId = bookingId ?? existing.id;
      continue;
    }

    // Switchover adoption first (docs/07 §4): the OTA re-sends reservations we
    // already imported by calendar link — adopt the exact match, never duplicate.
    const adoptedId = await tryAdopt(store, propertyId, norm, stay);
    if (adoptedId) {
      anyAdopt = true;
      bookingId = bookingId ?? adoptedId;
      continue; // occupancy unchanged — nothing to push
    }

    const inserted = await insertStay(store, propertyId, group, stay, norm);
    if (inserted.conflict) anyConflict = true;
    if (inserted.enqueued) enqueued = true;
    if (inserted.id) {
      anyChange = true;
      bookingId = bookingId ?? inserted.id;
    }
  }

  // Rooms the revision no longer lists (a shrunk multi-room booking) → cancel.
  const liveKeys = new Set(norm.stays.map((s) => s.key));
  for (const row of existingRows) {
    if (!row.channel_reservation_id || liveKeys.has(row.channel_reservation_id)) continue;
    if (await store.cancelBooking(row.id)) {
      anyChange = true;
      enqueued = true;
      await enqueueSpan(
        store,
        propertyId,
        groupForRoom(groups, row.room_id)?.channexRoomTypeId ?? null,
        row.check_in,
        row.check_out,
      );
    }
  }

  const outcome: IngestOutcome = anyConflict
    ? "conflict"
    : anyAdopt && !anyChange
      ? "adopted"
      : "applied";
  return { outcome, bookingId, enqueued };
}

/** Cancel every stay of the booking (status change only) and free the nights. */
async function cancelStays(
  store: IngestStore,
  propertyId: string,
  norm: NormalizedRevision,
): Promise<StaysResult> {
  const rows = await store.bookingsByKeyPrefix(
    propertyId,
    `${CHANNEX_KEY_PREFIX}${norm.channexBookingId}`,
  );
  const groups = await store.roomTypes(propertyId);
  let enqueued = false;
  let bookingId: string | null = null;
  for (const row of rows) {
    if (!(await store.cancelBooking(row.id))) continue;
    bookingId = bookingId ?? row.id;
    enqueued = true;
    await enqueueSpan(
      store,
      propertyId,
      groupForRoom(groups, row.room_id)?.channexRoomTypeId ?? null,
      row.check_in,
      row.check_out,
    );
  }
  // Nothing found is still "applied" — a cancel replayed out of order is a no-op.
  return { outcome: "applied", bookingId, enqueued };
}

async function tryAdopt(
  store: IngestStore,
  propertyId: string,
  norm: NormalizedRevision,
  stay: RevisionStay,
): Promise<string | null> {
  const candidates = await store.adoptionCandidates(
    propertyId,
    norm.source,
    stay.checkIn,
    stay.checkOut,
  );
  // ONLY this OTA's iCal keys (`booking:uid` …) — another OTA's import, or a
  // manual booking, must never be adopted or disturbed.
  const icalPrefix = `${norm.source}:`;
  const match = candidates.find((b) => b.channel_reservation_id?.startsWith(icalPrefix));
  if (!match) return null;
  return (await store.adoptBooking(match.id, stay.key)) ? match.id : null;
}

async function insertStay(
  store: IngestStore,
  propertyId: string,
  group: RoomTypeRef,
  stay: RevisionStay,
  norm: NormalizedRevision,
): Promise<{ id: string | null; conflict: boolean; enqueued: boolean }> {
  // Layer 2 — place against the LIVE rows, re-read just before writing.
  const world = await store.bookingsInRooms(group.roomIds);
  const occ = buildOccupancy(world, group.roomIds);
  const placement = placeStay(occ, group.roomIds, stay.checkIn, stay.checkOut, stay.key);
  if (!placement.placed) {
    await parkConflict(store, propertyId, norm, stay, {
      roomId: placement.roomId ?? null,
      conflictingBookingId: placement.conflictingBookingId ?? null,
      copy: "overbooked",
    });
    // Push the recomputed availability (0 for these nights) so the OTA stops selling.
    await enqueueSpan(store, propertyId, group.channexRoomTypeId, stay.checkIn, stay.checkOut);
    return { id: null, conflict: true, enqueued: true };
  }

  const res = await store.insertBooking({
    roomId: placement.roomId,
    guestName: norm.guestName,
    guestPhone: norm.guestPhone,
    totalGuests: norm.totalGuests,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    // The revision's amount is booking-level — carried on the primary stay only.
    totalAmount: stay.key === channexKey(norm.channexBookingId) ? norm.totalAmount : null,
    source: norm.source,
    channelReservationId: stay.key,
  });
  if (!res.ok) {
    if (!res.exclusion) throw new Error("channex: booking insert failed");
    // Layer 3 — the DB rejected an overlap the planner didn't see (a race).
    await parkConflict(store, propertyId, norm, stay, {
      roomId: placement.roomId,
      conflictingBookingId: null,
      copy: "overbooked",
    });
    await enqueueSpan(store, propertyId, group.channexRoomTypeId, stay.checkIn, stay.checkOut);
    return { id: null, conflict: true, enqueued: true };
  }

  const ownerId = await store.ownerId(propertyId);
  if (ownerId) {
    await store.notify({
      ownerId,
      type: "booking_new",
      title: "New booking added",
      body: `A ${otaLabel(norm.source)} booking (${stay.checkIn} to ${stay.checkOut}) was added to your calendar.`,
      relatedEntityId: res.id,
      relatedEntityType: "booking",
    });
  }
  await enqueueSpan(store, propertyId, group.channexRoomTypeId, stay.checkIn, stay.checkOut);
  return { id: res.id, conflict: false, enqueued: true };
}

async function moveStay(
  store: IngestStore,
  propertyId: string,
  group: RoomTypeRef,
  existing: StoredBooking,
  stay: RevisionStay,
  norm: NormalizedRevision,
): Promise<{ changed: boolean; conflict: boolean; enqueued: boolean }> {
  // Capture the OLD span before the write — the update mutates the row.
  const oldRoom = existing.room_id;
  const oldCheckIn = existing.check_in;
  const oldCheckOut = existing.check_out;

  // Layer 2 for an edit — the world minus the booking itself.
  const world = (await store.bookingsInRooms(group.roomIds)).filter((b) => b.id !== existing.id);
  const occ = buildOccupancy(world, group.roomIds);

  // Keep the guest's current room when it still fits; move only when forced.
  const keepCurrent =
    group.roomIds.includes(oldRoom) &&
    overlapIn(occ, oldRoom, stay.checkIn, stay.checkOut) === null;
  const targetRoom = keepCurrent
    ? oldRoom
    : findFreeRoom(occ, group.roomIds, stay.checkIn, stay.checkOut);

  if (!targetRoom) {
    // Cannot fit anywhere — the OLD state stays untouched; park it loudly.
    const blockerRoom = group.roomIds[0] ?? oldRoom;
    const blocker = overlapIn(occ, blockerRoom, stay.checkIn, stay.checkOut);
    await parkConflict(store, propertyId, norm, stay, {
      roomId: oldRoom,
      conflictingBookingId: blocker?.id ?? null,
      copy: "overbooked",
    });
    await enqueueSpan(store, propertyId, group.channexRoomTypeId, stay.checkIn, stay.checkOut);
    return { changed: false, conflict: true, enqueued: true };
  }

  const res = await store.moveBooking(existing.id, {
    roomId: targetRoom,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    guestName: norm.guestName,
    guestPhone: norm.guestPhone,
    totalGuests: norm.totalGuests,
    ...(stay.key === channexKey(norm.channexBookingId) && norm.totalAmount !== null
      ? { totalAmount: norm.totalAmount }
      : {}),
  });
  if (!res.ok) {
    if (!res.exclusion) throw new Error("channex: booking update failed");
    // Layer 3 race — the atomic UPDATE was rejected, so the old row is intact.
    await parkConflict(store, propertyId, norm, stay, {
      roomId: oldRoom,
      conflictingBookingId: null,
      copy: "overbooked",
    });
    await enqueueSpan(store, propertyId, group.channexRoomTypeId, stay.checkIn, stay.checkOut);
    return { changed: false, conflict: true, enqueued: true };
  }

  const datesChanged = oldCheckIn !== stay.checkIn || oldCheckOut !== stay.checkOut;
  if (!datesChanged && targetRoom === oldRoom) {
    return { changed: false, conflict: false, enqueued: false }; // details-only patch
  }
  await enqueueSpan(store, propertyId, group.channexRoomTypeId, oldCheckIn, oldCheckOut);
  await enqueueSpan(store, propertyId, group.channexRoomTypeId, stay.checkIn, stay.checkOut);
  return { changed: true, conflict: false, enqueued: true };
}

// ── Conflict parking (the sync_conflicts pattern from lib/ical/sync.ts) ──────

/**
 * Park an unplaceable stay: one open sync_conflicts row per (property, uid) —
 * a replay never piles up duplicates — plus a loud owner notification. The OTA
 * guest is already confirmed in the real world; this row is where they land.
 */
async function parkConflict(
  store: IngestStore,
  propertyId: string,
  norm: NormalizedRevision,
  stay: RevisionStay,
  detail: {
    roomId: string | null;
    conflictingBookingId: string | null;
    copy: "overbooked" | "unmapped";
  },
): Promise<void> {
  if (await store.hasOpenConflict(propertyId, stay.key)) return; // already parked + alerted
  await store.insertConflict({
    propertyId,
    roomId: detail.roomId,
    incomingUid: stay.key,
    incomingGuest: norm.guestName,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    conflictingBookingId: detail.conflictingBookingId,
    raw: {
      uid: stay.key,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      source: norm.source,
      revisionId: norm.revisionId,
    },
  });

  const ownerId = await store.ownerId(propertyId);
  if (!ownerId) return;
  const label = otaLabel(norm.source);
  await store.notify(
    detail.copy === "unmapped"
      ? {
          ownerId,
          type: "sync_error",
          title: "Booking needs a room group",
          body: `A ${label} booking (${stay.checkIn} to ${stay.checkOut}) arrived for a room category that isn't in any room group. Add it to a room group so it lands on your calendar.`,
          relatedEntityId: null,
          relatedEntityType: "property",
        }
      : {
          ownerId,
          type: "sync_error",
          title: "Sync conflict — resolve",
          body: `A ${label} booking (${stay.checkIn} to ${stay.checkOut}) clashes with an existing booking. Choose which one stays.`,
          relatedEntityId: detail.conflictingBookingId,
          relatedEntityType: detail.conflictingBookingId ? "booking" : "property",
        },
  );
}

// ── Small helpers ────────────────────────────────────────────────────────────

function groupForRoom(groups: readonly RoomTypeRef[], roomId: string): RoomTypeRef | null {
  return groups.find((g) => g.roomIds.includes(roomId)) ?? null;
}

/** ARI spans are inclusive night dates: [check_in .. check_out − 1]. */
async function enqueueSpan(
  store: IngestStore,
  propertyId: string,
  channexRoomTypeId: string | null,
  checkIn: string,
  checkOut: string,
): Promise<void> {
  const lastNight = addDays(checkOut, -1);
  await store.enqueueAvailability(
    propertyId,
    checkIn,
    lastNight < checkIn ? checkIn : lastNight,
    channexRoomTypeId,
  );
}

async function safeFinish(
  store: IngestStore,
  revisionId: string,
  outcome: IngestOutcome,
  bookingId: string | null,
  warn: IngestDeps["warn"],
): Promise<void> {
  try {
    await store.finishRevision(revisionId, outcome, bookingId);
  } catch (cause) {
    warn("channex: could not record revision outcome", { revisionId, cause: String(cause) });
  }
}

async function safeAck(
  api: IngestDeps["api"],
  revisionId: string,
  warn: IngestDeps["warn"],
): Promise<void> {
  try {
    await api.ackBookingRevision(revisionId);
  } catch (cause) {
    // non_acked_booking will re-fire; the replay path re-acks after the dedupe.
    warn("channex: ack failed", { revisionId, cause: String(cause) });
  }
}

// ── Event dispatch (the webhook route calls this inside after()) ─────────────

const BOOKING_EVENTS = new Set([
  "booking",
  "booking_new",
  "booking_modification",
  "booking_cancellation",
  "booking_unmapped_room",
  "booking_unmapped_rate",
]);

/**
 * Route one verified webhook event. Unmapped-room/rate events run the normal
 * ingest — the missing room group parks them with the "needs a room group"
 * alert. `ari` echoes of our own pushes (docs/07 §2) are dropped via
 * CHANNEX_USER_ID; anything else is logged for the audit trail.
 */
export async function handleWebhookEvent(event: WebhookEvent, deps: IngestDeps): Promise<void> {
  const { store, warn } = deps;

  if (BOOKING_EVENTS.has(event.event)) {
    const revisionId = revisionIdFromPayload(event.payload ?? null);
    if (!revisionId) {
      warn("channex: booking event without a revision id", { event: event.event });
      return;
    }
    await ingestBookingRevision(revisionId, deps);
    return;
  }

  if (event.event === "non_acked_booking") {
    // A revision sat unacked 30 min — alarm, then re-run (a replay just re-acks).
    warn("channex: non_acked_booking received — re-running ingest", {
      channexPropertyId: event.property_id ?? null,
    });
    const revisionId = revisionIdFromPayload(event.payload ?? null);
    if (revisionId) await ingestBookingRevision(revisionId, deps);
    return;
  }

  if (event.event === "sync_error") {
    warn("channex: sync_error event", { channexPropertyId: event.property_id ?? null });
    const propertyId = event.property_id ? await store.connectionProperty(event.property_id) : null;
    if (!propertyId) return;
    const ownerId = await store.ownerId(propertyId);
    if (!ownerId) return;
    await store.notify({
      ownerId,
      type: "sync_error",
      title: "Instant sync needs attention",
      body: "Some updates could not be sent. Open sync settings to review.",
      relatedEntityId: propertyId,
      relatedEntityType: "property",
    });
    return;
  }

  if (event.event === "ari") {
    const ourUserId = process.env.CHANNEX_USER_ID;
    const author = event.user_id == null ? null : String(event.user_id);
    if (ourUserId && author === ourUserId) return; // our own push echoing back
    warn("channex: ari change from another author", { author });
  }
  // Unknown events: the mask controls what Channex sends — ignore quietly.
}
