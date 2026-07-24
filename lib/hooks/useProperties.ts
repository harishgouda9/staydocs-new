"use client";

/**
 * The owner's properties + which one is active (docs/12 P2). One cache feeds the
 * top-bar switcher, the switcher sheet, and the profile list. Demo mode never
 * touches Supabase (docs/05 §8) — it returns the single demo property.
 */
import { useQuery } from "@tanstack/react-query";
import { listProperties, type PropertiesResult, type PropertySummary } from "@/lib/actions/properties";
import { isDemoMode } from "@/lib/demo-mode";
import { WA_DEMO_PROPERTY } from "@/lib/whatsapp";

export type { PropertySummary };

export const propertyKeys = {
  all: ["properties"] as const,
};

/** Stable id for the demo property so property-scoped query keys still differ. */
export const DEMO_PROPERTY_ID = "demo-property";

const DEMO_RESULT: PropertiesResult = {
  properties: [
    {
      id: DEMO_PROPERTY_ID,
      name: WA_DEMO_PROPERTY,
      location: "Anjuna",
      tier: "free",
      roomCount: 4,
    },
  ],
  activePropertyId: DEMO_PROPERTY_ID,
  canAddProperty: false,
};

async function fetchProperties(): Promise<PropertiesResult> {
  if (isDemoMode()) return DEMO_RESULT;
  return listProperties();
}

export function useProperties() {
  return useQuery({
    queryKey: propertyKeys.all,
    queryFn: fetchProperties,
    staleTime: 5 * 60_000,
  });
}
