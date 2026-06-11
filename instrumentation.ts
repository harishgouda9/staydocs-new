/**
 * Next.js instrumentation hook (enabled via experimental.instrumentationHook).
 * Initialises Sentry once per server/edge runtime at startup so route handlers,
 * server actions, and middleware report errors (PII-scrubbed). The browser is
 * initialised separately by components/providers/MonitoringInit.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}
