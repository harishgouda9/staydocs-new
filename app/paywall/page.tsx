import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase";
import { getProStatus } from "@/lib/actions/billing";
import { isTestKey } from "@/lib/billing";
import { formatDateIN } from "@/lib/utils";
import { PaywallClient } from "@/components/billing/PaywallClient";

/**
 * Paywall (F9) — a TOP-LEVEL route (outside the (tabs) shell), so it has no bottom
 * nav. Server component: it gates auth, short-circuits for users who are already
 * Pro (a calm confirmation, not a confusing bounce), and computes test-mode from
 * the server-only key id. Only the `testMode` boolean reaches the client — never
 * the key id or secret.
 */
export const dynamic = "force-dynamic";

export default async function PaywallPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/paywall");

  const status = await getProStatus();
  if (status.isPro) {
    return <AlreadyPro periodEnd={status.periodEnd} />;
  }

  const testMode = isTestKey(process.env.RAZORPAY_KEY_ID);
  return <PaywallClient testMode={testMode} />;
}

function AlreadyPro({ periodEnd }: { periodEnd: string | null }) {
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
        <p className="mt-4 text-[17px] font-semibold text-ink">You&apos;re on Pro</p>
        <p className="mt-1.5 text-[14px] text-ink-2">
          {periodEnd
            ? `Your plan is active until ${formatDateIN(periodEnd, true)}. We'll remind you before it renews.`
            : "Your plan is active. Everything is unlocked."}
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
