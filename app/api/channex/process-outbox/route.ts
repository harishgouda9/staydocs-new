/**
 * GET/POST /api/channex/process-outbox — the CX5 sweeper + nightly tasks
 * (docs/07 §3.1 steps 3 and 6, §3.5). Authenticated exactly like
 * /api/ical/sync-all: `Authorization: Bearer ${CRON_SECRET}`. Supabase pg_cron
 * calls it via pg_net (SQL printed in docs/CERTIFICATION-RUNBOOK.md):
 *
 *   (no task)         every minute — drain due channex_outbox rows (retries
 *                     with backoff anything the immediate waitUntil kick missed)
 *   ?task=full-sync   nightly, off-peak IST — 500-day resync per connected
 *                     property, sequential (so properties are naturally
 *                     staggered), within Channex's 1-per-24h allowance
 *   ?task=reconcile   nightly — pull the unacked booking-revisions feed and
 *                     re-run ingest (idempotent: replays dedupe and re-ack),
 *                     the docs/07 §3.5 "webhook lost" safety net
 */
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { getServiceRoleClient } from "@/lib/supabase";
import { processOutbox } from "@/lib/channex/outbox";
import { fullSync } from "@/lib/channex/sync";
import { channex } from "@/lib/channex/client";
import { ingestBookingRevision } from "@/lib/channex/ingest-run";
import { supabaseIngestStore } from "@/lib/channex/ingest-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Operational alarms carry ids only — never guest names/phones (PII rule). */
function warn(message: string, extra?: Record<string, unknown>): void {
  try {
    Sentry.captureMessage(message, { level: "warning", extra });
  } catch {
    // Monitoring must never break the sweeper.
  }
  console.warn(message, extra ?? "");
}

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // never run unauthenticated
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request): Promise<Response> {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (process.env.CHANNEX_ENABLED !== "true") {
    return NextResponse.json({ ok: true, skipped: true });
  }

  let client;
  try {
    client = getServiceRoleClient();
  } catch {
    return NextResponse.json({ ok: false, error: "Service role not configured" }, { status: 503 });
  }

  const task = new URL(req.url).searchParams.get("task");

  if (task === "full-sync") {
    const { data: conns } = await client
      .from("channex_connections")
      .select("property_id,status")
      .neq("status", "disabled");
    const results: Array<{ propertyId: string; ok: boolean; error?: string }> = [];
    for (const conn of conns ?? []) {
      try {
        await fullSync(conn.property_id, client);
        results.push({ propertyId: conn.property_id, ok: true });
      } catch (cause) {
        // A property still in setup (no live room groups) is expected — the
        // rest must not be blocked by one failure.
        results.push({ propertyId: conn.property_id, ok: false, error: String(cause) });
      }
    }
    return NextResponse.json({ ok: true, task, properties: results.length, results });
  }

  if (task === "reconcile") {
    let revisions;
    try {
      revisions = (await channex.getBookingRevisionsFeed({ oldestFirst: true })).data ?? [];
    } catch (cause) {
      warn("channex: reconcile feed pull failed", { cause: String(cause) });
      return NextResponse.json({ ok: false, task, error: "Feed pull failed" }, { status: 502 });
    }
    const deps = { store: supabaseIngestStore(client), api: channex, warn };
    let processed = 0;
    for (const rev of revisions.slice(0, 50)) {
      const revisionId = rev.id ?? rev.revision_id;
      if (!revisionId) continue;
      await ingestBookingRevision(String(revisionId), deps);
      processed++;
    }
    return NextResponse.json({ ok: true, task, unacked: revisions.length, processed });
  }

  // Default: the every-minute sweeper — all properties with due pending rows.
  const result = await processOutbox(undefined, client);
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(req: Request): Promise<Response> {
  return handle(req);
}

export async function POST(req: Request): Promise<Response> {
  return handle(req);
}
