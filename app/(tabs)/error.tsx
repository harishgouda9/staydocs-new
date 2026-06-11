"use client";

import { RouteError } from "@/components/shell/RouteError";

/**
 * Per-tab error boundary (02-TRD §7). Lives below the tabs layout, so the bottom
 * nav stays put while one screen's error shows a friendly retry, not a white page.
 */
export default function TabsError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError {...props} />;
}
