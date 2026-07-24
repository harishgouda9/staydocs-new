/**
 * POST /api/razorpay/verify — confirm a Pro payment and activate the plan (F9,
 * 02-TRD §6). This is the security-critical half of the money path:
 *   1. auth (session required);
 *   2. require the three checkout fields;
 *   3. verify the Razorpay signature = HMAC_SHA256(`${order_id}|${payment_id}`,
 *      KEY_SECRET), compared in constant time. A bad signature NEVER activates —
 *      we do not trust the client's claim of success;
 *   4. look up the PENDING subscription by order id AND owner — a user can't
 *      activate someone else's order;
 *   5. re-fetch the payment from Razorpay and BIND it to this order, the plan's
 *      server-side amount, and a `captured` status. The checkout signature proves
 *      authenticity but not that the right amount actually settled — and we run no
 *      webhook in v1, so this is the only place that guarantees the money arrived;
 *   6. flip it to active for the period and raise an in-app "Pro unlocked"
 *      notification (service role; both writes are server-only).
 *
 * Idempotent: a replayed verify on an already-active sub returns ok without a
 * second notification. Never leaks raw errors — every branch returns friendly JSON.
 */
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { getCurrentUser, getServiceRoleClient } from "@/lib/supabase";
import { verifyRazorpaySignature } from "@/lib/razorpay-signature";
import { planAmountPaise, periodEnd, isTier, isPeriod, TIER_META } from "@/lib/billing";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface VerifyResponse {
  ok: boolean;
  friendly?: string;
}

const CONFIRM_FAILED =
  "We couldn't confirm that payment. If money was deducted, contact support and we'll sort it out.";

export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json<VerifyResponse>(
      { ok: false, friendly: "Your session expired. Please sign in again." },
      { status: 401 },
    );
  }

  let body: {
    razorpay_order_id?: unknown;
    razorpay_payment_id?: unknown;
    razorpay_signature?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 400 });
  }
  const orderId = body.razorpay_order_id;
  const paymentId = body.razorpay_payment_id;
  const signature = body.razorpay_signature;
  if (
    typeof orderId !== "string" ||
    typeof paymentId !== "string" ||
    typeof signature !== "string" ||
    !orderId ||
    !paymentId ||
    !signature
  ) {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 400 });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    return NextResponse.json<VerifyResponse>(
      { ok: false, friendly: "Payments aren't set up yet. Please try again later." },
      { status: 500 },
    );
  }

  // Verify the checkout signature. A mismatch must NEVER mark the plan active.
  if (!verifyRazorpaySignature(orderId, paymentId, signature, keySecret)) {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 400 });
  }

  // Signature is valid — activate via the service role, scoped to THIS owner.
  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return NextResponse.json<VerifyResponse>(
      { ok: false, friendly: "Payments aren't set up yet. Please try again later." },
      { status: 500 },
    );
  }

  const { data: sub } = await service
    .from("subscriptions")
    .select("id,plan,tier,status")
    .eq("razorpay_order_id", orderId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!sub) {
    return NextResponse.json<VerifyResponse>(
      { ok: false, friendly: "We couldn't find that order. Contact support if money was deducted." },
      { status: 404 },
    );
  }

  // Already activated (a replayed verify) — succeed without a second notification.
  if (sub.status === "active") {
    return NextResponse.json<VerifyResponse>({ ok: true });
  }

  // Both the tier and the period must be ones we priced. (They always are —
  // create-order writes them — but a null/unknown/free value can't be priced, so
  // fail closed rather than guess an amount.)
  const tier = isTier(sub.tier) ? sub.tier : null;
  const period = isPeriod(sub.plan) ? sub.plan : null;
  if (!tier || !period) {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 500 });
  }

  // Bind the payment to THIS order and the plan's server-side amount, and require
  // it to be CAPTURED. The signature only proves authenticity; with no webhook in
  // v1, this re-fetch is what guarantees the right amount of money actually settled
  // before we grant Pro. Any mismatch must NOT activate.
  const keyId = process.env.RAZORPAY_KEY_ID;
  if (!keyId) {
    return NextResponse.json<VerifyResponse>(
      { ok: false, friendly: "Payments aren't set up yet. Please try again later." },
      { status: 500 },
    );
  }
  let payment: { order_id?: string | null; amount?: string | number; status?: string };
  try {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    payment = await razorpay.payments.fetch(paymentId);
  } catch {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 502 });
  }
  const paidPaise = typeof payment.amount === "string" ? Number(payment.amount) : payment.amount;
  if (
    payment.order_id !== orderId ||
    payment.status !== "captured" ||
    paidPaise !== planAmountPaise(tier, period)
  ) {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 400 });
  }

  const start = new Date();
  const end = periodEnd(start, period); // monthly +1 · half_yearly +6 · annual +12 months

  const { error: updateError } = await service
    .from("subscriptions")
    .update({
      status: "active",
      razorpay_payment_id: paymentId,
      period_start: start.toISOString(),
      period_end: end.toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", sub.id);

  if (updateError) {
    return NextResponse.json<VerifyResponse>({ ok: false, friendly: CONFIRM_FAILED }, { status: 500 });
  }

  // Best-effort in-app notification (insert is server-only, and createNotification
  // never throws). A failure here must not fail the activation — the payment
  // already succeeded.
  await createNotification(service, {
    ownerId: user.id,
    type: "payment_received",
    title: `${TIER_META[tier].name} unlocked`,
    body: `Your StayDocs ${TIER_META[tier].name} plan is active for this property. We'll remind you before it renews — no auto-charge.`,
    relatedEntityType: "subscription",
    relatedEntityId: sub.id,
  });

  return NextResponse.json<VerifyResponse>({ ok: true });
}
