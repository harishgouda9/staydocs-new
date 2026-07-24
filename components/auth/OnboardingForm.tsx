"use client";

/**
 * Onboarding step 3 (03-APP-FLOW ON) — the owner's FIRST property and its rooms.
 * The form itself is shared with the in-app "Add a property" screen
 * (components/property/PropertyRoomsForm), so the two creation paths can never
 * drift; this wrapper only decides where the owner lands afterwards.
 */
import { useRouter } from "next/navigation";
import { PropertyRoomsForm } from "@/components/property/PropertyRoomsForm";

export function OnboardingForm() {
  const router = useRouter();
  return <PropertyRoomsForm submitLabel="Continue" onCreated={() => router.replace("/today")} />;
}
