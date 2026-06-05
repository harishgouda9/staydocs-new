import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CalendarCell } from "@/components/calendar/CalendarCell";
import type { CellState } from "@/lib/calendar";

const ALL_STATES: CellState[] = [
  "spacer",
  "past-blank",
  "past-booked",
  "available",
  "upcoming-booked",
  "today",
  "selected",
  "range",
  "blocked",
];

describe("CalendarCell — all 9 states render (04-UIUX-BRIEF §6)", () => {
  it.each(ALL_STATES)("renders the %s state", (state) => {
    const { container } = render(
      <CalendarCell state={state} day={12} source="airbnb" guestInitial="A" price="₹2.5K" />,
    );
    if (state === "spacer") {
      expect(container.querySelector("[data-state]")).toBeNull();
      expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    } else {
      expect(container.querySelector(`[data-state="${state}"]`)).not.toBeNull();
    }
  });
});

describe("CalendarCell — validated state styling", () => {
  const classesFor = (state: CellState) => {
    const { container } = render(<CalendarCell state={state} day={12} source="airbnb" guestInitial="A" />);
    return container.querySelector(`[data-state="${state}"]`)?.className ?? "";
  };

  it("today is a sage ring — never red, never amber", () => {
    const cls = classesFor("today");
    expect(cls).toContain("ring-sage");
    expect(cls).toContain("bg-sage-tint");
    expect(cls).not.toContain("ring-brick");
    expect(cls).not.toContain("ring-amber");
    expect(cls).not.toContain("bg-amber");
  });

  it("selected and range are ink fill", () => {
    expect(classesFor("selected")).toContain("bg-ink");
    expect(classesFor("range")).toContain("bg-ink");
  });

  it("blocked has a dashed border and a ban icon", () => {
    expect(classesFor("blocked")).toContain("border-dashed");
    const { container } = render(<CalendarCell state="blocked" day={12} />);
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("available is white + hairline with its price shown", () => {
    const cls = classesFor("available");
    expect(cls).toContain("bg-surface");
    expect(cls).toContain("border-hairline");
    const { getByText } = render(<CalendarCell state="available" day={12} price="₹2.5K" />);
    expect(getByText("₹2.5K")).toBeTruthy();
  });

  it("upcoming-booked is beige with a struck-through numeral", () => {
    const { container } = render(<CalendarCell state="upcoming-booked" day={12} source="airbnb" guestInitial="A" />);
    expect(container.querySelector('[data-state="upcoming-booked"]')?.className).toContain("bg-beige");
    expect(container.querySelector(".line-through")).not.toBeNull();
  });
});
