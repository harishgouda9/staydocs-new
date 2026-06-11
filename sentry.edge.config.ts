// Sentry — Edge runtime init (middleware / edge routes). Same scrubber + options
// as the server config; the edge SDK shares the @sentry/nextjs surface. Inert
// without a DSN.
import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions, scrubEvent, type SentryEventLike } from "./lib/monitoring/sentry";

Sentry.init({
  ...baseSentryOptions(),
  beforeSend(event) {
    return scrubEvent(event as unknown as SentryEventLike) as unknown as typeof event;
  },
});
