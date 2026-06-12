import { describe, it, expect } from "vitest";
import { initialsFrom } from "@/lib/account";

describe("initialsFrom — profile circle initials", () => {
  it("takes first + last initial from a full name", () => {
    expect(initialsFrom("Harish Gouda", null)).toBe("HG");
  });

  it("takes a single initial from a one-word name", () => {
    expect(initialsFrom("Hari", null)).toBe("H");
  });

  it("uses first + last across three or more words", () => {
    expect(initialsFrom("Anil Kumar Sharma", null)).toBe("AS");
  });

  it("collapses extra whitespace", () => {
    expect(initialsFrom("  Meera   Nair  ", null)).toBe("MN");
  });

  it("falls back to the email when there is no name", () => {
    expect(initialsFrom(null, "ravi@example.com")).toBe("R");
    expect(initialsFrom("   ", "ravi@example.com")).toBe("R");
  });

  it("returns a placeholder when nothing is available", () => {
    expect(initialsFrom(null, null)).toBe("?");
    expect(initialsFrom("", "")).toBe("?");
  });
});
