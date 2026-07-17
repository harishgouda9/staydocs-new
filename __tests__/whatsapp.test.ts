import { describe, it, expect } from "vitest";
import {
  bookingLine,
  buildSummaryBody,
  summaryHeader,
  summaryVariables,
  renderFullMessage,
  relevantBookings,
  normalizePhoneE164,
  isValidE164,
  formatPhoneDisplay,
  sendTimeOptions,
  toSendTimeValue,
  WA_DEFAULT_SEND_TIME,
  WA_TEMPLATE,
  type SummaryBooking,
} from "@/lib/whatsapp";

const TODAY = "2026-06-06";

function bk(over: Partial<SummaryBooking> = {}): SummaryBooking {
  return {
    guest_name: "Ravi Kumar",
    guest_phone: "+919876543210",
    total_guests: 2,
    room_name: "Garden",
    check_in: TODAY,
    check_out: "2026-06-09",
    total_amount: 5400,
    paid_amount: 2000,
    ...over,
  };
}

describe("booking line — the exact per-booking format (02-TRD §5)", () => {
  it("renders guest, phone, guests, room, in/out, paid/pending", () => {
    expect(bookingLine(bk())).toBe(
      "• Ravi Kumar — +91 98765 43210 — 2 guests — Room Garden — In 6 Jun / Out 9 Jun — Paid ₹2,000 / Pending ₹3,400",
    );
  });

  it("omits the phone segment when there's none", () => {
    expect(bookingLine(bk({ guest_phone: null }))).toBe(
      "• Ravi Kumar — 2 guests — Room Garden — In 6 Jun / Out 9 Jun — Paid ₹2,000 / Pending ₹3,400",
    );
  });

  it("passes through a phone that isn't strict Indian E.164 as typed", () => {
    expect(bookingLine(bk({ guest_phone: "0044 7700 900123" }))).toContain("— 0044 7700 900123 —");
  });

  it("appends breakfast only when included", () => {
    expect(bookingLine(bk({ complimentary_breakfast: true }))).toContain(" · Breakfast incl.");
    expect(bookingLine(bk({ complimentary_breakfast: false }))).not.toContain("Breakfast");
  });

  it("pending is clamped to zero and a single guest is singular", () => {
    const line = bookingLine(bk({ total_guests: 1, total_amount: 5000, paid_amount: 5000 }));
    expect(line).toContain("1 guest —");
    expect(line).toContain("Paid ₹5,000 / Pending ₹0");
  });

  it("treats null amounts/guests as zero/one", () => {
    const line = bookingLine(bk({ total_guests: null, total_amount: null, paid_amount: null }));
    expect(line).toContain("1 guest —");
    expect(line).toContain("Paid ₹0 / Pending ₹0");
  });
});

describe("header + body", () => {
  it("pluralises the header by count", () => {
    expect(summaryHeader(1, 1)).toBe("1 check-in · 1 check-out today");
    expect(summaryHeader(2, 0)).toBe("2 check-ins · 0 check-outs today");
  });

  it("relevantBookings splits arrivals (check-in today) and departures (check-out today)", () => {
    const arrival = bk({ check_in: TODAY, check_out: "2026-06-10" });
    const departure = bk({ guest_name: "Meera", check_in: "2026-06-02", check_out: TODAY });
    const other = bk({ guest_name: "Anita", check_in: "2026-06-05", check_out: "2026-06-08" });
    const { arrivals, departures } = relevantBookings([arrival, departure, other], TODAY);
    expect(arrivals.map((b) => b.guest_name)).toEqual(["Ravi Kumar"]);
    expect(departures.map((b) => b.guest_name)).toEqual(["Meera"]);
  });

  it("builds header + a bullet entry per arrival then departure, space-joined", () => {
    const arrival = bk({ guest_name: "Ravi Kumar", check_in: TODAY, check_out: "2026-06-09" });
    const departure = bk({ guest_name: "Meera Nair", check_in: "2026-06-02", check_out: TODAY });
    const body = buildSummaryBody([arrival, departure], TODAY);
    expect(body.startsWith("1 check-in · 1 check-out today. ")).toBe(true);
    expect(body.indexOf("Ravi Kumar")).toBeLessThan(body.indexOf("Meera Nair"));
  });

  it("a quiet day still produces a friendly body", () => {
    expect(buildSummaryBody([], TODAY)).toBe("0 check-ins · 0 check-outs today. No arrivals or departures today.");
  });

  it("never contains newline/tab characters — WhatsApp Cloud API rejects them in a template parameter value", () => {
    const arrival = bk({ guest_name: "Ravi Kumar", check_in: TODAY, check_out: "2026-06-09" });
    const departure = bk({ guest_name: "Meera Nair", check_in: "2026-06-02", check_out: TODAY });
    expect(buildSummaryBody([arrival, departure], TODAY)).not.toMatch(/[\n\t]/);
    expect(buildSummaryBody([], TODAY)).not.toMatch(/[\n\t]/);
  });
});

describe("preview matches sent (one source of truth)", () => {
  it("variables are [property, date, body]; the full message rebuilds the template", () => {
    const bookings = [bk()];
    const vars = summaryVariables("Sea Breeze Homestay", TODAY, bookings);
    expect(vars[0]).toBe("Sea Breeze Homestay");
    expect(vars[1]).toBe("6 Jun 2026");
    expect(vars[2]).toBe(buildSummaryBody(bookings, TODAY));

    const full = renderFullMessage(vars);
    // The exact text the recipient sees == the template with {{1..3}} filled.
    const expected = WA_TEMPLATE.replace("{{1}}", vars[0]).replace("{{2}}", vars[1]).replace("{{3}}", vars[2]);
    expect(full).toBe(expected);
    expect(full).toContain("Good morning Sea Breeze Homestay.");
    expect(full).toContain("— StayDocs");
    expect(full).toContain(bookingLine(bk()));
  });
});

describe("phone normalisation (Indian E.164)", () => {
  it("accepts the common typed forms", () => {
    expect(normalizePhoneE164("9876543210")).toBe("+919876543210");
    expect(normalizePhoneE164("+91 98765 43210")).toBe("+919876543210");
    expect(normalizePhoneE164("098765-43210")).toBe("+919876543210");
    expect(normalizePhoneE164("919876543210")).toBe("+919876543210");
  });

  it("rejects junk and non-mobile starts", () => {
    expect(normalizePhoneE164("12345")).toBeNull();
    expect(normalizePhoneE164("5876543210")).toBeNull(); // must start 6–9
    expect(normalizePhoneE164("")).toBeNull();
  });

  it("isValidE164 + display", () => {
    expect(isValidE164("+919876543210")).toBe(true);
    expect(isValidE164("9876543210")).toBe(false);
    expect(formatPhoneDisplay("+919876543210")).toBe("+91 98765 43210");
  });
});

describe("send-time picker", () => {
  it("offers 08:00 by default and normalises stored times", () => {
    const opts = sendTimeOptions();
    expect(opts.some((o) => o.value === WA_DEFAULT_SEND_TIME)).toBe(true);
    expect(opts.find((o) => o.value === "08:00")?.label).toBe("8:00 AM");
    expect(toSendTimeValue("08:00:00")).toBe("08:00");
    expect(toSendTimeValue(null)).toBe(WA_DEFAULT_SEND_TIME);
  });
});
