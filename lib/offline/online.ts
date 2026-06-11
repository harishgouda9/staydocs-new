"use client";

/**
 * Connectivity helpers for offline-first (F8). `isOffline()` is the imperative
 * check the mutation hooks use to decide enqueue-vs-send; `useOnlineStatus()` is
 * the reactive hook the shell uses to show the offline banner. Both treat an
 * unknown environment (SSR) as online so nothing renders the offline state on
 * the server.
 */
import { useEffect, useState } from "react";

/** True when the browser reports no connection. SSR/unknown ⇒ false (assume online). */
export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Reactive online/offline flag, kept in sync with the window connectivity events. */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    setOnline(navigator.onLine);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return online;
}
