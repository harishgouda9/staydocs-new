"use client";

/**
 * "Adding to: Sunrise Homestay" — the header line every write form shows once the
 * account holds more than one property (docs/12 P3 Layer 1).
 *
 * It renders the property the form CAPTURED when it opened, not the currently
 * active one. So if the owner switches properties with this sheet open, the line
 * keeps naming where the save will actually land — the UI never lies about the
 * target, and the server enforces the same id (Layer 2).
 *
 * Renders nothing for a single-property account: there is nothing to disambiguate.
 */
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";

export function PropertyScopeNote({
  propertyId,
  verb = "Adding to",
}: {
  propertyId: string | null;
  /** "Adding to" (create) · "Editing in" (edit) · "Connecting to" (channels). */
  verb?: string;
}) {
  const { properties } = useActiveProperty();
  if (properties.length <= 1 || !propertyId) return null;

  const name = properties.find((p) => p.id === propertyId)?.name;
  if (!name) return null;

  return (
    <p className="text-[13px] text-ink-2">
      {verb}: <span className="font-medium text-ink">{name}</span>
    </p>
  );
}
