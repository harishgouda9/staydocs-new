import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { WhatsappPanel } from "@/components/whatsapp/WhatsappPanel";
import type { WhatsappData } from "@/lib/hooks/useWhatsapp";
import type { SummaryBooking } from "@/lib/whatsapp";

const TODAY = "2026-06-06";

const arrival: SummaryBooking = {
  guest_name: "Ravi Kumar",
  guest_phone: "+919876543210",
  total_guests: 2,
  room_name: "Garden",
  check_in: TODAY,
  check_out: "2026-06-09",
  total_amount: 5400,
  paid_amount: 2000,
};

function data(over: Partial<WhatsappData> = {}): WhatsappData {
  return {
    demo: false,
    isPro: true,
    propertyId: "p1",
    propertyName: "Sea Breeze Homestay",
    settings: { enabled: false, send_time_local: "08:00", timezone: "Asia/Kolkata" },
    recipients: [],
    bookings: [arrival],
    ...over,
  };
}

const handlers = {
  enabled: false,
  sendTime: "08:00",
  dirty: false,
  saving: false,
  onChangeEnabled: vi.fn(),
  onChangeSendTime: vi.fn(),
  onSave: vi.fn(),
  addingRecipient: false,
  recipientBusy: null,
  onAddRecipient: vi.fn(),
  onToggleRecipient: vi.fn(),
  onRemoveRecipient: vi.fn(),
  onUpgrade: vi.fn(),
};

describe("WhatsappPanel — Pro gating (03-APP-FLOW Flow D)", () => {
  it("a free user sees the upsell, not the controls", () => {
    render(<WhatsappPanel data={data({ isPro: false })} today={TODAY} {...handlers} />);
    expect(screen.getByText(/Pro feature/i)).toBeInTheDocument();
    expect(screen.getByText(/Upgrade to Pro/i)).toBeInTheDocument();
    expect(screen.queryByText("Send daily summary")).not.toBeInTheDocument();
    expect(screen.queryByText(/Who gets it/i)).not.toBeInTheDocument();
  });

  it("a Pro user sees the toggle, send time, and recipients", () => {
    render(<WhatsappPanel data={data({ isPro: true })} today={TODAY} {...handlers} />);
    expect(screen.getByText("Send daily summary")).toBeInTheDocument();
    expect(screen.getByText("Send time")).toBeInTheDocument();
    expect(screen.getByText(/Who gets it/i)).toBeInTheDocument();
    expect(screen.queryByText(/Pro feature/i)).not.toBeInTheDocument();
  });

  it("renders the live preview (the exact message) for both", () => {
    render(<WhatsappPanel data={data({ isPro: false })} today={TODAY} {...handlers} />);
    expect(screen.getByText(/Good morning Sea Breeze Homestay\./)).toBeInTheDocument();
  });
});
