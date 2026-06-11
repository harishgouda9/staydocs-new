"use client";

import { RouteError } from "@/components/shell/RouteError";

/** Root segment error boundary (02-TRD §7). Friendly fallback + Sentry capture. */
export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError {...props} />;
}
