import { LegalPage, LegalSection } from "@/components/settings/LegalPage";

export const metadata = { title: "Privacy policy · StayDocs" };

// Settings → Privacy policy. Plain-language summary; replace with your reviewed
// legal copy before a public launch.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="June 2026">
      <p>This policy explains what StayDocs stores and how it is used.</p>
      <LegalSection heading="What we store">
        Your account details, your property and rooms, and the bookings you create — including guest names and
        any notes you add. We store these so the app works for you across devices.
      </LegalSection>
      <LegalSection heading="How it is used">
        Your data is used only to run the app for you: showing your calendar, preventing double-bookings, and
        sending the summaries you turn on. Analytics we collect to improve the app carry IDs only — never your
        guests’ personal details.
      </LegalSection>
      <LegalSection heading="Sharing">
        We do not sell your data. We share it only with the services that run the app (such as hosting and
        payments) and only as needed to provide it to you.
      </LegalSection>
      <LegalSection heading="Your choices">
        You can edit your details in Profile, and export or delete your data by contacting support. Signing out
        clears your data from this device.
      </LegalSection>
      <LegalSection heading="Contact">
        Questions about your privacy? Reach us from the support link in Settings.
      </LegalSection>
    </LegalPage>
  );
}
