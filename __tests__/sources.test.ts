import { describe, expect, it } from "vitest";
import { getSourceDisplayMeta } from "@/lib/sources";

describe("booking source display metadata", () => {
  it("uses brand colors for known OTA names", () => {
    const airbnb = getSourceDisplayMeta("airbnb");

    expect(airbnb.label).toBe("Airbnb");
    expect(airbnb.color).toBe("#FF385C");
    expect(airbnb.background).toBe("rgba(255, 56, 92, 0.1)");
    expect(airbnb.border).toBe("rgba(255, 56, 92, 0.28)");
  });

  it("recognises common aliases for future source strings", () => {
    expect(getSourceDisplayMeta("booking.com").label).toBe("Booking.com");
    expect(getSourceDisplayMeta("make my trip").label).toBe("MakeMyTrip");
    expect(getSourceDisplayMeta("go-ibibo").label).toBe("Goibibo");
  });

  it("keeps unknown custom platforms readable and stable", () => {
    const first = getSourceDisplayMeta("hostel_world");
    const second = getSourceDisplayMeta("hostel_world");

    expect(first.label).toBe("Hostel World");
    expect(first.color).toBe(second.color);
    expect(first.color).toMatch(/^hsl\(\d+ 58% 34%\)$/);
  });
});
