/**
 * Razorpay checkout-signature verification (02-TRD §6) — PURE, server-safe.
 * Extracted from app/api/razorpay/verify/route.ts so the money-path crux is
 * unit-testable in isolation. NO secrets live here; the KEY_SECRET is passed in
 * by the caller (always read from the server env, never from the client).
 *
 * The signature Razorpay returns at checkout is
 *   HMAC_SHA256(`${order_id}|${payment_id}`, KEY_SECRET)
 * A mismatch must NEVER activate a plan — the route trusts THIS function, not the
 * client's claim of success.
 */
import crypto from "node:crypto";

/** The signature Razorpay should have produced for this order+payment. */
export function expectedSignature(orderId: string, paymentId: string, keySecret: string): string {
  return crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
}

/**
 * True iff `providedSignature` matches the expected HMAC. Compared in constant
 * time, with a length guard first so a wrong-length input returns false instead
 * of throwing (crypto.timingSafeEqual requires equal-length buffers).
 */
export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  keySecret: string,
): boolean {
  const expected = Buffer.from(expectedSignature(orderId, paymentId, keySecret), "utf8");
  const provided = Buffer.from(providedSignature, "utf8");
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}
