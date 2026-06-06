/**
 * POST /api/ical/sync — re-sync ONE channel on demand (the owner's "sync now").
 * Requires a session; ownership is enforced inside syncChannelNow (RLS-scoped
 * lookup) before the service-role sync runs (02-TRD §5B import).
 */
import { NextResponse } from "next/server";
import { syncChannelNow } from "@/lib/actions/channels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: { channelId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, friendly: "Missing channel." }, { status: 400 });
  }
  const channelId = typeof body.channelId === "string" ? body.channelId : "";
  if (!channelId) return NextResponse.json({ ok: false, friendly: "Missing channel." }, { status: 400 });

  const result = await syncChannelNow(channelId);
  return NextResponse.json(result, { status: result.ok ? 200 : 401 });
}
