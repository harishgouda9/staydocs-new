/**
 * GET/POST /api/whatsapp/send-summaries — the daily WhatsApp summary cron
 * (02-TRD §5, §10, 03-APP-FLOW Flow D). Authenticated by
 * `Authorization: Bearer ${CRON_SECRET}` (Vercel cron sends this header).
 *
 * Schedule (vercel.json): `30 2 * * *` = 02:30 UTC = 08:00 IST, daily (Hobby-OK).
 * For each enabled property with ≥1 active recipient it builds the body, sends via
 * the BSP per recipient (retry ×2 with backoff), logs every send, and raises a
 * whatsapp_failed notification on any failure. One bad recipient never crashes the
 * run. Writes go via the service role (whatsapp_log INSERT is server-only).
 */
import { NextResponse } from "next/server";
import { getServiceRoleClient } from "@/lib/supabase";
import { sendDailySummaries } from "@/lib/whatsapp-send";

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

  const result = await sendDailySummaries(supabase);
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(req: Request): Promise<Response> {
  return handle(req);
}

export async function POST(req: Request): Promise<Response> {
  return handle(req);
}
