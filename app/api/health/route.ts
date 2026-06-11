import { NextResponse } from "next/server";

/**
 * Liveness probe (02-TRD §7 monitoring). Returns {ok:true} with no auth and no
 * DB call — fast, public, and excluded from middleware so uptime checks don't
 * pay for an auth refresh. Never cached.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ ok: true });
}
