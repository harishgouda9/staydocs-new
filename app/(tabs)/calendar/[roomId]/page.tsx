import { RoomCalendar } from "@/components/calendar/RoomCalendar";

// Room calendar (C2) — per-room month grid with block/price overrides. The grid,
// selection, and ActionPanel live in the client RoomCalendar. See 03-APP-FLOW C2.
export default function RoomCalendarPage({ params }: { params: { roomId: string } }) {
  return <RoomCalendar roomId={params.roomId} />;
}
