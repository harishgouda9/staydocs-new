import { describe, it, expect } from "vitest";
import { formatINR, nightsBetween } from "@/lib/utils";

describe("formatINR — Indian digit grouping", () => {
  it("groups lakhs the Indian way", () => {
    expect(formatINR(100000)).toBe("₹1,00,000");
  });

  it("groups thousands", () => {
    expect(formatINR(3400)).toBe("₹3,400");
  });

  it("handles zero", () => {
    expect(formatINR(0)).toBe("₹0");
  });

  it("compacts thousands with no trailing zero", () => {
    expect(formatINR(3000, true)).toBe("₹3K");
  });

  it("compacts thousands with one decimal", () => {
    expect(formatINR(3400, true)).toBe("₹3.4K");
  });

  it("compacts lakhs", () => {
    expect(formatINR(250000, true)).toBe("₹2.5L");
  });
});

describe("nightsBetween", () => {
  it("counts nights between two yyyy-MM-dd strings", () => {
    expect(nightsBetween("2026-06-12", "2026-06-14")).toBe(2);
  });

  it("counts a single night", () => {
    expect(nightsBetween(new Date("2026-06-12"), new Date("2026-06-13"))).toBe(1);
  });

  it("is zero for same-day in/out", () => {
    expect(nightsBetween("2026-06-12", "2026-06-12")).toBe(0);
  });
});
