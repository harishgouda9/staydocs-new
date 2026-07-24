"use client";

/**
 * "Your properties" switcher (docs/12 P2) — opened from the top bar. One row per
 * property (name, location, plan, room count, a sage check on the active one),
 * then "Add a property" and "Manage plan" for the ACTIVE property.
 *
 * Tapping a row switches immediately: every property-scoped query key changes, so
 * the tabs re-render with skeletons and can never flash the other property's rows.
 * The chevron is always shown — even with one property — so owners discover that
 * more than one is possible (docs/12 P2 note).
 */
import { useRouter } from "next/navigation";
import { BadgeCheck, Check, Plus } from "lucide-react";
import { Sheet } from "@/components/sheets/Sheet";
import { PlanPill } from "@/components/property/PlanPill";
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { cn } from "@/lib/utils";
import { MAX_PROPERTIES_PER_ACCOUNT } from "@/lib/tiers";

export function PropertySwitcherSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { properties, activePropertyId, canAddProperty, demo, switchTo } = useActiveProperty();

  function choose(propertyId: string) {
    switchTo(propertyId);
    onClose();
  }

  function go(path: string) {
    onClose();
    router.push(path);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Your properties" grabHandle>
      <div className="pb-2">
        <div className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline">
          {properties.map((property) => {
            const active = property.id === activePropertyId;
            const meta = [
              property.location,
              `${property.roomCount} ${property.roomCount === 1 ? "room" : "rooms"}`,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <button
                key={property.id}
                type="button"
                onClick={() => choose(property.id)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3.5 text-left",
                  active ? "bg-sage-bg" : "hover:bg-surface-muted",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-medium text-ink">{property.name}</span>
                    <PlanPill tier={property.tier} />
                  </div>
                  <p className="mt-0.5 truncate text-[13px] text-ink-2">{meta}</p>
                </div>
                {active && (
                  <Check size={18} strokeWidth={1.75} className="shrink-0 text-sage" aria-label="Active" />
                )}
              </button>
            );
          })}
        </div>

        {demo ? (
          <div className="mt-4 rounded-card bg-amber-tint px-4 py-3.5">
            <p className="text-[15px] font-medium text-ink">Adding properties needs an account</p>
            <p className="mt-0.5 text-[13px] text-ink-2">
              This is the demo property. Create a free account to manage your own.
            </p>
          </div>
        ) : canAddProperty ? (
          <button
            type="button"
            onClick={() => go("/properties/new")}
            className="mt-4 flex h-input w-full items-center justify-center gap-2 rounded-pill bg-ink text-[15px] font-medium text-surface"
          >
            <Plus size={18} strokeWidth={1.75} />
            Add a property
          </button>
        ) : (
          <p className="mt-4 text-center text-[13px] text-ink-2">
            You can manage up to {MAX_PROPERTIES_PER_ACCOUNT} properties on one account.
          </p>
        )}

        <button
          type="button"
          onClick={() => go("/paywall")}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-pill border border-hairline px-4 py-3 text-[15px] font-medium text-ink hover:bg-surface-muted"
        >
          <BadgeCheck size={18} strokeWidth={1.75} className="text-ink-2" />
          Manage plan
        </button>
      </div>
    </Sheet>
  );
}
