"use client";

/**
 * "Add a property" screen (docs/12 P2). Reuses PropertyRoomsForm — the same form
 * onboarding renders — so the two creation paths cannot drift. On success the new
 * property is already the active one server-side, so we refresh the property list
 * and drop the previous property's cached rows before landing on Today.
 */
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { PropertyRoomsForm } from "@/components/property/PropertyRoomsForm";
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { propertyKeys } from "@/lib/hooks/useProperties";
import { bookingKeys } from "@/lib/hooks/keys";
import { TIER_LIMITS } from "@/lib/tiers";

export function NewPropertyScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { switchTo } = useActiveProperty();

  async function onCreated(propertyId: string) {
    // The server already pointed the account at the new property; mirror it here
    // so the switch is instant, then refresh the list and every property slice.
    switchTo(propertyId);
    await queryClient.invalidateQueries({ queryKey: propertyKeys.all });
    queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
    queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    router.replace("/today");
  }

  return (
    <main className="px-5 pb-10 pt-4">
      <button
        type="button"
        onClick={() => router.back()}
        aria-label="Back"
        className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
      >
        <ArrowLeft size={20} strokeWidth={1.75} />
      </button>

      <header className="mb-5 mt-2">
        <h1 className="text-[24px] font-semibold text-ink">Add a property</h1>
        <p className="mt-1 text-[14px] text-ink-2">
          It starts on the free plan with up to {TIER_LIMITS.free.roomsPerProperty} rooms. You can
          upgrade this property on its own later.
        </p>
      </header>

      <PropertyRoomsForm submitLabel="Add property" onCreated={onCreated} />
    </main>
  );
}
