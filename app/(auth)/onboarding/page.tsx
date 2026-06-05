import type { Metadata } from "next";
import { OnboardingForm } from "@/components/auth/OnboardingForm";

export const metadata: Metadata = { title: "Set up your property · StayDocs" };

export default function OnboardingPage() {
  return (
    <main>
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
        Set up your property
      </h1>
      <p className="mt-2 text-[14px] text-ink-2">
        Add your property and its rooms. You can change these later.
      </p>

      <div className="mt-8">
        <OnboardingForm />
      </div>
    </main>
  );
}
