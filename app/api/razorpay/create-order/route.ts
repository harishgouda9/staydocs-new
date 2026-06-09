/**
 * POST /api/razorpay/create-order — start a Pro purchase (F9, 02-TRD §6).
 * Order of operations:
 *   1. auth (session required);
 *   2. validate the requested plan ∈ {monthly, annual};
 *   3. read the amount from the SERVER (planAmountPaise) — the client never sends
 *      a price, so it can't underpay;
 *   4. create a Razorpay Order with the Node SDK (key + secret are server-only);
 *   5. record a PENDING subscription (service role) keyed by the order id, so the
 *      verify step has a row to flip and the write can't be forged via the API.
 *
 * Returns only what checkout.js needs: orderId, amount, currency, and the
 * PUBLISHABLE key id. The KEY SECRET is NEVER sent to the client.
 */
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { getCurrentUser, getServiceRoleClient } from "@/lib/supabase";
import { planAmountPaise, type Plan } from "@/lib/billing";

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

function isPlan(v: unknown): v is Plan {
  return v === "monthly" || v === "annual";
}

export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Your session expired. Please sign in again." },
      { status: 401 },
    );
  }

  let body: { plan?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Pick a plan to continue." },
      { status: 400 },
    );
  }
  if (!isPlan(body.plan)) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Pick a plan to continue." },
      { status: 400 },
    );
  }
  const plan = body.plan;
  const amount = planAmountPaise(plan);

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "Payments aren't set up yet. Please try again later." },
      { status: 500 },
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
      notes: { owner_id: user.id, plan },
    });
    orderId = order.id;
  } catch {
    return NextResponse.json<CreateOrderResponse>(
      { ok: false, friendly: "We couldn't start the payment. Please try again." },
      { status: 502 },
    );
  }

  // Record the pending subscription via the service role (subscriptions has no
  // INSERT grant for authenticated — only the trusted server writes it).
  try {
    const service = getServiceRoleClient();
    const { error } = await service.from("subscriptions").insert({
      owner_id: user.id,
      plan,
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
