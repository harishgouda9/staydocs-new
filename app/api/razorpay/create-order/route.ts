/**
 * POST /api/razorpay/create-order — start a plan purchase for ONE property (F9,
 * 02-TRD §6, docs/12 P1). Plans are per property: one order = one property × one
 * tier × one period. Order of operations:
 *   1. auth (session required);
 *   2. validate the body: propertyId (string), tier ∈ {pro, max}, period ∈
 *      {monthly, half_yearly, annual};
 *   3. derive the amount from the SERVER (planAmountPaise(tier, period)) — the
 *      client never sends a price, so it can't underpay;
 *   4. confirm the property belongs to the caller (a user can only buy for their
 *      own property);
 *   5. create a Razorpay Order with the Node SDK (key + secret are server-only);
 *   6. record a PENDING subscription (service role) keyed by the order id, carrying
 *      property_id + tier + plan(period), so verify has a row to flip and the write
 *      can't be forged via the API.
 *
 * Returns only what checkout.js needs: orderId, amount, currency, and the
 * PUBLISHABLE key id. The KEY SECRET is NEVER sent to the client.
 */
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { getCurrentUser, getServiceRoleClient } from "@/lib/supabase";
import { planAmountPaise, isTier, isPeriod } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CreateOrderResponse {
  ok?: false;
  friendly?: string;
  orderId?: string;
  amount?: number;
  currency?: string;
  key?: string;
}

export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Your session expired. Please sign in again." },
      { status: 401 },
    );
  }

  let body: { propertyId?: unknown; tier?: unknown; period?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Pick a plan to continue." },
      { status: 400 },
    );
  }
  const { propertyId, tier, period } = body;
  if (typeof propertyId !== "string" || !propertyId || !isTier(tier) || !isPeriod(period)) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Pick a plan to continue." },
      { status: 400 },
    );
  }

  // Amount is ALWAYS derived server-side from the matrix — the client never sends a
  // price, so it can't underpay for a tier/period.
  const amount = planAmountPaise(tier, period);

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Payments aren't set up yet. Please try again later." },
      { status: 500 },
    );
  }

  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Payments aren't set up yet. Please try again later." },
      { status: 500 },
    );
  }

  // The property must belong to THIS owner — you can only buy a plan for your own
  // property. Checked via the service role with an explicit owner filter.
  const { data: property } = await service
    .from("properties")
    .select("id")
    .eq("id", propertyId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!property) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "We couldn't find that property. Please try again." },
      { status: 403 },
    );
  }

  // Create the Razorpay order.
  let orderId: string;
  try {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: `sd_${user.id.slice(0, 8)}_${Date.now()}`,
      notes: { owner_id: user.id, property_id: propertyId, tier, period },
    });
    orderId = order.id;
  } catch {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "We couldn't start the payment. Please try again." },
      { status: 502 },
    );
  }

  // Record the pending subscription via the service role (subscriptions has no
  // INSERT grant for authenticated — only the trusted server writes it). The `plan`
  // column stores the billing period; `tier` stores which plan was bought.
  try {
    const { error } = await service.from("subscriptions").insert({
      owner_id: user.id,
      property_id: propertyId,
      tier,
      plan: period,
      status: "pending",
      razorpay_order_id: orderId,
    });
    if (error) {
      return NextResponse.json<CreateOrderResponse>(
        { ok: false, friendly: "We couldn't start the payment. Please try again." },
        { status: 500 },
      );
    }
  } catch {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "We couldn't start the payment. Please try again." },
      { status: 500 },
    );
  }

  return NextResponse.json<CreateOrderResponse>({
    orderId,
    amount,
    currency: "INR",
    key: keyId,
  });
}
