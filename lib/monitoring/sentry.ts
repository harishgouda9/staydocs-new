/**
 * Sentry configuration + the single PII scrubber (02-TRD §7–§8). Centralised so
 * the privacy rules live in ONE place and are unit-tested without the SDK:
 *
 *   - sendDefaultPii: false        — Sentry never attaches IP / cookies itself.
 *   - tracesSampleRate: 0.1        — light performance sampling, no session replay
 *                                    (we never add the Replay integration).
 *   - beforeSend → scrubEvent      — strip cookies + auth headers, and reduce the
 *                                    user to an id only. No guest names / phones /
 *                                    emails ever leave the device to Sentry.
 *
 * Region note: Sentry has no India region — use a US project (the DSN selects it,
 * 02-TRD §8). Without a DSN the SDK is inert, so builds work with no secret set.
 */

/** Loose shape of a Sentry event — enough to scrub it without importing the SDK. */
export interface SentryEventLike {
  request?: {
    cookies?: unknown;
    headers?: Record<string, unknown>;
    [key: string]: unknown;
  };
  user?: { id?: string; [key: string]: unknown } | null;
  [key: string]: unknown;
}

/** Header names that must never reach Sentry (they carry the session). */
const SENSITIVE_HEADERS = ["cookie", "set-cookie", "authorization", "x-supabase-auth"];

/**
 * Strip session + PII from an outgoing Sentry event (the `beforeSend` hook).
 * Mutates and returns the event. Removes request cookies, sensitive headers, and
 * everything on `user` except the id — guest names/phones/emails are business
 * data under RLS, never analytics (02-TRD §8).
 */
export function scrubEvent<T extends SentryEventLike>(event: T): T {
  if (event.request) {
    delete event.request.cookies;
    const headers = event.request.headers;
    if (headers && typeof headers === "object") {
      for (const key of Object.keys(headers)) {
        if (SENSITIVE_HEADERS.includes(key.toLowerCase())) delete headers[key];
      }
    }
  }
  if (event.user) {
    const id = typeof event.user.id === "string" ? event.user.id : undefined;
    event.user = id ? { id } : null;
  }
  return event;
}

/** The Sentry DSN (US-region project). Server var wins; falls back to the public one. */
export function sentryDsn(): string | undefined {
  return process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;
}

/** Scalar init options shared by the client, server, and edge runtimes. */
export function baseSentryOptions() {
  return {
    dsn: sentryDsn(),
    environment:
      process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV || "development",
    // Light tracing; explicitly no session replay (no Replay integration added).
    tracesSampleRate: 0.1,
    // Sentry must not attach IP/cookies/etc. We add only an id in beforeSend.
    sendDefaultPii: false,
    // Off in local dev — a DSN may be set in .env.local, but we don't want dev
    // errors/traces hitting Sentry (noise + console errors). Live in prod/preview.
    enabled: Boolean(sentryDsn()) && process.env.NODE_ENV !== "development",
  };
}
