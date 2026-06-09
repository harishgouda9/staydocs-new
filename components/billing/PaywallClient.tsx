"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn, formatINR } from "@/lib/utils";
import { PLAN_PRICING, PRO_FEATURES, annualSavingsPercent, type Plan } from "@/lib/billing";
import {
  loadRazorpayScript,
  openRazorpayCheckout,
  type RazorpayHandlerResponse,
} from "@/lib/razorpay-checkout";

/**
 * Paywall (F9, 04-UIUX-BRIEF). Calm canvas, a billing toggle (annual default),
 * one price card, the Pro feature list, and a sticky Continue CTA. The CTA flow:
 *   create-order → load checkout.js → open Razorpay → on success verify →
 *   /today?upgraded=1. Every failure surfaces friendly, typed copy — never a raw
 *   code. The CTA is disabled while an order is being created or verified.
 */
export function PaywallClient({ testMode }: { testMode: boolean }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>("annual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pricing = PLAN_PRICING[plan];

  async function onContinue() {
    setError(null);
    setBusy(true);
    try {
      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan }),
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
        description: `StayDocs Pro — ${pricing.label}`,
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
          <h1 className="text-[24px] font-semibold text-ink">StayDocs Pro</h1>
          <p className="mt-1 text-[14px] text-ink-2">
            Unlimited rooms and bookings, plus everything that saves you time.
          </p>
        </header>

        {testMode && (
          <div className="rounded-card border border-amber-border bg-amber-tint px-4 py-3">
            <p className="text-[13px] font-medium text-ink">Test mode — no real money is charged.</p>
          </div>
        )}

        <BillingToggle plan={plan} onChange={setPlan} />

        <PriceCard plan={plan} />

        <ul className="space-y-3">
          {PRO_FEATURES.map((feature) => (
            <li key={feature} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-bg text-sage">
                <Check size={14} strokeWidth={1.75} />
              </span>
              <span className="text-[15px] text-ink">{feature}</span>
            </li>
          ))}
        </ul>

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

function BillingToggle({ plan, onChange }: { plan: Plan; onChange: (p: Plan) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Billing period"
      className="flex gap-1 rounded-pill border border-hairline bg-surface-muted p-1"
    >
      <Segment label="Annual" active={plan === "annual"} onClick={() => onChange("annual")} />
      <Segment label="Monthly" active={plan === "monthly"} onClick={() => onChange("monthly")} />
    </div>
  );
}

function Segment({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex-1 rounded-pill px-4 py-2.5 text-[14px] font-medium transition-colors",
        active ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink",
      )}
    >
      {label}
    </button>
  );
}

function PriceCard({ plan }: { plan: Plan }) {
  const pricing = PLAN_PRICING[plan];
  return (
    <section className="rounded-card border border-hairline bg-surface p-5">
      <div className="flex items-baseline gap-2">
        <span className="text-[28px] font-semibold text-ink">{formatINR(pricing.rupees)}</span>
        <span className="text-[15px] text-ink-2">{pricing.period}</span>
        {plan === "annual" && (
          <span className="ml-auto rounded-pill bg-sage-bg px-2.5 py-1 text-[12px] font-medium text-sage">
            Save {annualSavingsPercent()}%
          </span>
        )}
      </div>
      <p className="mt-2 text-[13px] text-ink-2">No auto-charge — we&apos;ll remind you to renew.</p>
    </section>
  );
}
