import { describe, it, expect } from "vitest";
import { PLAN_PRICING, planAmountPaise, annualSavingsPercent, isTestKey } from "@/lib/billing";

describe("planAmountPaise — the exact paise Razorpay charges (server-authoritative)", () => {
  it("monthly is 39900 paise (₹399)", () => {
    expect(planAmountPaise("monthly")).toBe(39900);
  });

  it("annual is 399000 paise (₹3990)", () => {
    expect(planAmountPaise("annual")).toBe(399000);
  });
});

describe("PLAN_PRICING — display rupees match the charged amount", () => {
  it("monthly rupees is 399", () => {
    expect(PLAN_PRICING.monthly.rupees).toBe(399);
  });

  it("annual rupees is 3990", () => {
    expect(PLAN_PRICING.annual.rupees).toBe(3990);
  });
});

describe("annualSavingsPercent — annual vs paying monthly for a year", () => {
  it("is 17%", () => {
    expect(annualSavingsPercent()).toBe(17);
  });
});

describe("isTestKey — drives the 'no real money' paywall banner", () => {
  it("true for an rzp_test_ key", () => {
    expect(isTestKey("rzp_test_abc")).toBe(true);
  });

  it("false for an rzp_live_ key", () => {
    expect(isTestKey("rzp_live_abc")).toBe(false);
  });

  it("false when the key is undefined", () => {
    expect(isTestKey(undefined)).toBe(false);
  });
});
