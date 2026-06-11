/**
 * Analytics PII guard (02-TRD §8) — pure, SDK-free, so the rule is unit-tested
 * without loading posthog-js. PostHog events carry IDs only; guest names, phones,
 * and emails are business data under RLS and must never become analytics props.
 * `stripPii` is the backstop applied to every event (we also avoid passing PII).
 */

/** Property keys that may carry guest PII — dropped before any event is sent. */
export const PII_KEYS = [
  "name",
  "guest_name",
  "guestName",
  "phone",
  "guest_phone",
  "guestPhone",
  "guestPhoneNumber",
  "email",
  "guest_email",
  "guestEmail",
];

/** Remove any PII-looking properties (defence in depth; we don't pass them anyway). */
export function stripPii<T extends Record<string, unknown> | undefined>(props: T): T {
  if (!props) return props;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!PII_KEYS.includes(key)) clean[key] = value;
  }
  return clean as T;
}
