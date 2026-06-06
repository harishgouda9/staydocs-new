/**
 * GET/POST /api/ical/sync-all — the cron import (02-TRD §5B, §10). Authenticated
 * by `Authorization: Bearer ${CRON_SECRET}` (Vercel cron sends this header when
 * CRON_SECRET is set). Syncs every auto-sync channel with the service-role client.
 *
 * Schedule (vercel.json): daily `0 3 * * *` on Hobby; every 30 min needs Vercel
 * Pro (02-TRD §5B cron note). Export needs no cron — OTAs pull it.
 */
import { NextResponse } from "next/server";
import { getServiceRoleClient } from "@/lib/supabase";
import { syncAllChannels } from "@/lib/ical/sync";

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

  const results = await syncAllChannels(supabase);
  const totals = results.reduce(
    (acc, r) => ({
      channels: acc.channels + 1,
      imported: acc.imported + r.imported,
      updated: acc.updated + r.updated,
      conflicts: acc.conflicts + r.conflicts,
      failed: acc.failed + (r.ok ? 0 : 1),
    }),
    { channels: 0, imported: 0, updated: 0, conflicts: 0, failed: 0 },
  );
  return NextResponse.json({ ok: true, ...totals, results });
}

export async function GET(req: Request): Promise<Response> {
  return handle(req);
}

export async function POST(req: Request): Promise<Response> {
  return handle(req);
}
