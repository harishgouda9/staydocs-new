/**
 * POST /api/channex/webhook — the ONE global inbound endpoint (docs/07 §3.2).
 *
 * Channex retries on non-2xx for ~24h, so this route answers FAST: verify the
 * shared secret (constant-time), zod-validate the envelope, 200 immediately,
 * and do the real work after the response via `after()` (Next 15's waitUntil).
 * The webhook is a trigger only — the ingest pulls the revision by id and never
 * trusts payload data (deliveries arrive out of order by design).
 */
import { NextResponse } from "next/server";
import { after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { channex } from "@/lib/channex/client";
import {
  CHANNEX_SECRET_HEADER,
  verifyWebhookSecret,
  webhookEventSchema,
  type IngestDeps,
} from "@/lib/channex/ingest";
import { handleWebhookEvent } from "@/lib/channex/ingest-run";
import { supabaseIngestStore } from "@/lib/channex/ingest-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Operational alarms carry ids only — never guest names/phones (PII rule). */
function warn(message: string, extra?: Record<string, unknown>): void {
  try {
    Sentry.captureMessage(message, { level: "warning", extra });
  } catch {
    // Monitoring must never break the webhook.
  }
  console.warn(message, extra ?? "");
}

export async function POST(req: Request): Promise<Response> {
  if (
    !verifyWebhookSecret(req.headers.get(CHANNEX_SECRET_HEADER), process.env.CHANNEX_WEBHOOK_SECRET)
  ) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 }); // malformed never improves
  }
  const parsed = webhookEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Flag off ⇒ acknowledge and drop (no retry storm while the feature is dark).
  if (process.env.CHANNEX_ENABLED !== "true") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  after(async () => {
    try {
      const deps: IngestDeps = { store: supabaseIngestStore(), api: channex, warn };
      await handleWebhookEvent(parsed.data, deps);
    } catch (cause) {
      warn("channex: webhook processing failed", {
        event: parsed.data.event,
        cause: String(cause),
      });
    }
  });

  return NextResponse.json({ ok: true });
}
