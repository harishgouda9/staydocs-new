import { LegalPage, LegalSection } from "@/components/settings/LegalPage";

export const metadata = { title: "Terms of service · StayDocs" };

// Settings → Terms of service. Plain-language summary; replace with your reviewed
// legal copy before a public launch.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="June 2026">
      <p>
        StayDocs helps you manage bookings for your property. By using the app you agree to these terms.
        Please read them with care.
      </p>
      <LegalSection heading="Using StayDocs">
        You are responsible for the accuracy of the bookings, prices, and guest details you record, and for
        keeping your account secure. Use the app only for managing your own property.
      </LegalSection>
      <LegalSection heading="Your data">
        Your bookings and guest details belong to you. We store them so the app works across your devices and
        never sell them. You can export or delete your data by contacting support.
      </LegalSection>
      <LegalSection heading="Plans and payments">
        Some features need a paid plan. Charges are shown before you pay. Paid plans renew for the period you
        choose until you cancel.
      </LegalSection>
      <LegalSection heading="Availability">
        We work to keep the app reliable, but it is provided “as is”. We are not liable for losses from
        double-bookings, missed messages, or downtime beyond our reasonable control.
      </LegalSection>
      <LegalSection heading="Changes">
        We may update these terms as the app grows. We will note the date above when we do.
      </LegalSection>
    </LegalPage>
  );
}
