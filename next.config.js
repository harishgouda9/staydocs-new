/* eslint-disable @typescript-eslint/no-var-requires */
const withPWA = require("next-pwa")({
  dest: "public",
  register: true,
  skipWaiting: true,
  // Disabled in dev so `next dev` is fast and the service worker never caches
  // a stale shell while building. Enabled automatically in production builds.
  disable: process.env.NODE_ENV === "development",
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Keep node-ical (and its rrule/BigInt-using deps) OUT of the webpack server
    // bundle — bundling mangles them and crashes at import ("o.BigInt is not a
    // function"). Required from node_modules at runtime instead. Only the iCal
    // import path (parse/sync routes) pulls it in; export uses a pure generator.
    serverComponentsExternalPackages: ["node-ical"],
  },
};

module.exports = withPWA(nextConfig);
