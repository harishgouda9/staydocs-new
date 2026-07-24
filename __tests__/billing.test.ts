import { describe, it, expect } from "vitest";
import {
  planAmountPaise,
  savingsPercent,
  perMonthRupees,
  periodMonths,
  periodEnd,
  isTestKey,
} from "@/lib/billing";

describe("planAmountPaise — the exact paise Razorpay charges (server-authoritative)", () => {
  it("prices every Pro SKU", () => {
    expect(planAmountPaise("pro", "monthly")).toBe(99900);
    expect(planAmountPaise("pro", "half_yearly")).toBe(549000);
    expect(planAmountPaise("pro", "annual")).toBe(999000);
  });

  it("prices every Max SKU", () => {
    expect(planAmountPaise("max", "monthly")).toBe(149900);
    expect(planAmountPaise("max", "half_yearly")).toBe(819000);
    expect(planAmountPaise("max", "annual")).toBe(1499000);
  });

});

describe("savingsPercent — computed vs paying monthly for the same span", () => {
  it("monthly is the baseline and saves nothing", () => {
    expect(savingsPercent("pro", "monthly")).toBe(0);
  });

  it("Pro saves 8% over 6 months and 17% over a year", () => {
    expect(savingsPercent("pro", "half_yearly")).toBe(8);
    expect(savingsPercent("pro", "annual")).toBe(17);
  });

  it("Max saves 9% over 6 months and 17% over a year", () => {
    expect(savingsPercent("max", "half_yearly")).toBe(9);
    expect(savingsPercent("max", "annual")).toBe(17);
  });
});

describe("perMonthRupees — the 'works out to' per-month line", () => {
  it("Pro 6 months works out to ₹915/month", () => {
    expect(perMonthRupees("pro", "half_yearly")).toBe(915);
  });

  it("Max 6 months works out to ₹1,365/month", () => {
    expect(perMonthRupees("max", "half_yearly")).toBe(1365);
  });
});

describe("periodMonths — drives period_end (1 / 6 / 12)", () => {
  it("maps each period to its month count", () => {
    expect(periodMonths("monthly")).toBe(1);
    expect(periodMonths("half_yearly")).toBe(6);
    expect(periodMonths("annual")).toBe(12);
  });
});

/**
 * These drive periodEnd() — the SAME helper app/api/razorpay/verify/route.ts uses
 * to write period_end — so a regression in the route's date maths fails here.
 * Dates are built and asserted in one (local) time basis, so no timezone can flip
 * the result.
 */
describe("periodEnd — what verify writes; month-length edges clamp the day", () => {
  it("Jan 31 + 1 month clamps to Feb 28 (no March spill)", () => {
    const end = periodEnd(new Date(2026, 0, 31), "monthly");
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2026, 1, 28]);
  });

  it("Aug 31 + 6 months clamps to Feb 28 of the next year", () => {
    const end = periodEnd(new Date(2026, 7, 31), "half_yearly");
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2027, 1, 28]);
  });

  it("Feb 29 of a leap year + 12 months clamps to Feb 28", () => {
    const end = periodEnd(new Date(2028, 1, 29), "annual");
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2029, 1, 28]);
  });

  it("Jun 15 + 12 months is the same day one year on", () => {
    const end = periodEnd(new Date(2026, 5, 15), "annual");
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2027, 5, 15]);
  });

  it("a 6-month purchase lands exactly six months on (the P1a gate)", () => {
    const end = periodEnd(new Date(2026, 6, 23), "half_yearly");
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2027, 0, 23]);
  });
});

describe("isTestKey — drives the 'no real money' paywall banner", () => {
  it("true for an rzp_test_ key", () => {
    expect(isTestKey("rzp_test_x")).toBe(true);
  });

  it("false for an rzp_live_ key", () => {
    expect(isTestKey("rzp_live_x")).toBe(false);
  });

  it("false when the key is undefined", () => {
    expect(isTestKey(undefined)).toBe(false);
  });
});
