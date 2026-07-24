"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useAccount } from "@/lib/hooks/useAccount";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { bookingKeys } from "@/lib/hooks/keys";
import { createBooking } from "@/lib/actions/bookings";
import { resetDemoStore, userCreatedDemoBookings } from "@/lib/demo-store";
import { buildDemoImportInputs } from "@/lib/demo-export";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import type { ActiveBooking } from "@/lib/bookings";

/**
 * Demo → account import (Flow E export). After an owner who built bookings in the
 * demo signs in, Today offers to bring those bookings into their real account.
 * Each one is created through the real conflict-checked path, so a clashing or
 * over-cap booking is skipped (reported), never forced. Shows only when: signed
 * in (not demo), at least one real room exists, and there are demo bookings to
 * import. Importing or discarding drops the demo store.
 */
export function DemoImportPrompt() {
  const { data: account } = useAccount();
  const { data } = useBookingsData();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [pending, setPending] = useState<ActiveBooking[] | null>(null);
  const [busy, setBusy] = useState(false);
  // Demo bookings import INTO the property the owner is on (docs/12 P3).
  const propertyId = useActivePropertyId();
  const [done, setDone] = useState(false);

  // Read leftover demo bookings once, on the client.
  useEffect(() => {
    setPending(userCreatedDemoBookings());
  }, []);

  const rooms = data?.rooms ?? [];

  if (done) return null;
  if (!account || account.demo) return null; // demo mode shows its own hero
  if (!pending || pending.length === 0) return null;
  if (rooms.length === 0) return null; // need a room to import into (finish onboarding first)

  const count = pending.length;

  async function importAll() {
    if (!pending) return;
    setBusy(true);
    const inputs = buildDemoImportInputs(pending, rooms, propertyId as string);
    let imported = 0;
    for (const input of inputs) {
      try {
        const result = await createBooking(input);
        if (result.ok) imported += 1;
      } catch {
        // skip a failed row — never block the rest
      }
    }
    resetDemoStore();
    await queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
    await queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    const skipped = count - imported;
    toast(
      skipped > 0
        ? `Imported ${imported} of ${count} — ${skipped} skipped (a room was taken or the free limit was reached)`
        : `Imported ${imported} ${imported === 1 ? "booking" : "bookings"} from your demo`,
      "success",
    );
    setBusy(false);
    setDone(true);
  }

  function discard() {
    resetDemoStore();
    setDone(true);
  }

  return (
    <section className="rounded-card border border-sage-tint bg-sage-bg px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-surface text-sage">
          <PackageOpen size={18} strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-ink">Bring your demo bookings over</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            You added {count} {count === 1 ? "booking" : "bookings"} in the demo. Import{" "}
            {count === 1 ? "it" : "them"} into your account, mapped to your rooms.
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button variant="secondary" disabled={busy} onClick={discard}>
          Not now
        </Button>
        <Button variant="sage" loading={busy} onClick={importAll}>
          Import {count}
        </Button>
      </div>
    </section>
  );
}
