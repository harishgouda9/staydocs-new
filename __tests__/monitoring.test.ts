import { describe, it, expect } from "vitest";
import { baseSentryOptions, scrubEvent } from "@/lib/monitoring/sentry";
import { stripPii, PII_KEYS } from "@/lib/monitoring/pii";

describe("Sentry PII scrubber (02-TRD §8)", () => {
  it("strips cookies and session/auth headers, keeps innocuous ones", () => {
    const event = scrubEvent({
      request: {
        cookies: { sb: "token" },
        headers: {
          Cookie: "sb=token",
          Authorization: "Bearer secret",
          "X-Supabase-Auth": "jwt",
          "Content-Type": "application/json",
        },
      },
    });
    expect(event.request?.cookies).toBeUndefined();
    expect(event.request?.headers).toEqual({ "Content-Type": "application/json" });
  });

  it("reduces the user to an id only — no email/ip/username", () => {
    const event = scrubEvent({
      user: { id: "u1", email: "owner@example.com", ip_address: "1.2.3.4", username: "asha" },
    });
    expect(event.user).toEqual({ id: "u1" });
  });

  it("nulls a user that carries no id (so no PII leaks)", () => {
    expect(scrubEvent({ user: { email: "owner@example.com" } }).user).toBeNull();
  });

  it("config disables PII, samples traces at 0.1, and never enables replay", () => {
    const opts = baseSentryOptions();
    expect(opts.sendDefaultPii).toBe(false);
    expect(opts.tracesSampleRate).toBe(0.1);
    // No Replay integration is configured anywhere — its sample keys are absent.
    expect("replaysSessionSampleRate" in opts).toBe(false);
    expect("replaysOnErrorSampleRate" in opts).toBe(false);
  });
});

describe("PostHog IDs-only guard (02-TRD §8)", () => {
  it("drops guest name / phone / email from event properties", () => {
    const clean = stripPii({
      room_id: "r1",
      source: "walk_in",
      guest_name: "Asha",
      guestPhone: "+91...",
      email: "a@b.com",
    });
    expect(clean).toEqual({ room_id: "r1", source: "walk_in" });
  });

  it("passes through id-only props untouched and tolerates undefined", () => {
    expect(stripPii({ booking_id: "b1", count: 3 })).toEqual({ booking_id: "b1", count: 3 });
    expect(stripPii(undefined)).toBeUndefined();
  });

  it("blocks the documented PII keys", () => {
    expect(PII_KEYS).toEqual(expect.arrayContaining(["guest_name", "guest_phone", "guest_email"]));
  });
});
