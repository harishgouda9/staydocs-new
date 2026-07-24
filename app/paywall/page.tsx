import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { getPropertyBilling } from "@/lib/actions/billing";
import { isTestKey } from "@/lib/billing";
import { formatDateIN } from "@/lib/utils";
import { PaywallClient } from "@/components/billing/PaywallClient";

/**
 * Paywall (F9, docs/12 P1) — a TOP-LEVEL route (outside the (tabs) shell), so it
 * has no bottom nav. Plans are per property. This server component gates auth,
 * resolves the property in context (until the P2 switcher, the owner's first
 * property), short-circuits when that property is already on a paid plan (a calm
 * confirmation, not a bounce), and computes test-mode from the server-only key id.
 * Only the `testMode` boolean + the property id/name reach the client.
 */
export const dynamic = "force-dynamic";

export default async function PaywallPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/paywall");

  // Property context — until the P2 switcher, the owner's first property.
  const supabase = await getServerClient();
  const { data: property } = await supabase
    .from("properties")
    .select("id,name")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!property) redirect("/onboarding");

  const billing = await getPropertyBilling(property.id);
  if (billing.isPaid) {
    const tierName = billing.tier === "max" ? "Max" : "Pro";
    return <AlreadyOnPlan tierName={tierName} periodEnd={billing.periodEnd} propertyName={property.name} />;
  }

  const testMode = isTestKey(process.env.RAZORPAY_KEY_ID);
  return <PaywallClient testMode={testMode} propertyId={property.id} propertyName={property.name} />;
}

function AlreadyOnPlan({
  tierName,
  periodEnd,
  propertyName,
}: {
  tierName: string;
  periodEnd: string | null;
  propertyName: string;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col px-6 py-8">
      <Link
        href="/today"
        aria-label="Back to today"
        className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
      >
        <ArrowLeft size={20} strokeWidth={1.75} />
      </Link>

      <section className="mt-6 rounded-card border border-hairline bg-surface p-6 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-bg text-sage">
          <BadgeCheck size={24} strokeWidth={1.75} />
        </span>
        <p className="mt-4 text-[17px] font-semibold text-ink">
          {propertyName} is on {tierName}
        </p>
        <p className="mt-1.5 text-[14px] text-ink-2">
          {periodEnd
            ? `This plan is active until ${formatDateIN(periodEnd, true)}. We'll remind you before it renews.`
            : "This plan is active. Everything is unlocked."}
        </p>
        <Link
          href="/today"
          className="mt-5 inline-flex h-input items-center justify-center rounded-pill bg-ink px-5 text-[14px] font-medium text-surface hover:bg-ink/90"
        >
          Back to today
        </Link>
      </section>
    </main>
  );
}
