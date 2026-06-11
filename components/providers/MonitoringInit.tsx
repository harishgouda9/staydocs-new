"use client";

/**
 * Browser-side monitoring init (02-TRD §7–§8). Starts Sentry (PII-scrubbed, no
 * replay) and PostHog (IDs only) once on mount. Renders nothing. Both are inert
 * without their respective public keys, so this is safe with no secrets set.
 */
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import {
  baseSentryOptions,
  scrubEvent,
  sentryDsn,
  type SentryEventLike,
} from "@/lib/monitoring/sentry";
import { initAnalytics } from "@/lib/analytics";

let started = false;

export function MonitoringInit() {
  useEffect(() => {
    if (started) return;
    started = true;

    if (sentryDsn()) {
      Sentry.init({
        ...baseSentryOptions(),
        beforeSend(event) {
          return scrubEvent(event as unknown as SentryEventLike) as unknown as typeof event;
        },
      });
    }

    initAnalytics();
  }, []);

  return null;
}
