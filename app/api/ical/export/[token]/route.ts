/**
 * GET /api/ical/export/<token>.ics — the PUBLIC, unauthenticated, tokenized
 * availability feed OTAs pull on their own schedule (02-TRD §5B export, docs/05 §4).
 *
 * The token resolves to EITHER a channel (echo-safe, mode-aware feed) or a room
 * (generic per-room feed). The DB query selects ONLY occupancy columns
 * (id, room_id, dates, source, status) — guest name/phone/email/amount never
 * leave Postgres, so the feed structurally cannot carry PII. SUMMARY is always
 * "Unavailable" (see lib/ical/export.ts).
 */
import { getServiceRoleClient } from "@/lib/supabase";
import { parseRoomMapping, otaLabel } from "@/lib/ical/channels";
import {
  buildICalFeed,
  roomOccupancy,
  roomTypeOccupancy,
  type OccBooking,
  type OccBlock,
  type OccEvent,
} from "@/lib/ical/export";

export const runtime = "nodejs";

// Occupancy columns ONLY — deliberately no guest_name/phone/email/amount.
const OCC_BOOKING_COLS = "id,room_id,check_in,check_out,source,status";
const OCC_BLOCK_COLS = "id,room_id,date,is_blocked";

const CALENDAR_HEADERS = {
  "Content-Type": "text/calendar; charset=utf-8",
  "Content-Disposition": 'inline; filename="staydocs.ics"',
  // Short CDN cache — OTAs poll every 1–4h, so 5 min is plenty (02-TRD §5B).
  "Cache-Control": "public, max-age=300, s-maxage=300",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }, // async request API (Next 15)
): Promise<Response> {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (!token) return new Response("Not found", { status: 404 });

  let supabase;
  try {
    supabase = getServiceRoleClient();
  } catch {
    return new Response("Calendar feed unavailable", { status: 503 });
  }

  // 1. A channel token → echo-safe, mode-aware feed.
  const { data: channel } = await supabase
    .from("channels")
    .select("id,channel_type,room_mapping")
    .eq("export_token", token)
    .maybeSingle();

  if (channel) {
    const mapping = parseRoomMapping(channel.room_mapping);
    if (!mapping) return feedResponse(buildICalFeed([], { calName: "StayDocs" }));
    const { bookings, blocks } = await loadOccupancy(supabase, mapping.roomIds);
    const events: OccEvent[] =
      mapping.mode === "room_type"
        ? roomTypeOccupancy(mapping.roomIds, bookings, blocks, { excludeSource: channel.channel_type })
        : roomOccupancy(bookings, blocks, { roomId: mapping.roomIds[0], excludeSource: channel.channel_type });
    return feedResponse(buildICalFeed(events, { calName: `StayDocs — ${otaLabel(channel.channel_type)}` }));
  }

  // 2. A room token → generic per-room feed (no source exclusion).
  const { data: room } = await supabase
    .from("rooms")
    .select("id,name")
    .eq("ical_export_token", token)
    .maybeSingle();

  if (room) {
    const { bookings, blocks } = await loadOccupancy(supabase, [room.id]);
    const events = roomOccupancy(bookings, blocks, { roomId: room.id });
    return feedResponse(buildICalFeed(events, { calName: `StayDocs — ${room.name}` }));
  }

  return new Response("Not found", { status: 404 });
}

async function loadOccupancy(
  supabase: ReturnType<typeof getServiceRoleClient>,
  roomIds: string[],
): Promise<{ bookings: OccBooking[]; blocks: OccBlock[] }> {
  const [bookingsRes, blocksRes] = await Promise.all([
    supabase.from("bookings").select(OCC_BOOKING_COLS).in("room_id", roomIds).neq("status", "cancelled"),
    supabase.from("day_overrides").select(OCC_BLOCK_COLS).in("room_id", roomIds).eq("is_blocked", true),
  ]);
  return {
    bookings: (bookingsRes.data ?? []) as OccBooking[],
    blocks: (blocksRes.data ?? []) as OccBlock[],
  };
}

function feedResponse(body: string): Response {
  return new Response(body, { status: 200, headers: CALENDAR_HEADERS });
}
