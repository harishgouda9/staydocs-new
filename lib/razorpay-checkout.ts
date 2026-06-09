"use client";

/**
 * Razorpay Checkout loader (02-TRD §6) — CLIENT only. The checkout.js script is
 * lazily injected on first use (TRD wants it lazy-loaded, not in the document
 * head), so the paywall is the only screen that ever pulls it.
 *
 * Narrow interfaces only — no `any`. We model just the fields we pass and the
 * handler response we read.
 */

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

/** The fields the checkout handler returns on a successful payment. */
export interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** Options we pass to `new window.Razorpay(...)` (subset of the full API). */
export interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  handler: (response: RazorpayHandlerResponse) => void;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
}

interface RazorpayInstance {
  open: () => void;
}

interface RazorpayConstructor {
  new (options: RazorpayOptions): RazorpayInstance;
}

interface RazorpayWindow extends Window {
  Razorpay?: RazorpayConstructor;
}

/**
 * Inject checkout.js once. Resolves true when ready (already present or loaded),
 * false if the script fails to load (offline / blocked). Never rejects.
 */
export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const w = window as RazorpayWindow;
  if (w.Razorpay) return Promise.resolve(true);

  return new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      // If it already finished loading, Razorpay is on window.
      if ((window as RazorpayWindow).Razorpay) resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/** Open the Razorpay checkout modal. Assumes loadRazorpayScript() resolved true. */
export function openRazorpayCheckout(options: RazorpayOptions): void {
  const w = window as RazorpayWindow;
  if (!w.Razorpay) return;
  new w.Razorpay(options).open();
}
