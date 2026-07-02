import { afterEach, describe, it, expect, vi } from "vitest";
import {
  parseOcrResult,
  ocrToBookingPrefill,
  lowConfidenceFields,
  lowConfidenceFieldKeys,
  isOcrCapped,
  shouldCountScan,
  withinRateLimit,
  currentOcrMonth,
  normalizeSource,
  demoOcrResult,
  FREE_OCR_CAP,
} from "@/lib/ocr";

/** A realistic vision-model JSON for an Airbnb confirmation screenshot. */
const MODEL_JSON = {
  guest_name: "Anita Desai",
  check_in: "2026-07-10",
  check_out: "2026-07-12",
  room_hint: "Sea View",
  total_amount: 5400,
  source: "Airbnb",
  confidence: {
    guest_name: 0.97,
    check_in: 0.91,
    check_out: 0.88,
    total_amount: 0.5,
    source: 0.95,
    room_hint: 0.6,
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  delete process.env.OCR_API_KEY;
});

describe("mock scan — validate then map to a prefilled booking", () => {
  it("parses a good read and maps every field", () => {
    const parsed = parseOcrResult(MODEL_JSON);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { prefill, roomHint, lowConfidence } = ocrToBookingPrefill(parsed.result);
    expect(prefill.guestName).toBe("Anita Desai");
    expect(prefill.checkIn).toBe("2026-07-10");
    expect(prefill.checkOut).toBe("2026-07-12");
    expect(prefill.totalAmount).toBe(5400);
    expect(prefill.source).toBe("airbnb"); // normalised from "Airbnb"
    expect(roomHint).toBe("Sea View");
  });

  it("drops a malformed date instead of failing the whole read", () => {
    const parsed = parseOcrResult({ ...MODEL_JSON, check_in: "10 July 2026" });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { prefill } = ocrToBookingPrefill(parsed.result);
    expect(prefill.checkIn).toBeUndefined(); // not a yyyy-MM-dd → left for the user
    expect(prefill.guestName).toBe("Anita Desai");
  });

  it("normalises common source spellings", () => {
    expect(normalizeSource("Booking.com")).toBe("booking");
    expect(normalizeSource("MakeMyTrip")).toBe("mmt");
    expect(normalizeSource("WhatsApp")).toBe("direct");
    expect(normalizeSource("nonsense")).toBeUndefined();
  });
});

it("sends the OCR API key in a header instead of the URL", async () => {
  process.env.OCR_API_KEY = "test-key";
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text: '{"guest_name":"Ada"}' }] } }] }),
  });
  vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

  const { scanImageWithVision } = await import("@/lib/ocr-vision");
  await scanImageWithVision({ imageBase64: "abc", mimeType: "image/jpeg" });

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit | undefined];
  expect(url).not.toContain("key=test-key");
  const headers = init?.headers as Record<string, string> | undefined;
  expect(headers).toMatchObject({ "x-goog-api-key": "test-key" });
});

describe("free cap — the 11th scan is a soft upsell, never an error", () => {
  it("allows up to the cap, blocks once it is reached", () => {
    expect(isOcrCapped(9, false)).toBe(false); // 10th scan allowed
    expect(isOcrCapped(FREE_OCR_CAP, false)).toBe(true); // 11th blocked
    expect(isOcrCapped(FREE_OCR_CAP + 5, false)).toBe(true);
  });

  it("Pro users skip the cap entirely", () => {
    expect(isOcrCapped(FREE_OCR_CAP, true)).toBe(false);
    expect(isOcrCapped(999, true)).toBe(false);
  });
});

describe("low-confidence flagging (< 0.7)", () => {
  it("flags only fields below the threshold (0.7 is fine, 0.69 is not)", () => {
    expect(lowConfidenceFields({ a: 0.9, b: 0.69, c: 0.7 })).toEqual(["b"]);
    expect(lowConfidenceFields({})).toEqual([]);
    expect(lowConfidenceFields(null)).toEqual([]);
  });

  it("maps flagged OCR fields to booking-form keys", () => {
    const keys = lowConfidenceFieldKeys(MODEL_JSON.confidence);
    // total_amount (0.5) and room_hint (0.6) are below 0.7
    expect(keys).toEqual(expect.arrayContaining(["totalAmount", "roomId"]));
    expect(keys).not.toContain("guestName");
  });
});

describe("failure → manual fallback (parse rejects unusable reads)", () => {
  it("rejects non-objects and wrong-typed fields", () => {
    expect(parseOcrResult("not json").ok).toBe(false);
    expect(parseOcrResult(42).ok).toBe(false);
    expect(parseOcrResult(null).ok).toBe(false);
    expect(parseOcrResult({ guest_name: 123 }).ok).toBe(false); // wrong type
  });

  it("rejects a structurally-valid but empty read (nothing to prefill)", () => {
    expect(parseOcrResult({ source: "airbnb", confidence: {} }).ok).toBe(false);
  });

  it("accepts a read with just a name, or just both dates", () => {
    expect(parseOcrResult({ guest_name: "Ravi" }).ok).toBe(true);
    expect(parseOcrResult({ check_in: "2026-07-10", check_out: "2026-07-12" }).ok).toBe(true);
  });
});

describe("metering — a retry after a failure does not double-count", () => {
  it("counts only a successful read", () => {
    expect(shouldCountScan(true)).toBe(true);
    expect(shouldCountScan(false)).toBe(false);
  });

  it("a failed scan then a successful retry increments exactly once", () => {
    let count = 5;
    const meter = (parsedOk: boolean) => {
      if (shouldCountScan(parsedOk)) count += 1;
    };
    meter(false); // failed read → not metered
    expect(count).toBe(5);
    meter(true); // retry succeeds → metered once
    expect(count).toBe(6);
  });
});

describe("rate limit — 1 scan / 5s", () => {
  it("allows the first scan and blocks a too-soon retry", () => {
    expect(withinRateLimit(undefined, 10_000)).toBe(true);
    expect(withinRateLimit(10_000, 12_000)).toBe(false); // 2s < 5s
    expect(withinRateLimit(10_000, 15_000)).toBe(true); // exactly 5s
  });
});

describe("helpers", () => {
  it("currentOcrMonth is the first of the month (UTC)", () => {
    expect(currentOcrMonth(new Date("2026-06-20T10:00:00Z"))).toBe("2026-06-01");
  });

  it("the demo read is usable and carries a low-confidence field", () => {
    const demo = demoOcrResult();
    expect(parseOcrResult(demo).ok).toBe(true);
    expect(lowConfidenceFields(demo.confidence).length).toBeGreaterThan(0);
  });
});

// One real scan — runs ONLY when OCR_API_KEY is set (skipped in CI so the gate
// stays green). Point OCR_TEST_IMAGE at a real screenshot for a meaningful check;
// otherwise a 1x1 pixel just proves the transport + JSON contract end to end.
const ONE_PX_JPEG =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//////////////////////////////////////////////" +
  "////////////////////////////////////////////////2wBDAf//////////////////////////" +
  "////////////////////////////////////////////////////////////////////////wgARCAAB" +
  "AAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAU" +
  "AQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AfwH/2Q==";

const realScan = process.env.OCR_API_KEY ? it : it.skip;
realScan(
  "calls the live vision model without throwing",
  async () => {
    const { scanImageWithVision } = await import("@/lib/ocr-vision");
    const result = await scanImageWithVision({ imageBase64: ONE_PX_JPEG, mimeType: "image/jpeg" });
    expect(typeof result).toBe("object");
  },
  20_000,
);
