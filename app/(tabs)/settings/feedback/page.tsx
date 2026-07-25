import { FeedbackScreen } from "@/components/feedback/FeedbackScreen";

// Guest feedback requests (docs/12 P5 Part C). Thin wrapper; the screen is a
// client component (data hook + Max-gated actions). A sub-screen: BottomNav hides
// the nav for /settings/feedback.
export default function FeedbackSettingsPage() {
  return <FeedbackScreen />;
}
