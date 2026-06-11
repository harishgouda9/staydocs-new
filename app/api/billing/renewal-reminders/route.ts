/**
 * GET /api/billing/renewal-reminders — daily Pro renewal nudge (F9, 02-TRD §6).
 * Authenticated by `Authorization: Bearer ${CRON_SECRET}` (Vercel cron sends it),
 * mirroring the WhatsApp summary cron. Writes go via the service role.
 *
 * For each active subscription whose period ends within the next 7 days, raise an
 * in-app 'renewal_due' notification — UNLESS one was already raised for this
 * period (idempotency: a matching notification created after period_end − 8 days
 * means we already nudged for this cycle). There is NO auto-charge; the copy says
 * so. One-time Orders mean the owner re-buys when ready.
 *
 * WhatsApp renewal reminders are DEFERRED — they need a separately-approved BSP
 * template (the Phase 8 templates don't cover renewals). v1 is in-app only.
 * Never throws; returns a per-run summary.
 */
import { NextResponse } from "next/server";
import { getServiceRoleClient, type TypedSupabaseClient } from "@/lib/supabase";
import { createNotification } from "@/lib/notifications";
import { formatDateIN } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // never run unauthenticated
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

interface ActiveSub {
  id: string;
  owner_id: string;
  period_end: string | null;
}

async function runReminders(supabase: TypedSupabaseClient): Promise<{ scanned: number; notified: number }> {
  const now = Date.now();
  const horizon = new Date(now + WINDOW_DAYS * DAY_MS).toISOString();
  const nowISO = new Date(now).toISOString();

  const { data: subs } = await supabase
    .from("subscriptions")
    .select("id,owner_id,period_end")
    .eq("status", "active")
    .gt("period_end", nowISO)
    .lte("period_end", horizon);

  const rows = (subs ?? []) as ActiveSub[];
  let notified = 0;

  for (const sub of rows) {
    if (!sub.period_end) continue;
    try {
      // Idempotency: skip if we already nudged for THIS cycle. A reminder created
      // after (period_end − 8 days) belongs to the current renewal window.
      const since = new Date(new Date(sub.period_end).getTime() - 8 * DAY_MS).toISOString();
      const { data: existing } = await supabase
        .from("notifications")
        .select("id")
        .eq("type", "renewal_due")
        .eq("related_entity_id", sub.id)
        .gte("created_at", since)
        .maybeSingle();
      if (existing) continue;

      // The 8-day pre-check above is the authoritative per-cycle dedupe (stricter
      // than createNotification's 24h window, which is satisfied here too).
      const when = formatDateIN(sub.period_end, true);
      const { created } = await createNotification(supabase, {
        ownerId: sub.owner_id,
        type: "renewal_due",
        title: "Your Pro plan renews soon",
        body: `Your StayDocs Pro plan ends on ${when}. No auto-charge — renew when you're ready.`,
        relatedEntityType: "subscription",
        relatedEntityId: sub.id,
      });
      if (created) notified++;
    } catch {
      // one bad row never crashes the run
    }
  }

  return { scanned: rows.length, notified };
}

async function handle(req: Request): Promise<Response> {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let supabase: TypedSupabaseClient;
  try {
    supabase = getServiceRoleClient();
  } catch {
    return NextResponse.json({ ok: false, error: "Service role not configured" }, { status: 503 });
  }

  const result = await runReminders(supabase);
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(req: Request): Promise<Response> {
  return handle(req);
}
