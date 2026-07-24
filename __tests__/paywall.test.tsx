import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaywallClient } from "@/components/billing/PaywallClient";

// The CTA reaches the app router and the Razorpay checkout script — stub both so the
// paywall renders and clicks without any navigation or network.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/razorpay-checkout", () => ({
  loadRazorpayScript: vi.fn(),
  openRazorpayCheckout: vi.fn(),
}));

function renderPaywall() {
  return render(<PaywallClient testMode={false} propertyId="p1" propertyName="Sunrise" />);
}

// TIERS order is [pro, max], so the first card is Pro and the second is Max.
function cards() {
  const [proCard, maxCard] = screen.getAllByRole("radio");
  return { proCard, maxCard };
}

describe("PaywallClient — default view (annual, Pro selected)", () => {
  it("shows annual pricing per tier with the annual savings pill", () => {
    renderPaywall();
    const { proCard, maxCard } = cards();

    expect(within(proCard).getByText("₹9,990")).toBeInTheDocument();
    expect(within(proCard).getByText("Save 17%")).toBeInTheDocument();
    expect(within(maxCard).getByText("₹14,990")).toBeInTheDocument();
  });
});

describe("PaywallClient — switching to the 6 months period", () => {
  it("reprices the Pro card with its 6-month total, savings, and per-month line", async () => {
    const user = userEvent.setup();
    renderPaywall();

    await user.click(screen.getByRole("tab", { name: /6 months/i }));

    const { proCard } = cards();
    expect(within(proCard).getByText("₹5,490")).toBeInTheDocument();
    expect(within(proCard).getByText("Save 8%")).toBeInTheDocument();
    expect(within(proCard).getByText(/works out to\s*₹915\s*\/month/)).toBeInTheDocument();
  });
});
