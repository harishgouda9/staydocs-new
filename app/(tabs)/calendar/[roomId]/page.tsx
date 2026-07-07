import { RoomCalendar } from "@/components/calendar/RoomCalendar";

// Room calendar (C2) — per-room month grid with block/price overrides. The grid,
// selection, and ActionPanel live in the client RoomCalendar. See 03-APP-FLOW C2.
// `params` is a Promise under Next 15's async request APIs.
export default async function RoomCalendarPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <RoomCalendar roomId={roomId} />;
}
