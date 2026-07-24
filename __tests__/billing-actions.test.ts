/**
 * Read-side billing (per-property, docs/12 P1). These drive the REAL reader —
 * getPropertyBilling — against a scripted subscriptions row, which is the point:
 * the backward-compatibility requirement is that a subscription written before the
 * three-period change (plan 'annual') still reads and prices correctly now that
 * 'half_yearly' exists. Asserting planAmountPaise alone would not cover that.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    tier: "pro" as "free" | "pro" | "max",
    row: null as { plan: string; period_end: string } | null,
  };
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "limit"]) builder[m] = () => builder;
  builder.maybeSingle = async () => ({ data: state.row, error: null });
  return { state, client: { from: () => builder } };
});

vi.mock("@/lib/supabase", () => ({
  getServerClient: async () => h.client,
}));
vi.mock("@/lib/tiers", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  propertyTier: async () => h.state.tier,
}));

import { getPropertyBilling } from "@/lib/actions/billing";
import { planAmountPaise, isPeriod } from "@/lib/billing";

beforeEach(() => {
  h.state.tier = "pro";
  h.state.row = null;
});

describe("getPropertyBilling — the per-property read the paywall gates on", () => {
  it("an existing annual Pro row still reads, and its period is still priceable", async () => {
    h.state.tier = "pro";
    h.state.row = { plan: "annual", period_end: "2027-06-15T00:00:00.000Z" };

    const billing = await getPropertyBilling("prop-1");

    expect(billing.tier).toBe("pro");
    expect(billing.isPaid).toBe(true);
    expect(billing.plan).toBe("annual");
    expect(billing.periodEnd).toBe("2027-06-15T00:00:00.000Z");
    // The period the legacy row carries survives the half_yearly addition.
    expect(isPeriod(billing.plan)).toBe(true);
    expect(planAmountPaise("pro", "annual")).toBe(999000);
  });

  it("reads a half_yearly Max row", async () => {
    h.state.tier = "max";
    h.state.row = { plan: "half_yearly", period_end: "2027-01-23T00:00:00.000Z" };

    const billing = await getPropertyBilling("prop-1");

    expect(billing.tier).toBe("max");
    expect(billing.isPaid).toBe(true);
    expect(billing.plan).toBe("half_yearly");
    expect(planAmountPaise("max", "half_yearly")).toBe(819000);
  });

  it("a free property reads as free and never reports a paid period", async () => {
    h.state.tier = "free";
    // Even with a stale row present, property_tier() is authoritative.
    h.state.row = { plan: "annual", period_end: "2027-06-15T00:00:00.000Z" };

    const billing = await getPropertyBilling("prop-1");

    expect(billing).toEqual({ tier: "free", isPaid: false, plan: null, periodEnd: null });
  });

  it("a paid property with no readable row still reports paid (tier is authoritative)", async () => {
    h.state.tier = "pro";
    h.state.row = null;

    const billing = await getPropertyBilling("prop-1");

    expect(billing.tier).toBe("pro");
    expect(billing.isPaid).toBe(true);
    expect(billing.plan).toBeNull();
    expect(billing.periodEnd).toBeNull();
  });
});
