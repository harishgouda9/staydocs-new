/**
 * Guest feedback requests (docs/12 P5 Part C) — the pure core and the cron's
 * decisions, which is where the risk lives: this feature messages real guests, so
 * every rule that decides WHO gets a message is proven here with no DB.
 *
 * The three things that must never break: consent is required, the property must
 * be on Max, and one guest is asked at most once.
 */
import { describe, it, expect, vi } from "vitest";
import {
  dueForFeedback,
  feedbackReady,
  feedbackVariables,
  guestFirstName,
  isFeedbackDue,
  maskedGuestRef,
  normalizeReviewUrl,
  renderFeedbackMessage,
  toFeedbackTimeValue,
  FEEDBACK_DEFAULT_SEND_TIME,
  type FeedbackCandidate,
  type FeedbackSettings,
} from "@/lib/feedback";
import {
  executeFeedbackPlan,
  planFeedback,
  type FeedbackPropertyInput,
  type FeedbackSink,
} from "@/lib/feedback-send";

const TODAY = "2026-08-12";

const guest = (over: Partial<FeedbackCandidate> = {}): FeedbackCandidate => ({
  bookingId: "b1",
  guestName: "Asha Rao",
  guestPhone: "+919812345678",
  source: "walk_in",
  checkOut: TODAY,
  feedbackOptIn: true,
  ...over,
});

const settings = (over: Partial<FeedbackSettings> = {}): FeedbackSettings => ({
  enabled: true,
  send_time_local: "11:00",
  google_review_url: "https://g.page/r/demo",
  timezone: "Asia/Kolkata",
  ...over,
});

// ── The message ───────────────────────────────────────────────────────────────

describe("the message the guest receives", () => {
  it("renders the approved template from the three variables", () => {
    const msg = renderFeedbackMessage(
      feedbackVariables("Sea Breeze Homestay", "Asha Rao", "https://g.page/r/demo"),
    );
    expect(msg).toBe(
      "Thank you for staying with Sea Breeze Homestay, Asha. If you enjoyed your stay, would you leave us a review? https://g.page/r/demo",
    );
  });

  it("addresses the guest by first name, with a neutral fallback", () => {
    expect(guestFirstName("Asha Rao")).toBe("Asha");
    expect(guestFirstName("  ")).toBe("there");
  });
});

// ── Consent + eligibility (the rules that protect guests) ────────────────────

describe("who is due a feedback request", () => {
  it("a directly-hosted guest who opted in, checking out today, with a number", () => {
    expect(isFeedbackDue(guest(), TODAY)).toBe(true);
  });

  it("NEVER without consent — this is the whole point of the opt-in", () => {
    expect(isFeedbackDue(guest({ feedbackOptIn: false }), TODAY)).toBe(false);
  });

  it("never an OTA guest — booking sites run their own review flow", () => {
    for (const source of ["airbnb", "booking", "agoda", "mmt"] as const) {
      expect(isFeedbackDue(guest({ source }), TODAY)).toBe(false);
    }
    // …but every direct source is asked.
    for (const source of ["walk_in", "call", "direct"] as const) {
      expect(isFeedbackDue(guest({ source }), TODAY)).toBe(true);
    }
  });

  it("never without a number, and never before checkout day", () => {
    expect(isFeedbackDue(guest({ guestPhone: null }), TODAY)).toBe(false);
    expect(isFeedbackDue(guest({ guestPhone: "  " }), TODAY)).toBe(false);
    expect(isFeedbackDue(guest({ checkOut: "2026-08-13" }), TODAY)).toBe(false);
  });

  it("filters a mixed day down to exactly the eligible guests", () => {
    const due = dueForFeedback(
      [
        guest({ bookingId: "yes" }),
        guest({ bookingId: "no-consent", feedbackOptIn: false }),
        guest({ bookingId: "ota", source: "airbnb" }),
        guest({ bookingId: "tomorrow", checkOut: "2026-08-13" }),
      ],
      TODAY,
    );
    expect(due.map((g) => g.bookingId)).toEqual(["yes"]);
  });
});

describe("feedbackReady — the property's own settings", () => {
  it("needs both the toggle and a review link", () => {
    expect(feedbackReady(settings())).toBe(true);
    expect(feedbackReady(settings({ enabled: false }))).toBe(false);
    expect(feedbackReady(settings({ google_review_url: null }))).toBe(false);
    expect(feedbackReady(settings({ google_review_url: "   " }))).toBe(false);
    expect(feedbackReady(null)).toBe(false);
  });
});

// ── The plan: Max only ───────────────────────────────────────────────────────

describe("planFeedback — Max only, per property", () => {
  const property = (over: Partial<FeedbackPropertyInput> = {}): FeedbackPropertyInput => ({
    propertyId: "p1",
    propertyName: "Sea Breeze Homestay",
    tier: "max",
    settings: settings(),
    candidates: [guest()],
    ...over,
  });

  it("plans a Max property with everything set up", () => {
    const plan = planFeedback([property()], TODAY);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ propertyId: "p1", reviewUrl: "https://g.page/r/demo" });
    expect(plan[0].guests).toHaveLength(1);
  });

  it("skips Free and Pro properties — the feature is Max only", () => {
    expect(planFeedback([property({ tier: "free" })], TODAY)).toHaveLength(0);
    expect(planFeedback([property({ tier: "pro" })], TODAY)).toHaveLength(0);
  });

  it("a downgraded property stops sending without its settings being touched", () => {
    // Same enabled settings, tier dropped to pro — nothing goes out.
    expect(planFeedback([property({ tier: "pro", settings: settings() })], TODAY)).toHaveLength(0);
  });

  it("skips a Max property that is off, has no link, or has nobody due", () => {
    expect(planFeedback([property({ settings: settings({ enabled: false }) })], TODAY)).toHaveLength(0);
    expect(
      planFeedback([property({ settings: settings({ google_review_url: null }) })], TODAY),
    ).toHaveLength(0);
    expect(planFeedback([property({ candidates: [] })], TODAY)).toHaveLength(0);
  });

  it("only one property of a mixed account is planned", () => {
    const plan = planFeedback(
      [property({ propertyId: "max-one" }), property({ propertyId: "pro-one", tier: "pro" })],
      TODAY,
    );
    expect(plan.map((p) => p.propertyId)).toEqual(["max-one"]);
  });
});

// ── The executor: log everything, retry, never crash ─────────────────────────

function makeSink(asked: string[] = []) {
  const logged: Array<{ bookingId: string; status: string; guestRef: string }> = [];
  const sink: FeedbackSink = {
    async alreadyAsked(bookingId) {
      return asked.includes(bookingId);
    },
    async logSend(row) {
      logged.push({ bookingId: row.bookingId, status: row.status, guestRef: row.guestRef });
    },
  };
  return { sink, logged };
}

const onePlan = [
  {
    propertyId: "p1",
    propertyName: "Sea Breeze Homestay",
    reviewUrl: "https://g.page/r/demo",
    guests: [
      guest({ bookingId: "b1" }),
      guest({ bookingId: "b2", guestName: "Ravi Kumar", guestPhone: "+919700000002" }),
    ],
  },
];

const noSleep = async () => {};

describe("executeFeedbackPlan", () => {
  it("sends once per guest and logs each one", async () => {
    const { sink, logged } = makeSink();
    const send = vi.fn(async () => ({ messageId: "wamid.1" }));

    const result = await executeFeedbackPlan(onePlan, { sink, today: TODAY, send, sleep: noSleep });

    expect(result).toMatchObject({ properties: 1, sent: 2, failed: 0, skipped: 0 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(logged.every((l) => l.status === "sent")).toBe(true);
  });

  it("skips a guest who was already asked — nobody is messaged twice", async () => {
    const { sink, logged } = makeSink(["b1"]);
    const send = vi.fn(async () => ({ messageId: "wamid.1" }));

    const result = await executeFeedbackPlan(onePlan, { sink, today: TODAY, send, sleep: noSleep });

    expect(result).toMatchObject({ sent: 1, skipped: 1 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(logged.map((l) => l.bookingId)).toEqual(["b2"]);
  });

  it("retries twice, then logs a failure — one bad recipient never stops the rest", async () => {
    const { sink, logged } = makeSink();
    const send = vi.fn(async (args: { phone: string }) => {
      if (args.phone === "+919812345678") throw new Error("BSP down");
      return { messageId: "wamid.ok" };
    });

    const result = await executeFeedbackPlan(onePlan, { sink, today: TODAY, send, sleep: noSleep });

    // 3 attempts for the failing guest (1 + 2 retries), 1 for the good one.
    expect(send).toHaveBeenCalledTimes(4);
    expect(result).toMatchObject({ sent: 1, failed: 1 });
    expect(logged).toContainEqual(
      expect.objectContaining({ bookingId: "b1", status: "failed" }),
    );
    expect(logged).toContainEqual(expect.objectContaining({ bookingId: "b2", status: "sent" }));
  });

  it("a thrown SINK never crashes the run", async () => {
    const sink: FeedbackSink = {
      async alreadyAsked() {
        throw new Error("db down");
      },
      async logSend() {
        throw new Error("db down");
      },
    };
    const result = await executeFeedbackPlan(onePlan, {
      sink,
      today: TODAY,
      send: async () => ({ messageId: "x" }),
      sleep: noSleep,
    });
    expect(result).toMatchObject({ failed: 2, sent: 0 });
  });

  it("is inert with no approved template — the default sender throws, all logged failed", async () => {
    const { sink, logged } = makeSink();
    const result = await executeFeedbackPlan(onePlan, {
      sink,
      today: TODAY,
      send: async () => {
        throw new Error("WhatsApp BSP is not configured. Set … BSP_FEEDBACK_TEMPLATE_ID");
      },
      sleep: noSleep,
    });
    expect(result).toMatchObject({ sent: 0, failed: 2 });
    expect(logged.every((l) => l.status === "failed")).toBe(true);
  });
});

// ── Privacy + small helpers ──────────────────────────────────────────────────

describe("the sent log never carries a full phone number", () => {
  it("masks to first name + last 4 digits", () => {
    expect(maskedGuestRef("Asha Rao", "+919812345678")).toBe("Asha ····5678");
  });

  it("falls back to the first name when there is no usable number", () => {
    expect(maskedGuestRef("Asha Rao", null)).toBe("Asha");
    expect(maskedGuestRef("Asha Rao", "12")).toBe("Asha");
  });
});

describe("normalizeReviewUrl", () => {
  it("accepts a real link and rejects anything that isn't one", () => {
    expect(normalizeReviewUrl("https://g.page/r/demo")).toBe("https://g.page/r/demo");
    expect(normalizeReviewUrl("  https://g.page/r/demo  ")).toBe("https://g.page/r/demo");
    expect(normalizeReviewUrl("g.page/r/demo")).toBeNull();
    expect(normalizeReviewUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeReviewUrl("")).toBeNull();
  });
});

describe("toFeedbackTimeValue", () => {
  it("trims a Postgres time and defaults to 11:00", () => {
    expect(toFeedbackTimeValue("11:00:00")).toBe("11:00");
    expect(toFeedbackTimeValue(null)).toBe(FEEDBACK_DEFAULT_SEND_TIME);
  });
});
