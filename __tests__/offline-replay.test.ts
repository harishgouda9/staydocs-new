import { describe, it, expect, vi } from "vitest";
import {
  backoffMs,
  canRetry,
  classifyResult,
  remapPayload,
  replayOutbox,
  resolveId,
  type ReplayRunners,
  type ReplaySinks,
} from "@/lib/offline/replay";
import { MAX_REPLAY_ATTEMPTS, targetLocalId, type OutboxItem } from "@/lib/offline/types";
import type { ActiveBooking, BookingActionResult, BookingInput, OverrideResult } from "@/lib/bookings";

// ── fixtures ──────────────────────────────────────────────────────────────────

const input = (over?: Partial<BookingInput>): BookingInput => ({
  propertyId: "p1",
  clientId: "c1",
  roomId: "r1",
  guestName: "Asha",
  checkIn: "2026-06-14",
  checkOut: "2026-06-16",
  source: "walk_in",
  ...over,
});

const serverBooking = (over?: Partial<ActiveBooking>): ActiveBooking => ({
  id: "server-1",
  client_id: "c1",
  room_id: "r1",
  room_name: "Sea View",
  guest_name: "Asha",
  guest_phone: null,
  total_guests: null,
  check_in: "2026-06-14",
  check_out: "2026-06-16",
  total_amount: null,
  paid_amount: null,
  source: "walk_in",
  status: "confirmed",
  ...over,
});

function createItem(over?: Partial<OutboxItem>): OutboxItem {
  return {
    id: "ob-create",
    clientId: "c1",
    payload: { kind: "create", input: input() },
    status: "pending",
    attempts: 0,
    enqueuedAt: 1,
    ...over,
  };
}

function okRunners(over?: Partial<ReplayRunners>): ReplayRunners {
  return {
    create: vi.fn(async () => ({ ok: true, booking: serverBooking() }) as BookingActionResult),
    update: vi.fn(async () => ({ ok: true, booking: serverBooking() }) as BookingActionResult),
    cancel: vi.fn(async () => ({ ok: true, booking: serverBooking() }) as BookingActionResult),
    markPaid: vi.fn(async () => ({ ok: true, booking: serverBooking() }) as BookingActionResult),
    block: vi.fn(async () => ({ ok: true, overrides: [] }) as OverrideResult),
    ...over,
  };
}

function recordingSinks() {
  const calls = { synced: [] as OutboxItem[], conflicts: [] as unknown[], blocked: [] as string[], retries: [] as string[], auth: 0 };
  const sinks: ReplaySinks = {
    onSynced: (item) => void calls.synced.push(item),
    onConflict: (item, conflict) => void calls.conflicts.push({ item, conflict }),
    onBlocked: (_item, friendly) => void calls.blocked.push(friendly),
    onRetry: (_item, error) => void calls.retries.push(error),
    onAuthStop: () => void (calls.auth += 1),
  };
  return { calls, sinks };
}

// ── pure helpers ──────────────────────────────────────────────────────────────

describe("replay pure helpers", () => {
  it("classifies server results into outcomes", () => {
    expect(classifyResult({ ok: true })).toBe("synced");
    expect(classifyResult({ ok: false, kind: "ConflictError" })).toBe("conflict");
    expect(classifyResult({ ok: false, kind: "QuotaExceeded" })).toBe("blocked");
    expect(classifyResult({ ok: false, kind: "AuthError" })).toBe("auth");
    expect(classifyResult({ ok: false, kind: "ServerError" })).toBe("retry");
    expect(classifyResult({ ok: false, kind: "NetworkError" })).toBe("retry");
  });

  it("remaps a booking id through the local→server map", () => {
    expect(resolveId("c1", { c1: "server-1" })).toBe("server-1");
    expect(resolveId("real-id", {})).toBe("real-id");
    const remapped = remapPayload({ propertyId: "p1", kind: "cancel", id: "c1" }, { c1: "server-1" });
    expect(remapped).toEqual({ propertyId: "p1", kind: "cancel", id: "server-1" });
    // create/block payloads are left untouched.
    expect(remapPayload({ kind: "block", input: { propertyId: "p1", roomId: "r1", dates: [] } }, { c1: "x" })).toEqual({
      kind: "block",
      input: { propertyId: "p1", roomId: "r1", dates: [] },
    });
  });

  it("targets the right local id per kind", () => {
    expect(targetLocalId(createItem())).toBe("c1");
    expect(
      targetLocalId(createItem({ payload: { propertyId: "p1", kind: "cancel", id: "b9" } })),
    ).toBe("b9");
    expect(targetLocalId(createItem({ payload: { kind: "block", input: { propertyId: "p1", roomId: "r", dates: [] } } }))).toBeNull();
  });

  it("backs off exponentially and caps retries", () => {
    expect(backoffMs(0)).toBe(1000);
    expect(backoffMs(3)).toBe(8000);
    expect(backoffMs(99)).toBe(30_000);
    expect(canRetry(createItem({ attempts: 0 }))).toBe(true);
    expect(canRetry(createItem({ attempts: MAX_REPLAY_ATTEMPTS }))).toBe(false);
  });
});

// ── the airplane-mode flow ────────────────────────────────────────────────────

describe("replayOutbox — airplane-mode flow", () => {
  it("syncs a walk-in saved offline on reconnect", async () => {
    const runners = okRunners();
    const { calls, sinks } = recordingSinks();

    const summary = await replayOutbox([createItem()], runners, sinks);

    expect(runners.create).toHaveBeenCalledOnce();
    expect(summary.synced).toBe(1);
    expect(calls.synced).toHaveLength(1);
    expect(calls.conflicts).toHaveLength(0);
  });

  it("captures a sync-time conflict instead of dropping the entry", async () => {
    const runners = okRunners({
      create: vi.fn(async () => ({
        ok: false,
        kind: "ConflictError",
        friendly: "That room is taken.",
        conflict: {
          bookingId: "other-1",
          roomId: "r1",
          guestName: "Existing Guest",
          checkIn: "2026-06-14",
          checkOut: "2026-06-16",
        },
      }) as BookingActionResult),
    });
    const { calls, sinks } = recordingSinks();

    const summary = await replayOutbox([createItem()], runners, sinks);

    expect(summary.conflicts).toBe(1);
    expect(summary.synced).toBe(0);
    expect(calls.conflicts).toHaveLength(1); // never dropped — handed to onConflict
    const captured = calls.conflicts[0] as { conflict?: { bookingId: string } };
    expect(captured.conflict?.bookingId).toBe("other-1");
  });

  it("replays in order, remapping a later edit onto the new server id", async () => {
    const runners = okRunners();
    const { sinks } = recordingSinks();

    const create = createItem({ id: "ob1", enqueuedAt: 1 });
    const edit: OutboxItem = {
      id: "ob2",
      clientId: "c1",
      payload: { kind: "update", input: { ...input(), id: "c1" } },
      status: "pending",
      attempts: 0,
      enqueuedAt: 2,
    };

    await replayOutbox([edit, create], runners, sinks); // out of order on purpose

    // create runs first (older enqueuedAt); the edit's id is remapped c1 → server-1.
    expect(runners.create).toHaveBeenCalledOnce();
    const updateArg = (runners.update as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(updateArg.id).toBe("server-1");
  });

  it("stops the batch on an expired session and leaves the rest queued", async () => {
    const runners = okRunners({
      create: vi
        .fn()
        .mockResolvedValueOnce({ ok: false, kind: "AuthError", friendly: "Session expired." }),
    });
    const { calls, sinks } = recordingSinks();

    const a = createItem({ id: "a", clientId: "ca", payload: { kind: "create", input: input({ clientId: "ca" }) }, enqueuedAt: 1 });
    const b = createItem({ id: "b", clientId: "cb", payload: { kind: "create", input: input({ clientId: "cb" }) }, enqueuedAt: 2 });

    const summary = await replayOutbox([a, b], runners, sinks);

    expect(calls.auth).toBe(1);
    expect(summary.stopped).toBe(true);
    expect(runners.create).toHaveBeenCalledOnce(); // second item never attempted
  });

  it("treats a thrown (network) runner error as retryable, never throwing", async () => {
    const runners = okRunners({
      create: vi.fn(async () => {
        throw new Error("network down");
      }),
    });
    const { calls, sinks } = recordingSinks();

    const summary = await replayOutbox([createItem()], runners, sinks);

    expect(summary.retry).toBe(1);
    expect(calls.retries).toHaveLength(1);
  });

  it("skips items already parked in conflict", async () => {
    const runners = okRunners();
    const { sinks } = recordingSinks();

    const summary = await replayOutbox([createItem({ status: "conflict" })], runners, sinks);

    expect(summary.attempted).toBe(0);
    expect(runners.create).not.toHaveBeenCalled();
  });
});
