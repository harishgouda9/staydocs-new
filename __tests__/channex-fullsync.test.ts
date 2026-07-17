import { describe, it, expect } from "vitest";
import { FULL_SYNC_DAYS, fullSyncSpan } from "@/lib/channex/sync";
import { eachNight } from "@/lib/channex/availability";
import { TIER_LIMITS, instantSyncCapReached } from "@/lib/tiers";

describe("fullSyncSpan (CX3 — docs/07 §3.1: full sync = 500 days)", () => {
  it("covers exactly FULL_SYNC_DAYS nights starting today", () => {
    const span = fullSyncSpan("2026-07-10");
    expect(span.dateFrom).toBe("2026-07-10");
    expect(eachNight(span.dateFrom, span.dateTo)).toHaveLength(FULL_SYNC_DAYS);
  });

  it("is calendar-correct across a year boundary and a leap year", () => {
    // 2027-10-01 + 499 days crosses 2028 (a leap year) — UTC math, no drift.
    const span = fullSyncSpan("2027-10-01");
    expect(eachNight(span.dateFrom, span.dateTo)).toHaveLength(500);
    expect(span.dateTo > "2028-01-01").toBe(true);
  });

  it("FULL_SYNC_DAYS matches the documented horizon", () => {
    expect(FULL_SYNC_DAYS).toBe(500);
  });
});

describe("instant-sync tier cap (docs/08 §3 — FINAL numbers)", () => {
  it("free tier never connects a property", () => {
    expect(TIER_LIMITS.free.instantSyncProperties).toBe(0);
    expect(instantSyncCapReached(0, "free")).toBe(true);
  });

  it("pro allows exactly one instant-sync property", () => {
    expect(TIER_LIMITS.pro.instantSyncProperties).toBe(1);
    expect(instantSyncCapReached(0, "pro")).toBe(false);
    expect(instantSyncCapReached(1, "pro")).toBe(true);
  });

  it("max allows exactly three instant-sync properties", () => {
    expect(TIER_LIMITS.max.instantSyncProperties).toBe(3);
    expect(instantSyncCapReached(2, "max")).toBe(false);
    expect(instantSyncCapReached(3, "max")).toBe(true);
  });
});
