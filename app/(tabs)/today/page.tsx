import { TodayView } from "@/components/today/TodayView";

// Today (T1) — the hero screen. Data + optimistic rendering live in TodayView
// (client) so new bookings appear immediately. See 03-APP-FLOW T1.
export default function TodayPage() {
  return <TodayView />;
}
