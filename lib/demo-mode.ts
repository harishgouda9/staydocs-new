/**
 * Demo mode — the in-person sales tool (03-APP-FLOW Flow E). "Try without
 * signing in" sets a non-HttpOnly cookie (so middleware can read it and let the
 * tabs through) plus a sessionStorage flag (so it clears when the tab closes).
 *
 * Demo never touches Supabase tables — seeded data lives in sessionStorage only
 * (docs/05-BACKEND-SCHEMA §8).
 */
import { useEffect, useState } from "react";

export const DEMO_COOKIE = "sd_demo";
const DEMO_VALUE = "1";
const DEMO_STORAGE_KEY = "sd_demo";

/** Enter demo mode (Client Components). */
export function setDemoMode(): void {
  if (typeof document === "undefined") return;
  // Session cookie (no Max-Age) — gone when the browser session ends.
  document.cookie = `${DEMO_COOKIE}=${DEMO_VALUE}; path=/; SameSite=Lax`;
  try {
    sessionStorage.setItem(DEMO_STORAGE_KEY, DEMO_VALUE);
  } catch {
    // sessionStorage may be unavailable (private mode) — cookie still applies.
  }
}

/** Leave demo mode and drop any seeded data. */
export function clearDemoMode(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${DEMO_COOKIE}=; path=/; Max-Age=0; SameSite=Lax`;
  try {
    sessionStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Whether demo mode is active right now (Client Components). */
export function isDemoMode(): boolean {
  if (typeof document === "undefined") return false;
  try {
    if (sessionStorage.getItem(DEMO_STORAGE_KEY) === DEMO_VALUE) return true;
  } catch {
    // fall through to cookie
  }
  return document.cookie
    .split("; ")
    .some((c) => c === `${DEMO_COOKIE}=${DEMO_VALUE}`);
}

/** Reactive demo-mode flag for components (e.g. the Today demo banner). */
export function useDemoMode(): boolean {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(isDemoMode());
  }, []);
  return demo;
}
