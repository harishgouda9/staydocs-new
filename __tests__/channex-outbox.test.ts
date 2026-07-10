import { describe, it, expect } from "vitest";
import {
  BACKOFF_SCHEDULE_SECONDS,
  MAX_OUTBOX_ATTEMPTS,
  coalesceOutbox,
  nextAttemptDelaySeconds,
  type OutboxRow,
} from "@/lib/channex/outbox";

const row = (
  id: number,
  kind: OutboxRow["kind"],
  from: string,
  to: string,
  roomType: string | null = null,
): OutboxRow => ({
  id,
  property_id: "p1",
  kind,
  date_from: from,
  date_to: to,
  channex_room_type_id: roomType,
  status: "pending",
  attempts: 0,
  next_attempt_at: "2026-01-01T00:00:00Z",
});

describe("outbox backoff schedule (docs/07 §3.1)", () => {
  it("follows 60s, 2m, 4m, 8m, 15m and then gives up", () => {
    expect(nextAttemptDelaySeconds(0)).toBe(60);
    expect(nextAttemptDelaySeconds(1)).toBe(120);
    expect(nextAttemptDelaySeconds(2)).toBe(240);
    expect(nextAttemptDelaySeconds(3)).toBe(480);
    expect(nextAttemptDelaySeconds(4)).toBe(900);
    expect(nextAttemptDelaySeconds(5)).toBeNull(); // attempts exhausted → failed
  });

  it("exposes the schedule and max attempts", () => {
    expect([...BACKOFF_SCHEDULE_SECONDS]).toEqual([60, 120, 240, 480, 900]);
    expect(MAX_OUTBOX_ATTEMPTS).toBe(5);
  });
});

describe("outbox coalescing — N rows collapse to at most 2 calls", () => {
  it("collapses many availability rows into one span covering min..max dates", () => {
    const plan = coalesceOutbox([
      row(1, "availability", "2026-06-10", "2026-06-12", "rt-a"),
      row(2, "availability", "2026-06-05", "2026-06-08", "rt-a"),
      row(3, "availability", "2026-06-20", "2026-06-25", "rt-b"),
    ]);
    expect(plan.callCount).toBe(1);
    expect(plan.restrictions).toBeNull();
    expect(plan.availability).toMatchObject({ dateFrom: "2026-06-05", dateTo: "2026-06-25" });
    expect(new Set(plan.availability!.roomTypeIds)).toEqual(new Set(["rt-a", "rt-b"]));
    expect(plan.availability!.rowIds).toEqual([1, 2, 3]);
  });

  it("produces exactly 2 calls when both availability and restrictions are queued", () => {
    const plan = coalesceOutbox([
      row(1, "availability", "2026-06-10", "2026-06-12", "rt-a"),
      row(2, "restrictions", "2026-06-10", "2026-06-12", "rt-a"),
      row(3, "restrictions", "2026-06-01", "2026-06-03", "rt-a"),
    ]);
    expect(plan.callCount).toBe(2);
    expect(plan.availability).not.toBeNull();
    expect(plan.restrictions).toMatchObject({ dateFrom: "2026-06-01", dateTo: "2026-06-12" });
  });

  it("a full-sync marker (null room type) subsumes specific room types", () => {
    const plan = coalesceOutbox([
      row(1, "availability", "2026-06-10", "2026-06-12", "rt-a"),
      row(2, "availability", "2026-06-10", "2026-06-12", null), // full sync
    ]);
    expect(plan.availability!.roomTypeIds).toEqual([null]);
    expect(plan.callCount).toBe(1);
  });

  it("no rows → no calls", () => {
    const plan = coalesceOutbox([]);
    expect(plan.callCount).toBe(0);
    expect(plan.availability).toBeNull();
    expect(plan.restrictions).toBeNull();
  });
});
