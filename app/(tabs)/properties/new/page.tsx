import type { Metadata } from "next";
import { NewPropertyScreen } from "@/components/property/NewPropertyScreen";

/**
 * "Add a property" (docs/12 P2) — a pushed screen inside the tabs shell (so it
 * shares the query cache), NOT the auth onboarding route. It renders the SAME
 * property+rooms form onboarding uses; the new property starts on the free plan
 * and becomes the active one.
 */
export const metadata: Metadata = { title: "Add a property" };

export default function NewPropertyPage() {
  return <NewPropertyScreen />;
}
