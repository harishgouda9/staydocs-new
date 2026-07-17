/* eslint-disable @typescript-eslint/no-var-requires */

const path = require("path");

// Runtime caching (Workbox via next-pwa) — the offline READ side of F8 (02-TRD
// §6B). The build output (app shell, JS/CSS, the /offline page) is precached
// automatically; these rules cover what's fetched at runtime:
//   - Supabase REST GETs (today / bookings / calendar reads) → StaleWhileRevalidate
//     so a cold offline launch still renders the last-known data. Only GET is
//     cached; auth/token POSTs are never stored. This is local-device business
//     data (one reception device), not analytics — PII discipline (§8) governs
//     Sentry/PostHog, not the device cache.
//   - Fonts + images/icons → CacheFirst (rarely change; cheap to keep).
//   - Same-origin navigations → NetworkFirst, falling back to /offline (below).
const runtimeCaching = [
  {
    urlPattern: /^https:\/\/[a-z0-9-]+\.supabase\.co\/rest\/v1\/.*/i,
    method: "GET",
    handler: "StaleWhileRevalidate",
    options: {
      cacheName: "staydocs-supabase-data",
      expiration: { maxEntries: 200, maxAgeSeconds: 24 * 60 * 60 },
      cacheableResponse: { statuses: [0, 200] },
    },
  },
  {
    urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
    handler: "CacheFirst",
    options: {
      cacheName: "staydocs-fonts",
      expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 },
      cacheableResponse: { statuses: [0, 200] },
    },
  },
  {
    urlPattern: /\.(?:woff2?|ttf|otf|eot)$/i,
    handler: "CacheFirst",
    options: {
      cacheName: "staydocs-font-files",
      expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 },
    },
  },
  {
    urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
    handler: "CacheFirst",
    options: {
      cacheName: "staydocs-images",
      expiration: { maxEntries: 80, maxAgeSeconds: 30 * 24 * 60 * 60 },
    },
  },
  {
    urlPattern: /\/_next\/data\/.+\.json$/i,
    handler: "StaleWhileRevalidate",
    options: {
      cacheName: "staydocs-next-data",
      expiration: { maxEntries: 60, maxAgeSeconds: 24 * 60 * 60 },
    },
  },
  {
    // Same-origin page navigations. NetworkFirst keeps the shell fresh online and
    // hands off to fallbacks.document (/offline) when both network and cache miss.
    urlPattern: ({ request, url }) =>
      request.mode === "navigate" && url.origin === self.location.origin,
    handler: "NetworkFirst",
    options: {
      cacheName: "staydocs-pages",
      expiration: { maxEntries: 40, maxAgeSeconds: 24 * 60 * 60 },
      networkTimeoutSeconds: 5,
    },
  },
];

const withPWA = require("next-pwa")({
  dest: "public",
  // We register the worker OURSELVES (components/providers/ServiceWorkerManager),
  // gated to the deployed production host. next-pwa's own auto-registration would
  // register on ANY origin it builds on — including localhost via
  // `next build && next start` — which then serves that build's stale hashed
  // chunks and bricks `next dev` on the same origin ("Failed to load page").
  register: false,
  skipWaiting: true,
  runtimeCaching,
  // When a navigation can't be served from network or cache, show the offline
  // page (precached from the build). The instant double-booking guarantee is
  // online-only — the page says so (02-TRD §6B guarantee boundary).
  fallbacks: { document: "/offline" },
  // Disabled in dev so `next dev` is fast and the service worker never caches a
  // stale shell while building. Enabled automatically in production builds.
  disable: process.env.NODE_ENV === "development",
});

// Security response headers, applied to every route. Deliberately conservative so
// they never break the Razorpay checkout, Supabase, PostHog, or Sentry origins:
//   - HSTS                 force HTTPS for two years (incl. subdomains).
//   - nosniff              stop MIME-type sniffing.
//   - frame-ancestors+XFO  block click-jacking (no one may frame the app).
//   - Referrer-Policy      send only the origin cross-site (no path/PII in referrer).
//   - Permissions-Policy   switch off powerful APIs the app never uses.
// A full script/connect CSP is intentionally NOT set here — it needs testing
// against the payment + analytics origins first (tracked as a follow-up).
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname),
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    // In development, always serve the committed self-healing worker at /sw.js.
    // A stale worker from a past production build would otherwise persist (a 404
    // at /sw.js makes the browser KEEP the old worker); dev-sw.js unregisters it
    // and reloads with fresh chunks. beforeFiles wins over any leftover
    // public/sw.js on disk. Production serves the real generated worker.
    if (process.env.NODE_ENV === "development") {
      return { beforeFiles: [{ source: "/sw.js", destination: "/dev-sw.js" }] };
    }
    return [];
  },
  webpack: (config) => {
    // Silence the benign "Critical dependency: require function..." warning from
    // Sentry's require-in-the-middle instrumentation — it's expected and harmless.
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      { module: /require-in-the-middle/ },
    ];
    return config;
  },
  // instrumentation.ts is stable in Next 15 (no experimental flag needed) —
  // Sentry still initialises at server/edge startup.
  //
  // Keep node-ical (and its rrule/BigInt-using deps) OUT of the webpack server
  // bundle — bundling mangles them and crashes at import ("o.BigInt is not a
  // function"). Required from node_modules at runtime instead. Only the iCal
  // import path (parse/sync routes) pulls it in; export uses a pure generator.
  // (Renamed from experimental.serverComponentsExternalPackages in Next 15.)
  serverExternalPackages: ["node-ical"],
};

module.exports = withPWA(nextConfig);
