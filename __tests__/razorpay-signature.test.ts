import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { expectedSignature, verifyRazorpaySignature } from "@/lib/razorpay-signature";

// Fixed fixtures — a stand-in for a real Razorpay checkout callback. The secret
// is a throwaway test value, never a real key.
const SECRET = "rzp_test_secret_xyz";
const ORDER_ID = "order_PqR123abc456";
const PAYMENT_ID = "pay_PqR789def012";

/** Compute the signature independently of the lib — locks the exact formula. */
function independentSignature(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

describe("expectedSignature — HMAC over `order|payment` with the pipe delimiter", () => {
  it("matches an independently computed HMAC-SHA256 hex", () => {
    const mine = independentSignature(ORDER_ID, PAYMENT_ID, SECRET);
    expect(expectedSignature(ORDER_ID, PAYMENT_ID, SECRET)).toBe(mine);
  });

  it("uses a pipe delimiter, not bare concatenation", () => {
    // If the delimiter were dropped, "a"+"bc" and "ab"+"c" would collide.
    const piped = expectedSignature("a", "bc", SECRET);
    const swapped = expectedSignature("ab", "c", SECRET);
    expect(piped).not.toBe(swapped);
  });
});

describe("verifyRazorpaySignature — only the genuine signature activates a plan", () => {
  const good = independentSignature(ORDER_ID, PAYMENT_ID, SECRET);

  it("returns true for the correct signature", () => {
    expect(verifyRazorpaySignature(ORDER_ID, PAYMENT_ID, good, SECRET)).toBe(true);
  });

  it("returns false when the order id is tampered", () => {
    expect(verifyRazorpaySignature("order_TAMPERED", PAYMENT_ID, good, SECRET)).toBe(false);
  });

  it("returns false when the payment id is tampered", () => {
    expect(verifyRazorpaySignature(ORDER_ID, "pay_TAMPERED", good, SECRET)).toBe(false);
  });

  it("returns false for a different but valid-length hex signature", () => {
    // A signature for a DIFFERENT order — same 64-hex length, wrong value.
    const otherValidLength = independentSignature("order_OTHER", PAYMENT_ID, SECRET);
    expect(otherValidLength).toHaveLength(good.length);
    expect(verifyRazorpaySignature(ORDER_ID, PAYMENT_ID, otherValidLength, SECRET)).toBe(false);
  });

  it("returns false (does not throw) when the signature is the wrong length", () => {
    expect(() => verifyRazorpaySignature(ORDER_ID, PAYMENT_ID, "deadbeef", SECRET)).not.toThrow();
    expect(verifyRazorpaySignature(ORDER_ID, PAYMENT_ID, "deadbeef", SECRET)).toBe(false);
  });

  it("returns false for an empty signature", () => {
    expect(verifyRazorpaySignature(ORDER_ID, PAYMENT_ID, "", SECRET)).toBe(false);
  });
});
