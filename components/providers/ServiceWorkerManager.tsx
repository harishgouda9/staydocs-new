"use client";

/**
 * Service worker lifecycle — the durable fix for the recurring "Failed to load
 * page" on localhost.
 *
 * The PWA offline layer (next-pwa / Workbox) must run ONLY on the deployed
 * production domain. On localhost — whether `next dev` or a local
 * `next build && next start` — a registered worker serves that build's hashed,
 * now-stale chunks and breaks every screen. next-pwa is configured with
 * `register: false`, so nothing auto-registers; this component is the single
 * place that decides what happens:
 *
 *   - production build on a real (non-localhost) host → register /sw.js
 *   - anything else (dev, or a prod build opened on localhost) → unregister
 *     every worker a past build left behind and drop its caches, so a poisoned
 *     localhost heals itself on the next load.
 *
 * Renders nothing.
 */
import { useEffect } from "react";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", ""]);

async function purgeServiceWorkers(): Promise<void> {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((reg) => reg.unregister()));
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Best-effort cleanup — never throw from here.
  }
}

export function ServiceWorkerManager() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const isLocalhost = LOCAL_HOSTS.has(window.location.hostname);
    const enablePWA = process.env.NODE_ENV === "production" && !isLocalhost;

    if (enablePWA) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration is optional; the app works fully without offline caching.
      });
    } else {
      void purgeServiceWorkers();
    }
  }, []);

  return null;
}
