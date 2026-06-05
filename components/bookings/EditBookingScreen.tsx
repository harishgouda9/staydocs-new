"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useAllBookings } from "@/lib/hooks/useAllBookings";
import { EditBookingForm } from "@/components/bookings/EditBookingForm";

/**
 * Edit screen (B2 → `[id]/edit`). A full-screen push-over (no bottom nav — hidden
 * for every `/bookings/<id>` route in BottomNav), reusing the same
 * `EditBookingForm` the detail sheet used. Saving re-runs the Phase 3 conflict
 * path (Layer 2/3, or the demo store) before the change lands; on success we
 * return to the detail screen.
 */
export function EditBookingScreen({ id }: { id: string }) {
  const router = useRouter();
  const { data, isLoading } = useAllBookings();
  const booking = data?.bookings.find((b) => b.id === id) ?? null;

  return (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="sticky top-0 z-10 flex items-center gap-1 border-b border-hairline bg-canvas px-4 py-3">
        <Link
          href={`/bookings/${id}`}
          aria-label="Back to booking"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-surface-muted"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </Link>
        <h1 className="text-[17px] font-semibold text-ink">Edit stay</h1>
      </div>

      <div className="px-4 pb-nav pt-4">
        {isLoading ? (
          <FormSkeleton />
        ) : !booking ? (
          <NotFound />
        ) : (
          <EditBookingForm booking={booking} onSaved={() => router.push(`/bookings/${id}`)} />
        )}
      </div>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading booking">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-input animate-pulse rounded-pill bg-surface-muted" />
      ))}
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 pt-16">
      <p className="text-[16px] font-medium text-ink">Booking not found</p>
      <Link href="/bookings" className="text-[14px] text-ink-2 underline underline-offset-2">
        Back to bookings
      </Link>
    </div>
  );
}
