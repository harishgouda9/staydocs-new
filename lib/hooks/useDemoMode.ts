"use client";

import { useEffect, useState } from "react";
import { isDemoMode } from "@/lib/demo-mode";

/**
 * Reactive demo-mode flag for Client Components (e.g. the demo banner).
 *
 * Lives apart from `lib/demo-mode.ts` so that module stays React-free: server code
 * (the iCal sync, the Razorpay/billing routes) reaches `lib/notifications.ts` →
 * `isDemoMode`, and a `useEffect`/`useState` import in that chain would make Next
 * treat those Server Components as client (build error). Same reason `middleware.ts`
 * inlines the cookie string.
 */
export function useDemoMode(): boolean {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(isDemoMode());
  }, []);
  return demo;
}
