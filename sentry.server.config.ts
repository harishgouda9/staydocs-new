// Sentry — Node server runtime init (02-TRD §7–§8). Loaded by instrumentation.ts
// at server start. PII discipline lives in lib/monitoring/sentry.ts (the single
// scrubber); this file just wires it to the SDK. Inert without a DSN.
import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions, scrubEvent, type SentryEventLike } from "./lib/monitoring/sentry";

Sentry.init({
  ...baseSentryOptions(),
  beforeSend(event) {
    return scrubEvent(event as unknown as SentryEventLike) as unknown as typeof event;
  },
});
