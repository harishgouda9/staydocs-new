"use client";

/**
 * PostHog product analytics (02-TRD §8) — IDs ONLY. Guest names, phones, and
 * emails are business data under RLS and must NEVER reach analytics, so:
 *   - autocapture is off (it would hoover form field values),
 *   - session recording is off (no replay),
 *   - identify carries the user id only (no person properties),
 *   - every captured property is run through `stripPii` as a backstop.
 * Inert without NEXT_PUBLIC_POSTHOG_KEY, so dev/builds work with no secret.
 */
import posthog from "posthog-js";
import { stripPii } from "@/lib/monitoring/pii";

export { stripPii };

let initialised = false;

/** Initialise PostHog on the client (no-op without a key, on the server, or twice). */
export function initAnalytics(): void {
  if (initialised || typeof window === "undefined") return;
  // Off in local dev — a key may be set in .env.local, but analytics must not run
  // (or throw console errors / pollute prod data) on localhost. Live in prod/preview.
  if (process.env.NODE_ENV === "development") return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  initialised = true;
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    autocapture: false,
    capture_pageview: true,
    disable_session_recording: true,
    person_profiles: "identified_only",
    sanitize_properties: (properties) => stripPii(properties),
  });
}

/** Capture a product event (id-only props; PII stripped as a backstop). */
export function track(event: string, props?: Record<string, unknown>): void {
  if (!initialised) return;
  posthog.capture(event, stripPii(props));
}

/** Associate events with a user id ONLY — never names/phones/emails. */
export function identify(userId: string): void {
  if (!initialised || !userId) return;
  posthog.identify(userId);
}

/** Clear identity on sign-out / demo exit. */
export function resetAnalytics(): void {
  if (initialised) posthog.reset();
}
