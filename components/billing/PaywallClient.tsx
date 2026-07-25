"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn, formatINR } from "@/lib/utils";
import {
  TIER_META,
  PERIOD_META,
  PERIODS,
  TIERS,
  planAmountPaise,
  perMonthRupees,
  savingsPercent,
  rupees,
  type Tier,
  type Period,
} from "@/lib/billing";
import {
  loadRazorpayScript,
  openRazorpayCheckout,
  type RazorpayHandlerResponse,
} from "@/lib/razorpay-checkout";

/**
 * Paywall (F9, docs/12 P1/P1a). Plans are per property. Calm canvas, a 3-segment
 * billing-period control (annual default), one selectable card per tier (Pro / Max,
 * Pro selected by default), and a sticky Continue CTA. The CTA flow:
 *   create-order({propertyId, tier, period}) → load checkout.js → open Razorpay →
 *   on success verify → /today?upgraded=1. Every failure surfaces friendly, typed
 *   copy — never a raw code. The CTA is disabled while an order is being created or
 *   verified. The amount is ALWAYS derived server-side; the client sends only the
 *   tier + period.
 */
export function PaywallClient({
  testMode,
  propertyId,
  propertyName,
}: {
  testMode: boolean;
  propertyId: string;
  propertyName: string;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("annual");
  const [tier, setTier] = useState<Tier>("pro");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onContinue() {
    setError(null);
    setBusy(true);
    try {
      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ propertyId, tier, period }),
      });
      const order = (await orderRes.json().catch(() => null)) as
        | { orderId?: string; amount?: number; currency?: string; key?: string; friendly?: string }
        | null;

      if (!orderRes.ok || !order?.orderId || !order.key || typeof order.amount !== "number") {
        setError(order?.friendly ?? "We couldn't start the payment. Please try again.");
        setBusy(false);
        return;
      }

      const ready = await loadRazorpayScript();
      if (!ready) {
        setError("We couldn't open the payment window. Check your connection and try again.");
        setBusy(false);
        return;
      }

      openRazorpayCheckout({
        key: order.key,
        amount: order.amount,
        currency: order.currency ?? "INR",
        order_id: order.orderId,
        name: "StayDocs",
        description: `StayDocs ${TIER_META[tier].name} — ${PERIOD_META[period].label}`,
        theme: { color: "#1F1D1B" },
        modal: {
          ondismiss: () => {
            // The owner closed checkout without paying — re-enable the CTA quietly.
            setBusy(false);
          },
        },
        handler: (resp: RazorpayHandlerResponse) => {
          void verify(resp);
        },
      });
    } catch {
      setError("We couldn't start the payment. Please try again.");
      setBusy(false);
    }
  }

  async function verify(resp: RazorpayHandlerResponse) {
    try {
      const res = await fetch("/api/razorpay/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(resp),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; friendly?: string } | null;
      if (res.ok && data?.ok) {
        router.push("/today?upgraded=1");
        return;
      }
      setError(
        data?.friendly ??
          "We couldn't confirm that payment. If money was deducted, contact support and we'll sort it out.",
      );
    } catch {
      setError(
        "We couldn't confirm that payment. If money was deducted, contact support and we'll sort it out.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col">
      <div className="flex-1 space-y-6 px-6 pb-28 pt-8">
        <header>
          <h1 className="text-[24px] font-semibold text-ink">Plans are per property</h1>
          <p className="mt-1 text-[14px] text-ink-2">
            You&apos;re choosing a plan for {propertyName}. Your other properties keep their own
            plans.
          </p>
        </header>

        {testMode && (
          <div className="rounded-card border border-amber-border bg-amber-tint px-4 py-3">
            <p className="text-[13px] font-medium text-ink">Test mode — no real money is charged.</p>
          </div>
        )}

        <PeriodSegments period={period} onChange={setPeriod} />

        <div role="radiogroup" aria-label="Plan" className="space-y-4">
          {TIERS.map((t) => (
            <TierCard
              key={t}
              tier={t}
              period={period}
              selected={tier === t}
              onSelect={() => setTier(t)}
            />
          ))}
        </div>

        <p className="text-center text-[13px] text-ink-2">
          No auto-charge — we&apos;ll remind you to renew.
        </p>

        {error && (
          <div className="rounded-card border border-hairline bg-brick-tint px-4 py-3">
            <p className="text-[13px] text-brick">{error}</p>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 border-t border-hairline bg-canvas px-6 py-3">
        <Button fullWidth loading={busy} disabled={busy} onClick={onContinue} className="h-[52px]">
          Continue to payment
        </Button>
      </div>
    </div>
  );
}

/** The 3-segment billing-period control (48px, radius 10; active = ink fill, white text). */
function PeriodSegments({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Billing period"
      className="flex h-input items-stretch gap-1 rounded-pill border border-hairline bg-surface-muted p-1"
    >
      {PERIODS.map((p) => {
        const active = period === p;
        return (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(p)}
            className={cn(
              "flex-1 rounded-pill text-[14px] font-medium transition-colors",
              active ? "bg-ink text-surface" : "text-ink-2 hover:text-ink",
            )}
          >
            {PERIOD_META[p].segment}
          </button>
        );
      })}
    </div>
  );
}

/** One selectable tier card: price for the chosen period, per-month line, savings pill, features. */
function TierCard({
  tier,
  period,
  selected,
  onSelect,
}: {
  tier: Tier;
  period: Period;
  selected: boolean;
  onSelect: () => void;
}) {
  const meta = TIER_META[tier];
  const priceRupees = rupees(planAmountPaise(tier, period));
  const showPerMonth = period !== "monthly";
  const savings = savingsPercent(tier, period);

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "w-full rounded-card border-2 bg-surface p-5 text-left transition-colors",
        selected ? "border-ink" : "border-hairline hover:border-ink-3",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[17px] font-semibold text-ink">{meta.name}</p>
          <p className="mt-0.5 text-[13px] text-ink-2">{meta.blurb}</p>
        </div>
        <span
          aria-hidden
          className={cn(
            "mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
            selected ? "border-ink bg-ink text-surface" : "border-ink-3",
          )}
        >
          {selected && <Check size={12} strokeWidth={1.75} />}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-[28px] font-semibold text-ink">{formatINR(priceRupees)}</span>
        <span className="text-[15px] text-ink-2">{PERIOD_META[period].unit}</span>
        {savings > 0 && (
          <span className="ml-auto rounded-pill bg-amber-tint px-2.5 py-1 text-[12px] font-medium text-amber">
            Save {savings}%
          </span>
        )}
      </div>
      {showPerMonth && (
        <p className="mt-1 text-[13px] text-ink-2">
          works out to {formatINR(perMonthRupees(tier, period))}/month
        </p>
      )}

      <ul className="mt-4 space-y-2.5">
        {meta.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-bg text-sage">
              <Check size={14} strokeWidth={1.75} />
            </span>
            <span className="text-[14px] text-ink">{feature}</span>
          </li>
        ))}
      </ul>
    </button>
  );
}
