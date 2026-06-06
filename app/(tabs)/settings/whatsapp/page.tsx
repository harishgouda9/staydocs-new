import { WhatsappScreen } from "@/components/whatsapp/WhatsappScreen";

// WA — WhatsApp daily summary settings (03-APP-FLOW Flow D). Thin wrapper; the
// screen is a client component (data hook + Pro-gated actions). A sub-screen:
// BottomNav hides the nav for /settings/whatsapp.
export default function WhatsappSettingsPage() {
  return <WhatsappScreen />;
}
