import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { QuickAddForm } from "@/components/forms/QuickAddForm";
import { demoLoadAll, resetDemoStore } from "@/lib/demo-store";
import { addDays, todayIST } from "@/lib/utils";

// UpgradeModal reaches useRouter — stub the app router so the form renders unmounted.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/today",
}));

function renderForm(props: Record<string, unknown> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <ActivePropertyProvider>
        <QuickAddForm onSaved={onSaved} {...props} />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
  return { onSaved };
}

const today = todayIST();

beforeEach(() => {
  resetDemoStore();
  sessionStorage.setItem("sd_demo", "1");
});

describe("QuickAddForm — date selection no longer crashes (regression)", () => {
  it("survives changing and clearing the check-in date", async () => {
    renderForm();
    const checkIn = (await screen.findByLabelText("Check-in")) as HTMLInputElement;

    // A normal pick, an inverted range, then a cleared field — none may crash.
    fireEvent.change(checkIn, { target: { value: addDays(today, 40) } });
    fireEvent.change(checkIn, { target: { value: addDays(today, 200) } });
    fireEvent.change(checkIn, { target: { value: "" } });

    // The form is still mounted and interactive.
    expect(screen.getByLabelText("Guest name")).toBeInTheDocument();
  });
});

describe("QuickAddForm — booking source", () => {
  it("offers the OTA sources (Airbnb, MakeMyTrip, Agoda) when allSources is set", async () => {
    renderForm({ allSources: true });
    await screen.findByLabelText("Booking source");
    for (const name of ["Airbnb", "Booking.com", "Agoda", "MakeMyTrip"]) {
      expect(screen.getByRole("option", { name })).toBeInTheDocument();
    }
  });
});

describe("QuickAddForm — note", () => {
  it("renders a note field in the details", async () => {
    renderForm({ expandDetails: true });
    expect(await screen.findByLabelText("Note")).toBeInTheDocument();
  });

  it("saves a booking with a note that round-trips into the store", async () => {
    const user = userEvent.setup();
    // Prefill room + dates (the deterministic path the calendar booking test uses);
    // the owner only adds the guest name + note, then saves.
    const { onSaved } = renderForm({
      expandDetails: true,
      prefill: { roomId: "demo-room-sea", checkIn: addDays(today, 40), checkOut: addDays(today, 42) },
    });

    await user.type(await screen.findByLabelText("Guest name"), "Note Tester");
    await user.type(screen.getByLabelText("Note"), "Early check-in at 10 am");
    await user.click(screen.getByRole("button", { name: "Add booking" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = demoLoadAll().bookings.find((b) => b.guest_name === "Note Tester");
    expect(saved?.notes).toBe("Early check-in at 10 am");
  });
});
