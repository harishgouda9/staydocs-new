/**
 * GET/POST /api/feedback/send-requests — the daily guest-feedback cron
 * (docs/12 P5 Part C). Authenticated by `Authorization: Bearer ${CRON_SECRET}`,
 * exactly like the daily-summary cron.
 *
 * Schedule (vercel.json): `0 6 * * *` = 06:00 UTC = 11:30 IST, daily — late
 * morning, after checkout. Runs a PARALLEL cron rather than extending the summary
 * one: the summary fires at 08:00 IST for staff, and a review request must reach
 * the guest after they have actually left.
 *
 * For each MAX property with feedback enabled it messages today's eligible
 * check-outs (walk-in / phone / direct, opted in, with a number), logs each send,
 * retries ×2, and never crashes on one bad recipient. Writes go via the service
 * role (feedback_log INSERT is server-only, 0011).
 */
import { NextResponse } from "next/server";
import { getServiceRoleClient } from "@/lib/supabase";
import { sendFeedbackRequests } from "@/lib/feedback-send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // never run unauthenticated
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request): Promise<Response> {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let supabase;
  try {
    supabase = getServiceRoleClient();
  } catch {
    return NextResponse.json({ ok: false, error: "Service role not configured" }, { status: 503 });
  }

  const result = await sendFeedbackRequests(supabase);
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(req: Request): Promise<Response> {
  return handle(req);
}

export async function POST(req: Request): Promise<Response> {
  return handle(req);
}
