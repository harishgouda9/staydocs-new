/**
 * POST /api/sync/manual — the Today top-bar "sync" button. Re-syncs ALL of the
 * signed-in owner's OTA channels now (02-TRD §5B import). Ownership is enforced
 * inside syncMyChannels (RLS-scoped channel read) before the service-role sync
 * runs.
 *
 * Status maps to the button's outcome copy:
 *   200 → "Synced — {imported} new bookings"
 *   404 → no channels connected → "Connect a channel first to sync"
 *   401 → session expired · 500 → "Couldn't sync — try again"
 */
import { NextResponse } from "next/server";
import { syncMyChannels } from "@/lib/actions/channels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(): Promise<Response> {
  const result = await syncMyChannels();
  if (result.ok) return NextResponse.json(result, { status: 200 });
  const status = result.reason === "auth" ? 401 : result.reason === "no_channels" ? 404 : 500;
  return NextResponse.json(result, { status });
}
